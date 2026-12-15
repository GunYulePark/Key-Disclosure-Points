import type {ChatCompany, ChatDetail, ChatSource} from "./disclosure-library";
import {disclosureCutoff, minuteDisclosureCutoff} from "./disclosure-cutoff-base.mjs";
import {ckdTreasuryBody, ckdTreasuryBodySources, treasuryNotices} from "./disclosure-changes";
import filingHistory from "./treasury-attachment-results.json";
import kindAssetRows from "./group-asset-kind-rows.json";
import kindAttachment from "./treasury-kind-attachment.json";
import {ckdTreasuryCorrectionDate, ckdTreasuryCorrectionVersions,
  ckdTreasuryInitialDetails, ckdTreasuryInitialReceipt, ckdTreasuryKindDocument, ckdTreasuryPostedDocument} from "./treasury-correction-receipts";
import {kindTreasuryCorrectionRows, kindTreasuryCorrectionSource} from "./treasury-kind-corrections.mjs";
import {treasuryRatioOriginals} from "./treasury-ratio";
import revisionKindRows from "./revision-kind-rows.json";
import statutorySources from "../research/statutory-search-sources.json";

export const treasuryWorkflowQuestion = "2026-10-22 기준 종근당 2026년 반기 자기주식보고서가 왜 누락됐어? 기관 공지와 적용 조문, 최초본과 정정본의 원문 행, 수정 위치와 문구 초안, 실제 최초 첨부 접수와 시각을 알려줘.";
export const treasuryWorkflowTitle = "종근당 자기주식보고서 · 공지부터 정정 초안까지";
const initial = filingHistory.cases.find(item => item.initial.receipt === ckdTreasuryInitialReceipt);
const initialKind = kindAssetRows.editions.find(item => item.dartReceipt === ckdTreasuryInitialReceipt);
const amendments = ckdTreasuryCorrectionVersions();
const [proposal, announcement, commencement] = treasuryNotices;
const registeredReceipts = new Set([ckdTreasuryInitialReceipt,initialKind?.kindReceipt,
  ...amendments.flatMap(row => [row.receipt,row.kindReceipt])]);
const [formNotice, regulation, formRows] = commencement.evidence;
const linkedSource = (source: typeof regulation): ChatSource => ({label:`${source.label} · ${source.location}`,url:source.url,excerpt:source.excerpt});
const fragment = (...terms: string[]) => "#:~:text=" + terms.map(term => encodeURIComponent(term).replaceAll("-","%2D")).join(",");
const treasuryDecrees: readonly {effectiveOn:string;publishedOn:string;number:string;sequence:string;articleDigests:Readonly<Record<string,string|null>>}[] =
  statutorySources.families.find(family => family.id === "capital-decree")?.editions ?? [];
const treasuryClauseOpening = "⑥ 주권상장법인은 사업연도 개시일부터 6개월이 되는 날";
const requiredTreasuryClause = treasuryClauseOpening + " 및 사업연도 말일을 기준으로 자기주식을 보유한 경우에는 각각 다음 각 호의 사항이 포함된 자기주식보고서를 작성하여 이사회의 승인을 받아야 한다.";
const initialKindBody = "https://kind.krx.co.kr/external/2026/08/14/002962/20260814010446/11012.htm";
const initialKindSha256 = "8f0ec9aa9d3ca6f015c7bd2323fcf43ba5e78320ab059bc405ae6d76dbbe51f8";
const initialExerciseExcerpt = "시작일 2025년 11월 14일~ 종료일 2030년 09월 14일";
const initialExerciseFragment = fragment("시작일 2025년 11월 14일","종료일 2030년 09월 14일");
const initialExerciseDart: ChatSource = {label:"DART 최초본 교환청구 기간",url:ckdTreasuryBody.initial.url + initialExerciseFragment,
  excerpt:initialExerciseExcerpt,xpath:"/html/body/p[11]",sha256:ckdTreasuryBody.initial.sha256};
const originalSource = (source: ChatSource, xpath: string, anchor: string): ChatSource => ({...source,
  label:source.label.replace(/^DART/u,"KIND"), url:initialKindBody + anchor, xpath,sha256:initialKindSha256});

