import {createHash} from 'node:crypto';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {isDeepStrictEqual} from 'node:util';
import {build} from 'esbuild';
import {revisionRelease} from '../revision-release.mjs';
import {encode, model, openEmbedder, revision} from './local-retrieval.mjs';
import {inspectFormRuleIndex, dayInKorea} from './form-rule-index.mjs';
import {inspectStatutoryRuleIndex} from './statutory-rule-index.mjs';
import {inspectBioRuleIndex} from './bio-rule-index.mjs';
import {inspectGovernanceRuleIndex} from './governance-rule-index.mjs';
import {inspectKrxRuleIndex} from './krx-rule-index.mjs';
import {inspectFssBioRuleIndex} from './fss-bio-rule-index.mjs';
import {inspectEventIndex} from './event-index.mjs';
import {inspectTreasuryIndex} from './treasury-index.mjs';
import {inspectDividendIndex} from './dividend-index.mjs';
import {inspectRevisionIndex} from './revision-index.mjs';
import {readPreparedBatch, shaPattern} from './central-rag-batch.mjs';
import fssBio from '../../research/fss-bio-hwp-search-sources.json' with {type:'json'};
import kindMirrors from '../../research/group-asset-kind-sources.json' with {type:'json'};
import statuteSpec from '../../research/statutory-search-sources.json' with {type:'json'};
import krxSpec from '../../research/krx-disclosure-rule-sources.json' with {type:'json'};
import moj from '../../src/electronic-agm-guide.json' with {type:'json'};
import mergerCases from '../../src/merger-filing-cases.json' with {type:'json'};
import ownershipSources from '../../src/ownership-review-sources.json' with {type:'json'};
import eventMirrors from '../../src/public-event-kind-rows.json' with {type:'json'};
import agmNoticeSpec from '../../src/agm-meeting-notice.json' with {type:'json'};
import agmPrecedents from '../../research/agm-commercial-act-precedents.json' with {type:'json'};
import prioritySpec from '../../research/central-priority-filing-sources.json' with {type:'json'};
import publicEventSpec from '../../research/public-event-sources.json' with {type:'json'};
import {disclosureCompanyNames, disclosureStockCodes, matchesReceiptPublication} from '../../src/disclosure-query-base.mjs';

const workspace = JSON.parse(await readFile('.local/task01/approved-target.json','utf8')).workspace_id;
if (!/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/iu.test(workspace ?? '')) throw new Error('Invalid approved workspace');
const hash = value => createHash('sha256').update(value).digest('hex');
const preparedAt = new Date().toISOString();
const embeddingModel = `${model}@${revision}:q8`;
const [reuseFlag, basisId, ...extra] = process.argv.slice(2);
if (reuseFlag && (reuseFlag !== '--reuse-from' || !/^[a-f0-9]{64}$/u.test(basisId ?? '') || extra.length))
  throw new Error('Use --reuse-from <approved central batch ID>');
const priorPassages = new Map();
let priorInputs = {};
if (basisId) {
  const path = join('.local/central-rag',basisId);
  const {manifest,passages} = await readPreparedBatch(basisId,workspace);
  if (manifest.embeddingModel !== embeddingModel) throw new Error('Invalid embedding reuse basis');
  for (const row of passages) priorPassages.set(row.passage_id,row);
  if (manifest.embeddingInputsSha256) {
    const inputs = await readFile(join(path,'embedding-inputs.json'),'utf8');
    if (hash(inputs) !== manifest.embeddingInputsSha256) throw new Error('Embedding inputs have changed');
    const records = JSON.parse(inputs);
    if (!records || Array.isArray(records) || typeof records !== 'object' ||
        !Object.entries(records).every(([id,digest]) => priorPassages.get(id)?.embedding && shaPattern.test(digest)))
      throw new Error('Invalid embedding inputs');
    priorInputs = records;
  }
}
const strongHash = value => /^[a-f\d]{64}$/u.test(value ?? '') ? value : null;
const officialHosts = new Set(['www.law.go.kr','law.go.kr','www.fss.or.kr','dart.fss.or.kr','kind.krx.co.kr',
  'engkind.krx.co.kr','rule.krx.co.kr','www.fsc.go.kr','www.ftc.go.kr','www.moj.go.kr','www.immigration.go.kr','nedrug.mfds.go.kr']);
function official(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || !officialHosts.has(url.hostname) || url.username || url.password || url.port)
    throw new Error('Unrecognized official source');
  return url.href;
}
const dart = receipt => `https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${receipt}`;
const short = (value, max = 240) => String(value ?? '').replace(/\s+/gu,' ').trim().slice(0,max);
const pageLink = (url,page) => `${url.split('#')[0]}#page=${page}`;
const companies = new Map([['종근당','ckd'],['종근당홀딩스','hold'],['경보제약','kb']]);
const versions = new Map();
const passages = new Map();

