import {deepStrictEqual} from 'node:assert';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import catalog from '../../src/public-disclosure-events.json' with {type:'json'};
import {disclosureCutoff} from '../../src/disclosure-cutoff-base.mjs';
import {disclosureCompanyNames, disclosureIssuerMentions, disclosureQueryScope, disclosureStockCodes,
  hasOutsideCorpusIssuer} from '../../src/disclosure-query-base.mjs';
import {annualComparisonBasis, bondSeries, eventFilingScope, publicEventLookup, publicEventRowForReceipt,
  requestedEventKindReceipt, usesPairedDartReceipt} from '../../src/public-event-query.mjs';
import {holdBondRegistryEvidence} from '../../src/hold-bond-registry.mjs';
import {candidateLimit} from './disclosure-hybrid.mjs';
import {eventEvidencePlan} from './event-evidence-fields.mjs';
import {localCorpusPath, localPublicIndex} from './local-public-index.mjs';

const invalidQuery = 'invalid_event_query';
const invalidCorpus = 'invalid_event_corpus';
const issuerCodes = Object.fromEntries(Object.entries(disclosureCompanyNames).map(([code,name]) => [name,code]));
const periodLabels = {'-03-31':'1분기','-06-30':'2분기 반기','-09-30':'3분기','-12-31':'결산'};
const date = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().startsWith(value + 'T');

function filingContext(filing, row) {
  const labels = [row.label];
  if (row.table) labels.push("단위 " + row.table.unit + " · " + row.table.summaryColumns.join(" · "));
  if (row.note) labels.push(`${row.note.year}년 ${row.note.period} · 단위 ${row.note.unit}`);
  if (filing.periodEnd) {
    const period = periodLabels[filing.periodEnd.slice(4)];
    labels.push(period ? filing.periodEnd.slice(0,4) + '년 ' + period : filing.periodEnd);
  }
  if (filing.role === 'audit') labels.push('감사보고서 제출 감사 후');
  else if (filing.role === 'business') labels.push('사업보고서 ' + (filing.edition === 'amended' ? '기재정정' : '최초 제출'));
  else if (filing.topic === 'annual_result_change') labels.push('결산 손익구조 변경 감사 전');
  if (row.key.startsWith('consolidated')) labels.push('연결 재무제표');
  if (row.key.startsWith('separate')) labels.push('별도 개별 재무제표');
  if (filing.subject !== filing.issuer) labels.push('자회사 ' + disclosureCompanyNames[filing.subject]);
  return labels.join('\n');
}

function indexCorpus() {
  return {schemaVersion:1, checkedThrough:catalog.checkedThrough, chunks:catalog.filings.flatMap(filing => filing.rows.map(row => {
    const source = new URL(row.source.url);
    source.hash = '';
    const dart = row.dartSource;
    const dartSource = dart && new URL(dart.url);
    if (dartSource) dartSource.hash = '';
    return {id:filing.receipt + ':' + row.key, receipt:filing.receipt, company:disclosureCompanyNames[filing.issuer],
      stockCode:disclosureStockCodes[filing.issuer], subject:disclosureCompanyNames[filing.subject], subjectStockCode:disclosureStockCodes[filing.subject],
      title:filing.title, report:row.label, field:row.key, filingRole:filing.role ?? filing.topic,
      periodEnd:filing.periodEnd ?? null, publishedOn:filing.publishedOn, url:source.href,
      text:row.source.excerpt, retrievalContext:filingContext(filing,row), sha256:row.source.sha256, locations:[{xpath:row.source.xpath}],
      ...(filing.primaryAuthority && {authority:filing.primaryAuthority,publishedAt:filing.publishedAt}),
      ...(dart && {dartReceipt:filing.dartReceipt,dartAlternative:{receipt:filing.dartReceipt,authority:'DART',url:dartSource.href,
        text:dart.excerpt,sha256:dart.sha256,locations:[{xpath:dart.xpath}],
        verifiedRows:[{field:row.key,label:row.label,xpath:dart.xpath,url:dart.url}]}}),
      ...(row.table && {table:row.table}),
      verifiedRows:[{field:row.key,label:row.label,xpath:row.source.xpath,url:row.source.url,
        ...(row.source.navigationXPath && {navigationXPath:row.source.navigationXPath})}]};
  }))};
}