function sourcesFor(agency: WorkflowQuery["agency"], dart:ChatSource, kind:ChatSource) {
  return agency === "kind" ? {source:kind}: {source:dart,alternative:agency === "both" ? kind : undefined};
}

type WorkflowInput = {
  question: string; companies: readonly ChatCompany[]; outside: boolean; year: string; periods: readonly string[];
  receipts: readonly string[]; titlePeriods: readonly {periodEnd:string | null}[];
};
export type TreasuryWorkflowQuery = {
  asOf?: string; minute?: string; agency: "dart" | "kind" | "both";
  receipts: readonly string[]; initialRequested: boolean; correctionRequested: boolean;
  issue?: string;
};
type WorkflowQuery = TreasuryWorkflowQuery;
export type TreasuryWorkflowSearchTarget = {receipt: string; asOf: string; sha256: string; initial: boolean};
export type TreasuryWorkflowSearchObservation = {
  receipt: string; state: "matched" | "partial" | "unavailable" | "conflict"; attempts: number; selected: number; refresh?: "current" | "previous";
};
export type TreasuryLawObservation = {state:"unavailable"|"unverified"} | {
  state:"matched";asOf:string;checkedThrough:string;editionId:string;effectiveOn:string;
  articleDigest:string;source:ChatSource;
};
export type TreasuryFormObservation = {state:"unavailable"|"unverified"} | {
  state:"matched";asOf:string;effectiveOn:string;source:ChatSource;
};
export type TreasuryWorkflowObservation = {
  searches: TreasuryWorkflowSearchObservation[];
  revisions: {receipt: string; state: "matched" | "missing" | "conflict"}[];
  revisionThrough?: string;
  newer?: {receipt: string; publishedOn:string};
  law?: TreasuryLawObservation;
  form?: TreasuryFormObservation;
};
export type TreasuryWorkflowStep = {
  tool: "rule" | "editions" | "originals" | "attachment" | "draft";
  label: string; reason: string; state: "confirmed" | "partial" | "withheld";
  result: string; elapsedMs: number; sources: ChatSource[];
};
type Stage = {state: TreasuryWorkflowStep["state"]; result: string; details: ChatDetail[]};

const withheld = (label: string, result: string): Stage => ({state:"withheld",result,details:[{label,text:`미확인 · ${result}`}]});

export function treasuryWorkflowLookup(input: WorkflowInput): WorkflowQuery | undefined {
  const text = input.question.normalize("NFKC");
  if (!/자기\s*주식\s*보고서|자사주\s*보고서/u.test(text) ||
      !/초안|수정할\s*(?:위치|문구)|어떻게\s*(?:고치|수정)|고칠\s*(?:위치|문구)/u.test(text) ||
      !/반기|상반기|누락|미첨부|정정/u.test(text)) return;
  const targetIssuer = input.companies.length === 1 && input.companies[0] === "ckd" ||
    input.companies.length === 0 && input.receipts.length > 0 && input.receipts.every(receipt => registeredReceipts.has(receipt));
  if (input.outside || !targetIssuer) return;
  const standard = disclosureCutoff(text);
  const timed = standard.state === "invalid" && standard.reason === "intraday" ? minuteDisclosureCutoff(text) : undefined;
  const cutoff = timed?.cutoff ?? standard;
  const kind = /\bkind\b|거래소/iu.test(cutoff.text) || input.receipts.some(receipt =>
    receipt === initialKind?.kindReceipt || amendments.some(edition => edition.kindReceipt === receipt));
  const dart = /\bdart\b|금감원\s*전자공시/iu.test(cutoff.text) || input.receipts.some(receipt =>
    receipt === ckdTreasuryInitialReceipt || amendments.some(edition => edition.receipt === receipt));
  const query: WorkflowQuery = {agency:kind === dart ? "both" : kind ? "kind" : "dart",receipts:input.receipts,
    initialRequested:/최초\s*(?:본|공시|제출)|기존\s*공시|정정\s*전/u.test(cutoff.text),
    correctionRequested:/정정\s*(?:본|판본)|정정\s*후|정정\s*비교/u.test(cutoff.text)};
  if (cutoff.state !== "dated" && cutoff.state !== "none") return {...query,issue:"조회 기준일을 연·월·일 하나로 지정해 주세요."};
  if (timed && query.agency === "dart") return {...query,issue:"DART의 분 단위 공개 시각은 이 사례에서 미확인입니다. KIND 시각 또는 날짜로 조회해 주세요."};
  const cleanYear = /(?<!\d)(20\d{2})\s*년(?:도)?\s*(?:반기|상반기)/u.exec(cutoff.text)?.[1];
  if ((cleanYear && cleanYear !== "2026") || (!timed && input.year && input.year !== "2026") ||
      input.periods.some(period => period !== "반기") || /하반기/u.test(cutoff.text) ||
      input.titlePeriods.some(period => period.periodEnd !== "2026-06-30")) {
    return {...query,issue:"등록된 사례는 종근당 2026년 반기보고서입니다. 요청한 결산기의 규정 적용과 원문은 미확인입니다."};
  }
  return {...query,asOf:cutoff.state === "dated" ? cutoff.date : filingHistory.checkedOn, minute:timed?.minute};
}

