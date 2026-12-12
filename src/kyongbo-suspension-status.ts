import status from "./kyongbo-suspension-status.json";
import institutional from "./kyongbo-court-notices.json";
import type {ChatDetail} from "./disclosure-library";
import type {RevisionSource} from "./revision-review";
import {kyongboSuspensionLookup, matchesRevisionPublication, revisionPublicationScope} from "./revision-query-base.mjs";
import {kbSuspension} from "./kyongbo-filings";
import {disclosureCompanyNames} from "./disclosure-query-base.mjs";

export const kyongboSuspensionReport = {receipt:status.receipt, publishedOn:status.publishedOn, periodEnd:status.periodEnd, sha256:status.sha256};
export const kyongboCourtStatus = [
  {issuer:"kb", company:"경보제약", receipt:status.receipt, text:"집행정지 결정 및 2심 진행중",
    source:{url:"https://dart.fss.or.kr/report/viewer.do?rcpNo=20261116001891&dcmNo=11661801&eleId=79&offset=1122706&length=4924&dtd=dart4.xsd#:~:text=%EC%97%98%EB%8F%84%EC%BD%94%ED%94%84%EC%BA%A1%EC%8A%90,2%EC%8B%AC%20%EC%A7%84%ED%96%89%EC%A4%91",
      xpath:"/html/body/table[1]/tbody/tr[3]",sha256:"a2248aad0b159706d640d8c7f73144f6a7ee86d1d875a74ae03847f9ce227dd2",
      excerpt:"대전청 행정처분에 대한 취소 소송(엘도코프캡슐 등 23개 품목) | 집행정지 결정 및 2심 진행중"}},
  {issuer:"hold", company:"종근당홀딩스", receipt:"20261116002123", text:"집행정지 결정 및 1심 진행중",
    source:{url:"https://dart.fss.or.kr/report/viewer.do?rcpNo=20261116002123&dcmNo=11662425&eleId=133&offset=2625547&length=13917&dtd=dart4.xsd#:~:text=%EC%97%98%EB%8F%84%EC%BD%94%ED%94%84%EC%BA%A1%EC%8A%90,1%EC%8B%AC%20%EC%A7%84%ED%96%89%EC%A4%91",
      xpath:"/html/body/table[3]/tbody/tr[3]",sha256:"924f24a11ffc81e7dff36ff225863eabd6288607726e6facea3472ada7bc67f3",
      excerpt:"대전청 행정처분에 대한 취소 소송(엘도코프캡슐 등 23개 품목) | 집행정지 결정 및 1심 진행중"}},
] as const;

export const kyongboCourtUnconfirmed = "두 공시의 표기가 다릅니다. 실제 심급과 본안 결과는 미확인입니다.";
export const kyongboCourtConflictUnconfirmed = "두 공시가 심급을 다르게 기재한 이유와 항소심 본안 결과는 미확인입니다.";

const priorCourtExcerpt = "대전청 행정처분에 대한 취소 소송(엘도코프캡슐 등 23개 품목) | 집행정지 결정 및 1심 진행중";
const priorCourtAnchor = "#:~:text=" + ["엘도코프캡슐", "1심 진행중"].map(encodeURIComponent).join(",");
const textAnchor = (text: string) => "#:~:text=" + encodeURIComponent(text).replaceAll("-","%2D");
const {kb:directCorrection} = status.correction.filings;
export const kyongboServiceEvidence = {...directCorrection, label:"DART 경보제약 · 결정문 송달", excerpt:kbSuspension.updatedPlan.excerpt};
export const kyongboPermitCountEvidence = {label:"DART 경보제약 · 영업정지금액 산정 품목",
  url:directCorrection.url.split("#")[0] + textAnchor("품목(총23개)의 2024년 연간 매출액임"),
  xpath:"/html/body/p[5]",sha256:directCorrection.sha256,
  excerpt:"품목허가취소 처분에 해당하는 품목(총23개)의 2024년 연간 매출액임"};

export const kyongboInstitutionNotices = institutional.notices.map(notice => ({...notice,rows:notice.rows.map(row => ({
  key:row.key,label:row.label,text:row.text,
  source:{label:`${notice.publisher} · ${notice.date} · ${row.label}`,url:notice.url + textAnchor(row.anchor),xpath:row.xpath,
    excerpt:row.excerpt,sha256:notice.contentSha256},
}))}));

export function kyongboInstitutionForRevision(receipt: string, asOf?: string) {
  return Object.values(status.correction.filings).some(filing => filing.receipt === receipt)
    ? kyongboInstitutionNotices.filter(notice => notice.date > status.correction.publishedOn && (!asOf || notice.date <= asOf)) : [];
}

export function kyongboInstitutionDetails(text: string, companies: string[], asOf: string, canCompareReports: boolean): ChatDetail[] {
  if (companies.includes("ckd") || companies.length === 1 && companies[0] !== "kb" && !/경보제약/u.test(text)) {
    return [{label:"대상 회사",text:"지정 회사의 기관 안내 근거는 미확인입니다."}];
  }
  const requestedPublishers = [
    /심사평가원|심평원|hira|잠정|2025아1293/iu.test(text) && "건강보험심사평가원",
    /병원협회|병협/u.test(text) && "대한병원협회",
    /약사회|2026누331/u.test(text) && "대한약사회",
  ].filter(Boolean);
  const history = /이력|연혁|2025\s*년|두\s*(?:기관|시기)|23\s*품목.{0,10}22\s*품목/u.test(text);
  const caseNumber = /사건\s*번호/u.test(text);
  const candidates = kyongboInstitutionNotices.filter(notice => requestedPublishers.length ? requestedPublishers.includes(notice.publisher)
    : history ? true : notice.publisher !== "건강보험심사평가원" && (!caseNumber || notice.publisher === "대한약사회"));
  const scoped = candidates.filter(notice => notice.date <= asOf);
  if (!scoped.length) return [{label:"기관 안내 공개일",text:"조회일까지 요청한 기관 안내 원문은 미확인입니다."}];
  const notices = scoped.flatMap(notice => notice.rows);
  const wantsReportComparison = canCompareReports && /3\s*분기\s*보고서|두\s*공시|공시\s*표기/u.test(text) && companies.length === 2;
  return [
    ...(wantsReportComparison ? kyongboCourtDetails("both",asOf >= status.publishedOn).filter(row => row.source) : []),
    ...notices,
    ...(/송달|결정문.{0,9}(?:공시|수령)/u.test(text) && asOf >= status.correction.publishedOn ? [
      {label:"DART 회사 공시의 결정문 송달일",text:`${status.correction.publishedOn} · 접수 ${directCorrection.receipt}`,source:kyongboServiceEvidence},
    ] : []),
    ...(/23\s*(?:개\s*)?품목|허가취소.{0,9}품목\s*수/u.test(text) && asOf >= status.correction.publishedOn ? [
      {label:"공시의 허가취소 대상",text:"회사 공시가 산정에 포함한 허가취소 대상은 23개 품목입니다.",source:kyongboPermitCountEvidence},
    ] : []),
    ...(scoped.some(notice => notice.publisher !== "건강보험심사평가원") ? [{label:"항소심 본안 결과와 실제 종료일",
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
  if (!receipts.length && (/2026누331|2025아1293/u.test(text) || /경보제약/u.test(text) &&
      /건강\s*보험|급여\s*중지|보건복지부|심사평가원|심평원|병원협회|병협|약사회|기관\s*(?:안내|공지|근거)|사건\s*번호/u.test(text) &&
      /급여|허가\s*취소|집행\s*정지|항소|소송|본안/u.test(text))) return "institutions";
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
