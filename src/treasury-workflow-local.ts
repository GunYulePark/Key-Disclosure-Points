import {matchingKindRevisionRow, parseRevisionSnapshot, revisionKindPublishedAt, type FilingRevision} from "./revision-review";
import {ckdTreasuryBody} from "./disclosure-changes";
import {ckdTreasuryCorrectionDate,ckdTreasuryCorrectionVersions,ckdTreasuryInitialReceipt} from "./treasury-correction-receipts";
import {bundledFormReview,formReviewAt} from "./form-revision-review";
import type {Result} from "./CentralRagSearch";
import {treasuryWorkflowSearchTargets, type TreasuryFormObservation, type TreasuryLawObservation, type TreasuryWorkflowObservation, type TreasuryWorkflowQuery,
  type TreasuryWorkflowSearchObservation, type TreasuryWorkflowSearchTarget} from "./treasury-review-workflow";

const registeredCorrections = ckdTreasuryCorrectionVersions();
type TreasuryPassage = {company?:unknown; receipt?:unknown; publishedOn?:unknown; periodEnd?:unknown; sha256?:unknown;
  id?:unknown; selected?:unknown; verifiedRows?:{field?:unknown; xpath?:unknown; url?:unknown}[]};
const initialRequired = new Map([
  ["stock_total","/html/body/table[2]/tbody/tr[9]"],
  ["stock_ratio","/html/body/table[2]/tbody/tr[11]"],
  ["stock_omitted","/html/body/p[11]"],
  ["stock_deemed_ratio","/html/body/p[5]"],
  ["eb_claim_period","/html/body/p[11]"],
]);
const correctedRequired = new Map([
  ["stock_detailed_total","/html/body/table[8]/tbody/tr[7]"],
  ["eb_holding_end","/html/body/p[12]"],
]);
type LawPassage = {selected:boolean;documentId:string;article:string;paragraph:number;locationLevel:string;
  text:string;articleDigest:string;sha256:string;xpath:string;url:string};
type LawEdition = {id:string;future:boolean;effectiveOn:string;noticeUrl:string;articles:{code:string;digest:string}[]};
type LawResponse = {asOf:string;checkedThrough:string;state:string;refresh:string;editions:LawEdition[];passages:LawPassage[]};
type FormPassage = {documentId:string;selected:boolean;article:string;page:number;url:string;text:string;
  sha256:string;sectionDigest:string;pdf?:{boxes:unknown[]}};
type FormResponse = {asOf:string;checkedThrough:string;state:string;refresh:string;editions:{id:string;effectiveOn:string}[];
  passages:FormPassage[]};
type CentralAccess = {csrf: string; onAuthRequired: () => void};

async function reviewApplicableLaw(asOf:string, endpoint:URL, signal:AbortSignal, request:typeof fetch):Promise<TreasuryLawObservation> {
  try {
    const response = await request(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},signal,
      body:JSON.stringify({question:`${asOf} 기준 자본시장법 시행령 제176조의2 제6항 자기주식보고서 원문`})});
    if (!response.ok) return {state:"unavailable"};
    const result = await response.json() as LawResponse | null;
    if (result?.state === "outside_snapshot" || result?.refresh === "previous") return {state:"unavailable"};
    if (result?.asOf !== asOf || !/^\d{4}-\d{2}-\d{2}$/u.test(result.checkedThrough) || result.checkedThrough < asOf ||
        result.state !== "evidence" || !Array.isArray(result.editions) || result.editions.length !== 1 ||
        !Array.isArray(result.passages) || result.passages.length > 20) return {state:"unverified"};
    const edition = result.editions[0];
    const passage = result.passages.find(row => row?.selected === true && row.documentId === edition.id &&
      row.article === "176의2" && row.paragraph === 6 && row.locationLevel === "paragraph" &&
      typeof row.text === "string" && row.text.startsWith("⑥ 주권상장법인은 사업연도 개시일부터 6개월이 되는 날") &&
      row.text.includes("이사회의 승인을 받아야 한다"));
    const article = Array.isArray(edition.articles) ? edition.articles.find(row => row?.code === "176의2") : undefined;
    if (!passage || !article || !/^cd-\d+$/u.test(edition.id) || edition.future ||
        !/^[a-f0-9]{64}$/u.test(article.digest) || passage.articleDigest !== article.digest ||
        !/^[a-f0-9]{64}$/u.test(passage.sha256) || typeof passage.xpath !== "string" || !passage.xpath.startsWith("/html/body/"))
      return {state:"unverified"};
    const cited = new URL(passage.url);
    const identity = new URL(edition.noticeUrl);
    if (cited.origin !== "https://www.law.go.kr" || cited.pathname !== "/LSW/lsInfoR.do" ||
        !cited.hash.startsWith("#:~:text=") || cited.href.split("#",1)[0] !== identity.href ||
        cited.searchParams.get("efYd") !== edition.effectiveOn.replaceAll("-","")) return {state:"unverified"};
    return {state:"matched",asOf,checkedThrough:result.checkedThrough,editionId:edition.id,effectiveOn:edition.effectiveOn,
      articleDigest:article.digest,source:{label:"국가법령정보센터 · 제176조의2 제6항",url:cited.href,excerpt:passage.text,
        xpath:passage.xpath,sha256:passage.sha256}};
  } catch (error) {
    if (signal.aborted) throw error;
    return {state:"unavailable"};
  }
}