function lookupRules(asOf: string, observed?: TreasuryLawObservation, form?:TreasuryFormObservation) {
  const issued = asOf >= announcement.date;
  const effective = asOf >= commencement.date;
  const details: ChatDetail[] = [];
  if (asOf >= proposal.date && !issued) details.push({label:"기관 공지 · 입법예고",text:`${proposal.date} 금융위가 개정안을 예고했습니다.`,source:linkedSource(proposal.evidence[0])});
  if (issued) details.push({label:"기관 공지 · 금융위",text:`${announcement.date} 국무회의 의결 안내에서 자기주식을 보유하는 상장회사로 공시 범위를 확대하고 6월 30일 시행을 예고했습니다.`,source:linkedSource(announcement.evidence[0])});
  if (!effective) {
    const pending = withheld("개정 규정 적용", "이 조회 시점에는 개정 규정이 시행되기 전입니다.");
    return {...pending,effective,details:[...details,...pending.details]};
  }
  details.push({label:"시행 · 금감원 작성기준",text:`${commencement.date} 개정 서식이 게시·시행됐습니다.`, source:linkedSource(formNotice)});
  const introduced = treasuryDecrees.find(edition => edition.effectiveOn === commencement.date);
  const observedThrough = observed?.state === "matched" && observed.asOf === asOf && observed.checkedThrough >= asOf ? observed : undefined;
  const applicable = observedThrough || asOf <= statutorySources.reviewedThrough ? treasuryDecrees.filter(edition =>
    edition.publishedOn <= asOf && edition.effectiveOn <= asOf).at(-1) : undefined;
  const introducedDigest = introduced?.articleDigests["176의2"];
  if (!applicable || !introducedDigest || applicable.articleDigests["176의2"] !== introducedDigest || observed?.state === "unverified" ||
      observedThrough && (observedThrough.editionId !== "cd-"+applicable.number || observedThrough.effectiveOn !== applicable.effectiveOn ||
        observedThrough.articleDigest !== introducedDigest)) {
    const pending = withheld("조회일 적용 조문", "이 조회일의 자본시장법 시행령 제176조의2 제6항 원문과 적용 범위를 확보하지 못했습니다.");
    return {...pending,effective,details:[...details,...pending.details]};
  }
  const law = new URL("https://www.law.go.kr/LSW/lsInfoR.do");
  law.search = new URLSearchParams({lsiSeq:applicable.sequence,chrClsCd:"010202",
    efYd:applicable.effectiveOn.replaceAll("-",""),ancYnChk:"0",urlMode:"lsInfoP"}).toString();
  if (observedThrough && !observedThrough.source.url.startsWith(law.href + "#:~:text=")) {
    const pending = withheld("조회일 적용 조문", "검색 결과의 원문 링크와 조회일 판본이 일치하지 않습니다.");
    return {...pending,effective,details:[...details,...pending.details]};
  }
  details.push({label:"6월 30일 개정 조문",text:"자본시장법 시행령 제176조의2 제6항의 발행주식총수 1% 요건이 삭제됐습니다.",
      source:{...linkedSource(regulation),url:filingHistory.ruleSources[0].url}},
    {label:"조회일 적용 조문",text:`${applicable.effectiveOn} 시행 대통령령 제${applicable.number}호의 제176조의2 제6항입니다.`,
      source:observedThrough?.source ?? {label:"국가법령정보센터 · 제176조의2 제6항",url:law.href + fragment(treasuryClauseOpening),excerpt:requiredTreasuryClause}});
  if (form?.state === "unverified") {
    const pending = withheld("조회일 적용 서식","조회일의 금감원 작성지침 판본과 원문을 확인할 수 없습니다.");
    return {...pending,effective,details:[...details,...pending.details]};
  }
  details.push({label:"작성지침 · 별도 행",text:"작성기준일까지 교환 청구되지 않은 대상 자기주식은 보유현황에 포함해 별도 행에 기재합니다.",
    source:form?.state === "matched" && form.asOf === asOf ? form.source : linkedSource(formRows)});
  return {effective,state:"confirmed" as const,result:`6월 23일 의결 안내, 6월 30일 변경 내용과 조회일 적용 조문(${applicable.effectiveOn} 시행)을 확인했습니다.`
    + (observedThrough ? ` 법령 검색 확인 범위는 ${observedThrough.checkedThrough}까지입니다.` : ""),details};
}

