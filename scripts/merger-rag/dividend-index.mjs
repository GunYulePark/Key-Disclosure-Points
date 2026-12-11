import {createHash, randomUUID} from 'node:crypto';
import {mkdir, open, readFile, realpath, rename, rm, stat, writeFile} from 'node:fs/promises';
import {dirname, isAbsolute, relative, resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {PGlite} from '@electric-sql/pglite';
import {vector} from '@electric-sql/pglite-pgvector';
import {encode, model, openEmbedder, revision} from './local-retrieval.mjs';
import {buildKeywordIndex, candidateLimit, scopedRank} from './disclosure-hybrid.mjs';
import {disclosureQueryScope, matchesDisclosureScope} from './disclosure-query-scope.mjs';
import {annualDividendPartitions, interleaveDividendCandidates, rankAnnualDividendEvidence} from './dividend-retrieval.mjs';

const local = fileURLToPath(new URL('../../.local/', import.meta.url));
const indexPath = resolve(local, 'dividend-search', 'index.json');
const modelCache = resolve(local, 'merger-rag', 'models');
const indexTag = 'public-annual-dividend';
const indexLimit = 16 * 1024 * 1024;
const dimensions = 384;
const issuerIds = {'종근당':'185750', '종근당홀딩스':'001630', '경보제약':'214390'};
const roles = new Set(['record','decision','result','vote','notice']);
const fields = new Set(['recordDate','decisionDate','recordNotice','perShare','totalWon','plannedMeeting','pendingApproval',
  'voteDate','voteMonthDay','votePurpose','meetingDate','approval','priorNotice']);
const chunkKeys = new Set(['id','source','url','sha256','title','company','stockCode','corporationCode','receipt',
  'publishedOn','periodEnd','fiscalCycle','filingRole','annualValues','text','locations','verifiedRows']);
const object = value => Boolean(value && typeof value === 'object' && !Array.isArray(value));
const text = (value, max) => typeof value === 'string' && value.length > 0 && value.length <= max;
const date = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const sha = value => typeof value === 'string' && /^[a-f\d]{64}$/.test(value);

function exactViewer(url, receipt) {
  try {
    const source = new URL(url);
    const ids = source.searchParams.getAll('rcpNo');
    const docs = source.searchParams.getAll('dcmNo');
    return source.origin === 'https://dart.fss.or.kr' && source.pathname === '/report/viewer.do' &&
        !source.username && !source.password && !source.hash && ids.length === 1 && ids[0] === receipt &&
      docs.length === 1 && /^\d+$/.test(docs[0]) && source.searchParams.get('eleId') === '0' &&
      source.searchParams.get('dtd') === 'HTML';
  } catch {
    return false;
  }
}

function pinnedRow(row) {
  return object(row) && row.kind === 'html-row' && /^[a-f\d]{24}$/.test(row.spanId) &&
    text(row.xpath, 300) && row.xpath.startsWith('/html/body/') && text(row.table, 300) &&
    row.xpath.startsWith(row.table + '/') && Array.isArray(row.cells) && row.cells.length > 0 &&
    row.cells.every(cell => text(cell, 340) && cell.startsWith(row.xpath + '/'));
}

export function validateDividendCorpus(corpus) {
  if (!object(corpus) || Object.keys(corpus).some(key => !['schemaVersion','kind','checkedThrough','chunks'].includes(key)) ||
      corpus.schemaVersion !== 1 || corpus.kind !== indexTag || !date(corpus.checkedThrough) ||
      !Array.isArray(corpus.chunks) || !corpus.chunks.length || corpus.chunks.length > 1500) {
    throw new Error('invalid_public_dividend_corpus');
  }
  const seen = new Set();
  const lineage = new Map();
  for (const chunk of corpus.chunks) {
    if (!object(chunk) || Object.keys(chunk).some(key => !chunkKeys.has(key)) ||
        !/^[a-f\d]{24}$/.test(chunk.id) || seen.has(chunk.id) ||
        !/^[\d]{14}$/.test(chunk.receipt) || chunk.source !== chunk.receipt || !exactViewer(chunk.url, chunk.receipt) ||
        !sha(chunk.sha256) || !Object.hasOwn(issuerIds, chunk.company) || issuerIds[chunk.company] !== chunk.stockCode ||
        !/^\d{8}$/.test(chunk.corporationCode) || !date(chunk.publishedOn) || !date(chunk.periodEnd) ||
        !/^\d{1,4}$/.test(chunk.fiscalCycle) ||
        chunk.publishedOn > corpus.checkedThrough || chunk.publishedOn.replaceAll('-', '') !== chunk.receipt.slice(0, 8) ||
        !text(chunk.title, 300) || !text(chunk.text, 2048) || !roles.has(chunk.filingRole) || !object(chunk.annualValues) ||
        Object.entries(chunk.annualValues).some(([key, value]) =>
          !fields.has(key) || (!(Number.isSafeInteger(value) && value >= 0) && !text(value, 220))) ||
        !Array.isArray(chunk.locations) || !chunk.locations.length || !chunk.locations.every(pinnedRow) ||
        chunk.locations.length !== chunk.text.split('\n').length || !object(chunk.verifiedRows) ||
        Object.entries(chunk.verifiedRows).some(([field, row]) => !Object.hasOwn(chunk.annualValues, field) ||
          !object(row) || !text(row.anchor, 140) || !chunk.locations.some(location => location.xpath === row.xpath))) {
      throw new Error('invalid_public_dividend_chunk');
    }
    const source = [chunk.company, chunk.stockCode, chunk.corporationCode, chunk.sha256, chunk.periodEnd,
      chunk.fiscalCycle, chunk.filingRole, chunk.url].join('\0');
    if (lineage.has(chunk.receipt) && lineage.get(chunk.receipt) !== source) throw new Error('conflicting_public_dividend_receipt');
    lineage.set(chunk.receipt, source);
    seen.add(chunk.id);
  }
  return corpus;
}

function validVector(value) {
  if (typeof value !== 'string') return false;
  try {
    const floats = JSON.parse(value);
    return Array.isArray(floats) && floats.length === dimensions && floats.every(Number.isFinite);
  } catch {
    return false;
  }
}

async function readBounded(path) {
  if ((await stat(path)).size > indexLimit) throw new Error('dividend_index_too_large');
  return JSON.parse(await readFile(path, 'utf8'));
}

export function validateDividendIndex(value) {
  if (!object(value) || value.model !== model || value.revision !== revision || value.dimensions !== dimensions ||
      !sha(value.fingerprint) || !sha(value.vectorDigest) || !Array.isArray(value.vectors)) throw new Error('invalid_dividend_index');
  const corpus = validateDividendCorpus(value.corpus);
  if (hash(corpus) !== value.fingerprint || value.vectors.length !== corpus.chunks.length ||
      hash(value.vectors) !== value.vectorDigest || !value.vectors.every(validVector)) throw new Error('invalid_dividend_index');
  return value;
}

export async function writeDividendIndex(corpusFilename, destination = indexPath) {
  await mkdir(dirname(destination), {recursive: true});
  const lockPath = destination + '.lock';
  const lock = await open(lockPath, 'wx');
  try {
    return await replaceIndex(corpusFilename, destination);
  } finally {
    await lock.close();
    await rm(lockPath, {force: true});
  }
}

async function replaceIndex(corpusFilename, destination) {
  const corpus = validateDividendCorpus(await readBounded(corpusFilename));
  const fingerprint = hash(corpus);
  let current;
  try {
    current = validateDividendIndex(await readBounded(destination));
  } catch (error) {
    if (error.code !== 'ENOENT' && !(error instanceof SyntaxError) &&
        !['invalid_dividend_index','invalid_public_dividend_chunk','invalid_public_dividend_corpus','conflicting_public_dividend_receipt'].includes(error.message)) throw error;
  }
  if (current?.fingerprint === fingerprint) return {fingerprint, chunkCount: corpus.chunks.length, reused: true};
  if (current && corpus.checkedThrough < current.corpus.checkedThrough) throw new Error('outdated_public_dividend_corpus');
  const cached = new Map(current?.corpus.chunks.map((chunk, i) => [chunk.title + '\n' + chunk.text, current.vectors[i]]) ?? []);
  const missing = [...new Set(corpus.chunks.map(chunk => chunk.title + '\n' + chunk.text))].filter(value => !cached.has(value));
  if (missing.length) {
    const embedder = await openEmbedder(modelCache, {offline: true});
    try {
      for (let i = 0; i < missing.length; i += 8) {
        const batch = missing.slice(i, i + 8);
        const result = await encode(embedder, batch, 'passage');
        batch.forEach((value, j) => cached.set(value, result[j]));
      }
    } finally {
      await embedder.dispose();
    }
  }
  const vectors = corpus.chunks.map(chunk => cached.get(chunk.title + '\n' + chunk.text));
  const result = validateDividendIndex({model, revision, dimensions, fingerprint, corpus, vectors, vectorDigest: hash(vectors)});
  const temporary = resolve(dirname(destination), '.index-' + randomUUID() + '.json');
  try {
    await writeFile(temporary, JSON.stringify(result) + '\n', {flag: 'wx'});
    await rename(temporary, destination);
  } finally {
    await rm(temporary, {force: true});
  }
  return {fingerprint, chunkCount: corpus.chunks.length, embedded: missing.length, reused: false};
}

export async function loadDividendSearch(filename = indexPath) {
  const index = validateDividendIndex(await readBounded(filename));
  const {corpus, vectors, fingerprint} = index;
  const db = new PGlite({extensions: {vector}});
  let embedder;
  try {
    await db.exec('create extension vector; create table passage (id text primary key, published_on date not null, embedding vector(384) not null);');
    await db.transaction(async tx => {
      for (const [i, chunk] of corpus.chunks.entries()) {
        await tx.query('insert into passage values ($1, $2::date, $3::vector)', [chunk.id, chunk.publishedOn, vectors[i]]);
      }
    });
    const keywords = buildKeywordIndex(corpus.chunks);
    const byId = new Map(corpus.chunks.map(chunk => [chunk.id, chunk]));
    embedder = await openEmbedder(modelCache, {offline: true});
    return {checkedThrough: corpus.checkedThrough, fingerprint, close: async () => {
      try { await db.close(); } finally { await embedder.dispose(); }
    }, async search(payload) {
      if (!object(payload) || Object.keys(payload).some(key => !['question','asOf'].includes(key)) ||
          typeof payload.question !== 'string' || !text(payload.question.trim(), 450) ||
          (payload.asOf !== undefined && !date(payload.asOf))) {
        throw new Error('invalid_dividend_query');
      }
      const question = payload.question.trim();
      const asOf = payload.asOf ?? corpus.checkedThrough;
      const scope = disclosureQueryScope(question);
      if (!scope.issuers.length && /세\s*회사|3\s*개?\s*사|모니터링\s*회사/u.test(question)) {
        scope.issuers = Object.keys(issuerIds);
      }
      const summary = {fingerprint, checkedThrough: corpus.checkedThrough, asOf, scope};
      if (!scope.issuers.length || !/배당/u.test(question) || /정정|분기\s*배당|중간\s*배당/u.test(question)) {
        return {...summary, state: 'out_of_scope', contextLimit: 5, passages: []};
      }
      const eligible = corpus.chunks.filter(chunk => chunk.publishedOn <= asOf && matchesDisclosureScope(chunk, scope));
      if (!eligible.length) return {...summary, state: 'no_evidence', contextLimit: 5, passages: []};
      if (!scope.periodEnds.length && !scope.fiscalCycles?.length && !scope.receipts.length &&
          new Set(eligible.map(chunk => chunk.periodEnd)).size > 1) {
        return {...summary, state: 'ambiguous_period', contextLimit: 5, passages: []};
      }
      const [embedding] = await encode(embedder, [question], 'query');
      const input = {text: question, asOf};
      const partitions = annualDividendPartitions(eligible, question, scope);
      const groups = [];
      for (const ids of partitions) groups.push(await scopedRank(db, keywords, embedding, input, ids));
      const candidates = groups.length ? interleaveDividendCandidates(groups)
        : await scopedRank(db, keywords, embedding, input, eligible.map(chunk => chunk.id));
      const {ranking, status, contextLimit = status === 'no_published_rows' ? 0 : 5, unavailable = []} =
        rankAnnualDividendEvidence(candidates, question, scope, eligible);
      const passages = ranking.slice(0, candidateLimit).map(({id, score}, i) => {
        const chunk = byId.get(id);
        const {company, filingRole, title, receipt, periodEnd, publishedOn, url, sha256, text, locations, annualValues, verifiedRows} = chunk;
        return {id, rank: i + 1, score, company, filingRole, title, receipt, periodEnd, publishedOn, url, sha256, text,
          locations, annualValues, verifiedRows, selected: i < contextLimit};
      });
      const state = !passages.length ? 'no_evidence' : contextLimit ? 'evidence' : 'no_verified_fact';
      return {...summary, state, contextLimit, eligibleCount: eligible.length,
        candidateCount: candidates.length, rankingStatus: status, unavailable, passages};
    }};
  } catch (error) {
    try { await db.close(); } finally { if (embedder) await embedder.dispose(); }
    throw error;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 3) throw new Error('Usage: node scripts/merger-rag/dividend-index.mjs .local/<public-corpus>.json');
  const input = await realpath(resolve(process.argv[2]));
  const cachedRoot = await realpath(local);
  const position = relative(cachedRoot, input);
  if (position === '..' || position.startsWith('..' + sep) || isAbsolute(position)) throw new Error('use_a_local_public_corpus');
  console.log(JSON.stringify(await writeDividendIndex(input)));
}
