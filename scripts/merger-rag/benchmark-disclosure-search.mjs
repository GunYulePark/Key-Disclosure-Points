import {readFile, realpath, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {isAbsolute, relative, resolve, sep, dirname} from 'node:path';
import {performance} from 'node:perf_hooks';
import {fileURLToPath} from 'node:url';
import {PGlite} from '@electric-sql/pglite';
import {vector} from '@electric-sql/pglite-pgvector';
import {encode, model, openEmbedder, rankFusion, revision} from './local-retrieval.mjs';
import {applyFilingLink, capFilingVersions, contextSize, filingVersion} from './disclosure-candidates.mjs';
import {indexDisclosureRows, rerankDisclosureRows} from './disclosure-rows.mjs';
import {indexDisclosureVersionRows, rerankDisclosureVersions} from './disclosure-version-rows.mjs';
import {disclosureQueryScope, matchesDisclosureScope, rankTreasuryTotals} from './disclosure-query-scope.mjs';
import {annualDividendPartitions, interleaveDividendCandidates, rankAnnualDividendEvidence} from './dividend-retrieval.mjs';

const topK = 20;
const widths = [1, 5, 10, 20];
const baselineMethods = ['dense', 'keyword', 'hybrid'];
const candidateMethods = ['hybridCap2', 'hybridCap3', 'hybridLinked'];
const rowMethods = {denseRows: 'dense', hybridRows: 'hybrid'};
const versionMethods = {denseVersions: 'dense', hybridVersions: 'hybrid'};
const adaptiveMethods = {denseAdaptive: 'dense', hybridAdaptive: 'hybrid'};
const evidenceMethods = {...rowMethods, ...versionMethods, ...adaptiveMethods};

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

function keywordSearch(index, text, cutoff, scopedIds) {
  const eligible = index.filter(doc => doc.publishedOn <= cutoff && (!scopedIds || scopedIds.has(doc.id)));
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

async function scopedRank(db, index, embedded, query, ids) {
  const {rows} = await db.query(`select id, 1 - (embedding <=> $1::vector) as score
    from passage where published_on <= $2::date and id = any($4::text[])
    order by embedding <=> $1::vector, id limit $3`, [embedded, query.asOf, topK, ids]);
  return rankFusion(rows, keywordSearch(index, query.text, query.asOf, new Set(ids))).slice(0, topK);
}

function evaluate(groups, ranking, width) {
  if (!groups.length) return null;
  const ids = ranking.slice(0, width).map(row => row.id);
  const first = ids.findIndex(id => groups.some(group => group.includes(id)));
  const matched = groups.filter(group => group.some(id => ids.includes(id))).length;
  return {hit: Number(first >= 0), recall: matched / groups.length,
    reciprocalRank: first < 0 ? 0 : 1 / (first + 1), complete: Number(matched === groups.length)};
}

function totals(results, method, width, field = 'metrics') {
  const measured = results.map(row => row[field][method][width]).filter(Boolean);
  const mean = field => measured.reduce((sum, row) => sum + row[field], 0) / measured.length;
  return {questions: measured.length, hitRate: mean('hit'), recall: mean('recall'),
    mrr: mean('reciprocalRank'), completeRate: mean('complete')};
}

function p95(values) {
  return [...values].sort((a, b) => a - b)[Math.ceil(.95 * values.length) - 1];
}

function rowEvidence(groupRanks) {
  return Object.fromEntries(Object.entries(evidenceMethods).filter(([method]) => groupRanks[method]).map(([method, baseline]) => [method,
    groupRanks[method].map((finalRank, groupIndex) => {
      const candidateRank = groupRanks[baseline][groupIndex];
      if ((candidateRank === null) !== (finalRank === null)) throw new Error('reranker_changed_candidate_membership');
      const stage = candidateRank === null ? 'candidate_missing' : finalRank > contextSize ? 'below_top_five' : 'in_top_five';
      return {groupIndex, candidateRank, finalRank, stage};
    }),
  ]));
}

function rowEvidenceCounts(results, method) {
  const counts = {candidate_missing: 0, below_top_five: 0, in_top_five: 0};
  for (const row of results) for (const {stage} of row.rowEvidence[method]) counts[stage]++;
  return counts;
}

function summarize(results, methods, compareCandidates) {
  return Object.fromEntries(methods.map(method => [method, {
    at: Object.fromEntries(widths.map(width => [width, totals(results, method, width)])),
    ...(compareCandidates && {atVersions: Object.fromEntries(widths.map(width => [width, totals(results, method, width, 'versionMetrics')]))}),
    ...(Object.hasOwn(evidenceMethods, method) && {rowEvidenceCounts: rowEvidenceCounts(results, method)}),
    p95Ms: p95(results.map(row => row.milliseconds[method])),
  }]));
}

async function localOutput(filename) {
  const local = await realpath(fileURLToPath(new URL('../../.local', import.meta.url)));
  const path = resolve(filename);
  const parent = await realpath(dirname(path));
  const part = relative(local, parent);
  if (isAbsolute(part) || part === '..' || part.startsWith('..' + sep) || parent !== dirname(path)) {
    throw new Error('Use a path inside the repository .local directory.');
  }
  return path;
}

async function readLinks(filename, chunks, versions) {
  const path = await localOutput(filename);
  if (await realpath(path) !== path) throw new Error('invalid_links_path');
  const verified = JSON.parse(await readFile(path, 'utf8'));
  if (!Array.isArray(verified) || !verified.length) throw new Error('missing_filing_links');
  const byVersion = new Map(chunks.map(chunk => [versions.get(chunk.id), chunk]));
  const edges = new Set();
  for (const {from, to, kind, proof} of verified) {
    const origin = byVersion.get(from);
    const target = byVersion.get(to);
    const key = `${from}:${to}:${kind}`;
    if (!origin || !target || !/^\d{14}$/.test(from) || !/^\d{14}$/.test(to) || from === to ||
        origin.publishedOn > target.publishedOn || edges.has(key) ||
        !['dividend_meeting', 'merger_attachment'].includes(kind) || !proof?.location ||
        !/^[a-f\d]{64}$/.test(proof.sha256) || filingVersion(proof) !== to ||
        (kind === 'dividend_meeting' && proof.sha256 !== target.sha256)) {
      throw new Error('invalid_filing_link');
    }
    edges.add(key);
  }
  return verified;
}

async function main() {
  const option = process.argv[4];
  const compareDividend = process.argv[3] === '--dividend-scope';
  const compareScope = compareDividend || process.argv[3] === '--company-scope';
  if (!process.argv[2] || option && !['--rerank-rows', '--rerank-versions', '--adaptive-context'].includes(option) || process.argv.length > 5) {
    throw new Error('Usage: node benchmark-disclosure-search.mjs .local/<report>.json [--company-scope | --dividend-scope | .local/<verified-links>.json [--rerank-rows|--rerank-versions|--adaptive-context]] < prepared.json');
  }
  if (compareScope && option) throw new Error('Select one scope benchmark mode.');
  const output = await localOutput(process.argv[2]);
  let input = '';
  for await (const part of process.stdin.setEncoding('utf8')) input += part;
  const {chunks, questions} = JSON.parse(input);
  if (!chunks?.length || !questions?.some(question => question.groups.length)) throw new Error('Missing benchmark inputs.');
  const snapshot = createHash('sha256').update(JSON.stringify(chunks)).digest('hex');
  const byId = new Map(chunks.map(chunk => [chunk.id, chunk]));
  const versions = new Map(chunks.map(chunk => [chunk.id, filingVersion(chunk)]));
  const compareCandidates = Boolean(process.argv[3]) && !compareScope;
  const verifiedLinks = compareCandidates ? await readLinks(process.argv[3], chunks, versions) : [];
  const methods = compareCandidates ? [...baselineMethods, ...candidateMethods] : baselineMethods;
  if (compareScope && chunks.some(chunk => !chunk.company || !/^\d{14}$/.test(chunk.receipt))) throw new Error('Missing issuer or receipt metadata.');
  if (compareDividend && chunks.some(chunk => chunk.filingRole &&
      (chunk.annualValues === null || typeof chunk.annualValues !== 'object' || Array.isArray(chunk.annualValues)))) {
    throw new Error('Missing verified dividend row roles.');
  }
  const comparedMethods = compareScope ? [...methods, 'scopedHybrid', compareDividend ? 'scopedDividend' : 'scopedStock'] : methods;
  const rowIndex = option ? indexDisclosureRows(chunks, versions) : null;
  const adaptive = option === '--adaptive-context';
  const versionIndex = option === '--rerank-versions' || adaptive ? indexDisclosureVersionRows(chunks, versions, rowIndex) : null;
  const filingMethods = adaptive ? {...versionMethods, ...adaptiveMethods} : versionMethods;
  if (rowIndex) methods.push(...Object.keys(rowMethods));
  if (versionIndex) methods.push(...Object.keys(filingMethods));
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
      const embeddingMs = performance.now() - start;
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
      const hybridMs = denseMs + keywordMs + fusionMs;
      const milliseconds = {dense: denseMs, keyword: keywordMs, fusion: fusionMs, hybrid: hybridMs};
      let selection;
      let versionMetrics;
      let scope;
      let dividendSelection;
      if (compareScope) {
        start = performance.now();
        const resolved = disclosureQueryScope(query.text);
        const eligible = chunks.filter(chunk => chunk.publishedOn <= query.asOf && matchesDisclosureScope(chunk, resolved));
        const ids = new Set(eligible.map(chunk => chunk.id));
        rankings.scopedHybrid = await scopedRank(db, index, embedding, query, [...ids]);
        milliseconds.scopedHybrid = embeddingMs + performance.now() - start;
        start = performance.now();
        if (compareDividend) {
          const partitions = annualDividendPartitions(eligible, query.text, resolved);
          const partitioned = [];
          for (const group of partitions) partitioned.push(await scopedRank(db, index, embedding, query, group));
          const candidates = partitions.length ? interleaveDividendCandidates(partitioned) : rankings.scopedHybrid;
          const {ranking, ...diagnostics} = rankAnnualDividendEvidence(candidates, query.text, resolved, eligible);
          rankings.scopedDividend = ranking.slice(0, topK);
          milliseconds.scopedDividend = milliseconds.scopedHybrid + performance.now() - start;
          dividendSelection = {...diagnostics, partitions: partitions.length, candidateCount: candidates.length};
          scope = {...resolved, eligibleChunks: ids.size};
        } else {
          const {ranking, promoted} = rankTreasuryTotals(rankings.scopedHybrid, query.text, resolved, byId);
          rankings.scopedStock = ranking;
          milliseconds.scopedStock = milliseconds.scopedHybrid + performance.now() - start;
          scope = {...resolved, eligibleChunks: ids.size, promoted};
        }
      }
      if (compareCandidates) {
        for (const [method, limit] of [['hybridCap2', 2], ['hybridCap3', 3]]) {
          start = performance.now();
          rankings[method] = capFilingVersions(hybrid, versions, limit);
          milliseconds[method] = hybridMs + performance.now() - start;
        }
        start = performance.now();
        const linked = applyFilingLink(hybrid, query, verifiedLinks, byId, versions);
        rankings.hybridLinked = linked.ranking;
        milliseconds.hybridLinked = hybridMs + performance.now() - start;
        selection = {promotion: linked.promotion ?? null};
        if (rowIndex) {
          for (const [method, baseline] of Object.entries(rowMethods)) {
            start = performance.now();
            const {ranking, ...diagnostics} = rerankDisclosureRows(rankings[baseline], query, verifiedLinks, rowIndex);
            rankings[method] = ranking;
            milliseconds[method] = milliseconds[baseline] + performance.now() - start;
            selection[method === 'hybridRows' ? 'rows' : method] = diagnostics;
          }
        }
        if (versionIndex) {
          selection.versionRows = {};
          for (const [method, baseline] of Object.entries(filingMethods)) {
            start = performance.now();
            const allowExpansion = Object.hasOwn(adaptiveMethods, method);
            const {ranking, ...diagnostics} = rerankDisclosureVersions(rankings[baseline], query, versionIndex, {allowExpansion});
            const fallback = diagnostics.status === 'outside_scope';
            const priorMethod = `${baseline}Rows`;
            rankings[method] = fallback ? rankings[priorMethod] : ranking;
            milliseconds[method] = milliseconds[fallback ? priorMethod : baseline] + performance.now() - start;
            selection.versionRows[method] = diagnostics;
          }
        }
        const groups = query.groups.map(group => [...new Set(group.map(id => versions.get(id)))]);
        versionMetrics = Object.fromEntries(methods.map(method => {
          const uniqueVersions = [...new Set(rankings[method].map(({id}) => versions.get(id)))].map(id => ({id}));
          return [method, Object.fromEntries(widths.map(width => [width, evaluate(groups, uniqueVersions, width)]))];
        }));
      }
      const metrics = Object.fromEntries(comparedMethods.map(method => [method,
        Object.fromEntries(widths.map(width => [width, evaluate(query.groups, rankings[method], width)]))]));
      const groupRanks = Object.fromEntries(comparedMethods.map(method => [method,
        query.groups.map(group => {
          const match = rankings[method].findIndex(entry => group.includes(entry.id));
          return match < 0 ? null : match + 1;
        })]));
      const trace = Object.fromEntries(comparedMethods.map(method => [method,
        rankings[method].map((entry, index) => {
          const {source, url, sha256, publishedOn, locations} = byId.get(entry.id);
          if (publishedOn > query.asOf || query.forbiddenSources.includes(source)) throw new Error('cutoff_violation');
          return {...entry, rank: index + 1, source, url, sha256, publishedOn, locations,
            ...(query.outOfScopeSources?.includes(source) && {outOfScope: true}),
            ...(compareCandidates && {version: versions.get(entry.id)})};
        })]));
      const deliveryMethods = compareDividend ? ['scopedDividend'] : adaptive ? Object.keys(filingMethods) : [];
      const delivery = deliveryMethods.length && Object.fromEntries(deliveryMethods.map(method => {
        const limit = (dividendSelection ?? selection.versionRows[method]).contextLimit ?? contextSize;
        const selected = rankings[method].slice(0, limit);
        return [method, {limit, chunkIds: selected.map(({id}) => id),
          characters: selected.reduce((total, {id}) => total + byId.get(id).text.length, 0),
          metrics: evaluate(query.groups, selected, limit)}];
      }));
      results.push({id: query.id, cohort: query.cohort, question: query.text, asOf: query.asOf, evidenceGroups: query.groups, metrics, groupRanks,
        ...(scope && {scope}),
        milliseconds, trace, ...(compareCandidates && {selection, versionMetrics}), ...(rowIndex && {rowEvidence: rowEvidence(groupRanks)}),
        ...(dividendSelection && {dividendSelection}), ...(delivery && {delivery})});
    }
    const aggregate = summarize(results, comparedMethods, compareCandidates);
    const scored = results.filter(row => row.evidenceGroups.length);
    const cohorts = Object.fromEntries([...new Set(scored.map(row => row.cohort))]
      .map(cohort => [cohort, summarize(scored.filter(row => row.cohort === cohort), comparedMethods, compareCandidates)]));
    const report = {snapshot, model, revision, dimensions: 384, topK, setupMs, chunkCount: chunks.length,
      sourceCount: new Set(chunks.map(chunk => chunk.source)).size, aggregate, cohorts, results,
      ...(compareCandidates && {versionCount: new Set(versions.values()).size, verifiedLinks})};
    await writeFile(output, JSON.stringify(report, null, 2) + '\n', 'utf8');
    console.log(JSON.stringify({chunkCount: report.chunkCount, sourceCount: report.sourceCount, setupMs, aggregate}, null, 2));
  } finally {
    try { await db.close(); } finally { if (embedder) await embedder.dispose(); }
  }
}

await main();
