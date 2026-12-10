import {realpath, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {isAbsolute, relative, resolve, sep, dirname} from 'node:path';
import {performance} from 'node:perf_hooks';
import {fileURLToPath} from 'node:url';
import {PGlite} from '@electric-sql/pglite';
import {vector} from '@electric-sql/pglite-pgvector';
import {encode, model, openEmbedder, rankFusion, revision} from './local-retrieval.mjs';

const topK = 20;
const widths = [1, 5, 10, 20];
const algorithms = ['dense', 'keyword', 'hybrid'];

function tokens(text) {
  const words = text.normalize('NFKC').toLowerCase().replace(/(?<=\d),(?=\d)/g, '').match(/[\p{L}\p{N}]+/gu) ?? [];
  const grams = words.flatMap(word => (word.match(/[가-힣]+/g) ?? []).flatMap(run => {
    const pairs = [];
    for (let i = 0; i + 1 < run.length; i++) pairs.push('ko:' + run.slice(i, i + 2));
    return pairs;
  }));
  return [...words.filter(word => word.length > 1 || /\d/.test(word)), ...grams];
}

function buildKeywordIndex(chunks) {
  return chunks.map(chunk => {
    const terms = tokens(chunk.title + '\n' + chunk.text);
    const counts = new Map();
    for (const token of terms) counts.set(token, (counts.get(token) ?? 0) + 1);
    return {id: chunk.id, publishedOn: chunk.publishedOn, counts, length: terms.length};
  });
}

function keywordSearch(index, text, cutoff) {
  const eligible = index.filter(doc => doc.publishedOn <= cutoff);
  if (!eligible.length) return [];
  const average = eligible.reduce((sum, doc) => sum + doc.length, 0) / eligible.length || 1;
  const terms = [...new Set(tokens(text))].map(term => {
    const frequency = eligible.filter(doc => doc.counts.has(term)).length;
    return [term, Math.log1p((eligible.length - frequency + .5) / (frequency + .5))];
  });
  return eligible.map(({id, length, counts}) => {
    const normalization = 1.2 * (.25 + .75 * length / average);
    const score = terms.reduce((sum, [term, idf]) => {
      const frequency = counts.get(term) ?? 0;
      return sum + idf * (frequency * 2.2 / (frequency + normalization));
    }, 0);
    return {id, score};
  }).filter(item => item.score > 0).sort((a, b) => b.score - a.score || a.id.localeCompare(b.id)).slice(0, topK);
}

function evaluate(groups, ranking, width) {
  if (!groups.length) return null;
  const ids = ranking.slice(0, width).map(row => row.id);
  const first = ids.findIndex(id => groups.some(group => group.includes(id)));
  const matched = groups.filter(group => group.some(id => ids.includes(id))).length;
  return {hit: Number(first >= 0), recall: matched / groups.length,
    reciprocalRank: first < 0 ? 0 : 1 / (first + 1), complete: Number(matched === groups.length)};
}

function totals(results, method, width) {
  const measured = results.map(row => row.metrics[method][width]).filter(Boolean);
  const mean = field => measured.reduce((sum, row) => sum + row[field], 0) / measured.length;
  return {questions: measured.length, hitRate: mean('hit'), recall: mean('recall'),
    mrr: mean('reciprocalRank'), completeRate: mean('complete')};
}

function p95(values) {
  return [...values].sort((a, b) => a - b)[Math.ceil(.95 * values.length) - 1];
}

function summarize(results) {
  return Object.fromEntries(algorithms.map(method => [method, {
    at: Object.fromEntries(widths.map(width => [width, totals(results, method, width)])),
    p95Ms: p95(results.map(row => row.milliseconds[method])),
  }]));
}

async function localOutput(filename) {
  const local = await realpath(fileURLToPath(new URL('../../.local', import.meta.url)));
  const path = resolve(filename);
  const parent = await realpath(dirname(path));
  const part = relative(local, parent);
  if (isAbsolute(part) || part === '..' || part.startsWith('..' + sep) || parent !== dirname(path)) {
    throw new Error('Use an output path inside the repository .local directory.');
  }
  return path;
}

async function main() {
  if (!process.argv[2]) throw new Error('Usage: node benchmark-disclosure-search.mjs .local/<report>.json < prepared.json');
  const output = await localOutput(process.argv[2]);
  let input = '';
  for await (const part of process.stdin.setEncoding('utf8')) input += part;
  const {chunks, questions} = JSON.parse(input);
  if (!chunks?.length || !questions?.some(question => question.groups.length)) throw new Error('Missing benchmark inputs.');
  const snapshot = createHash('sha256').update(JSON.stringify(chunks)).digest('hex');
  const byId = new Map(chunks.map(chunk => [chunk.id, chunk]));
  const index = buildKeywordIndex(chunks);
  const db = new PGlite({extensions: {vector}});
  let embedder;
  try {
    const setup = performance.now();
    embedder = await openEmbedder('.local/merger-rag/models', {offline: true});
    const embeddings = [];
    for (let start = 0; start < chunks.length; start += 8) {
      embeddings.push(...await encode(embedder, chunks.slice(start, start + 8)
        .map(chunk => chunk.title + '\n' + chunk.text), 'passage'));
    }
    await db.exec('create extension vector; create table passage (id text primary key, published_on date not null, embedding vector(384) not null);');
    await db.transaction(async tx => {
      for (const [i, chunk] of chunks.entries()) {
        await tx.query('insert into passage values ($1, $2::date, $3::vector)', [chunk.id, chunk.publishedOn, embeddings[i]]);
      }
    });
    const setupMs = performance.now() - setup;
    const results = [];
    for (const query of questions) {
      let start = performance.now();
      const [embedding] = await encode(embedder, [query.text], 'query');
      const {rows: dense} = await db.query(`select id, 1 - (embedding <=> $1::vector) as score
        from passage where published_on <= $2::date order by embedding <=> $1::vector, id limit $3`,
      [embedding, query.asOf, topK]);
      const denseMs = performance.now() - start;
      start = performance.now();
      const keyword = keywordSearch(index, query.text, query.asOf);
      const keywordMs = performance.now() - start;
      start = performance.now();
      const hybrid = rankFusion(dense, keyword).slice(0, topK);
      const fusionMs = performance.now() - start;
      const rankings = {dense, keyword, hybrid};
      const metrics = Object.fromEntries(algorithms.map(method => [method,
        Object.fromEntries(widths.map(width => [width, evaluate(query.groups, rankings[method], width)]))]));
      const groupRanks = Object.fromEntries(algorithms.map(method => [method,
        query.groups.map(group => {
          const match = rankings[method].findIndex(entry => group.includes(entry.id));
          return match < 0 ? null : match + 1;
        })]));
      const trace = Object.fromEntries(algorithms.map(method => [method,
        rankings[method].map((entry, index) => {
          const {source, url, sha256, publishedOn, locations} = byId.get(entry.id);
          if (publishedOn > query.asOf || query.forbiddenSources.includes(source)) throw new Error('cutoff_violation');
          return {...entry, rank: index + 1, source, url, sha256, publishedOn, locations};
        })]));
      results.push({id: query.id, cohort: query.cohort, question: query.text, asOf: query.asOf, evidenceGroups: query.groups, metrics, groupRanks,
        milliseconds: {dense: denseMs, keyword: keywordMs, fusion: fusionMs, hybrid: denseMs + keywordMs + fusionMs}, trace});
    }
    const aggregate = summarize(results);
    const scored = results.filter(row => row.evidenceGroups.length);
    const cohorts = Object.fromEntries([...new Set(scored.map(row => row.cohort))]
      .map(cohort => [cohort, summarize(scored.filter(row => row.cohort === cohort))]));
    const report = {snapshot, model, revision, dimensions: 384, topK, setupMs, chunkCount: chunks.length,
      sourceCount: new Set(chunks.map(chunk => chunk.source)).size, aggregate, cohorts, results};
    await writeFile(output, JSON.stringify(report, null, 2) + '\n', 'utf8');
    console.log(JSON.stringify({chunkCount: report.chunkCount, sourceCount: report.sourceCount, setupMs, aggregate}, null, 2));
  } finally {
    try { await db.close(); } finally { if (embedder) await embedder.dispose(); }
  }
}

await main();
