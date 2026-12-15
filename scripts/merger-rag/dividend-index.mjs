import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {candidateLimit} from './disclosure-hybrid.mjs';
import {localCorpusPath, localPublicIndex} from './local-public-index.mjs';
import {disclosureQueryScope, matchesDisclosureScope} from './disclosure-query-scope.mjs';
import {annualDividendPartitions, interleaveDividendCandidates, rankAnnualDividendEvidence} from './dividend-retrieval.mjs';
import {dividendKindCutoff} from '../../src/dividend-kind-cutoff.mjs';
import {disclosureCompanyNames,hasOutsideCorpusIssuer} from '../../src/disclosure-query-base.mjs';
import kindMirrors from '../../src/dividend-kind-rows.json' with {type:'json'};

const indexTag = 'public-annual-dividend';
const issuerIds = {'종근당':'185750', '종근당홀딩스':'001630', '경보제약':'214390'};
const roles = new Set(['record','decision','result','vote','notice']);
const fields = new Set(['recordDate','decisionDate','recordNotice','perShare','totalWon','plannedMeeting','pendingApproval',
  'voteDate','voteMonthDay','votePurpose','meetingDate','approval','priorNotice','noticeConfirmationDate','noticeRights','noticeDeadline']);
const chunkKeys = new Set(['id','source','url','sha256','title','company','stockCode','corporationCode','receipt',
  'publishedOn','kindPublishedAt','periodEnd','fiscalCycle','filingRole','annualValues','text','locations','verifiedRows']);
const kindByReceipt = new Map(kindMirrors.filings.map(mirror => [mirror.kindReceipt,mirror]));
const object = value => Boolean(value && typeof value === 'object' && !Array.isArray(value));
const text = (value, max) => typeof value === 'string' && value.length > 0 && value.length <= max;
const date = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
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

function exactOriginal(chunk) {
  if (chunk.kindPublishedAt === undefined) return exactViewer(chunk.url,chunk.receipt);
  const mirror = kindByReceipt.get(chunk.receipt);
  return Boolean(mirror && mirror.kindUrl === chunk.url && mirror.kindSha256 === chunk.sha256 &&
    mirror.stockCode === chunk.stockCode && mirror.publishedOn === chunk.publishedOn && mirror.kindPublishedAt === chunk.kindPublishedAt);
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
        !/^[\d]{14}$/.test(chunk.receipt) || chunk.source !== chunk.receipt || !exactOriginal(chunk) ||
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
          !object(row) || !text(row.anchor, 140) || !chunk.locations.some(location => location.xpath === row.xpath) ||
          chunk.kindPublishedAt !== undefined && kindByReceipt.get(chunk.receipt)?.fields[field] !== row.xpath)) {
      throw new Error('invalid_public_dividend_chunk');
    }
    const source = [chunk.company, chunk.stockCode, chunk.corporationCode, chunk.sha256, chunk.periodEnd,
      chunk.fiscalCycle, chunk.filingRole, chunk.url, chunk.kindPublishedAt].join('\0');
    if (lineage.has(chunk.receipt) && lineage.get(chunk.receipt) !== source) throw new Error('conflicting_public_dividend_receipt');
    lineage.set(chunk.receipt, source);
    seen.add(chunk.id);
  }
  return corpus;
}

const dividendCorpusErrors = ['invalid_public_dividend_corpus', 'invalid_public_dividend_chunk', 'conflicting_public_dividend_receipt'];
const store = localPublicIndex('dividend', validateDividendCorpus, dividendCorpusErrors);
export const validateDividendIndex = store.validate;
export const writeDividendIndex = store.write;
export const inspectDividendIndex = store.inspect;

