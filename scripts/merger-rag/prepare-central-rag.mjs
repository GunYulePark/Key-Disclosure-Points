import {createHash} from 'node:crypto';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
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
import fssBio from '../../research/fss-bio-hwp-search-sources.json' with {type:'json'};
import kindMirrors from '../../research/group-asset-kind-sources.json' with {type:'json'};
import statuteSpec from '../../research/statutory-search-sources.json' with {type:'json'};
import moj from '../../src/electronic-agm-guide.json' with {type:'json'};
import mergerCases from '../../src/merger-filing-cases.json' with {type:'json'};
import ownershipSources from '../../src/ownership-review-sources.json' with {type:'json'};

const workspace = JSON.parse(await readFile('.local/task01/approved-target.json','utf8')).workspace_id;
if (!/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/iu.test(workspace ?? '')) throw new Error('Invalid approved workspace');
const hash = value => createHash('sha256').update(value).digest('hex');
const preparedAt = new Date().toISOString();
const embeddingModel = `${model}@${revision}:q8`;
const [reuseFlag, basisId, ...extra] = process.argv.slice(2);
if (reuseFlag && (reuseFlag !== '--reuse-from' || !/^[a-f0-9]{64}$/u.test(basisId ?? '') || extra.length))
  throw new Error('Use --reuse-from <approved central batch ID>');
const priorLawRows = new Map();
if (basisId) {
  const path = join('.local/central-rag',basisId);
  const prior = JSON.parse(await readFile(join(path,'manifest.json'),'utf8'));
  if (prior.workspace !== workspace || prior.batch !== basisId || prior.embeddingModel !== embeddingModel ||
      hash(`${prior.checked}\n${embeddingModel}\n${prior.manifest}`) !== basisId) throw new Error('Invalid embedding reuse basis');
  const rows = JSON.parse(await readFile(join(path,'passages.json'),'utf8'));
  if (rows.length !== prior.passages) throw new Error('Incomplete embedding reuse basis');
  for (const row of rows) if (row.content_kind === 'official_text') priorLawRows.set(row.passage_id,row);
}
const strongHash = value => /^[a-f\d]{64}$/u.test(value ?? '') ? value : null;
const officialHosts = new Set(['www.law.go.kr','law.go.kr','www.fss.or.kr','dart.fss.or.kr','kind.krx.co.kr',
  'engkind.krx.co.kr','rule.krx.co.kr','www.fsc.go.kr','www.ftc.go.kr','www.moj.go.kr','www.immigration.go.kr']);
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
const statute = await inspectStatutoryRuleIndex(undefined,{includeVectors:true});
const checked = statute.corpus.checkedThrough;
if (checked !== dayInKorea() || statute.corpus.pending.length) throw new Error('Run RefreshRuleSearch and review pending editions');
for (const e of statute.corpus.editions) {
  saveVersion({id:e.id,series:e.familyId,kind:'regulation',title:specs.get(e.familyId).title,publishedOn:e.publishedOn,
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
    const series = group.series === 'krx-legal' ? `krx-${e.id}` : group.series;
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
      savePassage(version,c.id,{title:c.title,body:short(c.text,table ? 420 : 190),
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
for (const [name, {corpus}] of [['event',event],['treasury',await inspectTreasuryIndex()],
  ['dividend',await inspectDividendIndex()],['revision',await inspectRevisionIndex(release.index)]]) {
  for (const c of corpus.chunks) {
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
      url:r.url ? official(r.url) : undefined,excerpt:r.excerpt ? short(r.excerpt,140) : undefined,anchor:r.anchor}));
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
  if (!versions.has(id)) saveVersion({id,series:kind === 'filing' ? 'filing:ckd' : 'selected-ownership',kind,title:row.title,
    company:row.issuer,receipt:row.receipt,publishedOn:row.published_on,checkedThrough:ownershipSources.checkedThrough,
    url:dartBody ? dart(row.receipt) : officialBody.split('#')[0],
    details:{authority:row.authority,stock_code:kind === 'filing' ? '185750' : undefined,period_end:periodEnd}});
  const stored = versions.get(id);
  if (stored.company_name !== row.issuer || stored.published_on !== row.published_on || stored.details.authority !== row.authority)
    throw new Error('Ownership filing version scope mismatch');
  savePassage(id,`ownership:${row.key}`,{title:proof.label,body:short(proof.excerpt),kind:'summary',url:officialBody,sha:proof.sha256,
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

const pending = [...passages.values()].filter(({row,vector}) => !vector && row.content_kind !== 'location_only');
const embedder = await openEmbedder('.local/merger-rag/models',{offline:true});
try {
  for (let i=0;i<pending.length;i+=16) {
    const rows = pending.slice(i,i+16);
    const vectors = await encode(embedder,rows.map(({row,context})=>`${row.title}\n${context}\n${row.body}`),'passage');
    rows.forEach((item,j)=>{item.vector=vectors[j];});
  }
} finally { await embedder.dispose(); }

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
  const prior = priorLawRows.get(row.passage_id);
  // Law chunks embed their exact title and text. An unchanged row retains both inputs and its source identity.
  if (prior && /^[A-Za-z0-9+/]{2048}$/u.test(prior.embedding ?? '') &&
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

const groupCounts = Object.fromEntries(['regulation','filing','precedent'].map(kind=>[kind,{
  versions:versionRows.filter(row=>row.kind===kind).length,
  passages:passageRows.filter(row=>versions.get(row.version_id).kind===kind).length,
}]));
await writeFile(join(folder,'manifest.json'),JSON.stringify({workspace,batch,checked,embeddingModel,manifest,preparedAt,
  versions:versionRows.length,passages:passageRows.length,vectors:passageRows.filter(r=>r.embedding).length,groups:groupCounts},null,2)+'\n');
await writeFile(join(folder,'versions.json'),JSON.stringify(versionRows));
await writeFile(join(folder,'passages.json'),JSON.stringify(passageRows));
console.log(JSON.stringify({batch,checked,groups:groupCounts,vectors:passageRows.filter(r=>r.embedding).length,reusedLawVectors,prepared:folder}));