async function reviewApplicableForm(asOf:string,endpoint:URL,signal:AbortSignal,request:typeof fetch):Promise<TreasuryFormObservation> {
  try {
    const response = await request(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},signal,
      body:JSON.stringify({question:`${asOf} 기준 금감원 기업공시서식 작성기준 제3-4-2조 미교환 교환사채 별도 행 원문`})});
    if (!response.ok) return {state:"unavailable"};
    const result = await response.json() as FormResponse | null;
    if (result?.state === "outside_snapshot" || result?.refresh === "previous") return {state:"unavailable"};
    const expected = formReviewAt(bundledFormReview,asOf).active;
    const official = expected?.sections["3-4-2"];
    if (result?.asOf !== asOf || !/^\d{4}-\d{2}-\d{2}$/u.test(result.checkedThrough) || result.checkedThrough < asOf ||
        result.state !== "evidence" || !expected || !official || !Array.isArray(result.editions) ||
        result.editions.length !== 1 || result.editions[0].id !== expected.id ||
        result.editions[0].effectiveOn !== expected.effectiveOn || !Array.isArray(result.passages) || result.passages.length > 20)
      return {state:"unverified"};
    const proof = result.passages.find(row => row?.selected && row.documentId===expected.id && row.article==="3-4-2" &&
      row.sectionDigest===official.textSha256 && row.sha256===expected.files.text.sha256 && Number.isSafeInteger(row.page) &&
      row.page>=official.page && row.page<=official.endPage && row.url===expected.files.text.url+"#page="+row.page &&
      typeof row.text==="string" && /교환청구되지않은.{0,200}별도의행/.test(row.text.replace(/\s/gu,"")) &&
      Array.isArray(row.pdf?.boxes) && row.pdf.boxes.length>0);
    if (!proof) return {state:"unverified"};
    return {state:"matched",asOf,effectiveOn:expected.effectiveOn,source:{
      label:`금감원 ${expected.effectiveOn} 시행본 · 제3-4-2조 PDF ${proof.page}쪽`,url:proof.url,
      sha256:proof.sha256,excerpt:proof.text}};
  } catch (error) {
    if (signal.aborted) throw error;
    return {state:"unavailable"};
  }
}

function readSearch(value: unknown, target: TreasuryWorkflowSearchTarget) {
  const result = value as {asOf?:unknown;passages?:TreasuryPassage[];refresh?:unknown} | null;
  if (result?.asOf !== target.asOf || !Array.isArray(result.passages) || result.passages.length > 20 ||
      !result.passages.every(row => row?.company === "종근당" && row.receipt === target.receipt &&
        row.periodEnd === "2026-06-30" && typeof row.publishedOn === "string" && row.publishedOn <= target.asOf &&
        row.sha256 === target.sha256 && typeof row.id === "string" && /^[a-f0-9]{24}$/u.test(row.id) &&
        Array.isArray(row.verifiedRows) && row.verifiedRows.every(proof => proof && typeof proof.field === "string" &&
          typeof proof.xpath === "string" && typeof proof.url === "string" && proof.url.startsWith(
            "https://dart.fss.or.kr/report/viewer.do?rcpNo=" + target.receipt + "&")) &&
        typeof row.selected === "boolean")) return {conflict:true as const};
  const selected = result.passages.filter(row => row.selected);
  const required = target.initial ? initialRequired : correctedRequired;
  const proofs = selected.flatMap(row => row.verifiedRows ?? []);
  const matched = [...required].every(([field,xpath]) => proofs.some(row => row.field === field && row.xpath === xpath));
  return {conflict:false as const,matched,count:selected.length,
    refresh:result.refresh === "previous" ? "previous" as const : "current" as const};
}