export function treasuryWorkflowSearchTargets(query: WorkflowQuery): TreasuryWorkflowSearchTarget[] {
  if (!query.asOf || query.issue) return [];
  const {selected,selectedInitial,unverified} = lookupEditions(query,query.asOf);
  if (unverified) return [];
  return [
    ...(selectedInitial ? [{receipt:ckdTreasuryInitialReceipt,asOf:query.asOf,sha256:ckdTreasuryBody.initial.sha256,initial:true}] : []),
    ...selected.map(row => ({receipt:row.receipt,asOf:query.asOf!,sha256:ckdTreasuryBody.corrected.sha256,initial:false})),
  ];
}

function lookupEditions(query: WorkflowQuery, asOf: string) {
  const visibleAt = (day: string, time?: string) => day < asOf || day === asOf && (!query.minute || Boolean(time && time <= query.minute));
  const visibleInitial = initial && visibleAt(initial.initial.date,initialKind?.publishedAt);
  const visible = amendments.filter(row => visibleAt(ckdTreasuryCorrectionDate,row.kindTime));
  const invalidReceipt = query.receipts.some(receipt => !registeredReceipts.has(receipt));
  const specifiedInitial = query.receipts.includes(ckdTreasuryInitialReceipt) || Boolean(initialKind && query.receipts.includes(initialKind.kindReceipt));
  const selected = invalidReceipt ? [] : query.receipts.length ? visible.filter(row => query.receipts.includes(row.receipt) || query.receipts.includes(row.kindReceipt)) : visible.slice(-1);
  const selectedInitial = Boolean(!invalidReceipt && visibleInitial && (!query.receipts.length || specifiedInitial || query.initialRequested));
  const expectedCorrections = query.receipts.filter(receipt => receipt !== ckdTreasuryInitialReceipt && receipt !== initialKind?.kindReceipt);
  const unverified = invalidReceipt || (specifiedInitial && !selectedInitial) || expectedCorrections.some(receipt =>
    !selected.some(row => row.receipt === receipt || row.kindReceipt === receipt));
  const details: ChatDetail[] = [];
  if (unverified) details.push({label:"지정한 접수",text:"미확인 · 회사·보고기간 또는 조회 시각에 맞지 않는 접수가 있습니다."});
  if (selectedInitial && initial) details.push({label:"최초본",text:`${initial.initial.date} · DART ${ckdTreasuryInitialReceipt}${initialKind ? ` · KIND ${initialKind.publishedAt} ${initialKind.kindReceipt}` : ""}`});
  if (selected.length && !query.receipts.length) details.push({label:"기준시점까지 공개된 정정",text:visible.map(row =>
    `KIND ${row.kindTime} ${row.kindReceipt} ⇄ DART ${row.receipt}`).join(" · ")});
  for (const edition of selected) details.push({label:query.receipts.length ? "지정한 정정본" : "대조에 선택한 정정본",
    text:`${ckdTreasuryCorrectionDate} · KIND ${edition.kindTime} ${edition.kindReceipt} · 대응 DART ${edition.receipt}`});
  if (!selected.length && (!query.receipts.length || query.correctionRequested)) {
    details.push({label:"정정본",text:"미확인 · 조회 시점까지 선택할 수 있는 정정본이 없습니다."});
  }
  const found = selectedInitial || selected.length > 0;
  if (!found && !unverified) details.push({label:"최초본",text:"미확인 · 최초본은 조회 시점 이후에 공개됐습니다."});
  return {selected,selectedInitial,unverified,state:!found ? "withheld" as const : !selected.length || unverified ? "partial" as const : "confirmed" as const,
    result:selected.length ? "공개 시점과 접수를 대조해 정정 본문의 판본을 선택했습니다." : found ? "최초본을 확인했습니다. 이 시점에서 선택한 정정본은 없습니다." : "조회 조건에 해당하는 판본을 확인하지 못했습니다.",details};
}

