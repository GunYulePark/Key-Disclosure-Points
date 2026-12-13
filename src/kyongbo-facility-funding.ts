import funding from "./kyongbo-facility-funding.json";
import {disclosureQueryScope} from "./disclosure-query-base.mjs";
import type {ChatDetail} from "./disclosure-library";

export const kyongboFacilityFunding = funding;
const reportedInvestmentPlan = "960억원";
const companyPlans = [...funding.decisions.map(row => ({...row,periodEnd:null})),...funding.plans.map(row => ({...row,amount:reportedInvestmentPlan}))];

export const kyongboFacilityPlanFilings = funding.plans.map(plan => ({
  receipt:plan.receipt, title:plan.title, periodEnd:plan.periodEnd, publishedOn:plan.publishedOn, publishedAt:undefined,
  issuer:"kb" as const, subject:"kb" as const, topic:"kyongbo_facility_plan" as const,
  rows:[{key:"facilityPlan",label:"공장 투자계획",value:reportedInvestmentPlan,source:plan.source}],
}));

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

export const kyongboFundingUnconfirmed = "두 투자금액의 포함 범위, 실제 대출 실행과 투자 집행·준공은 미확인입니다.";

export function kyongboFundingForRevision(receipt:string, asOf?:string) {
  if (receipt !== "20260202800827" && receipt !== "20260202800837") return [];
  return [
    ...funding.plans.map(plan => ({publishedOn:plan.publishedOn,key:`${plan.receipt}:${plan.source.sha256}`,rows:[
      {label:plan.source.label,text:`경보제약 ${plan.title}은 960억원 투자를 계획으로 기재했습니다.`,source:plan.source},
    ]})),
    {publishedOn:funding.agency.publishedOn,key:`fsc:87609:${funding.agency.pdf.sha256}`,rows:[
      {label:funding.agency.proofs.scope.label,text:"금융위 보도자료는 전체 공장 투자금액 406억원을 기재했습니다. 회사 공시와 두 금액의 포함 범위는 미확인입니다.",
        source:{...funding.agency.proofs.scope,sha256:funding.agency.pdf.sha256}},
      {label:funding.agency.proofs.request.label,text:"금융위가 기재한 대출 신청은 200억원입니다. 실제 대출 실행액은 미확인입니다.",
        source:{...funding.agency.proofs.request,sha256:funding.agency.pdf.sha256}},
    ]},
  ].filter(entry => !asOf || entry.publishedOn <= asOf).sort((a,b) => a.publishedOn.localeCompare(b.publishedOn));
}

export function asksForKyongboFacilityFunding(text:string) {
  return /국민\s*성장\s*펀드|첨단\s*전략\s*산업\s*기금|406\s*억|금융위.{0,20}(?:대출|자금\s*지원)/u.test(text) &&
    /경보제약|adc|시설.{0,6}투자|공장|설비|406\s*억/iu.test(text);
}