function saveVersion({id, series, kind, title, publishedOn, availableOn = publishedOn, effectiveOn = null,
                      checkedThrough, url, sha, company, receipt, details = {}}) {
  const row = {version_id:id,series,kind,title,published_on:publishedOn,available_on:availableOn,effective_on:effectiveOn,
    checked_through:checkedThrough,source_url:official(url),source_sha256:strongHash(sha),
    company_id:companies.get(company) ?? null,company_name:company ?? null,receipt:receipt ?? null,details};
  if (versions.has(id)) throw new Error(`Duplicate version ${id}`);
  versions.set(id,row);
}

function savePassage(version, key, {title, body, kind, article, url, sha, location, vector, context = ''}) {
  const id = `${version}:${key}`;
  const row = {passage_id:id,version_id:version,title:short(title,250),body,content_kind:kind,article:article ?? null,
    source_url:official(url),source_sha256:strongHash(sha),location,embedding:null};
  if (!versions.has(version) || passages.has(id) || !body.trim() || !Object.keys(location).length) throw new Error(`Invalid passage ${id}`);
  passages.set(id,{row,vector,context});
}

const specs = new Map(statuteSpec.families.map(spec => [spec.id,spec]));
const krxFamilies = new Map(krxSpec.editions.map(edition=>[edition.id,edition.familyId ?? edition.id]));
const statute = await inspectStatutoryRuleIndex(undefined,{includeVectors:true});
const checked = statute.corpus.checkedThrough;
if (checked !== dayInKorea() || statute.corpus.pending.length) throw new Error('Run RefreshRuleSearch and review pending editions');
for (const e of statute.corpus.editions) {
  const spec = specs.get(e.familyId);
  saveVersion({id:e.id,series:e.familyId,kind:'regulation',title:spec.editions.find(edition=>edition.id===e.id)?.title ?? spec.title,publishedOn:e.publishedOn,
    availableOn:e.availableOn,effectiveOn:e.effectiveOn,checkedThrough:checked,url:e.bodyUrl,sha:e.sha256,
    details:{number:e.number,notice_url:official(e.noticeUrl),text_scope:'verified_articles'}});
}
statute.corpus.chunks.forEach((c,index) => savePassage(c.documentId,c.id,{title:c.title,body:c.text,kind:'official_text',
  article:c.article,url:c.url,sha:c.sha256,vector:statute.vectors[index],location:{xpath:c.xpath,paragraph:c.paragraph,
    item:c.item,subitem:c.subitem,precision:c.locationLevel,article_sha256:c.articleDigest}}));

const groups = [
  {series:'fss-form',title:'금감원 기업공시서식 작성기준',inspect:inspectFormRuleIndex},
  {series:'krx-bio',title:'KRX 유가증권시장 제약·바이오 포괄공시 가이드라인',inspect:inspectBioRuleIndex},
  {series:'krx-governance',inspect:inspectGovernanceRuleIndex},
  {series:'krx-legal',inspect:inspectKrxRuleIndex},
  {series:'fss-bio',edition:fssBio,inspect:inspectFssBioRuleIndex},
];
for (const group of groups) {
  const {corpus} = await group.inspect();
  if (corpus.checkedThrough !== checked || corpus.pending?.length) throw new Error(`Rules need review: ${group.series}`);
  const editions = corpus.editions ?? [corpus.edition ?? group.edition];
  for (const e of editions) {
    const series = group.series === 'krx-legal' ? `krx-${krxFamilies.get(e.id)}` : group.series;
    const version = `${group.series}:${e.id}`;
    const baseURL = e.pdfUrl ?? e.originalUrl ?? 'https://rule.krx.co.kr/out/index.do';
    saveVersion({id:version,series,kind:'regulation',title:group.title ?? e.title,publishedOn:e.publishedOn,
      effectiveOn:e.effectiveOn,checkedThrough:checked,url:baseURL,sha:e.sha256,
      details:{number:e.number,notice_url:e.noticeUrl,text_scope:'selected_evidence',
        headings:e.headings,verified_articles:e.articles ? Object.keys(e.articles) : undefined}});
    for (const c of corpus.chunks.filter(c => !c.documentId || c.documentId === e.id)) {
      const table = Array.isArray(c.tableHeaders) || c.kind === 'pdf-table' || c.kind === 'source-table';
      const url = c.page && e.pdfUrl ? pageLink(baseURL,c.page) : c.sourceUrl ?? baseURL;
      const location = c.page ? {page:c.page,format:e.pdfUrl ? 'PDF' : 'HWP',coordinates:c.pdf ?? c.box,
        lines:c.locations,table_headers:c.tableHeaders,unit:c.tableUnit,preview_sha256:c.previewSha256} :
        {article:c.article,paragraph:c.paragraph,item:c.item,subitem:c.subitem,line:c.line,xpath:c.xpath,
          book:e.book,anchor:e.articles?.[c.article]?.anchor};
      const completeFormEvidence = group.series === 'fss-form' && ['3-4-2','8-1-5'].includes(c.article);
      const textLimit = table ? 420 : completeFormEvidence ? 820 : 190;
      savePassage(version,c.id,{title:c.title,body:short(c.text,textLimit),
        kind:table ? 'table_fields' : group.series === 'krx-bio' ? 'summary' : 'excerpt',
        article:c.article ?? c.topic,url,sha:c.sha256 ?? e.sha256,location,context:short(c.retrievalContext,160)});
    }
    if (group.series === 'fss-form' && e === editions.at(-1)) {
      for (const [article, heading] of Object.entries(e.headings)) {
        if (e.articles[article]) continue;
        const title = `기업공시서식 작성기준 제${article}조 ${heading.title}`;
        savePassage(version,`heading:${article}`,{title,body:title,kind:'location_only',article,
          url:pageLink(baseURL,heading.page),sha:e.sha256,location:{page:heading.page,line:heading.line,format:'PDF'}});
      }
    }
  }
}