function checkOriginalRows(query: WorkflowQuery, asOf: string, editions: ReturnType<typeof lookupEditions>, observed?: TreasuryWorkflowObservation) {
  const details: ChatDetail[] = [];
  let shares: number | undefined;
  let ratio: string | undefined;
  let omission: ChatSource | undefined;
  let holding: ChatSource | undefined;
  const periods = new Map<string, {start:string; end:string; source:ChatSource}>();
  const fixedValues = new Set<string>();
  const mismatched = new Set([...(observed?.searches ?? []),...(observed?.revisions ?? [])]
    .filter(check => check.state === "conflict").map(check => check.receipt));
  if (editions.selectedInitial && !mismatched.has(ckdTreasuryInitialReceipt) && initial?.initialAsOf?.stockSource?.sha256 === ckdTreasuryBody.initial.sha256) {
    const [count, omitted] = ckdTreasuryBodySources("initial");
    const metrics = treasuryRatioOriginals(ckdTreasuryInitialReceipt);
    shares = initial.initialAsOf.shares ?? undefined;
    ratio = metrics?.stock_ratio?.value;
    const countDart = {...count,xpath:"/html/body/table[2]/tbody/tr[9]",sha256:ckdTreasuryBody.initial.sha256};
    const omitDart = {...omitted,xpath:"/html/body/p[11]",sha256:ckdTreasuryBody.initial.sha256};
    const countSources = sourcesFor(query.agency,countDart,originalSource(countDart,"/html/body/table[19]/tbody/tr[9]",fragment("Ⅴ. 자기주식수","626,712")));
    const omissionSources = sourcesFor(query.agency,omitDart,originalSource(omitDart,"/html/body/p[62]",fragment("자기주식 보유현황 기재를 생략합니다.")));
    omission = omissionSources.source;
    holding = countSources.source;
    if (shares !== undefined) {
      details.push({label:"최초본 · I.4 주식총수 표",text:`자기주식 ${shares.toLocaleString("ko-KR")}주`,...countSources});
      if (ratio) fixedValues.add(`${shares}:${ratio}`);
    }
    const ratioRow = metrics?.stock_ratio;
    if (ratioRow) {
      const dart = {label:"DART 최초본 보유비율 행",...ratioRow,sha256:ckdTreasuryBody.initial.sha256};
      details.push({label:"최초본 · 총수 표의 보유비율",text:`${ratioRow.value}%`,
        ...sourcesFor(query.agency,dart,originalSource(dart,"/html/body/table[19]/tbody/tr[11]",fragment("Ⅶ. 자기주식 보유비율","4.54")))});
    }
    const deemed = metrics?.stock_deemed_ratio;
    if (deemed) {
      const dart = {label:"DART 최초본 처분간주 주석",...deemed,sha256:ckdTreasuryBody.initial.sha256};
      details.push({label:"최초본 · 처분간주 주석",text:`교환 대상분을 처분한 것으로 본 주석은 ${deemed.value}%를 기재했습니다.`,
        ...sourcesFor(query.agency,dart,originalSource(dart,"/html/body/p[56]",fragment("'Ⅶ. 자기주식 보유비율'은 0% 입니다.")))});
    }
    details.push({label:"최초본 · 생략 근거",text:"I.4 ‘바. 자기주식 보유현황’에서 종전 1% 기준을 들어 상세 기재를 생략했습니다. 내부에서 누락이 발생한 경위는 미확인입니다.",...omissionSources});
    const exercise = sourcesFor(query.agency,initialExerciseDart,originalSource(initialExerciseDart,"/html/body/p[62]",initialExerciseFragment));
    periods.set("2025-11-14~2030-09-14",{start:"2025-11-14",end:"2030-09-14",source:exercise.source});
    details.push({label:"최초본 · 교환청구 기간",text:initialExerciseExcerpt,...exercise});
    const initialAttachment = ckdTreasuryInitialDetails(asOf)[1];
    if (initialAttachment) details.push(query.agency === "kind" ? {...initialAttachment,source:undefined} : initialAttachment);
  }
  for (const edition of editions.selected.filter(row => !mismatched.has(row.receipt))) {
    const mirror = kindTreasuryCorrectionSource(edition.kindReceipt);
    const mapped = kindTreasuryCorrectionRows(edition.kindReceipt);
    for (const row of mapped) {
      const kind = {label:`KIND ${row.label} · ${edition.kindReceipt}`,url:row.url,xpath:row.xpath,excerpt:row.excerpt,sha256:mirror?.sha256};
      const table = revisionKindRows.find(item => item.dartReceipt === edition.receipt &&
        item.kindReceipt === edition.kindReceipt && item.kindXPath === row.xpath);
      const byField: Record<string, ChatSource | undefined> = {
        treasury_attachment:table && {...edition.correction,xpath:table.dartXPath,sha256:table.dartSha256},
        treasury_body:table && {label:"DART 정정표의 본문 변경 행",url:edition.correction.url.split("#")[0] + new URL(row.url).hash,
          excerpt:row.excerpt,xpath:table.dartXPath,sha256:table.dartSha256},
        treasury_stock_total:{...edition.bodyCount,xpath:"/html/body/table[8]/tbody/tr[7]",sha256:ckdTreasuryBody.corrected.sha256},
        treasury_exercise_period:{...edition.body,xpath:"/html/body/p[12]",sha256:ckdTreasuryBody.corrected.sha256},
      };
      const dart = byField[row.field];
      const source = query.agency === "kind" ? kind : dart ?? kind;
      const alternative = query.agency === "dart" ? undefined : source === kind ? dart : kind;
      details.push({label:`${edition.kindTime} 대응 정정 · ${row.label}`,text:row.text,source,alternative});
      if (row.field === "treasury_stock_total") {
        const match = /보통주 ([\d,]+)주 · 발행주식총수 대비 (\d+(?:\.\d+)?)%/u.exec(row.text);
        if (match) {
          shares = Number(match[1].replaceAll(",",""));
          ratio = match[2];
          holding = source;
          fixedValues.add(`${shares}:${ratio}`);
        }
      }
      if (row.field === "treasury_exercise_period") {
        const [start,end] = row.text.split("~");
        if (/^\d{4}-\d\d-\d\d$/u.test(start) && /^\d{4}-\d\d-\d\d$/u.test(end)) periods.set(row.text,{start,end,source});
      }
    }
  }
  if (observed?.searches.length) details.push({label:"검색·검증 기록",text:observed.searches.map(search => {
    const status = search.state === "matched" ? `하이브리드 검색 · 선택 청크 ${search.selected}개${search.refresh === "previous" ? " · 마지막 정상 인덱스" : ""}`
      : search.state === "conflict" ? "등록 원문과 해시 또는 범위 불일치 · 답변에 사용하지 않음"
      : `저장 원문 행으로 대조${search.attempts > 1 ? " · 같은 접수에서 검색 조건을 좁혀 재시도" : ""}`;
    return `${search.receipt} ${status}`;
  }).join(" · ")});
  if (mismatched.size) details.push({label:"원문 불일치",text:`미확인 · 접수 ${[...mismatched].join(", ")}의 등록 원문과 실행 결과가 일치하지 않습니다.`});
  const valueConflict = fixedValues.size > 1 || periods.size > 1;
  const conflicts = valueConflict || mismatched.size > 0;
  if (valueConflict) details.push({label:"판본 간 값의 대조",text:"미확인 · 수량, 보유비율 또는 행사기간이 일치하지 않습니다."});
  const status = holding ? {state:conflicts ? "partial" as const : "confirmed" as const,
    result:"검증이 일치한 원문 행을 표시했습니다.",details} :
    {...withheld("공시 원문", "지정한 범위에서 근거 행을 확인할 수 없습니다."),details:[...details,{label:"공시 원문",text:"미확인"}]};
  return {shares,ratio,holding,omission,exercise:periods.size === 1 ? periods.values().next().value : undefined,conflicts,...status};
}