function passageForReceipt(chunk, receipts, kindProof) {
  const {dartAlternative, dartReceipt, ...passage} = chunk;
  if (kindProof) {
    const {receipt, publishedAt, source} = kindProof;
    const location = new URL(source.url);
    location.hash = '';
    return {...passage, requestedSource:{receipt,authority:'KIND',publishedOn:chunk.publishedOn,publishedAt,
      url:location.href,text:source.excerpt,locations:[{xpath:source.xpath}],
      verifiedRows:[{field:chunk.field,label:chunk.report,xpath:source.xpath,url:source.url}]}};
  }
  if (!dartAlternative || !usesPairedDartReceipt({receipt:chunk.receipt,dartReceipt},receipts)) return passage;
  const {publishedAt, ...common} = passage;
  return {...common,...dartAlternative};
}

const referenceCorpus = indexCorpus();
const store = localPublicIndex('event', value => {
  try { deepStrictEqual(value,referenceCorpus); } catch { throw new Error(invalidCorpus); }
  return value;
}, [invalidCorpus]);
export const eventIndexFile = store.path;

function queryScope(payload, checkedThrough) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload) ||
      Object.keys(payload).some(key => !['question','asOf','issuer'].includes(key)) || typeof payload.question !== 'string' ||
      !payload.question.trim() || payload.question.length > 450 || payload.asOf !== undefined && !date(payload.asOf) ||
      payload.issuer !== undefined && !Object.hasOwn(issuerCodes,payload.issuer)) throw new Error(invalidQuery);
  const cutoff = disclosureCutoff(payload.question.normalize('NFKC').trim());
  if (cutoff.state === 'invalid' || cutoff.state === 'ambiguous' ||
      cutoff.state === 'dated' && payload.asOf && cutoff.date !== payload.asOf) throw new Error(invalidQuery);
  const asOf = cutoff.state === 'dated' ? cutoff.date : payload.asOf ?? checkedThrough;
  const scope = disclosureQueryScope(cutoff.text);
  if (!scope.issuers.length && payload.issuer) scope.issuers = [payload.issuer];
  const companies = scope.issuers.map(issuer => issuerCodes[issuer]);
  const outside = hasOutsideCorpusIssuer(cutoff.text) || !companies.length && !scope.receipts.length;
  const lookup = outside ? undefined : publicEventLookup(cutoff.text,scope.receipts);
  return {asOf, scope, companies, lookup, text:cutoff.text};
}

