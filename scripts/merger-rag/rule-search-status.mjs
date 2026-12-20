import {readFile} from "node:fs/promises";
import {dayInKorea,inspectFormRuleIndex,readFormRuleSourceStatus} from "./form-rule-index.mjs";
import {inspectBioRuleIndex,readBioRuleSourceStatus} from "./bio-rule-index.mjs";
import {inspectGovernanceRuleIndex,readGovernanceRuleSourceStatus} from "./governance-rule-index.mjs";
import {inspectFssBioRuleIndex,readFssBioReference} from "./fss-bio-rule-index.mjs";
import {inspectStatutoryRuleIndex,readStatutorySourceStatus} from "./statutory-rule-index.mjs";
import {inspectKrxRuleIndex,readKrxRuleSourceStatus} from "./krx-rule-index.mjs";
import statutory from "../../research/statutory-search-sources.json" with {type:"json"};
import krx from "../../research/krx-disclosure-rule-sources.json" with {type:"json"};
import electronic from "../../src/electronic-agm-guide.json" with {type:"json"};
import fssBio from "../../research/fss-bio-hwp-search-sources.json" with {type:"json"};

const krxFamilies = new Map(krx.editions.map(edition=>[edition.id,edition.familyId ?? edition.id]));

const day = value => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/u.test(value) ? value : null;
const checkedTime = value => typeof value === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+09:00$/u.test(value) &&
  Number.isFinite(Date.parse(value)) ? value : null;
const referenceStatus = new URL("../../.local/rule-reference-coverage/status.json",import.meta.url);
const fssBioSource = async () => {
  const status = await readFssBioReference().catch(()=>undefined);
  const row = status?.sources?.["fss-bio"];
  return row && {checkedThrough:status.checkedThrough,checkedAt:status.checkedAt,state:row.state === "source_failed" ? "unavailable" : row.state,
    pending:row.state === "pending" ? [row] : []};
};
const ruleIndexes = [
  {inspect:inspectFormRuleIndex, source:readFormRuleSourceStatus, families:[{
    id:"form",title:"금감원 기업공시서식 작성기준",unit:"조항",topic:row=>row.article,
    example:row=>row.article === "8-1-1" && row.kind === "pdf-table" && row.tableUnit === "주, %",
    url:row=>row.sourceUrl+"#page="+row.page,
  }]},
  {inspect:inspectBioRuleIndex,source:readBioRuleSourceStatus,families:[{
    id:"bio",title:"KRX 유가증권시장 제약·바이오 가이드라인",unit:"주제",topic:row=>row.topic,
    example:row=>row.page===8,url:(row,edition)=>edition.pdfUrl+"#page="+row.page,
  }]},
  {inspect:inspectGovernanceRuleIndex,source:readGovernanceRuleSourceStatus,families:[{
    id:"governance",title:"KRX 기업지배구조보고서 가이드라인",unit:"주제",topic:row=>row.topic,
    example:row=>row.topic === "1-5" && !row.kind,url:row=>row.sourceUrl+"#page="+row.page,
  }]},
  {inspect:async()=>{
    const index = await inspectFssBioRuleIndex();
    return {...index,corpus:{...index.corpus,edition:{...fssBio,effectiveOn:null}}};
  },source:fssBioSource,families:[{
    id:"fss-bio",title:fssBio.title,unit:"주제",topic:row=>row.topic,format:"HWP",
    example:row=>row.region === "history-window",url:row=>"api/fss-bio-proof/"+row.id,
  }]},
  {inspect:inspectStatutoryRuleIndex,source:readStatutorySourceStatus,families:statutory.families.map(family=>({
    id:family.id,title:family.title,unit:"조항",topic:row=>row.article,url:row=>row.url,
    example:row=>family.id === "capital-decree" ? row.article === "176의2" && row.paragraph === 6 :
      row.article === {"ftc-cp":"17","fsc-insider":"9의5","capital-act":"173의3","fsc-notice":"5-13의3","commercial-decree":"33","commercial-act":"341의4",
        "commercial-addendum":"2"}[family.id],
  }))},
  {inspect:inspectKrxRuleIndex,source:readKrxRuleSourceStatus,families:krx.editions.filter(edition=>!edition.familyId).map(edition=>({
    id:"krx-"+edition.id,title:edition.title,unit:"조항",topic:row=>row.article,
    belongs:row=>krxFamilies.get(row.documentId ?? row.id)===edition.id,noticeUrl:"https://rule.krx.co.kr/out/index.do",
    example:row=>edition.id==="listing" ? row.article==="83" && row.paragraph===1 :
      row.article===(edition.id==="rule" ? "48" : "18의4") && row.paragraph===2,
    url:row=>"api/krx-rule-text/"+row.documentId+"/"+encodeURIComponent(row.article)+"#line-"+row.line,
  }))},
];

function describeEdition(edition,noticeUrl) {
  return edition && {id:edition.id,number:edition.number,publishedOn:edition.publishedOn,
    effectiveOn:edition.effectiveOn,noticeUrl:edition.noticeUrl ?? noticeUrl};
}