function checkAttachment(query: WorkflowQuery, asOf: string, editions: ReturnType<typeof lookupEditions>, observed?: TreasuryWorkflowObservation): Stage {
  const availableOn = kindAttachment.postedOn;
  const comparable = editions.selected.filter(edition => !observed?.revisions.some(row => row.receipt === edition.receipt && row.state === "conflict") &&
    !observed?.searches.some(row => row.receipt === edition.receipt && row.state === "conflict"));
  const canShowSeparate = !editions.unverified && !query.receipts.length &&
    (asOf > availableOn || asOf === availableOn && !query.minute) && comparable.length > 0;
  if (canShowSeparate) {
    const [first] = amendments;
    const firstConflict = [...(observed?.revisions ?? []),...(observed?.searches ?? [])]
      .some(row => row.receipt === first.receipt && row.state === "conflict");
    const earliest: ChatDetail[] = firstConflict ? [] : [{label:"가장 이른 정정표의 첨부 표기",
      text:`KIND ${first.kindTime} ${first.kindReceipt} · 대응 DART ${first.receipt} · 미첨부 → 첨부`,
      ...sourcesFor(query.agency,first.correction,first.correctionKind)}];
    return {state:"partial",result:"정정표의 첨부 표기와 별도 게시 문서를 확인했습니다. 실제 최초 첨부 접수와 시각은 미확인입니다.",details:[
      ...earliest,
      {label:"10월 22일 별도 게시 문서",text:`KIND ${kindAttachment.kindReceipt} · DART와 KIND의 날인본은 같은 이미지입니다. 누적 메뉴에는 최초 첨부 시각이 표시되지 않습니다.`,
        source:query.agency === "kind" ? ckdTreasuryKindDocument : ckdTreasuryPostedDocument,
        alternative:query.agency === "both" ? ckdTreasuryKindDocument : undefined},
      {label:"실제 최초 첨부 접수와 시각",text:"미확인"},
    ]};
  }
  const visibleTable = !editions.unverified && comparable.length > 0;
  return {state:visibleTable ? "partial" : "withheld",result:"실제 최초 첨부 접수와 시각을 확인할 근거가 없습니다.",details:[
    {label:"실제 최초 첨부 접수와 시각",text:visibleTable ? "미확인 · 정정표의 ‘첨부’ 표기만으로 실제 첨부 시점을 확정할 수 없습니다."
      : "미확인 · 조회 범위에서 실제 첨부 이력이 확인되지 않았습니다."},
  ]};
}