async function searchDartRows(target: TreasuryWorkflowSearchTarget, endpoint: URL, signal: AbortSignal, request: typeof fetch): Promise<TreasuryWorkflowSearchObservation> {
  const attempts = target.initial ? [
    "자기주식 수, 보유비율, 처분간주 0% 비율, 생략 근거, 교환청구기간을 확인해줘.",
    "자기주식 보유수량과 자기주식 보유비율, 처분한 것으로 본 보유비율, 상세표 생략 사유, 교환청구기간을 찾아줘.",
  ] : [
    "상세 자기주식 보유현황 합계와 보유현황에만 적힌 교환사채 권리행사 가능기간을 확인해줘.",
    "상세 보유현황 총계와 보유현황에만 있는 교환사채 권리행사 종료일을 찾아줘.",
  ];
  for (const [index,text] of attempts.entries()) {
    const count = index + 1;
    try {
      const response = await request(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},signal,
        body:JSON.stringify({question:`종근당 2026년 반기보고서 접수번호 ${target.receipt} ${text}`,asOf:target.asOf,issuer:"종근당"})});
      if (!response.ok) return {receipt:target.receipt,state:"unavailable",attempts:count,selected:0};
      const result = readSearch(await response.json(),target);
      if (result.conflict) return {receipt:target.receipt,state:"conflict",attempts:count,selected:0};
      if (result.matched || count === attempts.length) return {receipt:target.receipt,state:result.matched ? "matched" : "partial",
        attempts:count,selected:result.count,refresh:result.refresh};
    } catch (error) {
      if (signal.aborted) throw error;
      return {receipt:target.receipt,state:"unavailable",attempts:count,selected:0};
    }
  }
  throw new Error("missing_treasury_search_attempt");
}

function checkRevision(item: FilingRevision, registered: typeof registeredCorrections[number]) {
  const attachment = item.evidence.changes.find(change => change.scope === "treasury_attachment");
  const body = item.evidence.changes.find(change => change.scope === "treasury_body");
  const attachmentMirror = attachment && matchingKindRevisionRow(attachment.table);
  const bodyMirror = body && matchingKindRevisionRow(body.table);
  return item.evidence.initialReceipt === ckdTreasuryInitialReceipt && item.publishedOn === ckdTreasuryCorrectionDate &&
    attachmentMirror?.kindReceipt === registered.kindReceipt && attachmentMirror.kindPublishedAt === registered.kindTime &&
    bodyMirror?.kindReceipt === registered.kindReceipt && body?.correctedBody?.sha256 === ckdTreasuryBody.corrected.sha256;
}