const event = await inspectEventIndex();
const mojVersion = 'moj:502351';
saveVersion({id:mojVersion,series:'moj-electronic-agm',kind:'regulation',title:moj.guide.title,publishedOn:moj.announcedOn,
  checkedThrough:checked,url:moj.guide.url,sha:moj.guide.sha256,
  details:{related_law_effective_on:moj.effectiveOn,notice_url:moj.announcement.url,text_scope:'selected_evidence'}});
for (const c of event.corpus.chunks.filter(c => c.documentId === mojVersion && c.sha256 === moj.guide.sha256)) {
  const [row] = c.verifiedRows;
  savePassage(mojVersion,c.field,{title:row.label,body:short(row.excerpt ?? c.text),kind:'excerpt',url:row.url,
    sha:c.sha256,location:{page:row.page,format:'PDF',article:c.field}});
}

const release = await revisionRelease();
const priorityEventReceipts = new Set(publicEventSpec.verifiedPriorityReceipts);
for (const [name, {corpus}] of [['event',event],['treasury',await inspectTreasuryIndex()],
  ['dividend',await inspectDividendIndex()],['revision',await inspectRevisionIndex(release.index)]]) {
  for (const c of corpus.chunks) {
    // Priority filings retain their established verified passage IDs in the central DB.
    if (name === 'event' && priorityEventReceipts.has(c.receipt)) continue;
    if (!companies.has(c.company) || !/^\d{14}$/u.test(c.receipt ?? '')) continue;
    const source = official(c.url);
    const sourceQuery = new URL(source).searchParams;
    const receiptInURL = sourceQuery.get('rcpNo') ?? sourceQuery.get('acptno') ?? sourceQuery.get('rcpno');
    if (receiptInURL && receiptInURL !== c.receipt) throw new Error(`Receipt mismatch: ${c.receipt}`);
    const version = `filing:${c.receipt}`;
    const authority = new URL(source).hostname.endsWith('.krx.co.kr') ? 'KIND' : 'DART';
    if (!versions.has(version)) saveVersion({id:version, series:`filing:${companies.get(c.company)}`,kind:'filing',
      title:c.report ?? c.title,publishedOn:c.publishedOn,checkedThrough:corpus.checkedThrough,
      url:authority === 'DART' ? dart(c.receipt) : source,company:c.company,receipt:c.receipt,
      details:{authority,stock_code:c.stockCode,period_end:c.periodEnd,published_at:c.publishedAt}});
    const valid = versions.get(version);
    if (valid.company_name !== c.company || valid.published_on !== c.publishedOn) throw new Error(`Filing identity conflict: ${c.receipt}`);
    const registeredRows = Array.isArray(c.verifiedRows) ? c.verifiedRows : Object.entries(c.verifiedRows ?? {})
      .map(([field,r])=>({...r,field}));
    const knownRows = registeredRows.slice(0,6).map(r=>({label:r.label,field:r.field,xpath:r.xpath,page:r.page,
      url:r.url ? official(r.url) : undefined,excerpt:r.excerpt ? short(r.excerpt,140) : undefined,anchor:r.anchor,
      ...(r.periodEnd && {period_end:r.periodEnd})}));
    const url = official(c.rowUrl ?? knownRows?.[0]?.url ?? source);
    const location = {xpath:c.xpath ?? knownRows?.[0]?.xpath,rows:knownRows,anchors:c.locations?.slice(0,10),
      section_url:source,role:c.filingRole ?? c.role ?? c.version,field:c.field ?? c.category,
      period_end:c.periodEnd,revision_on:c.revisionOn,subject:c.subject,published_at:c.publishedAt};
    savePassage(version,`${name}:${c.id}`,{title:c.title,body:short(c.text),kind:'excerpt',url,sha:c.sha256,
      location,context:short([c.retrievalContext,c.company,c.report,c.title].filter(Boolean).join(' '),240)});
  }
}

const verifiedRowsFile = name => readFile(join('.local/central-rag',name),'utf8').then(JSON.parse).catch(error=>{
  if (error.code === 'ENOENT') throw new Error(`Run RestorePublicReview to generate ${name}`);
  throw error;
});

const priorPositions = new Set([...passages.values()].map(({row}) =>
  JSON.stringify([row.version_id,row.source_sha256,row.location.xpath,row.body])));
