import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {candidateLimit} from './disclosure-hybrid.mjs';
import {disclosureQueryScope} from './disclosure-query-scope.mjs';
import {allocateEvidence} from './disclosure-version-rows.mjs';
import {localCorpusPath, localPublicIndex} from './local-public-index.mjs';
import {disclosureCutoff} from '../../src/disclosure-cutoff-base.mjs';
import {hasOutsideCorpusIssuer} from '../../src/disclosure-query-base.mjs';
import {asksForDeemedRatio, asksForStockRatio, treasuryRatioEdition} from '../../src/treasury-ratio-query-base.mjs';

const issuers = {'종근당':['185750','00992871'], '종근당홀딩스':['001630','00149354'], '경보제약':['214390','00101664']};
const corpusErrors = ['invalid_public_treasury_corpus','invalid_public_treasury_chunk','conflicting_public_treasury_receipt'];
const permittedFields = new Set(['stock_total','stock_ratio','stock_issued','stock_circulating','stock_direct','stock_other',
  'stock_absent','stock_omitted','stock_deemed_ratio','stock_detailed_total','eb_claim_period','eb_holding_end','eb_plan_end']);
const categories = new Set(['share_totals','share_holdings','share_note']);
const keys = new Set(['company','receipt','publishedOn','periodEnd','stockCode','corporationCode','url','sha256','report',
  'version','id','title','category','text','locations','verifiedRows']);
const object = value => Boolean(value && typeof value === 'object' && !Array.isArray(value));
const text = (value, max) => typeof value === 'string' && value.length > 0 && value.length <= max;
const date = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;

function officialBody(url, receipt) {
  try {
    const parsed = new URL(url);
    const ids = parsed.searchParams.getAll('rcpNo');
    const parameters = ['rcpNo','dcmNo','eleId','offset','length','dtd'];
    return parsed.origin === 'https://dart.fss.or.kr' && !parsed.username && !parsed.password && !parsed.hash &&
      parsed.pathname === '/report/viewer.do' && [...parsed.searchParams].length === parameters.length &&
      parameters.every(key => parsed.searchParams.getAll(key).length === 1) &&
      ids.length === 1 && ids[0] === receipt && /^\d+$/.test(parsed.searchParams.get('dcmNo') ?? '') &&
      /^\d+$/.test(parsed.searchParams.get('eleId') ?? '') && parsed.searchParams.get('dtd') === 'dart4.xsd';
  } catch {
    return false;
  }
}

function location(value) {
  return object(value) && text(value.xpath, 275) && value.xpath.startsWith('/html/body/') &&
    /^[a-f\d]{24}$/.test(value.spanId) && Number.isSafeInteger(value.start) && value.start >= 0 &&
    Number.isSafeInteger(value.end) && value.end > value.start &&
    (value.kind === 'html' || value.kind === 'html-row' && text(value.table, 270) &&
      value.xpath.startsWith(value.table + '/') && Array.isArray(value.cells) && value.cells.length &&
      value.cells.every(cell => text(cell, 310) && cell.startsWith(value.xpath + '/')));
}

export function validateTreasuryCorpus(corpus) {
  if (!object(corpus) || Object.keys(corpus).some(key => !['schemaVersion','kind','checkedThrough','chunks'].includes(key)) ||
      corpus.schemaVersion !== 1 || corpus.kind !== 'public-treasury' || !date(corpus.checkedThrough) ||
      !Array.isArray(corpus.chunks) || !corpus.chunks.length || corpus.chunks.length > 1200) throw new Error(corpusErrors[0]);
  const seen = new Set();
  const sources = new Map();
  for (const chunk of corpus.chunks) {
    const issuer = object(chunk) && Object.hasOwn(issuers, chunk.company) && issuers[chunk.company];
    if (!issuer || Object.keys(chunk).some(key => !keys.has(key)) || !/^[a-f\d]{24}$/.test(chunk.id) ||
        seen.has(chunk.id) || !/^\d{14}$/.test(chunk.receipt) || !officialBody(chunk.url, chunk.receipt) ||
        !/^[a-f\d]{64}$/.test(chunk.sha256) || issuer[0] !== chunk.stockCode || issuer[1] !== chunk.corporationCode ||
        !date(chunk.publishedOn) || !date(chunk.periodEnd) || chunk.publishedOn <= chunk.periodEnd ||
        chunk.publishedOn > corpus.checkedThrough || chunk.publishedOn.replaceAll('-', '') !== chunk.receipt.slice(0, 8) ||
        chunk.report !== ({'06-30':'반기보고서','09-30':'분기보고서'})[chunk.periodEnd.slice(5)] ||
        !['initial','correction'].includes(chunk.version) || !categories.has(chunk.category) ||
        !text(chunk.title, 150) || !text(chunk.text, 1350) || !Array.isArray(chunk.locations) ||
        chunk.locations.length !== chunk.text.split('\n').length || !chunk.locations.every(location) ||
        !Array.isArray(chunk.verifiedRows) || chunk.verifiedRows.some(row => !object(row) ||
          !permittedFields.has(row.field) || !text(row.url, 1200) || !row.url.startsWith(chunk.url + '#:~:text=') ||
          !chunk.locations.some(location => location.xpath === row.xpath))) throw new Error(corpusErrors[1]);
    const source = [chunk.company, chunk.periodEnd, chunk.url, chunk.sha256, chunk.version].join('\0');
    if (sources.has(chunk.receipt) && source !== sources.get(chunk.receipt)) throw new Error(corpusErrors[2]);
    sources.set(chunk.receipt, source);
    seen.add(chunk.id);
  }
  return corpus;
}