export function kyongboFacilityFundingDetails(text:string, companies:string[], receipts:string[], asOf:string): ChatDetail[] {
  const subsidiary = companies.includes("kb") && !companies.includes("ckd") &&
    (companies.length === 1 || /자회사|종속회사/u.test(text));
  if (!subsidiary && (companies.length || !receipts.some(receipt => companyPlans.some(plan => plan.receipt === receipt)))) {
    return [{label:"제출회사",text:"해당 제출회사의 정책자금 근거는 미확인입니다."}];
  }
  const {periodEnds} = disclosureQueryScope(text);
  const statedQuarter = /(?:반기|상반기|하반기|[1-4]\s*분기|사업)\s*보고서/u.exec(text)?.[0].replace(/\s+/gu,"");
  const report = statedQuarter === "상반기보고서" ? "반기보고서" : statedQuarter;
  const decisionOnly = !report && !periodEnds.length && /정정\s*(?:본|공시)|최초\s*(?:공시|결정)/u.test(text);
  const choices = companyPlans.filter(row => row.publishedOn <= asOf && (!receipts.length || receipts.includes(row.receipt)) &&
    (!periodEnds.length || row.periodEnd && periodEnds.includes(row.periodEnd)) && (!report || row.title === report) &&
    (!decisionOnly || !row.periodEnd));
  const plan = decisionOnly && /최초/u.test(text) ? choices[0] : choices.at(-1);
  const exactPlans = receipts.length ? choices : plan ? [plan] : [];
  const planRequested = Boolean(receipts.length || report || periodEnds.length || /(?:공장|시설)\s*투자|투자\s*(?:금액|계획)|960\s*억|준공|완공|투자.{0,10}집행/u.test(text));
  const planDetails: ChatDetail[] = !planRequested ? [] : exactPlans.length ? exactPlans.map(row => ({label:`DART 경보제약 ${row.title}의 투자계획`,
    text:`${row.amount} 투자계획 · ${row.periodEnd ? `${row.periodEnd} 기준 · ` : ""}${row.publishedOn} 공개 · 접수 ${row.receipt}`,source:row.source})) :
    [{label:"회사 공시의 투자계획",text:"요청한 보고기간의 투자계획 원문은 미확인입니다."}];
  const asksLoan = /대출|약정|실행/u.test(text);
  const actualLoan: ChatDetail[] = asksLoan && /실제|실행|약정|수령|입금|금리/u.test(text)
    ? [{label:"대출 집행 확인",text:"실제 대출 실행액·약정금리·실행일은 미확인입니다."}] : [];
  const actualFacility: ChatDetail[] = planRequested && (/준공|완공|투자.{0,12}집행/u.test(text) || !asksLoan && /실제|집행/u.test(text))
    ? [{label:"공장 실제 진행",text:"실제 투자 집행액과 준공은 미확인입니다."}] : [];
  if (receipts.length) return [...planDetails,...receipts.filter(receipt => !exactPlans.some(row => row.receipt === receipt)).map(receipt =>
    ({label:`접수 ${receipt}`,text:"지정 접수의 투자계획 원문은 미확인입니다."})),...actualFacility,...actualLoan];

  const {agency} = funding;
  const published = asOf >= agency.publishedOn;
  const wantsScope = /406\s*억|대체|같은.{0,8}범위|범위.{0,8}비교|두\s*금액|공장\s*투자\s*금액/u.test(text);
  const wantsDate = /심의\s*일|배포\s*일|게시\s*일|발표\s*일|언제.{0,12}공개/u.test(text);
  const agencyRequested = !planRequested || wantsScope || wantsDate || asksLoan;
  const agencyDetails: ChatDetail[] = !agencyRequested ? [] : !published ? [{label:"금융위원회 보도자료",text:"조회 기준일까지 금융위 홈페이지 게시는 미확인입니다."}] : [
    ...(wantsDate ? [{label:"심의일과 게시일",text:`기금운용심의회는 ${agency.decidedOn} 개최됐습니다. 금융위 홈페이지 게시일은 ${agency.publishedOn}입니다.`,source:agency.proofs.meeting}] : []),
    ...(wantsScope ? [{label:"금융위 보도자료의 전체 공장 투자금액 표기",text:"406억원",source:agency.proofs.scope}] : []),
    ...(!wantsDate && (asksLoan || !wantsScope) ? [
      {label:"기금 자금지원",text:"기금운용심의회가 경보제약 자금지원을 승인했습니다.",source:agency.proofs.approval},
      {label:"대출 신청금액",text:"첨단전략산업기금에 200억원 대출을 신청했다고 금융위가 기재했습니다.",source:agency.proofs.request},
    ] : []),
  ];
  return [
    ...agencyDetails,...planDetails,
    ...(published && wantsScope && plan ? [{label:"금액 범위 대조",text:"두 금액의 포함 범위와 대체 여부는 미확인입니다."}] : []),
    ...actualLoan,...actualFacility,
  ];
}