function addVerifiedFiling({issuer,receipt,title,publishedOn,periodEnd,authority,publishedAt,sectionURL,field,label,text,
                            url,sha,xpath,role,subject,pairedReceipt,tableHeader,tableContext,edition,correctsReceipt,clinicalRegistry,
                            checkedThrough = event.corpus.checkedThrough}) {
  const source = official(url);
  const docURL = official(sectionURL);
  const path = new URL(source);
  const receiptDay = `${receipt.slice(0,4)}-${receipt.slice(4,6)}-${receipt.slice(6,8)}`;
  const isDart = authority === 'DART' && path.hostname === 'dart.fss.or.kr' && path.pathname === '/report/viewer.do' &&
    path.searchParams.getAll('rcpNo').join(',') === receipt;
  const isKind = authority === 'KIND' && path.hostname === 'kind.krx.co.kr' &&
    path.pathname.startsWith(`/external/${receiptDay.replaceAll('-','/')}/${receipt.slice(-6)}/`) &&
    /^([01]\d|2[0-3]):[0-5]\d$/u.test(publishedAt ?? '');
  if (!Object.hasOwn(disclosureCompanyNames,issuer) || !/^\d{14}$/u.test(receipt ?? '') ||
      !matchesReceiptPublication(authority,issuer,receipt,publishedOn,publishedAt) || !strongHash(sha) ||
      !/^\/html\/body\//u.test(xpath ?? '') || !/^[-\w:]+$/u.test(field ?? '') ||
      (!isDart && !isKind) || source.split('#')[0] !== docURL) throw new Error(`Invalid verified filing position: ${receipt}`);
  const id = `filing:${receipt}`;
  const body = short(text,420);
  const position = JSON.stringify([id,sha,xpath,body]);
  if (priorPositions.has(position)) return;
  const company = disclosureCompanyNames[issuer];
  if (!versions.has(id)) saveVersion({id,series:`filing:${issuer}`,kind:'filing',title,company,receipt,publishedOn,
    checkedThrough,url:isDart ? dart(receipt) : docURL,sha:isKind ? sha : undefined,
    details:{authority, stock_code:disclosureStockCodes[issuer],period_end:periodEnd,published_at:publishedAt,edition,
      corrects_receipt:correctsReceipt,
      ...(pairedReceipt && {[isDart ? 'kind_counterpart' : 'dart_counterpart']:pairedReceipt})}});
  const existing = versions.get(id);
  if (existing.company_id !== issuer || existing.details.authority !== authority || existing.published_on !== publishedOn ||
      isKind && (existing.details.published_at !== publishedAt || existing.source_url !== docURL))
    throw new Error(`Verified filing edition mismatch: ${receipt}`);
  if (role === 'archived_annual_report') {
    if ((existing.details.period_end && existing.details.period_end !== periodEnd) ||
        (existing.details.edition && existing.details.edition !== edition) ||
        (existing.details.corrects_receipt && existing.details.corrects_receipt !== correctsReceipt))
      throw new Error(`Conflicting archived annual edition: ${receipt}`);
    existing.title = title;
    Object.assign(existing.details,{period_end:periodEnd,edition,corrects_receipt:correctsReceipt});
  }
  savePassage(id,`verified:${field}`,{title:label,body,kind:tableContext ? 'table_fields' : 'excerpt',url:source,sha,
    article:role === 'archived_annual_report' ? 'archived-annual-report' : undefined,
    location:{xpath,period_end:periodEnd,published_at:publishedAt,role,subject,field,section_url:docURL,source_checked_on:checkedThrough,
      ...(tableHeader && {table_headers:[tableHeader]}),
      ...(tableContext && {unit:tableContext.unit,statement_period:tableContext.period}),
      ...(clinicalRegistry && {clinical_registry:clinicalRegistry,clinical_wording_conflict:true}),
      rows:[{label,field,xpath,url:source}]},context:`${company} · ${title} · ${label}`});
  priorPositions.add(position);
}

for (const chunk of event.corpus.chunks.filter(row => row.dartAlternative && !priorityEventReceipts.has(row.receipt))) {
  const alternative = chunk.dartAlternative;
  const issuer = companies.get(chunk.company);
  const [row] = alternative.verifiedRows;
  addVerifiedFiling({issuer,receipt:alternative.receipt,title:chunk.title,publishedOn:chunk.publishedOn,
    periodEnd:chunk.periodEnd,authority:'DART',sectionURL:alternative.url,field:row.field,label:row.label,
    text:alternative.text,url:row.url,sha:alternative.sha256,xpath:row.xpath,role:chunk.filingRole,
    subject:chunk.subject,pairedReceipt:chunk.receipt});
}

const mirroredEvents = await verifiedRowsFile('event-kind-mirrors.json');
const mirrorSources = new Map(eventMirrors.filings.map(row => [row.kindReceipt,row]));
const priorityKindPositions = new Map(prioritySpec.filings
  .filter(row => ['provisional_results','annual_result_change'].includes(row.topic)).map(row =>
  [row.receipt,new Set(Object.values(row.kind.fields).map(field=>field.xpath))]));