function describeFamily(family,index,current,today) {
  const {corpus} = index ?? {};
  const indexThrough = day(corpus?.checkedThrough);
  const sourceThrough = day(current?.checkedThrough);
  const failedThrough = day(current?.lastFailure?.requestedThrough ?? (current?.state === "failed" ? current.requestedThrough : null));
  const failed = current?.state === "unavailable" || current?.status === "unavailable" || Boolean(
    failedThrough && (!indexThrough || failedThrough >= indexThrough));
  const sourceAt = checkedTime(current?.checkedAt ?? (!failed ? current?.attemptedAt : null));
  const failedAt = failed ? checkedTime(current?.lastFailure?.attemptedAt ?? current?.attemptedAt) : null;
  const belongs = family.belongs ?? (row=>!row.familyId || row.familyId===family.id);
  const pendingRows = (sourceThrough && (!indexThrough || sourceThrough >= indexThrough) && Array.isArray(current?.pending) ? current.pending : corpus?.pending ?? [])
    .filter(row=>row && belongs(row));
  const editions = (corpus?.editions ?? (corpus?.edition ? [corpus.edition] : []))
    .filter(belongs)
    .sort((a,b)=>(a.effectiveOn ?? a.publishedOn).localeCompare(b.effectiveOn ?? b.publishedOn));
  const active = editions.filter(row=>(row.effectiveOn ?? row.publishedOn)<=today).at(-1);
  const next = editions.find(row=>row.effectiveOn>today);
  const chunks = (corpus?.chunks ?? []).filter(belongs);
  const example = active && chunks.find(row=>(row.documentId ?? corpus.edition?.id)===active.id && family.example(row));
  const proof = example && {id:example.id,sha256:example.sha256 ?? active.sha256,title:example.title,
    text:example.text.length > 200 ? example.text.slice(0,200).trimEnd()+"…" : example.text,
    page:example.page,article:example.article,paragraph:example.paragraph,xpath:example.xpath,format:family.format,
    url:family.url(example,active)};
  return {id:family.id,title:family.title,unit:family.unit,sourceThrough,sourceAt,failedAt,indexThrough,editionCount:editions.length,
    topicCount:new Set(chunks.map(family.topic)).size,chunkCount:chunks.length,pendingCount:pendingRows.length,
    headingCount:active?.headings ? Object.keys(active.headings).length : undefined,
    activeArticleCount:active?.headings ? Object.keys(active.articles).length : undefined,
    state:failed ? "source_failed" : pendingRows.length ? "pending" : !indexThrough ? "index_unavailable" :
      sourceThrough !== indexThrough ? "index_outdated" : indexThrough < today ? "last_checked" : "indexed",
    active:describeEdition(active,family.noticeUrl),next:describeEdition(next,family.noticeUrl),proof};
}

async function describeReferences() {
  const status = await readFile(referenceStatus,"utf8").then(JSON.parse).catch(()=>undefined);
  const refs = status?.sources ?? {};
  const current = refs["moj-electronic"];
  const index = await import("./event-index.mjs").then(module=>module.inspectEventIndex()).catch(()=>undefined);
  const passages = index?.corpus.chunks.filter(row=>row.documentId===electronic.guide.documentId &&
    row.sha256===electronic.guide.sha256) ?? [];
  const sample = passages.find(row=>row.field==="assetBasis");
  const original = sample?.verifiedRows[0];
  const fss = refs["fss-bio"];
  return [{
    id:"moj-electronic",title:"법무부 전자주주총회 가이드라인",checkedThrough:day(status?.checkedThrough),checkedAt:checkedTime(status?.checkedAt),
    state:current?.state ?? "source_unverified",noticeUrl:current?.noticeUrl ?? electronic.announcement.url,
    originalUrl:current?.originalUrl,publishedOn:current?.publishedOn,lawEffectiveOn:current?.lawEffectiveOn,
    followup:current?.followup,followupUnverified:current?.followupUnverified,
    indexThrough:passages.length ? day(index.corpus.checkedThrough) : null,chunkCount:passages.length,
    proof:original && {id:sample.id,title:original.label,text:original.excerpt,sha256:sample.sha256,page:original.page,url:original.url},
  },{
    id:"fss-bio",title:"금감원 제약·바이오 정기보고서 공시 모범사례",checkedThrough:day(status?.checkedThrough),checkedAt:checkedTime(status?.checkedAt),
    state:fss?.state ?? "source_unverified",noticeUrl:fss?.noticeUrl ?? "https://dart.fss.or.kr/info/selectGuide1.do?seqno=449",
    originalUrl:fss?.originalUrl,publishedOn:fss?.publishedOn,sha256:fss?.sha256,chunkCount:0,
  }];
}

export async function ruleSearchStatus() {
  const today = dayInKorea();
  const [references,groups] = await Promise.all([describeReferences(), Promise.all(ruleIndexes.map(async ({inspect,source,families})=>{
    const [index,current] = await Promise.all([inspect().catch(()=>undefined),source()]);
    return {bytes:index?.size ?? 0,dimensions:index?.dimensions,
      rows:families.map(family=>describeFamily(family,index,current,today))};
  }))]);
  const rows = groups.flatMap(group=>group.rows);
  const indexedReferences = new Set(rows.filter(row=>row.chunkCount).map(row=>row.id));
  return {today,bytes:groups.reduce((sum,group)=>sum+group.bytes,0),
    dimensions:groups.find(group=>group.dimensions)?.dimensions ?? null,rows,
    references:references.filter(row=>!indexedReferences.has(row.id))};
}