async function reviewRevisionSnapshot(query: TreasuryWorkflowQuery, targets: TreasuryWorkflowSearchTarget[], url: URL, signal: AbortSignal,
  request: typeof fetch): Promise<Omit<TreasuryWorkflowObservation,"searches">> {
  try {
    const response = await request(url,{signal});
    if (!response.ok) return {revisions:[]};
    const snapshot = parseRevisionSnapshot(await response.json());
    const family = snapshot.items.filter(item => item.company === "ckd" && item.periodEnd === "2026-06-30" &&
      item.evidence.initialReceipt === ckdTreasuryInitialReceipt);
    const revisions = targets.filter(target => !target.initial).map(target => {
      const registered = registeredCorrections.find(row => row.receipt === target.receipt);
      const filing = snapshot.items.find(item => item.receipt === target.receipt);
      return {receipt:target.receipt,state:!filing ? "missing" as const : registered && family.includes(filing) && checkRevision(filing,registered)
        ? "matched" as const : "conflict" as const};
    });
    const isVisible = (item: FilingRevision) => query.asOf && (item.publishedOn < query.asOf || item.publishedOn === query.asOf &&
      (!query.minute || (revisionKindPublishedAt(item) ?? "24:00") <= query.minute));
    const newer = family.filter(item => (item.publishedOn > ckdTreasuryCorrectionDate ||
      (item.publishedOn === ckdTreasuryCorrectionDate && !registeredCorrections.some(row => row.receipt === item.receipt))) && isVisible(item))
      .sort((a,b) => b.publishedOn.localeCompare(a.publishedOn) || b.receipt.localeCompare(a.receipt))[0];
    return {revisions,revisionThrough:snapshot.through,newer:newer && {receipt:newer.receipt,publishedOn:newer.publishedOn}};
  } catch (error) {
    if (signal.aborted) throw error;
    return {revisions:[]};
  }
}

function centralLaw(result: Result | undefined, asOf: string): TreasuryLawObservation {
  const signed = result?.rows.find(row => row.article === "176의2" && Number(row.location.paragraph) === 6 &&
    !row.location.item && row.content_kind === "official_text");
  const official = result?.official_rule;
  const verified = official?.rows.find(row => row.excerpt.startsWith("⑥ 주권상장법인은 사업연도 개시일부터"));
  const excerpt = signed?.body ?? verified?.excerpt;
  const articleDigest = signed?.location.article_sha256 ?? official?.article_sha256;
  const editionId = signed?.version_id ?? official?.version_id;
  const effectiveOn = signed?.effective_on ?? official?.effective_on;
  const url = signed?.source_url ?? verified?.url;
  const sha256 = signed?.source_sha256 ?? official?.sha256;
  const xpath = signed?.location.xpath ?? verified?.xpath;
  const checkedThrough = signed ? result?.checked_on : asOf;
  if (!excerpt?.startsWith("⑥ 주권상장법인은 사업연도 개시일부터") ||
      !excerpt.includes("이사회의 승인을 받아야 한다") || !articleDigest || !/^cd-\d+$/u.test(editionId ?? "") ||
      !editionId || !effectiveOn || !checkedThrough || checkedThrough < asOf ||
      !url?.startsWith("https://www.law.go.kr/LSW/") || !sha256 || !xpath) return {state:"unverified"};
  return {state:"matched",asOf,checkedThrough,editionId,effectiveOn,articleDigest,
    source:{label:`${signed ? "중앙 RAG" : "공식 원문 추가 확인"} · 제176조의2 제6항`,url,excerpt,sha256,xpath}};
}

function centralForm(result: Result | undefined, asOf: string): TreasuryFormObservation {
  const edition = formReviewAt(bundledFormReview,asOf).active;
  const section = edition?.sections["3-4-2"];
  if (!edition || !section) return {state:"unverified"};
  const known = (page: number | undefined, url: string | undefined, hash: string | null | undefined, excerpt: string | undefined) =>
    page && page >= section.page && page <= section.endPage && url === edition.files.text.url + "#page=" + page &&
    hash === edition.files.text.sha256 && /교환청구되지않은.{0,200}별도의행/u.test(excerpt?.replace(/\s/gu,"") ?? "");
  const signed = result?.rows.find(row => row.version_id === "fss-form:" + edition.id &&
    known(row.location.page,row.source_url,row.source_sha256,row.body));
  const official = result?.official_rule;
  const verified = official?.effective_on === edition.effectiveOn ? official.rows
    .find(row => known(row.page,row.url,official.sha256,row.excerpt)) : undefined;
  const url = signed?.source_url ?? verified?.url;
  if (!url) return {state:"unverified"};
  return {state:"matched",asOf,effectiveOn:edition.effectiveOn,source:{
    label:`${signed ? "중앙 RAG" : "공식 원문 추가 확인"} · 금감원 제3-4-2조 PDF ${signed?.location.page ?? verified?.page}쪽`,
    url,sha256:edition.files.text.sha256,excerpt:signed?.body ?? verified?.excerpt}};
}