const mirroredFields = new Set();
const additionalPriorityMirrors = [];
if (mirroredEvents.schemaVersion !== 1 || !Array.isArray(mirroredEvents.passages) ||
    mirroredEvents.passages.length !== eventMirrors.filings.reduce((count,row) => count + Object.keys(row.fields).length,0))
  throw new Error('Restore the verified KIND event rows before preparing the central batch');
for (const row of mirroredEvents.passages) {
  const source = mirrorSources.get(row.receipt);
  const entry = source?.fields[row.field];
  const original = event.corpus.chunks.find(chunk => chunk.receipt === row.dart_receipt && chunk.field === row.field);
  const fieldIdentity = `${row.receipt}:${row.field}`;
  const fragment = (typeof entry === 'string' ? undefined : entry?.kindFragment) ??
    (original && new URL(original.verifiedRows[0].url).hash);
  if (!entry || !original || mirroredFields.has(fieldIdentity) || row.company !== source.company ||
      original.company !== disclosureCompanyNames[row.company] || row.sha256 !== source.kindSha256 ||
      row.published_on !== source.publishedOn || row.kind_clock !== source.kindPublishedAt || row.dart_receipt !== source.dartReceipt ||
      row.xpath !== (typeof entry === 'string' ? entry : entry.xpath) || row.url !== source.kindUrl + fragment || row.text !== original.text)
    throw new Error(`Verified KIND event row mismatch: ${fieldIdentity}`);
  mirroredFields.add(fieldIdentity);
  const evidence = {issuer:row.company,receipt:row.receipt,title:original.title,publishedOn:row.published_on,periodEnd:original.periodEnd,
    authority:'KIND',publishedAt:row.kind_clock,sectionURL:source.kindUrl,field:row.field,label:original.report,text:row.text,
    url:row.url,sha:row.sha256,xpath:row.xpath,role:original.filingRole,subject:original.subject,pairedReceipt:row.dart_receipt};
  const priorityPositions = priorityKindPositions.get(row.receipt);
  if (!priorityPositions) addVerifiedFiling(evidence);
  else if (!priorityPositions.has(row.xpath)) additionalPriorityMirrors.push(evidence);
}

const agmNotice = await verifiedRowsFile('agm-notice-rows.json');
if (!isDeepStrictEqual(agmNotice,agmNoticeSpec)) throw new Error('The DART notice evidence does not match verified prior notices');
for (const [issuer,notice] of Object.entries(agmNotice.companies)) {
  const labels = {heading:'전자투표 안내 제목',purpose:'전자투표·전자위임장 안내',window:'전자투표 행사 기간'};
  for (const [field,label] of Object.entries(labels)) {
    const row = notice[field];
    addVerifiedFiling({issuer,receipt:notice.receipt,title:'주주총회소집공고',publishedOn:notice.publishedOn,
      authority:'DART',sectionURL:row.url.split('#')[0],field:`agm:${field}`,label,text:row.excerpt,
      url:row.url,sha:row.sha256,xpath:row.xpath,role:'agm_notice'});
  }
}

const priorityFilings = await verifiedRowsFile('central-priority-filings.json');
if (priorityFilings.schemaVersion !== 1 || priorityFilings.checkedThrough !== prioritySpec.checkedThrough ||
    priorityFilings.filings?.length !== prioritySpec.filings.length)
  throw new Error('Restore the verified central priority filings before preparing the central batch');