function writeDraft(rules: ReturnType<typeof lookupRules>, editions: ReturnType<typeof lookupEditions>, originals: ReturnType<typeof checkOriginalRows>): Stage {
  if (rules.state !== "confirmed" || editions.unverified || originals.conflicts || !originals.holding || originals.shares === undefined) {
    return withheld("수정 문구 초안", "적용 서식과 선택한 공시 본문의 수량·판본이 확인돼야 초안을 작성할 수 있습니다.");
  }
  const {shares,ratio,exercise,omission,holding} = originals;
  const formattedDate = (iso: string) => iso.replace(/^(\d{4})-(\d\d)-(\d\d)$/u,(_,year,month,day) => `${year}년 ${Number(month)}월 ${Number(day)}일`);
  const draft = `당반기말 현재 보통주 ${shares.toLocaleString("ko-KR")}주${ratio ? `(${ratio}%)` : ""}를 보유하고 있습니다.` +
    (exercise ? ` 교환사채 권리행사 가능기간은 ${formattedDate(exercise.start)}부터 ${formattedDate(exercise.end)}까지입니다.` : "");
  return {state:exercise ? "confirmed" : "partial", result:"확인한 값으로 당시 최초본에 넣을 문구를 구성했습니다.",details:[
    {label:"수정 위치와 문구 초안",text:`본문 I.4 ‘바. 자기주식 보유현황’에 “${draft}”를 기재합니다.`,source:holding,alternative:exercise?.source},
    {label:"정정표와 첨부 초안",text:"첨부 파일을 준비한 뒤 정정표에 ‘[첨부] 자기주식보고서 · 미첨부 → 첨부’로 기재합니다.",source:linkedSource(formRows)},
    {label:"초안에 남긴 확인 항목",text:`작성기준일의 미교환 수량은 미확인입니다. 실제 대장과 대사해 별도 행에 기재합니다.${exercise ? "" : " 조회 시점에서 근거를 확보하지 못한 교환사채 행사기간은 초안에 넣지 않았습니다."}`},
    ...(editions.selected.length ? [{label:"정정 후 검토",text:omission ? "선택한 정정 본문에는 보유현황이 기재돼 있습니다. 위 초안은 최초본의 수정 사항을 설명합니다."
      : "선택한 정정 본문에는 보유현황이 기재돼 있습니다. 초안은 해당 판본의 공개 내용을 정리한 것입니다."}] : []),
  ]};
}