async function centralTreasuryEvidence(query: TreasuryWorkflowQuery, targets: TreasuryWorkflowSearchTarget[],
  signal: AbortSignal, base: URL, request: typeof fetch, central: CentralAccess): Promise<TreasuryWorkflowObservation> {
  const asOf = targets[0].asOf;
  const batches = new Set<string>();
  let batchChanged = false;
  async function lookup(path: string, body: object): Promise<Result | undefined> {
    try {
      const response = await request(new URL(path,base),{method:"POST",headers:{"Content-Type":"application/json","X-KDP-CSRF":central.csrf},
        signal,body:JSON.stringify({as_of:asOf,...body})});
      if (response.status === 401 && !signal.aborted) central.onAuthRequired();
      if (!response.ok) return;
      const value = await response.json() as Result;
      batchChanged ||= value.state === "batch_changed";
      if (value.batch_id) batches.add(value.batch_id);
      return value;
    } catch (error) {
      if (signal.aborted) throw error;
    }
  }
  const law = lookup("api/rag/rule-review",{kind:"regulation",series:"capital-decree",article:"176의2",paragraph:"6"});
  const form = lookup("api/rag/rule-review",{kind:"regulation",series:"fss-form",article:"3-4-2",review_focus:"treasury-unexchanged-row"});
  const searchRows = targets.map(async target => {
    const result = await lookup("api/rag/search",{kind:"filing",company:"ckd",receipt:target.receipt,period_end:"2026-06-30"});
    if (!result || result.state === "outside_snapshot") return {receipt:target.receipt,state:"unavailable" as const,attempts:1,selected:0};
    const selected = result.rows.filter(row => row.receipt === target.receipt && row.company_name === "종근당" &&
      row.published_on <= target.asOf && row.source_sha256 === target.sha256 && row.document.authority === "DART");
    const proofs = selected.flatMap(row => row.location.rows ?? []);
    const required = target.initial ? initialRequired : correctedRequired;
    const matched = [...required].every(([field,xpath]) => proofs.some(row => row.field === field && row.xpath === xpath &&
      row.url?.startsWith("https://dart.fss.or.kr/report/viewer.do?rcpNo=" + target.receipt + "&")));
    return {receipt:target.receipt,state:matched ? "matched" as const : "partial" as const,attempts:1,selected:selected.length};
  });
  const revision = targets.some(target => !target.initial)
    ? reviewRevisionSnapshot(query,targets,new URL("data/disclosure-revisions.json",base),signal,request)
    : Promise.resolve({revisions:[]});
  const [searches,revisions,statute,formProof] = await Promise.all([Promise.all(searchRows),revision,law,form]);
  if (batchChanged || batches.size > 1) return {...revisions,searches:targets.map(target => ({
    receipt:target.receipt,state:"conflict",attempts:1,selected:0})),law:{state:"unverified"},form:{state:"unverified"}};
  return {searches,...revisions,law:centralLaw(statute,asOf),form:centralForm(formProof,asOf)};
}

export async function collectTreasuryWorkflowEvidence(query: TreasuryWorkflowQuery, signal: AbortSignal,
  base: URL, request: typeof fetch = fetch, central?: CentralAccess): Promise<TreasuryWorkflowObservation> {
  const targets = treasuryWorkflowSearchTargets(query);
  if (!targets.length) return {searches:[], revisions:[]};
  if (central) return centralTreasuryEvidence(query,targets,signal,base,request,central);
  const law = reviewApplicableLaw(targets[0].asOf,new URL("api/statutory-rule-search",base),signal,request);
  const form = reviewApplicableForm(targets[0].asOf,new URL("api/form-rule-search",base),signal,request);
  const snapshot = targets.some(target => !target.initial)
    ? reviewRevisionSnapshot(query,targets,new URL("data/disclosure-revisions.json",base),signal,request)
    : Promise.resolve({revisions:[]});
  const endpoint = new URL("api/treasury-search",base);
  const searchAll = async () => {
    const searches = [];
    for (const target of targets) searches.push(await searchDartRows(target,endpoint,signal,request));
    return searches;
  };
  const [searches,revisions,rule,formProof] = await Promise.all([searchAll(),snapshot,law,form]);
  return {searches,...revisions,law:rule,form:formProof};
}