const verifiedPriority = new Map(priorityFilings.filings.map(row => [row.receipt,row]));
for (const plan of prioritySpec.filings) {
  const filing = verifiedPriority.get(plan.receipt);
  const {kind} = plan;
  const dartProofs = new Map(kind.dartPair.documents.flatMap(document =>
    Object.entries(document.fields).map(([key, field]) => [key, {document, field}])));
  if (!filing || filing.issuer !== plan.issuer || filing.subject !== plan.subject || filing.topic !== plan.topic ||
      filing.dartReceipt !== kind.dartPair.receipt || filing.publishedAt !== kind.kindPublishedAt ||
      filing.periodEnd !== plan.periodEnd || filing.edition !== plan.edition || !isDeepStrictEqual(filing.corrects,plan.corrects) ||
      (plan.publishedOn && filing.publishedOn !== plan.publishedOn) ||
      filing.rows?.length !== Object.keys(kind.fields).length)
    throw new Error(`Priority filing verification mismatch: ${plan.receipt}`);
  const registry = filing.clinicalRegistry;
  if (Boolean(registry) !== Boolean(plan.clinicalApproval) || registry && (
      registry.product !== plan.clinicalApproval.product || registry.approved_on !== plan.clinicalApproval.approvedOn ||
      registry.observed_on !== plan.clinicalApproval.observedOn || registry.entry !== plan.clinicalApproval.entry ||
      registry.sponsor !== disclosureCompanyNames[plan.subject] || registry.xpath !== plan.clinicalApproval.xpath ||
      registry.url !== official(plan.clinicalApproval.url) || !strongHash(registry.sha256)))
    throw new Error(`Priority filing clinical registry proof mismatch: ${plan.receipt}`);
  for (const row of filing.rows) {
    const rawField = kind.fields[row.key];
    const proof = dartProofs.get(row.key);
    if (!rawField || row.source.sha256 !== kind.kindSha256 || row.source.xpath !== rawField.xpath ||
        !proof || row.dartSource?.sha256 !== proof.document.sha256 || row.dartSource?.xpath !== proof.field.xpath ||
        row.dartSource.excerpt !== row.source.excerpt)
      throw new Error(`Priority filing location mismatch: ${plan.receipt}:${row.key}`);
    const common = {issuer:plan.issuer,title:plan.title,publishedOn:filing.publishedOn,periodEnd:plan.periodEnd,
      field:row.key,label:rawField.label,text:row.source.excerpt,role:plan.topic,subject:disclosureCompanyNames[plan.subject],
      tableHeader:rawField.tableHeader,tableContext:rawField.tableContext,edition:plan.edition,
      clinicalRegistry:row.key === 'completionDate' ? registry : undefined,
      checkedThrough:priorityFilings.checkedThrough};
    addVerifiedFiling({...common,receipt:plan.receipt,authority:'KIND',publishedAt:kind.kindPublishedAt,sectionURL:kind.kindUrl,
      url:row.source.url,sha:row.source.sha256,xpath:row.source.xpath,pairedReceipt:filing.dartReceipt,correctsReceipt:plan.corrects?.kind});
    addVerifiedFiling({...common,receipt:filing.dartReceipt,authority:'DART',sectionURL:proof.document.url,
      url:row.dartSource.url,sha:row.dartSource.sha256,xpath:row.dartSource.xpath,pairedReceipt:plan.receipt,correctsReceipt:plan.corrects?.dart});
  }
}

// Keep the existing priority version metadata and passage IDs, then supplement its mirror locations.
for (const evidence of additionalPriorityMirrors) addVerifiedFiling(evidence);

const timedTreasury = await verifiedRowsFile('ckd-treasury-kind-rows.json');
if (timedTreasury.schemaVersion !== 1 || timedTreasury.editions?.length !== 3)
  throw new Error('Restore the verified KIND correction rows before preparing the central batch');
for (const edition of timedTreasury.editions) {
  const id = `filing:${edition.receipt}`;
  const registered = versions.get(id);
  const pinned = kindMirrors.find(row => row.company === 'ckd' && row.kindReceipt === edition.receipt);
  if (registered?.company_id !== 'ckd' || registered.published_on !== edition.published_on ||
      registered.details.authority !== 'KIND' || registered.details.published_at !== edition.kind_clock ||
      registered.details.period_end !== edition.period_end || registered.source_url !== official(edition.source_url) ||
      pinned?.kindSha256 !== edition.sha256 || pinned?.dartReceipt !== edition.dart_receipt || edition.passages?.length !== 4)
    throw new Error(`KIND treasury source identity mismatch: ${edition.receipt}`);
  registered.title = edition.title;
  registered.details.dart_counterpart = edition.dart_receipt;
  for (const row of edition.passages) {
    const url = official(row.url);
    if (url.split('#')[0] !== registered.source_url || !/^\/html\/body\//u.test(row.xpath) ||
        !['table_fields','excerpt'].includes(row.format) || !row.text?.trim())
      throw new Error('Invalid verified KIND treasury position');
    savePassage(id,`kind-treasury:${row.id}`,{title:row.label,body:short(row.text,1200),kind:row.format,
      url,sha:edition.sha256,location:{xpath:row.xpath,period_end:edition.period_end,published_at:edition.kind_clock,
        role:row.id.startsWith('correction-') ? 'corrected_table' : 'corrected_body',unit:row.unit,
        field:row.id,section_url:registered.source_url,rows:[{label:row.label,xpath:row.xpath,url}]},
      context:`종근당 2026년 반기보고서 10월 22일 자기주식보고서 정정 · KIND 공개 ${edition.kind_clock}`});
  }
}

const ownership = await verifiedRowsFile('ownership-review-rows.json');
const precedents = new Set(['planExample','saleExample','acquisitionExample']);
const sellerReports = new Set(['priorSellerPlan','priorSeller']);
const expectedOwnership = Object.values(ownershipSources.rows).reduce((sum,row)=>sum + (row.alternative ? 2 : 1),0);
if (ownership.schemaVersion !== 1 || ownership.passages?.length !== expectedOwnership)
  throw new Error('Restore all registered ownership review rows before preparing the central batch');