export function runTreasuryWorkflow(query: WorkflowQuery, observed?: TreasuryWorkflowObservation) {
  const asOf = query.asOf;
  if (query.issue || !asOf) return {title:treasuryWorkflowTitle,details:[{label:"검토 범위",text:query.issue ?? "조회 기준일 미확인"}],trace:[],asOf,minute:query.minute};
  const trace: TreasuryWorkflowStep[] = [];
  function execute<T extends Stage>(tool: TreasuryWorkflowStep["tool"], label: string, reason: string, operation: () => T): T {
    const start = performance.now();
    const value = operation();
    const sources = new Map(value.details.flatMap(detail => [detail.source,detail.alternative]).flatMap(source => source ? [[source.url,source] as const] : []));
    trace.push({tool,label,reason,state:value.state,result:value.result,elapsedMs:Math.round((performance.now()-start)*100)/100,sources:[...sources.values()]});
    return value;
  }
  const rules = execute("rule","기관 공지와 적용 조문 조회","작성 기준의 시행일과 서식의 적용 범위를 확인합니다.",() => lookupRules(asOf,observed?.law,observed?.form));
  const editions = execute("editions","공시 판본 선택","조회 기준일·시각과 지정 접수로 당시 공개된 판본을 고릅니다.",() => {
    const result = lookupEditions(query,asOf);
    if (!observed?.newer || query.receipts.length) return result;
    return {...result,selected:[],unverified:true,state:"partial" as const,
      result:"이 사례보다 나중에 공개된 정정 후보가 있습니다. 새 판본의 원문 검증을 보류했습니다.",
      details:[...result.details.filter(row => row.label !== "대조에 선택한 정정본"),
        {label:"후속 정정 후보",text:`${observed.newer.publishedOn} · ${observed.newer.receipt} · 해당 원문 행 미확인`} ]};
  });
  const originals = execute("originals","공시 원문 행 대조","최초본의 생략 문구와 정정본의 본문·정정표를 확인합니다.",() => checkOriginalRows(query,asOf,editions,observed));
  const attachment = execute("attachment","실제 첨부 이력 확인","정정표의 기재와 별도 첨부의 실제 공개 근거를 확인합니다.",() => checkAttachment(query,asOf,editions,observed));
  const draft = execute("draft","확인한 근거로 초안 작성","적용 조문과 원문 행에서 확인한 내용만 초안에 반영합니다.",() => writeDraft(rules,editions,originals));
  const details = [...rules.details,...editions.details,...originals.details,...draft.details,...attachment.details];
  if (asOf > filingHistory.checkedOn) details.unshift({label:"원문 확인 범위",text:`${filingHistory.checkedOn}까지 검증한 원문을 사용합니다. 이후 변경은 미확인입니다.`});
  return {title:treasuryWorkflowTitle,details,trace,asOf,minute:query.minute,sections:[
    {id:"rules",label:"기관 공지와 시행 규정",details:rules.details},
    {id:"filings",label:"선택한 공시 판본",details:editions.details},
    {id:"draft",label:"수정 위치와 문구 초안",details:draft.details},
    {id:"attachment",label:"첨부 확인과 판단 보류",details:attachment.details},
    {id:"rows",label:"원문 행과 발췌",details:originals.details},
  ]};
}