export async function loadEventSearch(filename = eventIndexFile) {
  const {corpus,fingerprint,close,forQuery} = await store.open(filename);
  const byId = new Map(corpus.chunks.map(row => [row.id,row]));
  return {close, fingerprint, async search(payload, {diagnostics = false} = {}) {
    const {asOf, scope, companies, lookup, text} = queryScope(payload,corpus.checkedThrough);
    const summary = {asOf, checkedThrough:corpus.checkedThrough, fingerprint, scope, contextLimit:0, passages:[]};
    if (!lookup) return {...summary,state:'out_of_scope'};
    const {state,filings,basisMismatches = [],supplementary = []} = eventFilingScope(lookup,companies,scope.receipts,asOf);
    if (state === 'no_evidence') return {...summary,state};
    if (state === 'no_verified_fact') return {...summary,state,unavailable:['statement_basis']};
    if (state === 'ambiguous_period' || state === 'choose_revision') return {...summary,state,
      choices:filings.map(filing => ({receipt:filing.receipt,publishedOn:filing.publishedOn,company:disclosureCompanyNames[filing.issuer]}))};
    const kindProofs = new Map();
    const originalMissing = new Set();
    function evidenceId(filing,row) {
      const id = filing.receipt + ':' + row.key;
      const source = publicEventRowForReceipt(filing,row,scope.receipts);
      if (!source) {
        originalMissing.add(id);
        return [];
      }
      const requested = requestedEventKindReceipt(filing,scope.receipts);
      if (requested) kindProofs.set(id,{receipt:requested.kindReceipt,publishedAt:requested.kindPublishedAt,source});
      return [id];
    }
    const additional = supplementary.flatMap(({filing,row}) => evidenceId(filing,row));
    const eligible = [...filings.flatMap(filing => {
      const basis = lookup.annualMode ? annualComparisonBasis(lookup,filing.issuer,filings.filter(row => row.periodEnd === filing.periodEnd)) : undefined;
      const disallowed = basis === '연결' ? 'separate' : basis === '별도' ? 'consolidated' : '';
      return filing.rows.filter(row => !disallowed || !row.key.startsWith(disallowed)).flatMap(row => evidenceId(filing,row));
    }),...additional];
    const cleaned = disclosureIssuerMentions(text).remaining.replace(/(?<!\d)\d{14}(?!\d)/gu,' ').replace(/\s+/gu,' ').trim();
    const rank = await forQuery(cleaned || lookup.text,asOf);
    const methods = await rank(eligible);
    const plan = eventEvidencePlan(filings,lookup);
    const available = new Set(eligible);
    const evidenceIds = [...plan.ids.filter(id => available.has(id)),...additional];
    const requiredCount = Math.min(plan.count + additional.length,evidenceIds.length);
    const wanted = new Set(evidenceIds);
    const found = methods.hybrid.filter(candidate => wanted.has(candidate.id));
    const planned = found.length < Math.min(requiredCount,candidateLimit) && wanted.size
      ? (await rank(evidenceIds)).hybrid : found;
    const chosen = planned.slice(0,Math.min(requiredCount,candidateLimit));
    const selected = new Set(chosen.map(candidate => candidate.id));
    const ordered = [...chosen,...methods.hybrid.filter(candidate => !selected.has(candidate.id))].slice(0,candidateLimit);
    const passages = ordered.map(({id,score},index) => ({...passageForReceipt(byId.get(id),scope.receipts,kindProofs.get(id)),score,rank:index+1,selected:selected.has(id)}));
    const registry = holdBondRegistryEvidence(lookup,filings,scope.receipts,asOf,bondSeries(lookup.text))
      .map(({isin, series, listedOn, listing}) => ({isin,series,listedOn,...listing}));
    const unavailable = [...plan.unavailable.filter(field => !registry.length || field !== 'exchange_listing'),
      ...(requiredCount > candidateLimit ? ['too_many_fields'] : []),
      ...(plan.ids.some(id => originalMissing.has(id)) ? ['requested_original_missing'] : []),
      ...(basisMismatches.length ? ['statement_basis'] : [])];
    return {...summary,state:selected.size ? 'evidence' : 'no_verified_fact',eligibleCount:eligible.length,
      contextLimit:selected.size,passages,unavailable,...(registry.length && {registry}),...(diagnostics && {methods})};
  }};
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 3) throw new Error('Usage: node scripts/merger-rag/event-index.mjs .local/<verified-event-snapshot>.json');
  const verified = await localCorpusPath(process.argv[2]);
  deepStrictEqual(JSON.parse((await readFile(verified,'utf8')).replace(/^\uFEFF/u,'')),catalog);
  const destination = resolve(dirname(eventIndexFile),'corpus.json');
  await mkdir(dirname(destination),{recursive:true});
  await writeFile(destination,JSON.stringify(referenceCorpus) + '\n');
  console.log(JSON.stringify(await store.write(destination)));
}