for (const row of ownership.passages) {
  const registered = ownershipSources.rows[row.key];
  const kind = precedents.has(row.key) ? 'precedent' : 'filing';
  const dartBody = row.authority === 'DART';
  const proof = dartBody ? registered?.alternative : registered?.source;
  if (!proof || proof.url !== row.proof?.url || proof.sha256 !== row.proof?.sha256 || proof.xpath !== row.proof?.xpath ||
      kind !== row.kind || (kind === 'filing') !== (row.issuer === '종근당') ||
      registered.publishedOn !== row.published_on || row.receipt !== (dartBody ? registered.dartReceipt : registered.receipt))
    throw new Error('Ownership filing identity or source changed');
  const id = `${kind}:${row.receipt}`;
  const officialBody = official(proof.url);
  const periodEnd = row.key === 'periodicRole' ? '2026-09-30' : undefined;
  const reporter = sellerReports.has(row.key) ? '이주원' : undefined;
  if (!versions.has(id)) saveVersion({id,series:kind === 'filing' ? 'filing:ckd' : 'selected-ownership',kind,title:row.title,
    company:row.issuer,receipt:row.receipt,publishedOn:row.published_on,checkedThrough:ownershipSources.checkedThrough,
    url:dartBody ? dart(row.receipt) : officialBody.split('#')[0],
    details:{authority:row.authority,stock_code:kind === 'filing' ? '185750' : undefined,period_end:periodEnd}});
  const stored = versions.get(id);
  if (stored.company_name !== row.issuer || stored.published_on !== row.published_on || stored.details.authority !== row.authority)
    throw new Error('Ownership filing version scope mismatch');
  if (reporter) stored.details.reporter_name = reporter;
  savePassage(id,`ownership:${row.key}`,{title:reporter ? reporter + ' · ' + proof.label : proof.label,
    body:short(proof.excerpt),kind:'summary',url:officialBody,sha:proof.sha256,
    location:{xpath:proof.xpath,field:row.key,role:'ownership_review',period_end:periodEnd,
      rows:[{label:proof.label,xpath:proof.xpath,url:officialBody}]},context:`${row.issuer} · ${row.title} · 지분 거래 공시 검토`});
}

const selected = await build({entryPoints:['src/correction-reference-cases.ts'],write:false,bundle:true,platform:'node',format:'esm'});
const {correctionReference} = await import(`data:text/javascript;base64,${Buffer.from(selected.outputFiles[0].text).toString('base64')}`);
for (const receipt of ['20260205801275','20260311802453','20260331804256']) {
  const ref = correctionReference(receipt);
  const version = `precedent:${receipt}`;
  saveVersion({id:version,series:'selected-corrections',kind:'precedent',title:ref.title,company:ref.company,receipt,
    publishedOn:ref.date,checkedThrough:checked,url:dart(receipt),details:{scope:'selected_correction_rows'}});
  for (const [index,c] of ref.changes.entries()) savePassage(version,String(index),{title:`${ref.title} · ${c.label}`,
    body:c.text,kind:'summary',url:c.source.url,sha:c.source.sha256,location:{field:c.field,caption:c.label,share_class:c.equity}});
}
for (const filing of agmPrecedents.filings) {
  const base = new URL(official(filing.url));
  const [year,month,day] = filing.publishedOn.split('-');
  const prefix = `/external/${year}/${month}/${day}/${filing.receipt.slice(-6)}/`;
  const related = agmPrecedents.filings.find(other => other.receipt === filing.relatedReceipt);
  if (base.hostname !== 'kind.krx.co.kr' || base.hash || base.search ||
      !/^\d{14}$/u.test(filing.receipt) || !matchesReceiptPublication('KIND',filing.company,filing.receipt,filing.publishedOn,filing.publishedAt) ||
      !base.pathname.startsWith(prefix) || !/^\d{14}\/\d{5}\.htm$/u.test(base.pathname.slice(prefix.length)) ||
      companies.has(filing.company) || !strongHash(filing.sha256) ||
      related?.company !== filing.company || related?.relatedReceipt !== filing.receipt || related?.role === filing.role ||
      agmPrecedents.verifiedOn > checked) {
    throw new Error(`Unverified AGM precedent ${filing.receipt}`);
  }
  const id = `precedent:${filing.receipt}`;
  saveVersion({id,series:agmPrecedents.series,kind:'precedent',title:filing.title,company:filing.company,receipt:filing.receipt,
    publishedOn:filing.publishedOn,checkedThrough:agmPrecedents.verifiedOn,url:base.href,sha:filing.sha256,
    details:{authority:'KIND',scope:'selected_agm_rows',stock_code:filing.stockCode,period_end:filing.periodEnd,
      role:filing.role,meeting_on:filing.meetingOn,related_receipt:filing.relatedReceipt,published_at:filing.publishedAt}});
  for (const row of filing.rows) {
    const url = `${base.href}#:~:text=${encodeURIComponent(row.anchor).replaceAll('-','%2D')}`;
    savePassage(id,row.field,{title:`${filing.company} ${row.label}`,body:row.summary,kind:'summary',article:row.article,url,sha:filing.sha256,
      location:{xpath:row.xpath,field:row.field,role:filing.role,agenda:row.agenda,related_receipt:filing.relatedReceipt},
      context:`${filing.company} · 상법 개정 · 주주총회 · 정관 일부 변경 · ${filing.title}`});
  }
}
for (const item of mergerCases) {
  for (const [i,e] of item.evidence.entries()) {
    const receipt = new URL(e.url).searchParams.get('rcpNo');
    if (!/^\d{14}$/u.test(receipt ?? '')) throw new Error('Unverified merger case receipt');
    const version = `precedent:${receipt}`;
    const title = `${item.company} 회사합병 결정 · ${item.impact}`;
    if (!versions.has(version)) saveVersion({id:version,series:'selected-mergers',kind:'precedent',title,company:item.company,
      receipt,publishedOn:e.publishedOn ?? item.firstFiledOn,checkedThrough:checked,url:dart(receipt),details:{decision_on:item.decisionDate}});
    const text = e.publishedOn ? item.action : item.firstSummary ?? item.summary;
    savePassage(version,String(i),{title:`${title} · ${e.label}`,body:short(text,350),kind:'summary',url:e.url,
      location:{section:e.location,label:e.label}});
  }
}