const store = localPublicIndex('treasury', validateTreasuryCorpus, corpusErrors);
export const writeTreasuryIndex = store.write;
export const treasuryIndexFile = store.path;
export const inspectTreasuryIndex = store.inspect;

function fieldsFor(question) {
  const wants = [];
  if (/상세\s*(?:자기\s*주식\s*)?보유\s*현황.{0,9}(?:총계|합계)/u.test(question)) wants.push('stock_detailed_total');
  if (/교환\s*청구\s*기간/u.test(question)) wants.push('eb_claim_period');
  const actualTrade = /실제.{0,12}(?:취득|처분|소각|교환|매입)|(?:취득|처분|소각|교환|매입).{0,7}(?:실제|완료)/u.test(question);
  if (/보유\s*수량|주식\s*수량|자사주\s*수|자기\s*주식\s*수|몇\s*주|(?<!\d)0\s*주|총\s*(?:수량|주식)|보통주.*(?:자기주식|자사주)/u.test(question) &&
      !/직접\s*보유|기타\s*취득/u.test(question) && (!actualTrade || /보유\s*수량/u.test(question))) wants.push('stock_total');
  if (asksForStockRatio(question)) wants.push('stock_ratio');
  if (asksForDeemedRatio(question)) wants.push('stock_deemed_ratio');
  if (/발행\s*주식(?:의)?\s*총수/u.test(question) && !wants.includes('stock_ratio')) wants.push('stock_issued');
  if (/유통\s*주식/u.test(question)) wants.push('stock_circulating');
  if (/직접\s*보유/u.test(question)) wants.push('stock_direct');
  if (/기타\s*취득/u.test(question)) wants.push('stock_other');
  if (/미보유|자기\s*주식.{0,14}없|해당사항\s*없|(?<!\d)0\s*주/u.test(question)) wants.push('stock_absent');
  if (/기재.{0,6}생략|생략.{0,8}(?:사유|근거)|상세표.{0,8}(?:미기재|생략)/u.test(question)) wants.push('stock_omitted');
  if (/교환\s*(?:사채|권)|권리\s*행사/u.test(question) && /종료일|가능\s*기간/u.test(question)) {
    if (!/단기\s*계획.{0,10}만/u.test(question)) wants.push('eb_holding_end');
    if (!/보유\s*현황.{0,10}만/u.test(question)) wants.push('eb_plan_end');
  }
  return wants;
}

function permittedChunk(chunk, scope, asOf) {
  return scope.issuers.includes(chunk.company) && chunk.publishedOn <= asOf &&
    (!scope.receipts.length || scope.receipts.includes(chunk.receipt)) &&
    (!scope.periodEnds.length || (scope.issuerPeriods ? scope.issuerPeriods[chunk.company] === chunk.periodEnd :
      scope.periodEnds.includes(chunk.periodEnd)));
}

function requestedFilingChunks(eligible, question, scope) {
  if (scope.receipts.length) return eligible;
  const first = /최초(?:본|제출|공개|보고서)|최초\s*공개일/u.test(question);
  const corrected = /정정(?:본|판본)|기재\s*정정/u.test(question);
  if (first && corrected) return eligible.filter(chunk => chunk.version === 'initial' ||
    !eligible.some(other => other.company === chunk.company && other.periodEnd === chunk.periodEnd &&
      other.version === 'correction' && other.receipt > chunk.receipt));
  if (first) return eligible.filter(chunk => chunk.version === 'initial');
  if (corrected) eligible = eligible.filter(chunk => chunk.version === 'correction');
  const latest = new Map();
  for (const chunk of eligible) {
    const key = chunk.company + ':' + chunk.periodEnd;
    if (chunk.receipt > (latest.get(key) ?? '')) latest.set(key, chunk.receipt);
  }
  return eligible.filter(chunk => latest.get(chunk.company + ':' + chunk.periodEnd) === chunk.receipt);
}

