import funding from "./kyongbo-facility-funding.json";
import {asksForKyongboConstruction,kyongboConstructionRows,kyongboFundingAgency,kyongboFundingBoardForReceipt,kyongboFundingFilings,kyongboFundingMirrorReceipt,kyongboFundingScope} from "./kyongbo-facility-query.mjs";
import type {ChatDetail} from "./disclosure-library";

export const kyongboFacilityFunding = funding;

export const kyongboFacilityPlanFilings = kyongboFundingFilings.filter(plan => plan.periodEnd).map(plan => {
  const board = kyongboFundingBoardForReceipt(plan.receipt,plan.publishedOn);
  return {receipt:plan.receipt, title:plan.displayTitle, periodEnd:plan.periodEnd ?? undefined, publishedOn:plan.publishedOn,
    publishedAt:plan.publishedAt, primaryAuthority:plan.authority,
    issuer:"kb" as const, subject:"kb" as const, topic:"kyongbo_facility_plan" as const,
    rows:[{key:"facilityPlan",label:"공장 투자계획",value:plan.amount,source:plan.source},
      ...kyongboConstructionRows.filter(row => row.plan === plan).map(({field,label,value,source}) => ({key:field,label,value,source})),
      ...(board ? [{key:"boardResolution",label:"이사회 신규 약정 안건",
        value:`${board.decidedOn} ${board.outcome}`,source:board.source}] : [])]};
});

export function kyongboFundingNoticeEvidence(asOf:string) {
  const {agency} = funding;
  if (asOf < agency.publishedOn) return;
  const digests: Record<string,string> = agency.htmlParagraphSha256;
  return {
    publishedOn:agency.publishedOn,
    proofs:Object.values(agency.proofs).map(proof => ({...proof,paragraphSha256:digests[proof.xpath]})),
    pdf:{...agency.pdf,url:agency.pdf.url + "#page=" + agency.pdf.companyPage},
  };
}

export const kyongboFundingUnconfirmed = "두 투자금액의 포함 범위, 실제 대출 실행과 투자 집행·준공은 미확인입니다. 실제 약정서 체결일과 계약금액도 미확인입니다.";

export function kyongboFundingIndustryEvidence(asOf:string) {
  const source = kyongboFundingAgency("motir");
  if (asOf < source.publishedOn) return;
  const {pdf} = funding.agency.industryReference;
  return {publishedOn:source.publishedOn,proofs:Object.values(source.proofs).map(proof => ({...proof,paragraphSha256:source.paragraphs[proof.xpath]})),
    pdf:{...pdf,url:`${pdf.url}#page=${pdf.companyPage}`}};
}

export function kyongboFundingForRevision(receipt:string, asOf?:string) {
  if (receipt !== "20260202800827" && receipt !== "20260202800837") return [];
  return [
    ...funding.plans.map(plan => ({publishedOn:plan.publishedOn,key:`${plan.receipt}:${plan.source.sha256}`,rows:[
      {label:plan.source.label,text:`경보제약 ${plan.title}은 ${plan.amount} 투자를 계획으로 기재했습니다.`,source:plan.source},
    ]})),
    {publishedOn:funding.agency.publishedOn,key:`fsc:87609:${funding.agency.pdf.sha256}`,rows:[
      {label:funding.agency.proofs.scope.label,text:"금융위 보도자료는 전체 공장 투자금액 406억원을 기재했습니다. 회사 공시와 두 금액의 포함 범위는 미확인입니다.",
        source:{...funding.agency.proofs.scope,sha256:funding.agency.pdf.sha256}},
      {label:funding.agency.proofs.request.label,text:"금융위가 기재한 대출 신청은 200억원입니다. 실제 대출 실행액은 미확인입니다.",
        source:{...funding.agency.proofs.request,sha256:funding.agency.pdf.sha256}},
    ]},
  ].filter(entry => !asOf || entry.publishedOn <= asOf).sort((a,b) => a.publishedOn.localeCompare(b.publishedOn));
}

