import status from "./kyongbo-suspension-status.json";
import coverageGazette from "./kyongbo-coverage-gazette.json";
import type {ChatDetail} from "./disclosure-library";
import type {RevisionSource} from "./revision-review";
import {kyongboSuspensionLookup, matchesRevisionPublication, revisionPublicationScope} from "./revision-query-base.mjs";
import {kbSuspension} from "./kyongbo-filings";
import {disclosureCompanyNames} from "./disclosure-query-base.mjs";
import {asksForKyongboCoverage,asksForKyongboGazette,asksForKyongboInstitutions,kyongboCoverageAttachments,kyongboCoverageMerits,kyongboCoverageScope,kyongboCourtStatus,
  kyongboGazetteProduct,kyongboGazetteRule,kyongboGazetteScope,kyongboInstitutionNotices,kyongboInstitutionScope,
  kyongboPermitCountEvidence,kyongboServiceEvidence} from "./kyongbo-court-query.mjs";
export {kyongboCourtStatus,kyongboInstitutionNotices,kyongboPermitCountEvidence,kyongboServiceEvidence} from "./kyongbo-court-query.mjs";

export const kyongboSuspensionReport = {receipt:status.receipt, publishedOn:status.publishedOn, periodEnd:status.periodEnd, sha256:status.sha256};
export const kyongboCourtUnconfirmed = "두 공시의 표기가 다릅니다. 실제 심급과 본안 결과는 미확인입니다.";
export const kyongboCourtConflictUnconfirmed = "두 공시가 심급을 다르게 기재한 이유와 항소심 본안 결과는 미확인입니다.";

const priorCourtExcerpt = "대전청 행정처분에 대한 취소 소송(엘도코프캡슐 등 23개 품목) | 집행정지 결정 및 1심 진행중";
const priorCourtAnchor = "#:~:text=" + ["엘도코프캡슐", "1심 진행중"].map(encodeURIComponent).join(",");
export function kyongboInstitutionForRevision(receipt: string, asOf?: string) {
  return Object.values(status.correction.filings).some(filing => filing.receipt === receipt)
    ? kyongboInstitutionNotices.filter(notice => notice.date > status.correction.publishedOn && (!asOf || notice.date <= asOf)) : [];
}

export function kyongboCoverageForRevision(receipt: string, asOf?: string) {
  return Object.values(status.correction.filings).some(filing => filing.receipt === receipt) &&
    kyongboCoverageAttachments.every(attachment => !asOf || attachment.publishedOn <= asOf) ? kyongboCoverageAttachments : [];
}

export function kyongboGazetteForRevision(receipt:string,asOf?:string) {
  return Object.values(status.correction.filings).some(filing => filing.receipt === receipt) &&
    (!asOf || asOf >= coverageGazette.attachment.publishedOn) ? {rule:kyongboGazetteRule,product:kyongboGazetteProduct} : undefined;
}