function evidencePlan(eligible, ranking, fields, byId) {
  const assessed = [...new Set(eligible.map(chunk => chunk.receipt))].flatMap(receipt =>
    fields.map(field => receipt + ':' + field));
  if (!assessed.length || assessed.length > 12) return {ranking, selected:new Set(), unavailable:assessed};
  const present = new Set();
  const hits = new Map(ranking.map(({id}) => {
    const chunk = byId.get(id);
    const matched = chunk.verifiedRows.filter(row => fields.includes(row.field))
      .map(({field}) => ({slot:chunk.receipt + ':' + field}));
    for (const item of matched) present.add(item.slot);
    return [id, matched];
  }));
  const required = assessed.filter(slot => present.has(slot));
  const missing = assessed.filter(slot => !present.has(slot));
  const allocation = required.length ? allocateEvidence(ranking, required, hits, true) : null;
  const selected = new Set(allocation?.ids);
  return {ranking: [...ranking.filter(row => selected.has(row.id)), ...ranking.filter(row => !selected.has(row.id))],
    selected, unavailable:allocation ? missing : assessed};
}

export async function loadTreasurySearch(filename = treasuryIndexFile) {
  const {corpus, fingerprint, close, forQuery} = await store.open(filename);
  const byId = new Map(corpus.chunks.map(chunk => [chunk.id, chunk]));
  return {close, async search(payload, {diagnostics = false} = {}) {
    if (!object(payload) || Object.keys(payload).some(key => !['question','asOf','issuer'].includes(key)) ||
        typeof payload.question !== 'string' || !text(payload.question.trim(), 450) ||
        (payload.asOf !== undefined && !date(payload.asOf)) ||
        (payload.issuer !== undefined && !Object.hasOwn(issuers,payload.issuer))) throw new Error('invalid_treasury_query');
    const cutoff = disclosureCutoff(payload.question.normalize('NFKC').trim());
    if (cutoff.state === 'ambiguous' || cutoff.state === 'invalid' ||
        (cutoff.state === 'dated' && payload.asOf && cutoff.date !== payload.asOf)) throw new Error('invalid_treasury_query');
    const question = cutoff.text;
    const scope = disclosureQueryScope(question);
    const asOf = cutoff.state === 'dated' ? cutoff.date : payload.asOf ?? corpus.checkedThrough;
    if (!scope.issuers.length && /세\s*회사|3\s*개?\s*사|모니터링\s*회사/u.test(question)) scope.issuers = Object.keys(issuers);
    if (!scope.issuers.length && payload.issuer) scope.issuers = [payload.issuer];
    const summary = {fingerprint, checkedThrough:corpus.checkedThrough, asOf, scope};
    if (!scope.issuers.length || hasOutsideCorpusIssuer(question) ||
        !/자기\s*주식|자사주|교환\s*사채|교환권/u.test(question)) {
      return {...summary, state:'out_of_scope', passages:[], contextLimit:0};
    }
    const visible = corpus.chunks.filter(chunk => permittedChunk(chunk, scope, asOf));
    const edition = treasuryRatioEdition(question);
    if (asksForDeemedRatio(question) && edition.correction && !edition.latest && !scope.receipts.length) {
      const corrections = new Map(visible.filter(chunk => chunk.version === 'correction').map(chunk => [chunk.receipt,
        {receipt:chunk.receipt, company:chunk.company, publishedOn:chunk.publishedOn}]));
      if (corrections.size > 1) return {...summary, state:'choose_revision', passages:[], contextLimit:0,
        choices:[...corrections.values()].sort((left, right) => left.receipt.localeCompare(right.receipt))};
    }
    const eligible = requestedFilingChunks(visible, question, scope);
    if (!eligible.length) return {...summary, state:'no_evidence', passages:[], contextLimit:0};
    if (!scope.issuerPeriods && !scope.receipts.length && new Set(eligible.map(chunk => chunk.periodEnd)).size > 1) {
      return {...summary, state:'ambiguous_period', passages:[], contextLimit:0};
    }
    const rank = await forQuery(question, asOf);
    const methods = await rank(eligible.map(chunk => chunk.id));
    const {ranking, selected, unavailable} = evidencePlan(eligible, methods.hybrid, fieldsFor(question), byId);
    const passages = ranking.slice(0,candidateLimit).map(({id, score}, i) => ({...byId.get(id),
      rank:i + 1, selected:selected.has(id), score}));
    return {...summary, contextLimit:selected.size, state:selected.size ? 'evidence' : 'no_verified_fact',
      eligibleCount:eligible.length, unavailable, passages, ...(diagnostics && {methods})};
  }};
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 3) throw new Error('Usage: node scripts/merger-rag/treasury-index.mjs .local/<public-corpus>.json');
  console.log(JSON.stringify(await writeTreasuryIndex(await localCorpusPath(process.argv[2]))));
}