export function kyongboFacilityFundingDetails(text:string, companies:string[], receipts:string[], asOf:string): ChatDetail[] {
  const construction = asksForKyongboConstruction(text);
  const {companyMatches,planRows,boardFilings,constructionRows,missingReceipts,missingPeriods,agencyFields,industryFields,unavailable} = kyongboFundingScope(text,companies,receipts,asOf);
  if (!companyMatches) return [{label:"제출회사",text:construction ? "해당 제출회사의 ADC 공장 관련 근거는 미확인입니다." : "해당 제출회사의 정책자금 근거는 미확인입니다."}];
  const {agency} = funding;
  const financeReprint = kyongboFundingAgency("korea");
  const industry = kyongboFundingAgency("motir");
  const agencyDetails: Record<keyof typeof agency.proofs,ChatDetail> = {
    meeting:{label:"심의일과 게시일",text:`기금운용심의회는 ${agency.decidedOn} 개최됐습니다. 금융위 홈페이지 게시일은 ${agency.publishedOn}입니다.`,source:agency.proofs.meeting},
    scope:{label:"금융위 보도자료의 전체 공장 투자금액 표기",text:"406억원",source:agency.proofs.scope},
    approval:{label:"기금 자금지원",text:"기금운용심의회가 경보제약 자금지원을 승인했습니다.",source:agency.proofs.approval},
    request:{label:"대출 신청금액",text:"첨단전략산업기금에 200억원 대출을 신청했다고 금융위가 기재했습니다.",source:agency.proofs.request},
  };
  const industryDetails: Record<keyof typeof agency.proofs,ChatDetail> = {
    meeting:{label:"산업통상부 참고자료 게시일",text:`산업통상부 게시일은 ${industry.publishedOn}입니다. 기금운용심의회 개최일은 ${agency.decidedOn}입니다.`,source:industry.proofs.meeting},
    scope:{label:"산업통상부 참고자료의 전체 공장 투자금액 표기",text:"406억원",source:industry.proofs.scope},
    approval:{label:"산업통상부 참고자료의 자금지원",text:"기금운용심의회가 경보제약 자금지원을 승인했다고 게재했습니다.",source:industry.proofs.approval},
    request:{label:"산업통상부 참고자료의 대출 신청금액",text:"첨단전략산업기금에 200억원 대출을 신청했다고 게재했습니다.",source:industry.proofs.request},
  };
  return [
    ...industryFields.map(field => industryDetails[field]),
    ...agencyFields.map(field => ({...agencyDetails[field],alternative:financeReprint.proofs[field]})),
    ...(unavailable.includes("agency_notice") ? [{label:"금융위원회 보도자료",text:"조회 기준일까지 금융위 홈페이지 게시는 미확인입니다."}] : []),
    ...(unavailable.includes("industry_notice") ? [{label:"산업통상부 참고자료",text:"조회 기준일까지 산업통상부 게시는 미확인입니다."}] : []),
    ...planRows.map(row => ({label:`${row.authority} 경보제약 ${row.title}의 투자계획`,
      text:`${row.amount} 투자계획 · ${row.periodEnd ? `${row.periodEnd} 기준 · ` : ""}${row.publishedOn} 공개 · 접수 ${row.receipt}`,source:row.source})),
    ...constructionRows.map(({label,value,section,plan,source}) => ({label,
      text:`${value} · ${section} · ${plan.periodEnd} 기준 · ${plan.authority} 접수 ${plan.receipt}`,source})),
    ...(unavailable.includes("constructionBalance") ? [{label:"건설중인자산 장부금액",text:"지정 판본의 당기말 유형자산 주석 행은 미확인입니다."}] : []),
    ...(unavailable.includes("completionForecast") ? [{label:"ADC 공장 예상 완공 시점",text:"지정 판본의 완공 예상 문구는 미확인입니다."}] : []),
    ...boardFilings.map(row => ({label:"이사회 신규 약정 안건",
      text:`산업은행 국민성장펀드 첨단전략산업기금 신규 약정 안건이 ${row.decidedOn} 이사회에서 ${row.outcome}됐습니다. 이 내용은 ${row.publishedOn} 공시됐습니다.`,
      source:row.source,
      ...(!receipts.length && {alternative:kyongboFundingBoardForReceipt(kyongboFundingMirrorReceipt(row.receipt) ?? "",asOf)?.source})})),
    ...(unavailable.includes("board_resolution") ? [{label:"이사회 신규 약정 안건",text:"조회 범위에서 회사 이사회의 안건과 결의는 미확인입니다."}] : []),
    ...(unavailable.includes("company_plan") && !missingPeriods.length ? [{label:"회사 공시의 투자계획",text:"요청한 보고기간의 투자계획 원문은 미확인입니다."}] : []),
    ...missingPeriods.map(period => ({label:`${period} 보고기간`,text:"지정 조회일까지 요청한 건설중인자산의 공시 원문은 미확인입니다."})),
    ...missingReceipts.map(receipt => ({label:`접수 ${receipt}`,text:"지정 접수의 투자계획 원문은 미확인입니다."})),
    ...(unavailable.includes("funding_scope") ? [{label:"금액 범위 대조",text:"두 금액의 포함 범위와 대체 여부는 미확인입니다."}] : []),
    ...(unavailable.includes("loan_execution") ? [{label:"대출 집행 확인",text:"실제 대출 실행액·약정금리·실행일은 미확인입니다."}] : []),
    ...(unavailable.includes("loan_execution") ? [{label:"계약 체결 확인",text:"실제 약정서 체결일과 계약금액은 미확인입니다."}] : []),
    ...(unavailable.includes("facility_execution") ? [{label:"공장 실제 진행",text:construction
      ? "ADC 공장만의 누적 실제 지급액과 준공 완료는 미확인입니다. 건설중인자산은 회사 전체의 장부금액입니다."
      : "실제 투자 집행액과 준공은 미확인입니다."}] : []),
  ];
}