export function kyongboInstitutionDetails(text: string, companies: string[], asOf: string, canCompareReports: boolean): ChatDetail[] {
  if (asksForKyongboGazette(text)) {
    const {rule,product,comparison,unavailable} = kyongboGazetteScope(text,companies,asOf);
    const merits = rule ? kyongboCoverageMerits(text,asOf) : undefined;
    return [...(rule ? [kyongboGazetteRule] : []),...(product ? [kyongboGazetteProduct] : []),...(comparison?.rows ?? []),
      ...(comparison?.unavailable ? [{label:"요청한 목록",text:"조회일까지 요청한 병원협회 연장 목록은 미확인입니다."}] : []),
      ...(merits?.condition ? [merits.condition] : []),
      ...(merits ? [{label:"항소심 본안과 종료일",text:"항소심 본안 판결과 실제 종료일은 미확인입니다."}] : []),
      ...(!unavailable ? [] : [{label:"급여목록 삭제 고시",text:unavailable === "court_company"
        ? "지정 회사·제품의 급여 삭제 고시 원문은 미확인입니다."
        : unavailable === "coverage_gazette_unpublished" ? "조회일까지 급여목록 삭제 고시 원문은 미확인입니다."
          : "부칙은 확인했습니다. 조회일까지 가스칸정의 별지 5 제품 행은 미확인입니다."}])];
  }
  if (asksForKyongboCoverage(text)) {
    const {rows,unavailable} = kyongboCoverageScope(text,companies,asOf);
    const merits = rows.length ? kyongboCoverageMerits(text,asOf) : undefined;
    return [...rows,...(merits?.condition ? [merits.condition] : []),
      ...(merits ? [{label:"항소심 본안과 종료일",text:"항소심 본안 판결과 실제 종료일은 미확인입니다."}] : []),
      ...(!unavailable ? [] : [{label:"요청한 목록",text:unavailable === 'court_company'
        ? "지정 회사의 급여중지 해제 첨부 목록은 미확인입니다." : "조회일까지 요청한 기관·시점의 급여중지 해제 첨부 목록은 미확인입니다."}])];
  }
  const selection = kyongboInstitutionScope(text,companies,asOf,canCompareReports);
  if (selection.state === "issuer_unverified") return [{label:"대상 회사",text:"지정 회사의 기관 안내 근거는 미확인입니다."}];
  if (selection.state === "notice_unverified") return [{label:"기관 안내 공개일",text:"조회일까지 요청한 기관 안내 원문은 미확인입니다."}];
  return [
    ...(selection.reports ? kyongboCourtDetails("both",true).filter(row => row.source) : []),
    ...selection.notices.flatMap(notice => notice.rows),
    ...(selection.service ? [{label:"DART 회사 공시의 결정문 송달일",
      text:`${status.correction.publishedOn} · 접수 ${kyongboServiceEvidence.receipt}`,source:kyongboServiceEvidence}] : []),
    ...(selection.permit ? [{label:"공시의 허가취소 대상",text:"회사 공시가 산정에 포함한 허가취소 대상은 23개 품목입니다.",source:kyongboPermitCountEvidence}] : []),
    ...(selection.finalUnconfirmed ? [{label:"항소심 본안 결과와 실제 종료일",
      text:"항소심 본안 결과는 미확인입니다. 판결 선고일과 실제 종료일은 미확인입니다."}] : []),
  ];
}

export const kyongboCourtBaseline = [
  {label:"경보제약 반기보고서", publishedOn:"2026-08-14",
    url:"https://dart.fss.or.kr/report/viewer.do?rcpNo=20260814003323&dcmNo=11536681&eleId=79&offset=2004671&length=6366&dtd=dart4.xsd",
    sha256:"327cd580d72760d457747d5c3964da304b0e2ab172df16285ec07a972d8f53fa", xpath:"/html/body/table[1]/tbody/tr[6]"},
  {label:"종근당홀딩스 최초 반기보고서", publishedOn:"2026-08-14",
    url:"https://dart.fss.or.kr/report/viewer.do?rcpNo=20260814003989&dcmNo=11539320&eleId=135&offset=4501390&length=17188&dtd=dart4.xsd",
    sha256:"91e0e9ba7dd14995a8bd10176e28fb43bb4ff722bcd2625c8d058fc126bcba98", xpath:"/html/body/table[3]/tbody/tr[6]"},
  {label:"종근당홀딩스 정정 반기보고서", publishedOn:"2026-10-12",
    url:"https://dart.fss.or.kr/report/viewer.do?rcpNo=20261012000414&dcmNo=11610440&eleId=137&offset=4610350&length=17188&dtd=dart4.xsd",
    sha256:"91e0e9ba7dd14995a8bd10176e28fb43bb4ff722bcd2625c8d058fc126bcba98", xpath:"/html/body/table[3]/tbody/tr[6]"},
].map(({label,publishedOn,url,...proof}) => ({label,publishedOn,source:{...proof,url:url + priorCourtAnchor,excerpt:priorCourtExcerpt}}));