const validPacked = value => /^[A-Za-z0-9+/]{2048}$/u.test(value ?? '');
const inputDigests = new Map();
const pending = [];
const reusedGenerated = new Map();
for (const item of passages.values()) {
  const {row,vector,context} = item;
  if (vector || row.content_kind === 'location_only') continue;
  const input = `${row.title}\n${context}\n${row.body}`;
  const digest = hash(input);
  const id = row.passage_id;
  inputDigests.set(id,digest);
  const saved = priorPassages.get(id)?.embedding;
  if (digest === priorInputs[id] && validPacked(saved)) reusedGenerated.set(id,saved);
  else pending.push({item,input});
}
// A legacy batch has no input digests. Keep its existing inputs ahead of new rows while seeding them.
pending.sort((a,b) => Number(priorPassages.has(b.item.row.passage_id)) - Number(priorPassages.has(a.item.row.passage_id)));
if (pending.length) {
  const embedder = await openEmbedder('.local/merger-rag/models',{offline:true});
  try {
    for (let i=0;i<pending.length;i+=16) {
      const rows = pending.slice(i,i+16);
      const vectors = await encode(embedder,rows.map(({input})=>input),'passage');
      rows.forEach(({item},j)=>{item.vector=vectors[j];});
    }
  } finally {
    await embedder.dispose();
  }
}

function packed(embedding) {
  if (!embedding) return null;
  const float = JSON.parse(embedding);
  if (float.length !== 384 || !float.every(Number.isFinite)) throw new Error('Invalid local embedding');
  const data = Buffer.alloc(1536);
  float.forEach((value,index)=>data.writeFloatLE(value,index*4));
  return data.toString('base64');
}
const byId = (a,b) => a < b ? -1 : a > b ? 1 : 0;
const withHash = data => ({...data,row_sha256:hash(JSON.stringify(data))});
const versionRows = [...versions.values()].sort((a,b)=>byId(a.version_id,b.version_id)).map(withHash);
let reusedLawVectors = 0;
const passageRows = [...passages.values()].map(({row,vector})=>{
  const reusable = reusedGenerated.get(row.passage_id);
  if (reusable) return {...row,embedding:reusable};
  const prior = priorPassages.get(row.passage_id);
  // Law chunks embed their exact title and text. An unchanged row retains both inputs and its source identity.
  if (row.content_kind === 'official_text' && prior && validPacked(prior.embedding) &&
      prior.row_sha256 === hash(JSON.stringify({...row,embedding:prior.embedding}))) {
    reusedLawVectors++;
    return {...row,embedding:prior.embedding};
  }
  return {...row,embedding:packed(vector)};
})
  .sort((a,b)=>byId(a.passage_id,b.passage_id)).map(withHash);
const manifest = hash([...versionRows,...passageRows].map(row=>row.row_sha256).join(''));
const batch = hash(`${checked}\n${embeddingModel}\n${manifest}`);
const folder = `.local/central-rag/${batch}`;
await mkdir(folder,{recursive:true});
const embeddingInputs = JSON.stringify(Object.fromEntries([...inputDigests].sort(([a],[b])=>byId(a,b))));

const groupCounts = Object.fromEntries(['regulation','filing','precedent'].map(kind=>[kind,{
  versions:versionRows.filter(row=>row.kind===kind).length,
  passages:passageRows.filter(row=>versions.get(row.version_id).kind===kind).length,
}]));
await writeFile(join(folder,'versions.json'),JSON.stringify(versionRows));
await writeFile(join(folder,'passages.json'),JSON.stringify(passageRows));
await writeFile(join(folder,'embedding-inputs.json'),embeddingInputs);
const vectors = passageRows.filter(row=>row.embedding).length;
await writeFile(join(folder,'manifest.json'),JSON.stringify({workspace,batch,checked,embeddingModel,manifest,preparedAt,
  versions:versionRows.length,passages:passageRows.length,vectors,groups:groupCounts,
  embeddingInputsSha256:hash(embeddingInputs)},null,2)+'\n');
console.log(JSON.stringify({batch,checked,groups:groupCounts,vectors,reusedLawVectors,
  reusedGeneratedVectors:reusedGenerated.size,generatedVectors:pending.length,prepared:folder}));
