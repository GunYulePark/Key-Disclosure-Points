import {deepStrictEqual} from 'node:assert';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import catalog from '../../src/public-disclosure-events.json' with {type:'json'};
import {disclosureCutoff} from '../../src/disclosure-cutoff-base.mjs';
import {disclosureCompanyNames, disclosureIssuerMentions, disclosureQueryScope, hasOutsideCorpusIssuer} from '../../src/disclosure-query-base.mjs';
import {annualComparisonBasis, eventFilingScope, publicEventLookup} from '../../src/public-event-query.mjs';
import {candidateLimit} from './disclosure-hybrid.mjs';
import {eventEvidencePlan} from './event-evidence-fields.mjs';
import {localCorpusPath, localPublicIndex} from './local-public-index.mjs';

const invalidQuery = 'invalid_event_query';
const invalidCorpus = 'invalid_event_corpus';
const issuerCodes = Object.fromEntries(Object.entries(disclosureCompanyNames).map(([code,name]) => [name,code]));
const date = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().startsWith(value + 'T');

function indexCorpus() {
  return {schemaVersion:1, checkedThrough:catalog.checkedThrough, chunks:catalog.filings.flatMap(filing => filing.rows.map(row => {
    const source = new URL(row.source.url);
    source.hash = '';
    return {id:filing.receipt + ':' + row.key, receipt:filing.receipt, company:disclosureCompanyNames[filing.issuer],
      title:filing.title, report:row.label, field:row.key, filingRole:filing.role ?? filing.topic,
      periodEnd:filing.periodEnd ?? null, publishedOn:filing.publishedOn, url:source.href,
      text:row.source.excerpt, sha256:row.source.sha256, locations:[{xpath:row.source.xpath}],
      verifiedRows:[{field:row.key,label:row.label,xpath:row.source.xpath,url:row.source.url}]};
  }))};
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
    const additional = supplementary.map(({filing,row}) => filing.receipt + ':' + row.key);
    const eligible = [...filings.flatMap(filing => {
      const basis = lookup.annualMode ? annualComparisonBasis(lookup,filing.issuer,filings.filter(row => row.periodEnd === filing.periodEnd)) : undefined;
      const disallowed = basis === '연결' ? 'separate' : basis === '별도' ? 'consolidated' : '';
      return filing.rows.filter(row => !disallowed || !row.key.startsWith(disallowed)).map(row => filing.receipt + ':' + row.key);
    }),...additional];
    const cleaned = disclosureIssuerMentions(text).remaining.replace(/(?<!\d)\d{14}(?!\d)/gu,' ').replace(/\s+/gu,' ').trim();
    const rank = await forQuery(cleaned || lookup.text,asOf);
    const methods = await rank(eligible);
    const plan = eventEvidencePlan(filings,lookup);
    const evidenceIds = [...plan.ids,...additional];
    const requiredCount = plan.count + additional.length;
    const wanted = new Set(evidenceIds);
    const found = methods.hybrid.filter(candidate => wanted.has(candidate.id));
    const planned = found.length < Math.min(requiredCount,candidateLimit) && wanted.size
      ? (await rank(evidenceIds)).hybrid : found;
    const chosen = planned.slice(0,Math.min(requiredCount,candidateLimit));
    const selected = new Set(chosen.map(candidate => candidate.id));
    const ordered = [...chosen,...methods.hybrid.filter(candidate => !selected.has(candidate.id))].slice(0,candidateLimit);
    const passages = ordered.map(({id,score},index) => ({...byId.get(id),score,rank:index+1,selected:selected.has(id)}));
    const unavailable = [...plan.unavailable,...(requiredCount > candidateLimit ? ['too_many_fields'] : []),
      ...(basisMismatches.length ? ['statement_basis'] : [])];
    return {...summary,state:selected.size ? 'evidence' : 'no_verified_fact',eligibleCount:eligible.length,
      contextLimit:selected.size,passages,unavailable,...(diagnostics && {methods})};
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