export function kyongboCourtForRevision(receipt: string, asOf?: string) {
  return (receipt === status.anchorReceipt || receipt === "20260930800443") && (!asOf || asOf >= status.publishedOn) ? kyongboCourtStatus : [];
}

export function kyongboCourtLookup(text: string, companies: string[], receipts: string[]): "timeline" | "both" | "hold" | "institutions" | undefined {
  if (asksForKyongboInstitutions(text,receipts)) return "institutions";
  if (!/영업\s*정지|품목.{0,30}(?:허가\s*취소|행정처분)|행정\s*처분.{0,30}소송/u.test(text) ||
      !/항소|소송|[12]\s*심|집행\s*정지/u.test(text)) return;
  const [direct, parent] = kyongboCourtStatus;
  const pair = receipts.length === 2 && receipts.includes(direct.receipt) && receipts.includes(parent.receipt);
  const namedPair = !receipts.length && companies.length === 2 && companies.includes("kb") && companies.includes("hold") &&
    /3\s*분기|분기\s*보고서/u.test(text) && /비교|나란히|각각|차이|다르|어느|추적/u.test(text);
  if (namedPair && /반기/u.test(text)) return "timeline";
  if (pair || namedPair) return "both";
  if (receipts.length === 1 && receipts[0] === parent.receipt) return "hold";
}

export function kyongboCourtDetails(mode: "both" | "hold", available: boolean): ChatDetail[] {
  if (!available) return [{label:"3분기보고서 근거",text:"미확인"}];
  const rows = kyongboCourtStatus.filter(row => mode === "both" || row.issuer === mode);
  return [...rows.map(row => ({label:row.company + " 3분기보고서 · 소송 진행상황",text:`${row.text} · 접수 ${row.receipt}`,
    source:{...row.source,label:`DART ${row.company} · 23개 품목 행`}})),
    {label:"실제 심급과 본안 결과",text:mode === "both" ? kyongboCourtUnconfirmed
      : "법원의 실제 심급과 본안 결과는 미확인입니다."}];
}

export function kyongboCourtTimeline(asOf: string | undefined, publicationDates: ReturnType<typeof revisionPublicationScope>): ChatDetail[] {
  const visible = (date: string) => (!asOf || date <= asOf) && matchesRevisionPublication(date, publicationDates);
  const earlier = kyongboCourtBaseline.filter(row => visible(row.publishedOn)).map(row => ({label:row.label,
    text:`${row.publishedOn} 공개 · 집행정지 결정 및 1심 진행중`, source:{...row.source,label:`DART ${row.label} · 23개 품목 행`}}));
  if (!visible(status.publishedOn)) return [...earlier,{label:"3분기보고서 근거",text:"미확인"},
    {label:"실제 심급과 본안 결과",text:"미확인"}];
  return [...earlier,{label:"공시 표기가 달라진 공개일",text:`${status.publishedOn} · 두 회사의 3분기보고서`},
    ...kyongboCourtDetails("both", true)];
}

export const kyongboSuspensionFields = {
  order: {label:"3분기보고서에 적힌 집행정지 인용 일자", text:"2026-09-29"},
  groupThirteen: {label:"13개 품목 허가취소 처분", text:"집행정지 인용 · 항소심 진행 중"},
  groupTen: {label:"10개 품목 허가취소 처분", text:"집행정지 인용 · 항소심 진행 중"},
} as const;
export type SuspensionField = keyof typeof kyongboSuspensionFields;

export function kyongboSuspensionSource(field: SuspensionField): RevisionSource {
  return {...status.rows[field], sha256:status.sha256};
}

export function latestKyongboSuspension(receipt: string, asOf: string | undefined) {
  return receipt === status.anchorReceipt && (!asOf || asOf >= status.publishedOn) ? kyongboSuspensionReport : undefined;
}