export async function loadDividendSearch(filename = store.path) {
  const {corpus, fingerprint, close, forQuery} = await store.open(filename);
  const byId = new Map(corpus.chunks.map(chunk => [chunk.id, chunk]));
  return {checkedThrough: corpus.checkedThrough, fingerprint, close, async search(payload) {
    if (!object(payload) || Object.keys(payload).some(key => !['question','asOf','issuer'].includes(key)) ||
        typeof payload.question !== 'string' || !text(payload.question.trim(), 450) ||
        (payload.asOf !== undefined && !date(payload.asOf)) ||
        (payload.issuer !== undefined && !Object.hasOwn(issuerIds,payload.issuer))) {
      throw new Error('invalid_dividend_query');
    }
    const question = payload.question.trim();
    const {cutoff,minute,company:timedCompany} = dividendKindCutoff(question.normalize('NFKC'));
    if (cutoff.state === 'ambiguous' || cutoff.state === 'invalid' ||
        (cutoff.state === 'dated' && payload.asOf && cutoff.date !== payload.asOf)) throw new Error('invalid_dividend_query');
    const asOf = cutoff.state === 'dated' ? cutoff.date : payload.asOf ?? corpus.checkedThrough;
    const scope = disclosureQueryScope(cutoff.text);
    if (!scope.issuers.length && /세\s*회사|3\s*개?\s*사|모니터링\s*회사/u.test(question)) {
      scope.issuers = Object.keys(issuerIds);
    }
    if (!scope.issuers.length && payload.issuer) scope.issuers = [payload.issuer];
    if (!scope.issuers.length && timedCompany) scope.issuers = [disclosureCompanyNames[timedCompany]];
    const summary = {fingerprint, checkedThrough: corpus.checkedThrough, asOf,...(minute && {asOfMinute:minute}), scope};
    if (!scope.issuers.length || hasOutsideCorpusIssuer(cutoff.text) || !minute && !/배당/u.test(question) || /정정|분기\s*배당|중간\s*배당/u.test(question)) {
      return {...summary, state: 'out_of_scope', contextLimit: 5, passages: []};
    }
    const withinMinute = chunk => minute ? chunk.kindPublishedAt && (chunk.publishedOn < asOf || chunk.kindPublishedAt <= minute) :
      scope.receipts.length > 0 || chunk.kindPublishedAt === undefined;
    const eligible = corpus.chunks.filter(chunk => chunk.publishedOn <= asOf && withinMinute(chunk) &&
      matchesDisclosureScope(chunk, scope, {strictPeriod: true}));
    if (!eligible.length) return {...summary, state: 'no_evidence', contextLimit: 5, passages: []};
    if (!scope.periodEnds.length && !scope.fiscalCycles?.length && !scope.receipts.length &&
        new Set(eligible.map(chunk => chunk.periodEnd)).size > 1) {
      return {...summary, state: 'ambiguous_period', contextLimit: 5, passages: []};
    }
    const rank = await forQuery(question, asOf);
    const partitions = annualDividendPartitions(eligible, question, scope);
    const groups = [];
    for (const ids of partitions) groups.push((await rank(ids)).hybrid);
    const candidates = groups.length ? interleaveDividendCandidates(groups)
      : (await rank(eligible.map(chunk => chunk.id))).hybrid;
    const {ranking, status, contextLimit = status === 'no_published_rows' ? 0 : 5, unavailable = []} =
      rankAnnualDividendEvidence(candidates, question, scope, eligible,Boolean(minute));
    const passages = ranking.slice(0, candidateLimit).map(({id, score}, i) => {
      const chunk = byId.get(id);
      const {company, filingRole, title, receipt, periodEnd, publishedOn, kindPublishedAt, url, sha256, text, locations, annualValues, verifiedRows} = chunk;
      return {id, rank: i + 1, score, company, filingRole, title, receipt, periodEnd, publishedOn, url, sha256, text,
        ...(kindPublishedAt && {authority:'KIND',publishedAt:kindPublishedAt}), locations, annualValues, verifiedRows, selected: i < contextLimit};
    });
    const state = !passages.length ? 'no_evidence' : contextLimit ? 'evidence' : 'no_verified_fact';
    return {...summary, state, contextLimit, eligibleCount: eligible.length,
      candidateCount: candidates.length, rankingStatus: status, unavailable, passages};
  }};
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 3) throw new Error('Usage: node scripts/merger-rag/dividend-index.mjs .local/<public-corpus>.json');
  console.log(JSON.stringify(await writeDividendIndex(await localCorpusPath(process.argv[2]))));
}