export function kyongboSuspensionDetails(lookup: NonNullable<ReturnType<typeof kyongboSuspensionLookup>>, available: boolean, includeCorrection: boolean): ChatDetail[] {
  const result: ChatDetail[] = [];
  if ((lookup.order || lookup.progress) && !available) result.push({label:"3분기보고서 근거", text:"미확인"});
  if (available) {
    const fields: SuspensionField[] = [...(lookup.order ? ["order"] as const : []),
      ...(lookup.progress ? ["groupThirteen", "groupTen"] as const : [])];
    for (const field of fields) {
      const {label, text} = kyongboSuspensionFields[field];
      result.push({label,text,source:{...kyongboSuspensionSource(field), label:`3분기 · ${label} DART 원문`}});
    }
    if (lookup.service && includeCorrection) result.push({label:"9월 정정의 결정문 송달일",text:"2026-09-30", source:kbSuspension.updatedPlan});
  }
  result.push({label:"항소심 본안 결과와 실제 집행정지 종료일",text:"미확인"});
  return result;
}

export function kyongboSuspensionAvailable(lookup: NonNullable<ReturnType<typeof kyongboSuspensionLookup>>,
  {company, receipts, asOf, periods, year}: {company?: string; receipts: string[]; asOf?: string; periods: string[]; year: string}) {
  return (company === "kb" || !company && receipts[0] === status.receipt) &&
    (!receipts.length || receipts.length === 1 && receipts[0] === status.receipt) && (!asOf || asOf >= status.publishedOn) &&
    (!periods.length || periods.length === 1 && periods[0] === "3분기") && (!year || year === "2026") &&
    matchesRevisionPublication(status.publishedOn, lookup.publicationDates);
}

export function kyongboSuspensionCorrectionDetails(lookup: NonNullable<ReturnType<typeof kyongboSuspensionLookup>>,
  {company, receipts, asOf, periods, year}: Parameters<typeof kyongboSuspensionAvailable>[1]) {
  const {publishedOn, excerpt, priorExcerpt, filings} = status.correction;
  const issuer = company === "kb" || company === "hold" ? company : !company && receipts.length === 1
    ? (Object.keys(filings) as (keyof typeof filings)[]).find(key => filings[key].receipt === receipts[0]) : undefined;
  const filing = issuer && filings[issuer];
  if (!issuer || !filing || receipts.length && (receipts.length !== 1 || receipts[0] !== filing.receipt) ||
      asOf && asOf < publishedOn || periods.length || year && year !== "2026" ||
      !matchesRevisionPublication(publishedOn,lookup.publicationDates)) {
    return {title:"미확인 · 지정 범위의 영업정지 정정",details:[{label:"정정 원문",text:"조회 범위에서 해당 정정본의 집행정지 근거는 미확인입니다."}]};
  }
  const {receipt, prior, ...source} = filing;
  const name = disclosureCompanyNames[issuer];
  const original = {...source,excerpt,label:`DART ${name} · 5. 향후대책 본문`};
  const details: ChatDetail[] = [
    {label:"결정문 송달·확인일",text:`${publishedOn} · 접수 ${receipt}`,source:original},
    {label:"재판부의 집행정지 결정일",text:"지정한 정정본에서 재판부의 구체적인 결정일은 미확인입니다."},
    {label:"집행정지 종료 조건",text:"항소심 본안 판결 선고일로부터 30일이 되는 날까지 효력이 정지됩니다.",source:original},
    ...(lookup.firstInstance ? [{label:"제1심 본안 판결",text:"정정표의 정정 전 기재에서 청구 기각을 확인했습니다.",
      source:{...prior,excerpt:priorExcerpt,label:`DART ${name} · 정정표 제1심 판결`}}] : []),
    {label:"항소심 본안 판결과 실제 종료일",text:"미확인"},
  ];
  return {title:`${name} · 9월 30일 영업정지 정정`,details};
}
