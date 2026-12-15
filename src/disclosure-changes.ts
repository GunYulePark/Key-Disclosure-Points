import {kbInvestment, kbSuspension, type KyongboEvent} from "./kyongbo-filings";
import {ckdAssetReview} from "./ckd-asset-review";
import {charterEvidence} from "./agm-charter";
import {agmVoteAdoption, agmVoteAnnounced, agmVoteCheckedThrough, agmVoteDecided, agmVoteEffective, agmVoteMeeting,
  agmVoteProposal, agmVoteRule} from "./agm-vote";
import {treasuryRatioOriginals} from "./treasury-ratio";
import {compensationRules} from "./compensation-review";
import {annualDividendKindRow, annualDividendRow, dividendRowUrl} from "./dividend-review";
import {filedEquityValues, filedNoteValue, type EquityTableColumns} from "./filing-financial-comparison";
import publicEvents from "./public-disclosure-events.json";
import {publicEventRow} from "./public-event-sources";
import {subsidiaryInvestmentText} from "./public-event-query.mjs";
import {holdBondRegistry} from "./hold-bond-registry.mjs";
import {kyongboInstitutionNotices, kyongboPermitCountEvidence, kyongboServiceEvidence} from "./kyongbo-suspension-status";
import {kyongboFacilityFunding, kyongboFacilityPlanFilings} from "./kyongbo-facility-funding";
import {kyongboFundingAgency} from "./kyongbo-facility-query.mjs";
import type {ChatCompany} from "./disclosure-library";

export type ChangeEvidence = { label: string; location: string; excerpt: string; url: string;
  alternative?: {label: string; url: string}; receipt?: string };
type ChangeStep = { title: string; detail: string; evidence?: ChangeEvidence[] };
type ChangeNotice = { date: string; publishedAt?: string; title: string; detail: string; evidence: ChangeEvidence[] };
export type FilingComparison = {
  title?: string;
  editions: [string, string];
  rows: {label: string; before: {text: string; evidence: ChangeEvidence[]}; after: {text: string; evidence: ChangeEvidence[]}}[];
};

type DisclosureChange = {
  id: string;
  topic: string;
  company: string;
  title: string;
  status: string;
  notices?: ChangeNotice[];
  timeline?: ChangeNotice[];
  comparisonAvailableOn?: string;
  comparisonPendingText?: string;
  event?: boolean;
  kyongboEvent?: KyongboEvent;
  steps: [ChangeStep, ChangeStep, ChangeStep, ChangeStep];
  stepLabels?: [string, string, string, string];
  comparison?: FilingComparison;
  followUpComparison?: {availableOn: string; table: FilingComparison};
  equityComparison?: FilingComparison;
  noteComparison?: FilingComparison;
  tasks?: ChangeStep[];
  conflictReceipt?: string;
  reviewReceipt?: string;
  followUp: string;
  detailHref: string;
} & ({companies: readonly ChatCompany[]; reference?: false} | {companies?: never; reference: true});

const allCompanies = ["ckd", "hold", "kb"] as const;

function evidence(label: string, location: string, excerpt: string, url: string): ChangeEvidence {
  return { label, location, excerpt, url };
}

function dividendEvidence(receipt: string, field: Parameters<typeof annualDividendRow>[1], location: string) {
  const row = annualDividendRow(receipt, field);
  return row?.excerpt ? [{...evidence(row.label, location, row.excerpt, row.url),receipt,alternative:annualDividendKindRow(receipt,field)}] : [];
}

function publicCaseEvidence(receipt: string, field: string, suffix = "") {
  const row = publicEventRow(receipt,field);
  return {text:row ? row.value + suffix : "미확인", evidence:row ? [{
    ...row.source, receipt, location:`접수 ${receipt} · ${row.label}`, alternative:row.alternative,
  }] : []};
}

const kbDirectorReceipts = ["20240326001027", "20260326001153"] as const;
const kbDirectorTimeline: ChangeNotice[] = kbDirectorReceipts.flatMap(receipt => {
  const filing = publicEvents.filings.find(row => row.receipt === receipt);
  return filing ? [{date:filing.publishedOn,title:filing.title,
    detail:"신규 선임자의 임기, 현 임기 포함 총 재직기간, 공시 기재 직책과 이사회 인원을 대조할 수 있습니다.",
    evidence:["appointment","directorTotalTenure","directorFormerRole","directorCurrentRole","totalAfter","outsideAfter"]
      .flatMap(field => publicCaseEvidence(receipt,field).evidence)}] : [];
});

const kbDirectorComparison: FilingComparison = {
  title:"두 선임 신고의 기재 항목",
  editions:["2024.03.26 선임","2026.03.26 선임"],
  rows:[
    ["신규 선임자와 임기","appointment"],["현 임기 포함 총 재직기간","directorTotalTenure"],
    ["공시에 기재한 전직","directorFormerRole"],["공시에 기재한 현직","directorCurrentRole"],
    ["선임 후 등기이사 총수","totalAfter","명"],["선임 후 사외이사 수","outsideAfter","명"],
  ].map(([label,field,suffix]) => ({
    label,before:publicCaseEvidence(kbDirectorReceipts[0],field,suffix),after:publicCaseEvidence(kbDirectorReceipts[1],field,suffix),
  })),
};

const ckdSubsidiaryInitial = "20261116001990";
const ckdSubsidiaryAmendment = "20261116002243";
const initialSubsidiaryNote = publicCaseEvidence(ckdSubsidiaryInitial,"initialNoteHeading").evidence;
const subsidiaryCorrection = publicCaseEvidence(ckdSubsidiaryAmendment,"subsidiaryCorrection").evidence;
const amendedSubsidiaryRow = publicCaseEvidence(ckdSubsidiaryAmendment,"subsidiaryPosition:4").evidence;
const amendedSubsidiaryAmounts = publicEventRow(ckdSubsidiaryAmendment,"subsidiaryPosition:4")?.investment;
const ckdSubsidiaryComparison: FilingComparison = {
  title:"2026년 3분기 별도 주석 11의 기재 차이",
  editions:["11월 16일 최초본", "11월 16일 기재정정"],
  rows:[{
    label:"11. 종속기업 및 관계기업투자",
    before:{text:"주석 제목만 기재",evidence:initialSubsidiaryNote},
    after:{text:"정정표 사유 ‘내용누락’. 주석 본문에 종속기업 내역을 추가했습니다.",evidence:subsidiaryCorrection},
  },{
    label:"㈜뉴라테온 · 당분기말",
    before:{text:"해당 주석의 지분율·취득원가·장부금액 미확인",evidence:initialSubsidiaryNote},
    after:{text:amendedSubsidiaryAmounts ? subsidiaryInvestmentText(amendedSubsidiaryAmounts,"당분기말") : "정정본의 해당 원문 행은 미확인",evidence:amendedSubsidiaryRow},
  }],
};

const ckdTrustSigned = "20240123000240";
const ckdTrustProgress = "20240425000457";
const ckdTrustDecision = "20250122000377";
const ckdTrustResult = "20250124000375";
const ckdTrustTimeline: [ChangeNotice, ChangeNotice, ChangeNotice, ChangeNotice] = [
  {date:"2024-01-23",publishedAt:"15:47",title:"자기주식 취득 신탁계약 체결 결정",
    detail:"KB증권과 계약금액 150억원, 기간은 2024년 1월 23일부터 2025년 1월 22일까지로 공시했다.",
    evidence:[...publicCaseEvidence(ckdTrustSigned,"trustPlan").evidence,...publicCaseEvidence(ckdTrustSigned,"trustEnd").evidence]},
  {date:"2024-04-25",publishedAt:"15:34",title:"중간 취득상황보고",
    detail:"이 보고서의 누적 취득 합계는 50,297주, 5,272,343,800원이다.",
    evidence:publicCaseEvidence(ckdTrustProgress,"trustProgress").evidence},
  {date:"2025-01-22",publishedAt:"16:19",title:"만기 해지와 반환 예정 공시",
    detail:"계약 만료로 해지하며 보통주 149,997주를 포함해 현금과 실물로 반환할 예정이라고 기재했다.",
    evidence:[...publicCaseEvidence(ckdTrustDecision,"trustScheduledShares").evidence,...publicCaseEvidence(ckdTrustDecision,"trustReturnMethod").evidence]},
  {date:"2025-01-24",publishedAt:"13:29",title:"해지 결과와 실제 취득액 공개",
    detail:"1월 22일 해지, 실제 취득 149,997주와 14,999,884,200원을 기재했다. 별도 계좌 입고일은 미확인이다.",
    evidence:[...publicCaseEvidence(ckdTrustResult,"trustTerminated").evidence,...publicCaseEvidence(ckdTrustResult,"trustResult").evidence,
      ...publicCaseEvidence(ckdTrustResult,"trustHolding").evidence,...publicCaseEvidence(ckdTrustResult,"trustHoldingNote").evidence]},
];
const ckdTrustComparison: FilingComparison = {
  title:"신탁계약 계획과 결과보고의 실제 취득",
  editions:["2024.01.23 체결 / 2025.01.22 해지 결정","2025.01.24 해지 결과보고"],
  rows:[
    {label:"계약금액과 실제 취득액",before:publicCaseEvidence(ckdTrustSigned,"trustPlan","원"),after:{
      text:"14,999,884,200원 · 계획과 산술 차액 115,800원",
      evidence:publicCaseEvidence(ckdTrustResult,"trustAmounts").evidence}},
    {label:"해지와 신탁 취득분",before:publicCaseEvidence(ckdTrustDecision,"trustScheduledShares","주 · 해지 예정"),after:{
      text:"149,997주 · 신탁계약을 통한 실제 취득",
      evidence:publicCaseEvidence(ckdTrustResult,"trustResult").evidence}},
  ],
};

const ckdBonusDecision = "20241216000316";
const ckdBonusRecord = "20241216001795";
const ckdBonusExDate = "20241226000590";
const ckdBonusListing = "20250117000088";
const ckdBonusAnnual = "20250318001450";
const ckdBonusQuarter = "20250515001363";
const ckdBonusTimeline: [ChangeNotice, ChangeNotice, ChangeNotice, ChangeNotice, ChangeNotice, ChangeNotice] = [
  {date:"2024-12-16",title:"종근당 무상증자 결정",
    detail:"보통주 628,360주 예정, 보통주 1주당 0.05주 배정. 신주배정기준일과 배당기산일은 각각 2025년 1월 1일이다.",
    evidence:[...publicCaseEvidence(ckdBonusDecision,"bonusPlanShares").evidence,...publicCaseEvidence(ckdBonusDecision,"bonusRatio").evidence,
      ...publicCaseEvidence(ckdBonusDecision,"bonusRecord").evidence,...publicCaseEvidence(ckdBonusDecision,"bonusAccrual").evidence,
      ...publicCaseEvidence(ckdBonusDecision,"bonusPlannedListing").evidence,...publicCaseEvidence(ckdBonusDecision,"bonusExclusion").evidence]},
  {date:"2024-12-16",publishedAt:"17:34",title:"무상증자 권리주주 확정을 위한 기준일 공시",
    detail:"기준일은 2025년 1월 1일이며 명의개서정지기간은 1월 2일부터 8일까지다. 공시는 설정사유를 무상증자를 위한 권리주주의 확정으로 기재했다.",
    evidence:[...publicCaseEvidence(ckdBonusRecord,"bonusRecordNotice").evidence,...publicCaseEvidence(ckdBonusRecord,"bonusRecordClosedStart").evidence,
      ...publicCaseEvidence(ckdBonusRecord,"bonusRecordClosedEnd").evidence,...publicCaseEvidence(ckdBonusRecord,"bonusRecordPurpose").evidence]},
  {date:"2024-12-26",publishedAt:"16:42",title:"한국거래소 권배락 기준가격 안내",
    detail:"무상증자에 따른 권배락 적용일은 2024년 12월 27일, 보통주 기준가격은 89,700원이다.",
    evidence:[...publicCaseEvidence(ckdBonusExDate,"bonusExDate").evidence,...publicCaseEvidence(ckdBonusExDate,"bonusExPrice").evidence]},
  {date:"2025-01-17",publishedAt:"16:45",title:"한국거래소 추가상장 공지",
    detail:"보통주 628,360주의 발행일은 2025년 1월 1일, 추가상장 공지에 기재된 상장일은 1월 22일이다.",
    evidence:[...publicCaseEvidence(ckdBonusListing,"bonusListingShares").evidence,...publicCaseEvidence(ckdBonusListing,"bonusIssuedDate").evidence,
      ...publicCaseEvidence(ckdBonusListing,"bonusListed").evidence]},
  {date:"2025-03-18",title:"2024년 사업보고서의 결산 이후 발행 기재",
    detail:"2024년 결산말 발행주식총수는 13,174,420주이다. 결산 이후 신주 628,360주를 발행했다고 별도 문단에 기재했다.",
    evidence:[...publicCaseEvidence(ckdBonusAnnual,"bonusPriorTotal").evidence,...publicCaseEvidence(ckdBonusAnnual,"bonusActual").evidence]},
  {date:"2025-05-15",title:"2025년 1분기보고서의 총수와 단주 매입",
    detail:"분기말 발행주식총수는 13,802,780주로 기재됐다. 회사가 이 무상증자로 매입한 단주 12,805주는 개별 지급 내역과 따로 확인한다.",
    evidence:[...publicCaseEvidence(ckdBonusQuarter,"bonusTotals").evidence,...publicCaseEvidence(ckdBonusQuarter,"bonusFractions").evidence]},
];
const ckdBonusComparison: FilingComparison = {
  title:"회사가 기재한 상장 예정일과 거래소의 추가상장일",
  editions:["2024.12.16 종근당 결정","2025.01.17 거래소 공지"],
  rows:[
    {label:"보통주 수량",before:publicCaseEvidence(ckdBonusDecision,"bonusPlanShares","주 예정"),
      after:publicCaseEvidence(ckdBonusListing,"bonusListingShares")},
    {label:"상장 관련 날짜",before:publicCaseEvidence(ckdBonusDecision,"bonusPlannedListing"," · 회사 예정일"),
      after:publicCaseEvidence(ckdBonusListing,"bonusListed"," · 거래소 공지")},
  ],
};
const ckdBonusQuarterComparison: FilingComparison = {
  title:"무상증자 전후 발행주식총수",
  editions:["2024.12.31 결산말","2025.03.31 분기말"],
  rows:[{label:"발행주식총수",before:publicCaseEvidence(ckdBonusAnnual,"bonusPriorTotal","주"),after:{
    text:"13,802,780주 · 증가분 628,360주",evidence:publicCaseEvidence(ckdBonusQuarter,"bonusTotals").evidence}}],
};

const kyongboNoticeTimeline: ChangeNotice[] = [
  ...kyongboInstitutionNotices.map(notice => ({date:notice.date,title:notice.publisher,
    detail:notice.rows.map(row => row.text).join(" "),
    evidence:notice.rows.map(row => ({...row.source,location:`${notice.date} 공개 · ${row.label}`}))})),
  {date:"2026-09-30",title:"경보제약의 결정문 송달 공시",
    detail:"회사는 9월 30일 결정문 송달과 23개 품목의 허가취소 관련 영업정지를 공시했다. 처분 효력정지의 종료 조건은 본안 선고일로부터 30일이 되는 날이다.",
    evidence:[{...kyongboServiceEvidence,location:"정정 본문 · 5. 향후대책"},
      {...kyongboPermitCountEvidence,location:"정정 본문 · 2. 영업정지금액의 산정 범위"}]},
].sort((a,b) => a.date.localeCompare(b.date));
const kyongboServiceRows = kyongboNoticeTimeline.find(row => row.date === "2026-09-30")?.evidence ?? [];
const kyongboHospitalNoticeRows = kyongboNoticeTimeline.find(row => row.date === "2026-10-06")?.evidence ?? [];
const healthCoverageComparison: FilingComparison = {
  title:"같은 결정의 송달일과 재판부 인용일",
  editions:["2026.09.30 경보제약 정정", "2026.10.06 대한병원협회 공지"],
  rows:[
    {label:"확인한 날짜",before:{text:"2026.09.30 · 결정문 송달",evidence:kyongboServiceRows},
      after:{text:"2026.09.29 · 대전고등법원 인용",evidence:kyongboHospitalNoticeRows}},
    {label:"적용 범위",before:{text:"품목허가취소 처분의 효력 정지",evidence:[kbSuspension.condition]},
      after:{text:"대상 약제의 건강보험 급여 적용 유지",evidence:kyongboHospitalNoticeRows}},
  ],
};

const fundingAgency = kyongboFacilityFunding.agency;
const industryFunding = kyongboFundingAgency("motir");
const financeReprint = kyongboFundingAgency("korea");
const fundingAgencyRow = (key: keyof typeof fundingAgency.proofs, location: string) =>
  ({...fundingAgency.proofs[key],location:`${fundingAgency.publishedOn} 게시 · ${location}`,alternative:financeReprint.proofs[key]});
const facilityFundingTimeline: ChangeNotice[] = [
  ...kyongboFacilityFunding.plans.map(plan => ({date:plan.publishedOn,title:`경보제약 ${plan.title}`,
    detail:`${plan.periodEnd} 기준 생산설비 항목에서 960억원 투자를 계획한다고 기재했다.`,
    evidence:[{...plan.source,receipt:plan.receipt,location:`접수 ${plan.receipt} · 3. 원재료 및 생산설비`}]})),
  {date:industryFunding.publishedOn,title:"산업통상부의 국민성장펀드 참고자료",
    detail:"8월 27일 참고자료에 경보제약의 자금지원 승인, 대출 신청금액 200억원과 전체 공장 투자금액 406억원이 기재됐다.",
    evidence:[industryFunding.proofs.scope,industryFunding.proofs.request].map(source => ({...source,location:source.xpath}))},
  {date:fundingAgency.publishedOn,title:"금융위원회의 정책자금 승인 발표",
    detail:"8월 27일 기금운용심의회의 경보제약 자금지원 승인을 8월 28일 홈페이지에 게시했다. 대출 신청금액 200억원, 전체 공장 투자금액 406억원으로 기재했다.",
    evidence:[fundingAgencyRow("meeting","1. 승인 개요"),fundingAgencyRow("approval","6. 경보제약 자금지원"),
      fundingAgencyRow("request","6. 경보제약 대출 신청"),fundingAgencyRow("scope","6. 전체 공장 투자금액")]},
].sort((a,b) => a.date.localeCompare(b.date));
export function facilityFundingComparison(asOf: string, receipt?: string): FilingComparison | undefined {
  if (asOf < fundingAgency.publishedOn) return;
  const filings = kyongboFacilityPlanFilings.filter(filing => filing.publishedOn <= asOf);
  const filing = receipt ? filings.find(filing => filing.receipt === receipt) :
    filings.filter(filing => filing.primaryAuthority === "DART").at(-1);
  const plan = filing?.rows[0];
  const board = filing?.rows.find(row => row.key === "boardResolution");
  return {
    title:"회사 투자계획과 금융위 보도자료의 금액",
    editions:[filing ? `${filing.publishedOn} · ${filing.primaryAuthority} ${filing.title} · ${filing.receipt}` :
      receipt ? `지정 접수 ${receipt}` : "회사 공시", `${fundingAgency.publishedOn} 금융위원회 보도자료`],
    rows:[
      {label:"공장 투자금액",before:filing && plan ? {text:`${plan.value} · 회사의 투자계획`,
        evidence:[{...plan.source,location:`${filing.periodEnd} 기준 · 3. 원재료 및 생산설비`}]} :
        {text:"조회 범위에서 해당 접수의 원문은 미확인",evidence:[]},
        after:{text:"406억원 · 보도자료의 전체 공장 투자금액 표기",evidence:[fundingAgencyRow("scope","6. 전체 공장 투자금액")]}},
      {label:"회사 이사회와 기관 승인",before:board ? {text:`${board.value} · 신규 약정 안건`,
        evidence:[{...board.source,location:"VI. 이사회 등 회사의 기관에 관한 사항 · 중요 의결사항"}]} :
        {text:plan ? "선택한 회사 공시의 이사회 결의는 미확인" : "조회 범위에서 미확인",evidence:[]},after:{
        text:"자금지원 승인 · 대출 신청금액 200억원",evidence:[fundingAgencyRow("approval","6. 자금지원"),fundingAgencyRow("request","6. 대출 신청")]}},
    ],
  };
}

const ckdLandReceipt = "20250612800223";
const holdLandReceipt = "20250612800224";
const ckdFacilityReceipt = "20260611800406";
const ckdLandProgressReceipt = "20251114001655";
const ckdLandFacility: FilingComparison = {
  title: "토지 취득과 시설투자 원문 대조",
  editions: ["2025.06.12 유형자산 취득결정", "2026.06.11 신규시설투자"],
  rows: [
    {label:"대상",before:publicCaseEvidence(ckdLandReceipt,"property"),after:publicCaseEvidence(ckdFacilityReceipt,"project")},
    {label:"공시 금액",before:publicCaseEvidence(ckdLandReceipt,"amount","원"),after:publicCaseEvidence(ckdFacilityReceipt,"amount","원")},
    {label:"공시 비율과 분모",before:publicCaseEvidence(ckdLandReceipt,"assetRatio","% · 자산총액"),
      after:publicCaseEvidence(ckdFacilityReceipt,"equityRatio","% · 자기자본")},
    {label:"이사회 결정일",before:publicCaseEvidence(ckdLandReceipt,"decision"),after:publicCaseEvidence(ckdFacilityReceipt,"boardDate")},
  ],
};

const bayTimeline: ChangeNotice[] = [
  {date:"2025-02-28",title:"우선협상대상자 선정과 첫 해명",detail:"2월 20일 선정 사실을 밝혔고 투자규모와 시기는 미확정이었다. 다음 공시 예정일은 3월 27일이었다.",
    evidence:[...publicCaseEvidence("20250228800892","bidder").evidence,...publicCaseEvidence("20250228800892","redisclosure").evidence]},
  {date:"2025-03-27",title:"협상 진행과 새 재공시 예정일",detail:"구체적인 투자계획은 미확정이었고 재공시 예정일은 6월 26일이었다.",
    evidence:[...publicCaseEvidence("20250327801096","uncertain").evidence,...publicCaseEvidence("20250327801096","redisclosure").evidence]},
  {date:"2025-06-10",title:"시흥시와 투자양해각서 체결",detail:"총 2조 2천억원에는 부지·시설과 운영비가 포함된다. 토지매매계약은 6월 20일경 체결 예정으로 기재했다.",
    evidence:[...publicCaseEvidence("20250610800576","scale").evidence,...publicCaseEvidence("20250610800576","landContractPlan").evidence]},
  {date:"2025-06-12",title:"부지 취득 결정과 잔금 예정일",detail:"공시한 부지 계약금액은 94,884,666,000원이었다. 같은 날 해명은 잔금 예정일을 8월 18일로 기재했다.",
    evidence:[...publicCaseEvidence(ckdLandReceipt,"amount").evidence,...publicCaseEvidence(holdLandReceipt,"reporter").evidence,
      ...publicCaseEvidence("20250612800230","settlement").evidence]},
  {date:"2025-11-14",title:"3분기보고서에 토지 취득 완료 기재",detail:"종근당은 8월 18일 토지 취득을 완료했다고 기재했다. 실제 잔금 지급과 등기를 증명하는 별도 원문은 미확인이다.",
    evidence:publicCaseEvidence(ckdLandProgressReceipt,"completion").evidence},
  {date:"2025-12-11",title:"후속 해명에서 토지매매계약 체결 확인",detail:"6월 20일 토지매매계약을 체결했다고 밝혔다. 실제 잔금 지급과 소유권 이전은 미확인이다.",
    evidence:[...publicCaseEvidence("20251211800186","landContract").evidence,...publicCaseEvidence("20251211800186","settlement").evidence]},
  {date:"2026-06-10",title:"시설투자 계획에 관한 후속 해명",detail:"구체적인 시설투자 계획은 확정 시 공시할 예정이었다. 재공시예정일에는 12월 9일을 기재했다.",
    evidence:[...publicCaseEvidence("20260610800422","uncertain").evidence,...publicCaseEvidence("20260610800422","redisclosure").evidence]},
  {date:"2026-06-11",title:"신규시설투자 결정",detail:"별도 건물 시설투자액 3,925억원과 자기자본 대비 39.00%가 공시됐다.",
    evidence:[...publicCaseEvidence(ckdFacilityReceipt,"amount").evidence,...publicCaseEvidence(ckdFacilityReceipt,"landScope").evidence]},
];

const kbSupplyOriginal = "20221025000193";
const holdSupplyOriginal = "20221025000196";
const kbSupplyEnd = "20260410800707";
const holdSupplyEnd = "20260410800731";
const supplyTimeline: ChangeNotice[] = [
  {date:"2022-10-25",title:"원료의약품 공급계약 체결 공시",
    detail:"경보제약은 10,810,415,000원으로 공시했고, 홀딩스도 자회사 공시로 같은 계약을 기재했다.",
    evidence:[...publicCaseEvidence(kbSupplyOriginal,"signedAmount").evidence,
      ...publicCaseEvidence(holdSupplyOriginal,"reporter").evidence,...publicCaseEvidence(holdSupplyOriginal,"signedAmount").evidence]},
  {date:"2026-04-10",title:"해지 통보와 공시상 미이행 잔액",
    detail:"경보제약과 홀딩스는 미이행 잔액 8,870,081,266원을 해지금액으로 공시했다. 받은 공문의 접수일을 해지일자로 적었다.",
    evidence:[...publicCaseEvidence(kbSupplyEnd,"amount").evidence,...publicCaseEvidence(kbSupplyEnd,"noticeMeaning").evidence,
      ...publicCaseEvidence(holdSupplyEnd,"amount").evidence]},
];
const supplyComparison: FilingComparison = {
  title:"공급계약 체결과 해지 공시의 원문 대조",
  editions:["2022.10.25 계약 체결", "2026.04.10 계약 해지"],
  rows:[
    {label:"경보제약 직접 제출 금액",before:publicCaseEvidence(kbSupplyOriginal,"signedAmount","원"),
      after:publicCaseEvidence(kbSupplyEnd,"amount","원 · 미이행 잔액")},
    {label:"홀딩스 자회사 제출 금액",before:publicCaseEvidence(holdSupplyOriginal,"signedAmount","원"),
      after:publicCaseEvidence(holdSupplyEnd,"amount","원 · 미이행 잔액")},
    {label:"공시에 적힌 날짜",before:publicCaseEvidence(kbSupplyOriginal,"signedOn"," · 계약 체결일"),
      after:{text:"2026-04-10 · 해지 공문 접수일",evidence:[...publicCaseEvidence(kbSupplyEnd,"noticeDate").evidence,
        ...publicCaseEvidence(kbSupplyEnd,"noticeMeaning").evidence]}},
    {label:"통화와 환율",before:publicCaseEvidence(kbSupplyOriginal,"initialFx"),
      after:publicCaseEvidence(kbSupplyEnd,"calculation")},
  ],
};

const holdPreliminaryNotice = "20250217801181";
const holdFiledAudit = "20250318800944";
const holdAuditComparison: FilingComparison = {
  title:"감사 전 공시와 정정을 갈음한 감사보고서 제출",
  editions:["2025.02.17 손익구조 변경", "2025.03.18 감사보고서 제출"],
  rows:[
    {label:"2024년 연결 당기순이익",before:{text:`${publicCaseEvidence(holdPreliminaryNotice,"netIncome").text.split(" · ")[0]}천원`,
      evidence:publicCaseEvidence(holdPreliminaryNotice,"netIncome").evidence},
      after:{text:`${publicCaseEvidence(holdFiledAudit,"consolidatedNetIncome").text.split(" · ")[0]}원`,
        evidence:publicCaseEvidence(holdFiledAudit,"consolidatedNetIncome").evidence}},
    {label:"원문이 밝힌 상태",before:{text:"외부감사에 따라 변동 가능",evidence:publicCaseEvidence(holdPreliminaryNotice,"warning").evidence},
      after:{text:"2월 17일 공시의 정정을 갈음한다고 기재",
        evidence:[...publicCaseEvidence(holdFiledAudit,"replacementNotice").evidence,...publicCaseEvidence(holdFiledAudit,"replacementLink").evidence]}},
  ],
};

const holdDebtOffer = "20260619000945";
const holdDebtRevision = "20260625000783";
const holdDebtFirstTerms = "20260625000797";
const holdDebtFinalTerms = "20260630001061";
const holdDebtIssued = "20260701000582";
const holdDebtUsage = "20261116002123";
const holdDebtListingDates = [...new Set(holdBondRegistry.bonds.map(bond => bond.listedOn))].sort();
const holdDebtTimeline: ChangeNotice[] = [
  {date:"2026-06-19",publishedAt:"17:04",title:"증권신고서 최초 제출",detail:"제4-1회와 4-2회를 각 300억원으로 공모할 계획을 발표했다. 이자율은 공란 표기였다.",
    evidence:[...publicCaseEvidence(holdDebtOffer,"offerTotal").evidence,...publicCaseEvidence(holdDebtOffer,"pendingCoupon41").evidence]},
  {date:"2026-06-25",publishedAt:"17:12",title:"수요예측 후 모집총액 증액 정정",detail:"정정표는 모집총액을 600억원에서 770억원으로 바꿨다.",
    evidence:publicCaseEvidence(holdDebtRevision,"revisedTotal").evidence},
  {date:"2026-06-25",publishedAt:"17:16",title:"증액된 회차별 조건 공시",detail:"제4-1회 320억원, 4-2회 450억원을 기재했다. 두 회차의 이자율은 공란 표기였다.",
    evidence:[...publicCaseEvidence(holdDebtFirstTerms,"amount41").evidence,...publicCaseEvidence(holdDebtFirstTerms,"amount42").evidence,
      ...publicCaseEvidence(holdDebtFirstTerms,"pendingCoupon41").evidence,...publicCaseEvidence(holdDebtFirstTerms,"pendingCoupon42").evidence]},
  {date:"2026-06-30",publishedAt:"17:24",title:"회차별 이자율 확정",detail:"기준금리 확정에 따라 제4-1회 4.590%, 4-2회 4.754%로 기재했다.",
    evidence:[...publicCaseEvidence(holdDebtFinalTerms,"couponReason").evidence,...publicCaseEvidence(holdDebtFinalTerms,"coupon41").evidence,
      ...publicCaseEvidence(holdDebtFinalTerms,"coupon42").evidence]},
  {date:"2026-07-01",publishedAt:"16:32",title:"증권발행실적보고서 제출",detail:"두 회차를 320억원과 450억원으로 발행했고, 납입기일을 7월 1일로 기재했다.",
    evidence:[...publicCaseEvidence(holdDebtIssued,"issued41").evidence,...publicCaseEvidence(holdDebtIssued,"issued42").evidence,
      ...publicCaseEvidence(holdDebtIssued,"payment41").evidence,...publicCaseEvidence(holdDebtIssued,"payment42").evidence]},
  ...holdDebtListingDates.map(date => {
    const bonds = holdBondRegistry.bonds.filter(bond => bond.listedOn === date);
    return {date,title:"예탁결제원 종목 기록의 상장일",detail:`${bonds.map(bond => `제${bond.series}회`).join("·")}의 상장일은 ${date}로 기록되어 있다.`,
      evidence:bonds.map(({series,isin,listing}) => ({label:`한국예탁결제원 제${series}회 상장일`,location:`종목코드 ${isin} · 발행정보`,...listing}))};
  }),
  {date:"2026-11-16",publishedAt:"17:27",title:"3분기보고서에 공모자금 실제 사용 내역 공개",
    detail:"9월 30일 기준 제4-1회 채무상환 320억원을 사용했다. 제4-2회 운영자금과 타법인증권 취득자금은 각각 0원으로 기재했다.",
    evidence:[...publicCaseEvidence(holdDebtUsage,"useDebt41").evidence,...publicCaseEvidence(holdDebtUsage,"useOperations42").evidence,
      ...publicCaseEvidence(holdDebtUsage,"useAcquisition42").evidence,...publicCaseEvidence(holdDebtUsage,"useBalance").evidence]},
];
const holdDebtComparison: FilingComparison = {
  title:"최초 모집금액과 실제 발행금액",
  editions:["2026.06.19 모집 예정","2026.07.01 발행실적보고서"],
  rows:[
    {label:"제4-1회",before:publicCaseEvidence(holdDebtOffer,"amount41","원"),after:publicCaseEvidence(holdDebtIssued,"issued41","원")},
    {label:"제4-2회",before:publicCaseEvidence(holdDebtOffer,"amount42","원"),after:publicCaseEvidence(holdDebtIssued,"issued42","원")},
  ],
};
const holdDebtUsageComparison: FilingComparison = {
  title:"발행 때의 자금 사용 계획과 3분기 실제 사용",
  editions:["2026.07.01 발행실적보고서의 계획", "2026.11.16 3분기보고서 · 9월 30일 기준"],
  rows:[
    ...([
      ["제4-1회 채무상환","usePlan41","useDebt41"],
      ["제4-2회 운영자금","usePlanOperations42","useOperations42"],
      ["제4-2회 타법인증권 취득","usePlanAcquisition42","useAcquisition42"],
    ] as const).map(([label,plan,actual]) => {
      const before = publicCaseEvidence(holdDebtIssued,plan);
      const after = publicCaseEvidence(holdDebtUsage,actual);
      const used = after.text.split(" · ")[1];
      return {label,before,after:{...after,text:used ? `${used}백만원` : "미확인"}};
    }),
    {label:"미사용자금 운용 합계",before:{text:"발행 당시 운용 실적 미확인",evidence:[]},after:{
      ...publicCaseEvidence(holdDebtUsage,"useBalance"),text:"운용 원금 45,000백만원 · 평가금액 45,291백만원"}},
  ],
};

const ckdApprovalInitial = "20250408800987";
const ckdApprovalCorrection = "20250409800753";
const holdApprovalInitial = "20250408801001";
const holdApprovalCorrection = "20250409800754";
const ckdApprovalComparison: FilingComparison = {
  title:"종근당이 직접 제출한 최초·정정 공시",
  editions:[`2025.04.08 최초 · ${ckdApprovalInitial}`,`2025.04.09 정정 · ${ckdApprovalCorrection}`],
  rows:[
    {label:"식약처 품목허가일",before:publicCaseEvidence(ckdApprovalInitial,"approvalDate"),
      after:publicCaseEvidence(ckdApprovalCorrection,"approvalDate")},
    {label:"종근당의 승인 확인일",before:publicCaseEvidence(ckdApprovalInitial,"confirmDate"),
      after:publicCaseEvidence(ckdApprovalCorrection,"confirmDate")},
    {label:"주요내용의 기재",before:publicCaseEvidence(ckdApprovalInitial,"initialScope"),
      after:{text:"임상 3상 결과 추가",evidence:[...publicCaseEvidence(ckdApprovalCorrection,"correctionReason").evidence,
        ...publicCaseEvidence(ckdApprovalCorrection,"amendmentScope").evidence,...publicCaseEvidence(ckdApprovalCorrection,"trialResults").evidence]}},
    {label:"4. 기타 중요사항",before:publicCaseEvidence(ckdApprovalInitial,"confirmationWording"),
      after:publicCaseEvidence(ckdApprovalCorrection,"replacesApplication")},
  ],
};

function annualAmendmentRow(receipt: string, field: string) {
  const filing = publicEvents.filings.find(item => item.receipt === receipt);
  const rows: readonly {key: string; label: string; value: string; source: Omit<ChangeEvidence,"location">; table?: EquityTableColumns;
    note?: Parameters<typeof filedNoteValue>[1]}[] = filing?.rows ?? [];
  const row = rows.find(item => item.key === field);
  const amount = row?.value.split(" · ",1)[0];
  return {text:row?.table ? filedEquityValues(row.table) : row?.note ? filedNoteValue(row.value,row.note) : amount ? amount + "원" : "미확인",
    evidence:row ? [{...row.source,location:`접수 ${receipt} · ${row.label}`}] : []};
}

const annualAmendmentInitial = "20250318001450";
const annualAmendmentCorrected = "20250325000403";
const compareAnnualRow = ([label,field]: string[]) => ({
  label,before:annualAmendmentRow(annualAmendmentInitial,field),after:annualAmendmentRow(annualAmendmentCorrected,field),
});
const ckdAnnualAmendment: FilingComparison = {
  title:"연결 손익계산서",
  editions:["3월 18일 최초본", "3월 25일 기재정정"],
  rows:[["매출원가","consolidatedCostOfSales"],["판매비와관리비","consolidatedSellingAndAdmin"],
    ["경상연구개발비","consolidatedResearchExpenses"],["법인세비용","consolidatedIncomeTax"],
    ["당기순이익","consolidatedNetIncome"]].map(compareAnnualRow),
};
const ckdAnnualEquityAmendment: FilingComparison = {
  title:"연결·별도 자본변동표",
  editions:ckdAnnualAmendment.editions,
  rows:[["연결 · 자기주식의 취득","consolidatedEquityTreasuryAcquisition"],
    ["연결 · 무상증자","consolidatedEquityBonusIssue"],
    ["연결 · 기초자본","consolidatedEquityOpening"],
    ["연결 · 기말자본","consolidatedEquityClosing"],
    ["별도 · 자기주식의 취득","separateEquityTreasuryAcquisition"],
    ["별도 · 기초자본","separateEquityOpening"],
    ["별도 · 무상증자","separateEquityBonusIssue"],
    ["별도 · 기말자본","separateEquityClosing"]].map(compareAnnualRow),
};
const ckdAnnualNoteAmendment: FilingComparison = {
  title:"재무제표 주석의 최초·정정 값",
  editions:ckdAnnualAmendment.editions,
  rows:[
    ["연결 · 2023년 전기 법인세부담액","consolidatedNoteTaxBurden"],
    ["연결 · 2023년 전기 법인세비용 합계","consolidatedNoteTaxTotal"],
    ["연결 · 2024년 해외사업환산손익","consolidatedNoteTranslation"],
    ["연결 · 2024년 기타자본구성요소 합계","consolidatedNoteOtherCapitalTotal"],
    ["별도 · 2024년 공정가치 측정 금융자산 평가손실 적립금","separateNoteFairValueReserve"],
    ["별도 · 2024년 지분법자본변동","separateNoteEquityChange"],
    ["별도 · 2024년 기타자본구성요소 합계","separateNoteOtherCapitalTotal"],
    ["별도 · 2024년 서울보증보험 제공 지급보증 금액","separateNoteGuarantee"],
  ].map(compareAnnualRow),
};

const ckdDividendChangeNotice = dividendEvidence("20261211801260", "priorNotice", "2. 주요내용 · 배당기준일 관련 유의사항");
const ckdDividendRightsNotice = dividendEvidence("20261211801260", "noticeRights", "2. 주요내용 · 주식 보유 조건");
const ckdDividendTimingNotice = dividendEvidence("20261211801260", "noticeDeadline", "2. 주요내용 · 기준일 공시 예정");
const ckdDividendConfirmationDate = dividendEvidence("20261211801260", "noticeConfirmationDate", "3. 결정(확인)일자");
const ckdDividendPreviousDate = dividendEvidence("20251211800218", "recordDate", "2. 주주명부폐쇄(기준일)");
const ckdDividendPreviousVote = dividendEvidence("20251211800225", "voteDate", "1. 기준일")
  .concat(dividendEvidence("20251211800225", "votePurpose", "3. 설정사유"));
const ckdDividendCurrentVote = dividendEvidence("20261211800885", "voteDate", "1. 기준일")
  .concat(dividendEvidence("20261211800885", "votePurpose", "3. 설정사유"));
const ckdDividendPreviousAmount = dividendEvidence("20260326801137", "perShare", "2. 배당 · 기말배당금");
const ckdDividendCharterVote = evidence("DART 종근당 제11기 정기주총 결과", "4. 기타 결의내용 · 제2호 의안",
  "제2호 의안: 정관 일부 변경의 건 ▶ 원안대로 승인",
  dividendRowUrl("https://dart.fss.or.kr/report/viewer.do?rcpNo=20240328801670&dcmNo=9775253&eleId=0&offset=0&length=0&dtd=HTML",
    "제2호 의안: 정관 일부 변경의 건"));
const ckdDividendCharterClause = evidence("DART 종근당 제11기 정기주총 소집공고", "제2호 의안 · 정관 신구대비표 제42조 제2항",
  "이 회사는 이사회 결의로 제1항의 배당을 받을 수 있는 주주를 확정하기 위한 기준일을 정할 수 있으며, 기준일을 정한 경우 그 기준일의 2주 전에 이를 공고하여야 한다.",
  dividendRowUrl("https://dart.fss.or.kr/report/viewer.do?rcpNo=20240228007657&dcmNo=9675889&eleId=15&offset=32084&length=969976&dtd=dart3.xsd",
    "이 회사는 이사회 결의로 제1항의 배당을 받을 수 있는 주주를 확정하기 위한 기준일을 정할 수 있으며"));

const businessPurposeForm = evidence("금감원 제3-7-2조 신구대비표", "보도자료 PDF 4쪽 · 사업목적 제3항",
  "해당 사업의 내용과 전망에 관하여 아래의 내용을 포함하여 기재한다.",
  "https://eiec.kdi.re.kr/policy/callDownload.do?num=240188&filenum=1#page=4");
const ckdPurposeOriginalUrl = "https://dart.fss.or.kr/report/viewer.do?rcpNo=20230811001977&dcmNo=9384350&eleId=8&offset=82489&length=14201&dtd=dart3.xsd";
const ckdPurposeCorrectedUrl = "https://dart.fss.or.kr/report/viewer.do?rcpNo=20231114001135&dcmNo=9495702&eleId=10&offset=89413&length=14948&dtd=dart3.xsd";
const ckdPurposeOldPlan = evidence("DART 종근당 2023년 반기 최초본", "5. 정관에 관한 사항 · 4) 향후 추진계획",
  "기존 수행 완료한 용역과제 이외에 향후 규제 변화에 따른 다양한 용역과제의 사업성을 검토하여 참여 예정입니다.",
  dividendRowUrl(ckdPurposeOriginalUrl, "기존 수행 완료한 용역과제 이외에"));
const ckdPurposeOldSection = evidence("DART 종근당 2023년 반기 최초본", "5. 정관에 관한 사항 · 다. 정관상 사업목적 추가 현황표",
  "다. 정관상 사업목적 추가 현황표",
  dividendRowUrl(ckdPurposeOriginalUrl, "다. 정관상 사업목적 추가 현황표"));
const ckdPurposeFunding = evidence("DART 종근당 반기 정정본", "5. 정관에 관한 사항 · 3. 신규사업 투자 및 예상 자금소요액",
  "해당 사항은 영업비밀 사항으로 공시기준에 따라 기재를 생략합니다.",
  dividendRowUrl(ckdPurposeCorrectedUrl, "해당 사항은 영업비밀 사항으로 공시기준에 따라 기재를 생략합니다."));
const ckdPurposeRelation = evidence("DART 종근당 반기 정정본", "5. 정관에 관한 사항 · 5. 기존 사업과의 연관성",
  "추후 연속생산 도입까지 고려한 QbD 원천기술을 부분 확보할 수 있습니다.",
  dividendRowUrl(ckdPurposeCorrectedUrl, "추후 연속생산 도입까지 고려한 QbD 원천기술을 부분 확보할 수 있습니다."));
const ckdPurposeRisk = evidence("DART 종근당 반기 정정본", "5. 정관에 관한 사항 · 6. 주요 위험",
  "위약금(지체상금, 하자보수보증금) 및 계약해지의 위험이 있습니다.",
  dividendRowUrl(ckdPurposeCorrectedUrl, "위약금(지체상금, 하자보수보증금) 및 계약해지의 위험이 있습니다."));
const ckdPurposePlan = evidence("DART 종근당 반기 정정본", "5. 정관에 관한 사항 · 7. 향후 추진계획",
  "보고서 작성 기준일 현재, 1년 이내 추진 예정사항은 없으며",
  dividendRowUrl(ckdPurposeCorrectedUrl, "보고서 작성 기준일 현재, 1년 이내 추진 예정사항은 없으며"));
const ckdPurposeRequest = evidence("DART 종근당 정정신고", "3. 정정사항 · 정관상 사업목적 추가 현황표",
  "중간점검 결과 정정요구 사항 추가 기재",
  dividendRowUrl("https://dart.fss.or.kr/report/viewer.do?rcpNo=20231114001135&dcmNo=9495702&eleId=1&offset=735&length=6401&dtd=dart3.xsd",
    "중간점검 결과 정정요구 사항 추가 기재"));

const ckdVoteNoticeBefore = "https://dart.fss.or.kr/report/viewer.do?rcpNo=20230221001999&dcmNo=8995074&eleId=2&offset=2393&length=4519&dtd=dart3.xsd";
const ckdVoteNoticeAfter = "https://dart.fss.or.kr/report/viewer.do?rcpNo=20230221002580&dcmNo=8996102&eleId=3&offset=4665&length=4625&dtd=dart3.xsd";
const holdVoteNoticeBefore = "https://dart.fss.or.kr/report/viewer.do?rcpNo=20230221001941&dcmNo=8994987&eleId=2&offset=2394&length=4684&dtd=dart3.xsd";
const holdVoteNoticeAfter = "https://dart.fss.or.kr/report/viewer.do?rcpNo=20230221002598&dcmNo=8996123&eleId=3&offset=4486&length=4745&dtd=dart3.xsd";
const kbVoteNoticeAfter = "https://dart.fss.or.kr/report/viewer.do?rcpNo=20230221002538&dcmNo=8996009&eleId=3&offset=13053&length=3498&dtd=dart3.xsd";
const beforeVoteHours = "기간 중 오전 9시부터 오후 10시까지 시스템 접속 가능";
const ckdVoteHours = evidence("DART 종근당 정정 소집공고", "5. 의결권 행사 · 전자투표 접속 시간",
  "첫날은 오전 9시부터 전자투표시스템 접속 가능하며, 그 이후 기간 중에는 24시간 접속 가능",
  dividendRowUrl(ckdVoteNoticeAfter, "24시간 접속 가능"));
const holdVoteHours = evidence("DART 종근당홀딩스 정정 소집공고", "5. 의결권 행사 · 전자투표 접속 시간",
  "기간 중 24시간 시스템 접속 가능 (공휴일도 행사 가능)",
  dividendRowUrl(holdVoteNoticeAfter, "24시간 시스템 접속 가능 (공휴일도 행사 가능)"));

function treasuryRatioEditionEvidence(receipt: string) {
  const rows = treasuryRatioOriginals(receipt);
  const table = rows?.stock_ratio;
  const note = rows?.stock_deemed_ratio;
  return {text: `총수 표 ${table ? table.value + "%" : "미확인"} · 처분간주 주석 ${note ? note.value + "%" : "미확인"}`,
    evidence: [
      ...(table ? [evidence("DART 주식의 총수 현황", `${receipt} · 보유비율 행`, table.excerpt, table.url)] : []),
      ...(note ? [evidence("DART 자기주식 처분간주 주석", `${receipt} · 보유비율 주석`, note.excerpt, note.url)] : []),
    ]};
}

type FeaturedChange = {
  company: string;
  title: string;
  triggerLabel: string;
  trigger: string;
  before: string;
  after: string;
  followUp: string;
  evidence: ChangeEvidence[];
  href: string;
};

const treasuryForm = evidence("금감원 개정 신구조문대비표", "PDF 7쪽 · 제3-4-2조 작성지침",
  "작성기준일까지 교환 청구되지 않은 자기주식이 있는 경우 보유현황에 포함하되 별도의 행으로 기재하고",
  "https://www.fss.or.kr/fss/cmmn/file/fileDown.do?atchFileId=9aca93e00afc41eca6b564f4c1f58804&fileSn=3#page=7");
const treasuryRule = {...evidence("국가법령정보센터 · 대통령령 제36484호", "제176조의2 제6항 · 2026.06.30 시행 판본",
  "자기주식보고서 작성 대상을 발행주식총수의 100분의 1 이상의 자기주식을 보유한 주권상장법인에서 자기주식을 보유한 모든 주권상장법인으로 확대함.",
  "https://www.law.go.kr/LSW/lsInfoP.do?lsiSeq=287509"),
  alternative: {label: "개정 이유의 작성 대상 확대", url: "https://law.go.kr/LSW/lsRvsRsnListP.do?chrClsCd=010202&lsId=010817&lsRvsGubun=all#:~:text=" +
    encodeURIComponent("라. 자기주식보고서 작성 대상 주권상장법인의 범위 확대")}};
export const treasuryNotices: ChangeNotice[] = [
  {
    date: "2026-03-31",
    title: "금융위 입법예고",
    detail: "자기주식 공시 대상 확대안을 공개했다.",
    evidence: [evidence("금융위원회 공고 제2026-239호", "2. 주요내용 다목 · 개정안",
      "자기주식 보유현황·처리계획 공시 대상을 모든 상장회사로 변경(안 제176조의2제6항)",
      "https://www.fsc.go.kr/po040301/view?noticeId=4140")],
  },
  {
    date: "2026-06-23",
    title: "국무회의 의결 안내",
    detail: "금융위가 보유 상장사로 확대된 범위와 6월 30일 시행 예정일을 알렸다.",
    evidence: [evidence("금융위 시행령 의결 보도자료", "3. 향후 계획 · 예정일",
      "자본시장법 시행령은 공포일(6.30일)부터 바로 시행될 예정",
      "https://www.fsc.go.kr/no010101/87169")],
  },
  {
    date: "2026-06-30",
    title: "금감원 개정 서식 공지 및 시행",
    detail: "1% 요건이 삭제됐고, 개정 서식에 미교환분의 기재 방법이 반영됐다.",
    evidence: [evidence("금감원 기업공시 길라잡이", "2026.06.30 게시 · 붙임 1~5",
      "기업공시서식 작성기준(2026.6.30. 시행)", "https://dart.fss.or.kr/info/selectGuide.do?seqno=444"), treasuryRule, treasuryForm],
  },
];

const ckdInitialSection = "https://dart.fss.or.kr/report/viewer.do?rcpNo=20260814003547&dcmNo=11537548&eleId=7&offset=58685&length=34364&dtd=dart4.xsd";
const ckdCorrectionSection = "https://dart.fss.or.kr/report/viewer.do?rcpNo=20261022000500&dcmNo=11624747&eleId=1&offset=893&length=73036&dtd=dart4.xsd";
const attachmentRow = "#:~:text=" + encodeURIComponent("[첨부] 자기주식보고서");
const ckdInitial = evidence("DART 종근당 최초 반기보고서", "2026.08.14 · I.4 주식의 총수 등 · 자기주식 보유현황",
  "발행주식총수의 100분의 1이상에 해당하는 자기주식을 보유하고 있지 않으므로 자기주식 보유현황 기재를 생략합니다.",
  ckdInitialSection + "#:~:text=" + encodeURIComponent("자기주식 보유현황 기재를 생략합니다."));
const ckdCorrection = evidence("DART 종근당 반기 정정표", "2026.10.22 · 정정사항 · 자기주식보고서 첨부 행",
  "[첨부] 자기주식보고서 여 자기주식보고서 미첨부 (주1) 미첨부 (주2) 첨부",
  ckdCorrectionSection + attachmentRow);
export const ckdTreasuryBody = {
  initial: {
    url: ckdInitialSection,
    sha256: "4a7c094e6fbeb32f2c4ffdbf9fadddc6ee67097891762d8800a5ddfe758896a7",
    text: "I.4 ‘주식의 총수 등’의 주식총수 표에는 626,712주를 기재했습니다. ‘바. 자기주식 보유현황’의 상세 기재는 생략했습니다.",
    count: {label:"DART 최초본 · 주식총수 표의 자기주식수 행",
      anchors:["Ⅴ. 자기주식수", "626,712"], excerpt:"Ⅴ. 자기주식수 | 626,712 | - | 626,712"},
    note: {label:"DART 최초본 · 상세 보유현황 생략 문구", anchors:[ckdInitial.excerpt], excerpt:ckdInitial.excerpt},
  },
  corrected: {
    url: "https://dart.fss.or.kr/report/viewer.do?rcpNo=20261022000500&dcmNo=11624747&eleId=9&offset=132305&length=59337&dtd=dart4.xsd",
    sha256: "0602a3ecec3e63b161e1141cce93ab3d56cc69e2cd40513ddd52d880e355906b",
    text: "I.4 ‘주식의 총수 등’에 상세 보유현황을 추가했습니다. 보통주 626,712주(4.54%)와 교환사채 권리행사 가능기간(2025-11-14~2030-09-14)을 기재했습니다.",
    count: {label:"DART 정정본 · 상세 보유현황 합계 행",
      anchors:["총계", "4.54"], excerpt:"총계 | 보통주 | 626,712 | 4.54"},
    note: {label:"DART 정정본 · 교환사채 권리행사 가능기간",
      anchors:["권리행사 가능기간은 2025년 11월 14일부터 2030년 9월 14일 입니다."],
      excerpt:"권리행사 가능기간은 2025년 11월 14일부터 2030년 9월 14일 입니다."},
  },
  correctionTable: {
    url: ckdCorrectionSection,
    text: "첨부 행은 미첨부 → 첨부로 기재했습니다. 본문 변경 항목은 ‘I. 회사의 개요 - 4. 주식의 총수 등’입니다.",
    excerpt: ckdCorrection.excerpt,
    row: ["[첨부] 자기주식보고서", "(주2) 첨부"].map(text => encodeURIComponent(text).replaceAll("(", "%28").replaceAll(")", "%29")).join(","),
  },
};

export function ckdTreasuryBodySources(edition: "initial" | "corrected", url = ckdTreasuryBody[edition].url) {
  const {count, note} = ckdTreasuryBody[edition];
  return [count, note].map(row => ({label:row.label, excerpt:row.excerpt,
    url:url + "#:~:text=" + row.anchors.map(encodeURIComponent).join(",")}));
}
const holdInitial = evidence("DART 종근당홀딩스 최초 반기보고서", "2026.08.14 · I.4 주식의 총수 등 · 주식의 총수 현황",
  "Ⅴ. 자기주식수 249,303 - 249,303",
  "https://dart.fss.or.kr/report/viewer.do?rcpNo=20260814003989&dcmNo=11539320&eleId=7&offset=89850&length=27214&dtd=dart4.xsd#:~:text=" +
  encodeURIComponent("Ⅴ. 자기주식수"));
const holdCorrection = evidence("DART 종근당홀딩스 반기 정정표", "2026.10.12 · 정정사항 · 자기주식보고서 첨부 행",
  "[첨부] 자기주식보고서 여 자기주식보고서 미첨부 (주1) 미첨부 (주2) 첨부",
  "https://dart.fss.or.kr/report/viewer.do?rcpNo=20261012000414&dcmNo=11610440&eleId=1&offset=892&length=71768&dtd=dart4.xsd" + attachmentRow);

const meetingDecree = evidence("상법 시행령", "제42조의2 · 2027.01.01 시행",
  "최근 사업연도 말 현재의 자산총액이 2조원 이상인 상장회사를 말한다.",
  "https://www.law.go.kr/LSW/lsInfoP.do?ancYnChk=0&chrClsCd=010202&efYd=20270101&joNo=004202&lsiSeq=288205&urlMode=lsInfoP");
const meetingGuide = evidence("법무부 전자주주총회 가이드라인", "2026.11.25 공개 · PDF 8쪽 · 의무개최 대상 판단",
  "자산총액 2조원은 상장회사 별도(개별) 재무제표를 기준으로 한다.",
  ckdAssetReview.guide);
const meetingTiming = evidence("법무부 전자주주총회 가이드라인", "PDF 8쪽 · 최초 적용 주주총회",
  "그 이후 개최되는 임시주주총회 또는 차기 정기주주총회부터 위 의무가 적용된다고 봄이 상당하다.",
  meetingGuide.url);
const electionAmendment = evidence("국가법령정보센터 · 법률 제21044호 개정문", "2026.09.10 시행 · 상법 제542조의7·제542조의12 · 부칙 제2조",
  '제542조의12제2항 단서 중 "1명"을 "2명"으로, "2명"을 "3명"으로 한다.',
  "https://www.law.go.kr/LSW/lsRvsDocListP.do?chrClsCd=010102&lsId=001702#:~:text=" + encodeURIComponent("⊙법률 제21044호"));
const electronicMeetingNotices: ChangeNotice[] = [
  {date: "2026-05-28", title: "법무부 시행령 입법예고", detail: "자산 2조원 이상 상장회사의 의무 개최 기준을 예고했다.",
    evidence: [evidence("법무부 입법예고 보도자료", "2026.05.28 · 시행령 개정안", "전자주주총회 관련 규정 등 ｢상법 시행령｣ 개정안 입법예고",
      "https://www.moj.go.kr/bbs/moj/182/606948/artclView.do")]},
  {date: "2026-07-14", title: "시행령 개정안 국무회의 통과", detail: "법무부가 의결된 개정안을 공개했다.",
    evidence: [evidence("법무부 국무회의 통과 안내", "2026.07.14 · 본문",
      "전자주주총회 도입을 위한 상법 시행령 개정안이 오늘(7. 14.) 국무회의에서 의결되었습니다.",
      "https://www.moj.go.kr/bbs/moj/182/608497/artclView.do")]},
  {date: "2026-07-21", title: "개정 시행령 공포", detail: "제42조의2의 전자주총 의무 대상과 해당 시행일이 확정됐다.", evidence: [meetingDecree]},
  {date: "2026-11-25", title: "법무부 실무 가이드 공개", detail: "별도 재무제표와 최초 도달 결산의 주총 승인 시점을 안내했다.",
    evidence: [evidence("법무부 가이드 공개", "2026.11.25 · 가이드라인 공지", "전자주주총회의 원활한 개최 및 운영을 위한 가이드라인",
      ckdAssetReview.guideNotice), meetingGuide, meetingTiming]},
  {date: "2027-01-01", title: "전자주총 제도 시행일", detail: "최근 사업연도 말 자산총액 2조원 이상 상장회사의 의무 개최 기준이 적용된다.", evidence: [meetingDecree]},
];
const dividendNotice = evidence("DART 배당 사전 안내", "2025.12.12 · 2. 주요내용 · 정관 제42조 제2항",
  "(변경 전) 매 결산기말(12월 31일) (변경 후) 이사회에서 정하는 날",
  "https://dart.fss.or.kr/report/viewer.do?rcpNo=20251212801226&dcmNo=10921978&eleId=0&offset=0&length=0&dtd=HTML");

const termComparison: FilingComparison = {
  editions: ["종전 정관", "2026.03.26 주총 가결"],
  rows: ([
    ["종근당", "ckd"], ["종근당홀딩스", "hold"], ["경보제약", "kb"],
  ] as const).map(([label, id]) => {
    const company = charterEvidence.companies[id];
    const vote = company.results[company.charterAgenda];
    const history = company.history[0];
    const proposal = evidence("DART " + label + " 주총 소집공고", "3. 정관의 변경 · 제28조 신구대조",
      company.charter.excerpt, company.charter.url);
    return {label, before: {text: company.charter.before, evidence: [proposal]},
      after: {text: company.charter.after, evidence: [proposal,
        evidence("DART " + label + " 주총 결과", "회의목적사항 · 제" + company.charterAgenda + "호 의안",
          vote.excerpt, vote.url),
        evidence("DART " + label + " 1분기보고서", "I.5. 정관에 관한 사항 · 3월 26일 정관 변경 이력",
          history.excerpt, history.url)]}};
  }),
};
export const disclosureChanges: [DisclosureChange, ...DisclosureChange[]] = [
  {
    id: "treasury",
    companies: ["ckd"],
    topic: "종근당 자기주식",
    company: "종근당 · 2026년 반기보고서",
    title: "반기 자기주식보고서 미첨부와 당일 정정",
    status: "10월 22일 게시 확인 · 최초 첨부 접수 미확인",
    notices: treasuryNotices,
    comparison: {
      editions: ["8.14 최초본 · DART 20260814003547", "10.22 17:46 KIND 공개 판본 · DART 20261022000500"],
      rows: [
        {label: "자기주식 보유비율", before: treasuryRatioEditionEvidence("20260814003547"), after: treasuryRatioEditionEvidence("20261022000500")},
        {label: "I.4 자기주식 보유현황", before: {text: "총수 표 626,712주 · 상세표 생략",
          evidence:ckdTreasuryBodySources("initial").map(source => evidence(source.label, "20260814003547 · I.4", source.excerpt, source.url))},
          after: {text: "보통주 626,712주(4.54%) · 행사 가능기간 기재",
            evidence:ckdTreasuryBodySources("corrected").map(source => evidence(source.label, "20261022000500 · I.4", source.excerpt, source.url))}},
        {label: "자기주식보고서", before: {text: "최초 제출일에 미첨부", evidence: [ckdCorrection,
            evidence("최초본 DART 첨부선택 목록", "20260814003547 · 이후 게시까지 표시되는 메뉴",
              "최초 제출일 기준 자기주식보고서 첨부 0개",
              "https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260814003547#att")]},
          after: {text: "10.22 게시 확인 · 동일일 최초 첨부 접수 미확인", evidence: [ckdCorrection,
            evidence("DART 첨부선택 목록", "20261022000500 · 10월 22일 게시 여부", "[추가] 자기주식보고서",
              "https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261022000500#att")]}},
      ],
    },
    steps: [
      {
        title: "교환사채 미교환분의 기재 범위 확인",
        detail: "종근당은 반기 말 주식총수 표에 626,712주를 표시했지만, 자기주식 보유현황의 상세 기재와 보고서 첨부는 생략했다.",
        evidence: [ckdInitial],
      },
      {
        title: "1% 요건 삭제 및 미교환분 기재",
        detail: "2026.06.30부터 자기주식 보유 상장회사로 작성 대상이 확대됐다. 개정 전 발행한 교환사채의 미교환 주식은 보유현황에 별도 행으로 기재한다.",
        evidence: [treasuryRule, treasuryForm],
      },
      {
        title: "종전 1% 기준을 들어 상세 기재 생략",
        detail: "2026.08.14 최초 제출본은 교환대상 주식을 발행일에 처분한 것으로 보고, 1% 미만을 근거로 보유현황 기재를 생략했다.",
        evidence: [ckdInitial, ckdCorrection],
      },
      {
        title: "보고서 첨부 및 I.4 본문 정정",
        detail: "2026.10.22 정정표는 첨부를 기재했고 DART 목록은 같은 날 게시를 표시한다. I.4 ‘주식의 총수 등’의 상세 기재도 보완됐다.",
        evidence: [ckdCorrection],
      },
    ],
    followUp: "다음 사업·반기보고서 작성 전 미교환 수량과 행사 가능기간을 대장과 대사하고, 보고서의 이사회 승인과 첨부를 확인한다.",
    detailHref: "#cases-treasury",
  },
  {
    id: "ckd-bay-investment",
    companies:["ckd","hold"],
    topic:"종근당 배곧 토지·시설투자",
    company:"종근당·종근당홀딩스",
    title:"배곧 부지 계약과 시설투자 공시",
    status:"계약금액·시설투자·실제 지급 구분",
    event:true,
    comparison:ckdLandFacility,
    timeline:bayTimeline,
    comparisonAvailableOn:"2026-06-11",
    comparisonPendingText:"조회 기준일까지 신규시설투자 결정 공시의 원문은 미확인입니다.",
    stepLabels:["확인 계기","부지 취득 원문","시설투자 원문","담당자 확인"],
    steps:[
      {title:"투자양해각서의 전체 사업비",detail:"공개한 총투자 규모에는 토지, 시설투자와 연구개발비·인건비를 포함한 운영비가 들어 있다.",
        evidence:publicCaseEvidence("20250610800576","scale").evidence},
      {title:"2025년 부지 취득 계약",detail:"공시된 취득가액은 제세공과금과 부대비용을 제외한 계약금액이다. 홀딩스 공시는 자회사 종근당의 같은 거래를 기재했다.",
        evidence:[...publicCaseEvidence(ckdLandReceipt,"costs").evidence,...publicCaseEvidence(holdLandReceipt,"reporter").evidence]},
      {title:"2026년 건물 시설투자",detail:"시설투자 공시는 건물에 관한 투자이며, 토지 취득은 2025년에 별도 공시했다.",
        evidence:publicCaseEvidence(ckdFacilityReceipt,"landScope").evidence},
      {title:"잔금 예정일과 회사가 보고한 취득 완료",detail:"6월 공시는 잔금 예정일을, 3분기보고서는 토지 취득 완료일을 기재했다. 실제 잔금 지급과 소유권 이전은 미확인이다.",
        evidence:[...publicCaseEvidence(ckdLandReceipt,"expected").evidence,...publicCaseEvidence(ckdLandProgressReceipt,"completion").evidence]},
    ],
    followUp:"공시를 대조할 때 부지 계약금액과 시설투자액을 별도 행으로 둔다. 실거래 완료가 필요하면 잔금 지급과 소유권 이전 자료를 확인한다.",
    detailHref:"#chat",
  },
  {
    id:"ckd-marketing-approval",
    companies:["ckd","hold"],
    topic:"종근당 품목허가 최초·정정",
    company:"종근당·종근당홀딩스",
    title:"엠파맥스에스정 품목허가 공시의 정정",
    status:"임상 3상 결과 추가",
    event:true,
    comparison:ckdApprovalComparison,
    stepLabels:["승인 확인","최초 공시","정정표와 본문","홀딩스 제출본"],
    steps:[
      {title:"신청일과 허가일을 각각 확인",detail:"신청일은 2024년 5월 14일, 식약처 허가일은 2025년 4월 7일이다. 회사는 4월 8일에 승인을 확인했다.",
        evidence:[...publicCaseEvidence(ckdApprovalInitial,"applicationDate").evidence,...publicCaseEvidence(ckdApprovalInitial,"approvalDate").evidence]},
      {title:"2025년 4월 8일 최초 공시",detail:"최초본의 주요내용에는 품목, 적응증, 신청·허가, 기대효과와 향후 계획이 기재됐다.",
        evidence:publicCaseEvidence(ckdApprovalInitial,"initialScope").evidence},
      {title:"2025년 4월 9일의 정정표와 본문",detail:"정정표는 2. 주요내용에 임상 3상 결과를 추가했다고 기재했다. 앞선 신청 공시를 갈음한다는 문장은 4. 기타 중요사항에서 확인한다.",
        evidence:[...publicCaseEvidence(ckdApprovalCorrection,"correctionReason").evidence,...publicCaseEvidence(ckdApprovalCorrection,"replacesApplication").evidence]},
      {title:"홀딩스는 자회사 종근당 내용을 별도로 공시",detail:`홀딩스 최초 접수는 ${holdApprovalInitial}, 정정 접수는 ${holdApprovalCorrection}이다. 두 판본에서 자회사와 본문을 확인한다.`,
        evidence:[...publicCaseEvidence(holdApprovalInitial,"reporter").evidence,...publicCaseEvidence(holdApprovalCorrection,"reporter").evidence]},
    ],
    followUp:"시장 진출 예정은 공시의 계획이다. 실제 출시일과 2024년 신청 당시의 별도 접수 원문은 미확인이다.",
    detailHref:"#chat",
  },
  {
    id: "assets",
    companies: allCompanies,
    topic: "자산 2조원 준비",
    company: "종근당·종근당홀딩스·경보제약 · 결산과 주주총회 준비",
    title: "자산 2조원 도달 시 주총·이사회 준비",
    status: "도달 시나리오",
    notices: electronicMeetingNotices,
    steps: [
      {
        title: "어떤 결산 수치로 판단할까",
        detail: "전자주총 의무는 승인된 최근 사업연도 말 별도 결산을 확인한다. 분기 수치는 준비 일정에 활용한다.",
        evidence: [meetingGuide],
      },
      {
        title: "전자주총 제도 2027.01.01 시행",
        detail: "적용 회사는 현장·전자 주총을 병행한다. 법무부 안내에 따르면 처음 2조원 이상인 별도 결산을 승인한 정기주총 뒤 첫 주총부터 적용한다.",
        evidence: [meetingDecree, meetingTiming],
      },
      {
        title: "확인한 별도 수치는 2조원 미만",
        detail: "2025년 말 별도 자산은 1,786,937,713,807원이며 정기주총에서 2026.03.26에 승인됐다. 2026년 3분기 별도 자산은 1,861,633,663,043원이다.",
        evidence: [evidence("DART 종근당 사업보고서", "2025년 말 · 4-1. 별도 재무상태표 · 단위 원",
          "자산총계 1,786,937,713,807", ckdAssetReview.annual.url),
        evidence("DART 종근당 정기주주총회결과", "2026.03.26 · 1. 재무제표",
          "1. 재무제표 승인", ckdAssetReview.approval.url),
        evidence("DART 종근당 3분기보고서", "2026년 3분기 · 4-1. 별도 재무상태표 · 단위 원",
          "자산총계 1,861,633,663,043", ckdAssetReview.quarter.url)],
      },
      {
        title: "정관·소집공고·선임 안건 점검",
        detail: "결산과 주총 승인일을 기록하고, 전자주총과 이사·감사위원 선임의 적용 기준을 구분해 각각 준비한다.",
      },
    ],
    tasks: [
      {
        title: "전자주총 소집·운영",
        detail: "운영규정과 이사회 소집결의·소집공고 초안을 준비하고, 원격 본인확인·질의·표결·장애 대응을 시험한다.",
        evidence: [meetingTiming],
      },
      {
        title: "집중투표와 정관",
        detail: "2026.09.10 이후 대상 회사의 이사 선임을 위한 첫 주총 소집부터 적용례를 확인한다. 선임할 이사가 2명 이상이면 정관의 배제 조항과 의결권 있는 주식 1% 이상 주주의 청구·6주 기한을 점검한다.",
        evidence: [evidence("상법", "제542조의7 제3항 · 집중투표 배제 제한",
          "제2항의 상장회사는 제382조의2제1항에도 불구하고 정관으로 집중투표를 배제할 수 없다.",
          "https://www.law.go.kr/lsLinkCommonInfo.do?chrClsCd=010202&lsJoLnkSeq=1026974461"),
        evidence("상법 시행령", "제33조 · 집중투표 대상 회사",
          "최근 사업연도 말 현재의 자산총액이 2조원 이상인 상장회사를 말한다.",
          "https://law.go.kr/lsLinkCommonInfo.do?lspttninfSeq=75811"), electionAmendment],
      },
      {
        title: "감사위원회와 분리선임",
        detail: "감사위원회 설치 대상과 정관을 대조한다. 2026.09.10 시행 개정문의 분리선임 2명과 정관상 인원을 확인하고, 후보 요건과 의결권 제한을 반영한 선임 안건·산정표를 준비한다.",
        evidence: [evidence("상법", "제542조의11 제1항 · 감사위원회",
          "자산 규모 등을 고려하여 대통령령으로 정하는 상장회사는 감사위원회를 설치하여야 한다.",
          "https://law.go.kr/LSW/lsLinkCommonInfo.do?chrClsCd=010202&lsJoLnkSeq=1026974809"),
        evidence("상법 시행령", "제37조 제1항 · 감사위원회 설치 대상",
          "최근 사업연도 말 현재의 자산총액이 2조원 이상인 상장회사를 말한다.",
          "https://law.go.kr/lsLinkCommonInfo.do?lspttninfSeq=75841"), electionAmendment],
      },
      {
        title: "이사회 구성과 후보추천",
        detail: "독립이사 3명 이상·이사회 과반과 후보추천위원회 설치를 확인한다. 이사회 성별 구성은 자본시장법의 대상 규정과 실제 선임 후 구성을 대조한다.",
        evidence: [evidence("법무부 상법 개정 의결", "2025.07.15 안내 · 독립이사와 선임비율", "상장회사 사외이사 명칭 ‘독립이사’ 변경 및 의무선임 비율 확대",
          "https://www.moj.go.kr/bbs/moj/182/597096/artclView.do"), evidence("상법", "제542조의8 제1항·제4항 · 독립이사와 후보추천위원회",
          "독립이사는 3명 이상으로 하되, 이사 총수의 과반수가 되도록 하여야 한다.",
          "https://www.law.go.kr/lsLinkCommonInfo.do?chrClsCd=010202&lsJoLnkSeq=1031757345"),
        evidence("상법 시행령", "제34조 제2항 · 독립이사 관련 자산 기준",
          "최근 사업연도 말 현재의 자산총액이 2조원 이상인 상장회사를 말한다.",
          "https://www.law.go.kr/lsLinkCommonInfo.do?lsJoLnkSeq=1026974537"),
        evidence("자본시장법", "제165조의20 · 이사회의 성별 구성",
          "이사회의 이사 전원을 특정 성(性)의 이사로 구성하지 아니하여야 한다.",
          "https://www.law.go.kr/법령/자본시장과금융투자업에관한법률/제165조의20")],
      },
    ],
    followUp: "결산 확정 후 조항별 자산 산정 범위·기준일·시행 부칙을 적용해 첫 적용 회의와 공시 일정을 확정한다.",
    detailHref: "#rules-asset-threshold",
  },
  {
    id: "treasury-holdings",
    companies: ["hold"],
    topic: "종근당홀딩스 자기주식",
    company: "종근당홀딩스 · 2026년 반기보고서",
    title: "자기주식보고서 첨부 후 본문 두 항목 대조",
    status: "첨부 반영 · 본문 정정 검토",
    conflictReceipt: "20261012000414",
    reviewReceipt: "20261012000414",
    notices: treasuryNotices,
    comparison: {
      editions: ["8.14 최초 반기보고서", "10.12 반기 정정본"],
      rows: [
        {label: "자기주식 보유비율", before: treasuryRatioEditionEvidence("20260814003989"), after: treasuryRatioEditionEvidence("20261012000414")},
        {label: "자기주식보고서", before: {text: "249,303주 보유 · 최초 제출일 미첨부", evidence: [holdInitial, holdCorrection]},
          after: {text: "10.12 첨부 게시 · 날인본 확인", evidence: [holdCorrection,
            evidence("DART 자기주식보고서 날인본", "10월 12일 게시 첨부 · dcmNo 11610445", "261012 - 자기주식보고서(날인본)",
              "https://dart.fss.or.kr/report/viewer.do?rcpNo=20260814003989&dcmNo=11610445&eleId=1&offset=603&length=344&dtd=dart4.xsd")]}},
      ],
    },
    steps: [
      { title: "반기 말 보유분의 첨부 의무 확인", detail: "기준일에 남아 있는 자기주식이 개정 기준의 보고 대상인지 확인해야 했다." },
      { title: "1% 요건 삭제", detail: "반기 말·사업연도 말에 자기주식을 보유한 상장회사까지 작성 대상이 확대됐다.", evidence: [treasuryRule] },
      { title: "자기주식보고서 미첨부", detail: "2026.08.14 최초본은 자기주식 249,303주를 표시했다. 첨부 누락은 이후 정정표에서 확인했다.", evidence: [holdInitial, holdCorrection] },
      { title: "첨부 반영 후 두 표기 수정 검토", detail: "2026.10.12 정정본에 자기주식보고서가 추가됐다. 자기주식 주식 종류와 교환권 행사 종료일은 관련 표·주석을 대조해 수정 범위를 검토한다.", evidence: [holdCorrection] },
    ],
    followUp: "자기주식 대장과 교환사채 조건을 대조하고, 정정 필요성과 범위를 검토한다. 제출 시에는 정정표, 본문 총계와 주석, 첨부의 표기를 맞춘다.",
    detailHref: "#cases-treasury",
  },
  {
    id: "ckd-dividend",
    companies: ["ckd"],
    topic: "종근당 결산배당",
    company: "종근당 · 제13기와 제14기 결산배당",
    title: "연말 기준일 결정에서 별도 결정 안내로",
    status: "2026.12.11 · 제14기 배당기준일 미정",
    notices: [{
      date: "2023-01-31",
      title: "금융위·법무부 결산배당 절차 안내",
      detail: "상법 제354조에 대한 유권해석으로 주총 의결권 기준일과 결산배당 기준일을 분리할 수 있다고 안내했다.",
      evidence: [evidence("금융위원회 배당절차 개선방안", "2. 개선방안 · 1) 결산배당(상법)",
        "주주총회일 이후로 배당기준일을 정할 수 있도록 상법 제354조에 대한 유권해석을 안내합니다",
        dividendRowUrl("https://www.fsc.go.kr/no010101/79358", "결산배당(상법)"))],
    }],
    timeline: [
      {date:"2024-02-28",title:"정관 제42조 제2항 변경안 공시",
        detail:"배당을 받을 주주를 확정하는 기준일을 이사회가 정할 수 있도록 하는 안을 주총에 올렸다.",evidence:[ckdDividendCharterClause]},
      {date:"2024-03-28",title:"정기주총에서 정관 변경 승인",
        detail:"정기주총 결과에 정관 일부 변경의 가결을 기재했다.",evidence:[ckdDividendCharterVote]},
      {date:"2025-12-11",title:"2025년 결산배당과 의결권 기준일 공시",
        detail:"배당기준일과 정기주총 의결권 기준일을 각각 2025년 12월 31일로 정했다.",
        evidence:[...ckdDividendPreviousDate,...ckdDividendPreviousVote]},
      {date:"2026-03-26",title:"2025년 결산의 기말배당금 주당 500원",
        detail:"정기주총 결과의 보통주 기말배당금 행에서 주당 500원을 확인한다.",evidence:ckdDividendPreviousAmount},
      {date:"2026-12-11",title:"2026년 결산의 두 기준일을 별도 안내",
        detail:"주총 의결권 기준일을 2026년 12월 31일로 설정했다. 배당기준일은 2027년 이사회에서 정해 기준일 2주 전까지 공시할 계획이다.",
        evidence:[...ckdDividendCurrentVote,...ckdDividendChangeNotice,...ckdDividendTimingNotice,...ckdDividendConfirmationDate]},
    ],
    comparisonAvailableOn:"2026-12-11",
    comparisonPendingText:"조회 기준일까지 제14기 배당 안내와 의결권 기준일 설정의 공시 원문은 미확인입니다.",
    stepLabels: ["검토할 문제", "종근당 정관 적용", "2025년 결산", "2026년 결산"],
    steps: [
      {title: "연말일이 정하는 권리를 구분", detail: "종근당은 2025년 결산배당의 기준일을 연말로 정했다. 2026년 결산에서는 배당기준일을 추후 정한다고 안내했고, 주총 의결권 기준일을 별도 공시했다."},
      {title: "2024.03.28 제11기 정기주총에서 정관 변경 승인",
        detail: "정관 제42조 제2항의 배당기준일을 매 결산기말에서 이사회가 정하는 날로 변경했다.",
        evidence: [ckdDividendCharterVote, ckdDividendCharterClause]},
      {title: "2025.12.11 배당기준일 결정",
        detail: "배당기준일을 2025.12.31로 정했다. 주당 배당금은 2026.03.26 정기주총 결과에서 확인한다.",
        evidence: [...ckdDividendPreviousDate, ...ckdDividendPreviousAmount]},
      {title: "2026.12.11 두 권리의 기준일을 따로 안내",
        detail: "주총 의결권 기준일은 2026.12.31이다. 배당기준일은 2027년 이사회에서 결정해 기준일 2주 전까지 공시할 예정이라고 안내했다. 안내문에 적힌 확인일은 12월 10일이다.",
        evidence: [...ckdDividendCurrentVote, ...ckdDividendChangeNotice, ...ckdDividendTimingNotice, ...ckdDividendConfirmationDate]},
    ],
    comparison: {editions: ["2025년 결산 · 제13기", "2026년 결산 · 제14기"], rows: [
      {label: "배당기준일", before: {text: "2025.12.31 결정", evidence: ckdDividendPreviousDate},
        after: {text: "미확인 · 2027년 이사회에서 결정 예정", evidence: ckdDividendChangeNotice}},
      {label: "주총 의결권 기준일", before: {text: "2025.12.31", evidence: ckdDividendPreviousVote},
        after: {text: "2026.12.31", evidence: ckdDividendCurrentVote}},
      {label: "배당받으려면 보유해야 하는 기준일", before: {text: "2025.12.31", evidence: ckdDividendPreviousDate},
        after: {text: "이사회가 정할 배당기준일 · 12월 31일 보유만으로 배당 권리 미확정", evidence: ckdDividendRightsNotice}},
      {label: "보통주 1주당 배당금", before: {text: "500원 · 2026.03.26 정기주총 결과", evidence: ckdDividendPreviousAmount},
        after: {text: "미확인 · 후속 배당 결정과 주총 결과 확인 필요", evidence: []}},
    ]},
    followUp: "12월 31일은 주총 의결권 기준일로 표기한다. 배당 안내에는 기준일 추후 결정과 공시 계획을 적는다. 후속 이사회·주총 원문에서 확정일, 주당 금액, 총액을 각각 확인한다.",
    detailHref: "#chat",
  },
  {
    id: "dividend",
    companies: ["hold"],
    topic: "종근당홀딩스 결산배당",
    company: "종근당홀딩스 · 제71기 결산배당",
    title: "배당과 주총의 기준일을 각각 공시",
    status: "후속 공시 확인",
    steps: [
      {
        title: "연말 기준일이 적용되는 권리 확인",
        detail: "12월 31일 기준일 신고는 정기주총 의결권 행사를 위한 것이었다.",
        evidence: [evidence("DART 기준일 신고", "2025.12.12 · 3. 설정 사유",
          "제71기 정기주주총회 의결권 행사를 위한 권리주주 확정",
          "https://dart.fss.or.kr/report/viewer.do?rcpNo=20251212801213&dcmNo=10921946&eleId=0&offset=0&length=0&dtd=HTML")],
      },
      { title: "결산기 말에서 이사회 결정일로", detail: "정관 제42조 제2항에 따라 이사회가 배당기준일을 별도로 정한다.", evidence: [dividendNotice] },
      { title: "배당기준일은 추후 결정 예정", detail: "2025.12.12에는 배당기준일을 추후 결정한다고 안내하고, 주총 의결권 기준일을 별도로 신고했다.", evidence: [dividendNotice] },
      {
        title: "3월 31일을 배당기준일로 별도 공시",
        detail: "2026.02.25 주당 1,400원과 배당기준일 2026.03.31을 공시했다. 2026.03.26 주총 결과에서 기말배당금 1,400원과 의결권 기준일 2025.12.31을 각각 확인했다.",
        evidence: [
          evidence("DART 종근당홀딩스 배당기준일 결정", "2026.02.25 · 2. 주주명부폐쇄(기준일)", "기준일 2026-03-31",
            "https://dart.fss.or.kr/report/viewer.do?rcpNo=20260225800628&dcmNo=11054012&eleId=0&offset=0&length=0&dtd=HTML"),
          evidence("DART 종근당홀딩스 현금·현물배당 결정", "2026.02.25 · 3. 1주당 배당금 · 6. 배당기준일", "보통주식 1,400 · 배당기준일 2026-03-31",
            "https://dart.fss.or.kr/report/viewer.do?rcpNo=20260225800635&dcmNo=11054070&eleId=0&offset=0&length=0&dtd=HTML#:~:text=6.%20%EB%B0%B0%EB%8B%B9%EA%B8%B0%EC%A4%80%EC%9D%BC"),
          evidence("DART 종근당홀딩스 정기주주총회 결과", "2026.03.26 · 2. 기말배당금 · 4. 의결권행사기준일 · 제1호 의안", "기말배당금 1,400 · 의결권행사기준일 2025-12-31 · 제71기 재무제표 승인안 가결",
            "https://dart.fss.or.kr/report/viewer.do?rcpNo=20260326803185&dcmNo=11185258&eleId=0&offset=0&length=0&dtd=HTML#:~:text=4.%20%EC%9D%98%EA%B2%B0%EA%B6%8C%ED%96%89%EC%82%AC%EA%B8%B0%EC%A4%80%EC%9D%BC"),
        ],
      },
    ],
    followUp: "다음 결산에도 배당기준일 결정·공고, 배당안 공시, 주총 결과를 각각 확인한다.",
    detailHref: "#cases-dividend",
  },
  {
    id: "kb-dividend",
    companies: ["kb"],
    topic: "경보제약 결산배당",
    company: "경보제약 · 제39기 결산배당",
    title: "기준일 결정부터 배당안 승인까지 확인",
    status: "배당기준일·금액·주총 결과 확인",
    stepLabels: ["배당기준일", "배당안", "주총 결과", "의결권 기준일"],
    steps: [
      { title: "2025.12.12 · 배당기준일 결정", detail: "이사회가 배당기준일을 2025.12.31로 정했다. 배당 실시 여부와 금액은 추후 결정한다고 안내했다.",
        evidence: [evidence("DART 경보제약 배당기준일 결정", "2. 기준일 · 5. 기타 투자판단과 관련한 중요사항", "기준일 2025-12-31",
          "https://dart.fss.or.kr/report/viewer.do?rcpNo=20251212800679&dcmNo=10921138&eleId=0&offset=0&length=0&dtd=HTML")] },
      { title: "2026.02.24 · 배당안 공시", detail: "보통주 주당 50원과 배당기준일 2025.12.31을 공시했다. 금액은 주총 승인 과정에서 변경될 수 있다고 안내했다.",
        evidence: [evidence("DART 경보제약 현금·현물배당 결정", "3. 1주당 배당금 · 6. 배당기준일", "보통주식 50 · 배당기준일 2025-12-31",
          "https://dart.fss.or.kr/report/viewer.do?rcpNo=20260224801313&dcmNo=11049684&eleId=0&offset=0&length=0&dtd=HTML#:~:text=6.%20%EB%B0%B0%EB%8B%B9%EA%B8%B0%EC%A4%80%EC%9D%BC")] },
      { title: "2026.03.26 · 주총 승인", detail: "제39기 재무제표 승인안이 가결됐고 주총 결과의 기말배당금은 주당 50원이다.",
        evidence: [evidence("DART 경보제약 정기주주총회 결과", "2. 기말배당금 · 제1호 의안", "기말배당금 50 · 제39기 재무제표 승인의 건 가결",
          "https://dart.fss.or.kr/report/viewer.do?rcpNo=20260326802440&dcmNo=11183706&eleId=0&offset=0&length=0&dtd=HTML#:~:text=%EC%A0%9C39%EA%B8%B0%20%EC%9E%AC%EB%AC%B4%EC%A0%9C%ED%91%9C%20%EC%8A%B9%EC%9D%B8%EC%9D%98%20%EA%B1%B4")] },
      { title: "주총 의결권의 기준일 확인", detail: "같은 주총 결과는 의결권 행사 기준일을 2025.12.31로 별도 기재했다.",
        evidence: [evidence("DART 경보제약 정기주주총회 결과", "4. 의결권행사기준일", "의결권행사기준일 2025-12-31",
          "https://dart.fss.or.kr/report/viewer.do?rcpNo=20260326802440&dcmNo=11183706&eleId=0&offset=0&length=0&dtd=HTML#:~:text=4.%20%EC%9D%98%EA%B2%B0%EA%B6%8C%ED%96%89%EC%82%AC%EA%B8%B0%EC%A4%80%EC%9D%BC")] },
    ],
    followUp: "다음 결산의 배당기준일 신고, 배당 결정, 주총 결과에서 두 기준일과 확정 배당금을 확인한다.",
    detailHref: "#cases-dividend",
  },
  {
    id: "agm-vote",
    companies: allCompanies,
    topic: "주총 표결결과 공시",
    company: "종근당·종근당홀딩스·경보제약 · 2025년과 2026년 정기주총",
    title: "가결 여부에 더해 의안별 찬반 비율 공개",
    status: "2026.03.01 적용",
    notices: [
      {date: agmVoteAnnounced, title: "금융위원회 기업공시 개선방안 발표", detail: "의안별 표결결과를 공개하는 방안을 제시했다.",
        evidence: [evidence(agmVoteProposal.label, "2. 주주총회·임원보수 공시 내실화", "의안별 찬성률 등 표결결과 공시", agmVoteProposal.url)]},
      {date: agmVoteDecided, title: "공시규정 개정 의결", detail: "주총 당일에는 의안별 찬반 비율, 정기보고서에는 찬반 주식수까지 공개하도록 결정했다.",
        evidence: [evidence(agmVoteAdoption.label, "2. 주주총회 표결결과 공시 강화", agmVoteAdoption.excerpt ?? "", agmVoteAdoption.url)]},
      {date: agmVoteEffective, title: "개정 기준 적용", detail: "시행일 이후 개최한 주주총회부터 표결 수의 정기보고서 기재가 적용된다.",
        evidence: [evidence(agmVoteRule.label, "제4-3조제1항제3호나목 및 부칙 제2조", agmVoteRule.excerpt ?? "", agmVoteRule.url)]},
    ],
    steps: [
      {title: "2025년 주총은 승인 여부 공시", detail: "세 회사의 2025년 3월 26일 결과 공시는 기타 결의내용에 의안별 승인 결과를 기재했다."},
      {title: "발행 기준과 행사 기준 구분", detail: "의결권 있는 발행주식 총수와 실제 행사 주식수를 각각 분모로 사용한다."},
      {title: "2026년 당일 공시에 비율 추가", detail: "세 회사의 2026년 3월 26일 결과 공시에서 의안별 비율 19개 행을 확인했다."},
      {title: "정기보고서에 의안별 주식수 기재", detail: "5월 15일 DART 1분기보고서와 6월 1일 기업지배구조보고서의 표결 주식수를 대조했다."},
    ],
    stepLabels: ["종전 공시", "개정 양식", "개정 후 공시", "표결 근거"],
    followUp: "의안별 집계표에서 분모와 주식수를 확인한다. 결과 공시의 비율과 정기보고서에 기재할 주식수가 일치하는지 대조한다.",
    detailHref: "#chat",
  },
  {
    id: "ckd-business-purpose",
    companies: ["ckd"],
    topic: "종근당 사업목적 정정",
    company: "종근당 · 2023년 반기보고서",
    title: "사업목적 추가 공시의 투자·위험·계획 보완",
    status: "2023.11.14 · 정정 반영",
    notices: [
      {date: "2023-06-28", title: "금감원 기업공시서식 개정 공지",
        detail: "6월 30일부터 사업목적을 추가한 경우의 진행경과를 새 서식에 기재한다. 2023년 반기보고서부터 적용했다.",
        evidence: [evidence("DART 개정 공지", "2023.06.28 게시 · 시행 2023.06.30",
          "기업공시서식 작성기준(2023.6.30. 시행)", "https://dart.fss.or.kr/info/selectGuide.do?seqno=386"),
          businessPurposeForm]},
      {date: "2023-10-31", title: "금감원 반기보고서 중점점검 결과 배포",
        detail: "11월 1일 조간 자료에서 미흡 기업에 점검 결과와 모범사례를 안내해 다음 정기보고서 보완을 요청할 계획을 밝혔다.",
        evidence: [evidence("금감원 중점점검 결과", "PDF 1~3쪽 · 배포 10.31 · 조간 11.1",
          "신사업 진행상황 공시 점검 및 사업진행 실태분석 결과",
          "https://eiec.kdi.re.kr/policy/callDownload.do?num=244147&filenum=1#page=1")]},
    ],
    stepLabels: ["검토할 문제", "당시 적용 서식", "최초 공시", "정정 공시"],
    steps: [
      {title: "사업목적에 추가한 사업의 후속 항목 확인",
        detail: "종근당은 2023년 반기보고서의 신사업 관련 내용을 정정했다. 투자와 자금소요액, 기존 사업 연관성, 주요 위험, 향후 계획에 어떤 내용이 더해졌는지 확인한다."},
      {title: "사업목적 기재 조항 신설",
        detail: "제3-7-2조는 사업목적의 변경 내용과 추가한 사업의 추진현황·위험·향후 계획을 기재하도록 했다.",
        evidence: [businessPurposeForm]},
      {title: "2023.08.11 · 추진현황과 향후 참여 검토 기재",
        detail: "최초 반기보고서는 용역 수행과 비상용화로 인한 매출 미발생을 기재했다. 향후 다른 용역의 사업성을 검토해 참여할 예정이라고 설명했다.",
        evidence: [ckdPurposeOldPlan]},
      {title: "2023.11.14 · 중간점검 후 항목 보완",
        detail: "정정신고는 중간점검 결과에 따른 추가 기재라고 밝혔다. 투자 항목에는 영업비밀 사유의 생략을 표시했다. 개별 정정요구 공문은 미확인이다.",
        evidence: [ckdPurposeRequest, ckdPurposeFunding]},
    ],
    comparison: {editions: ["2023.08.11 · 최초 반기보고서", "2023.11.14 · 정정 반기보고서"], rows: [
      {label: "투자와 자금소요액", before: {text: "별도 항목 미기재", evidence: [ckdPurposeOldSection]},
        after: {text: "항목 추가 · 영업비밀 사유로 금액 등 기재 생략", evidence: [ckdPurposeFunding]}},
      {label: "기존 사업 연관성·주요 위험", before: {text: "두 항목 미기재", evidence: [ckdPurposeOldSection]},
        after: {text: "연속생산과의 연관성과 용역계약상 위약금·해지 위험 기재", evidence: [ckdPurposeRelation, ckdPurposeRisk]}},
      {label: "향후 추진계획", before: {text: "향후 용역 참여 검토", evidence: [ckdPurposeOldPlan]},
        after: {text: "용역 종료와 작성 기준일로부터 1년 이내 예정사항 없음 기재", evidence: [ckdPurposePlan]}},
    ]},
    followUp: "사업목적 추가일, 실제 추진 경과와 향후 일정을 구분해 작성한다. 구체적 금액을 확인할 근거가 없으면 회사가 공개한 기재 생략 사유를 확인한다.",
    reviewReceipt: "20231114001135",
    detailHref: "https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20231114001135",
  },
  {
    id: "agm-vote-hours",
    companies: ["ckd", "hold"],
    topic: "2023년 전자투표 시간 정정",
    company: "종근당·종근당홀딩스 · 2023년 2월 21일 소집공고",
    title: "같은 날 올린 두 정정본의 전자투표 안내",
    status: "기간 유지 · 접속 시간 정정",
    stepLabels: ["검토할 문제", "최초 공고", "두 정정 공고", "다른 발행사와 구분"],
    steps: [
      {title: "전자투표 기간과 접속 시간을 각각 확인",
        detail: "종근당과 종근당홀딩스는 같은 날 소집공고를 정정했다. 전자투표와 전자위임장 수여기간은 3월 12~21일로 같았고, 기간 중 접속 시간의 안내를 수정했다."},
      {title: "최초 공고에서 09시부터 22시까지 안내",
        detail: "두 회사 모두 기간 중 09시부터 22시까지 접속 가능하다고 기재했다. 마지막 날에는 17시까지 가능하다고 별도로 적었다.",
        evidence: [
          evidence("DART 종근당 최초 소집공고", "5. 의결권 행사 · 전자투표 접속 시간", beforeVoteHours,
            dividendRowUrl(ckdVoteNoticeBefore, beforeVoteHours)),
          evidence("DART 종근당홀딩스 최초 소집공고", "5. 의결권 행사 · 전자투표 접속 시간", beforeVoteHours,
            dividendRowUrl(holdVoteNoticeBefore, beforeVoteHours)),
        ]},
      {title: "첫날 09시부터, 기간 중 24시간",
        detail: "정정본은 마지막 날 17시 마감을 유지했다. 홀딩스는 공휴일 행사 가능도 명시했다. 관리기관은 종근당 삼성증권, 홀딩스 한국예탁결제원이다.",
        evidence: [ckdVoteHours, holdVoteHours,
          evidence("DART 종근당 관리기관", "5. 의결권 행사 · 전자투표 관리업무", "관리업무를 삼성증권에 위탁하였습니다",
            dividendRowUrl(ckdVoteNoticeAfter, "관리업무를 삼성증권에 위탁하였습니다")),
          evidence("DART 종근당홀딩스 관리기관", "5. 의결권 행사 · 전자투표 관리업무", "관리업무를 한국예탁결제원에 위탁하였습니다",
            dividendRowUrl(holdVoteNoticeAfter, "관리업무를 한국예탁결제원에 위탁하였습니다"))]},
      {title: "경보제약은 3월 11~20일",
        detail: "같은 날 경보제약의 소집공고 정정도 있었다. 전자투표 안내는 최초본과 정정본에서 3월 11일 09시부터 3월 20일 17시까지로 일치했다.",
        evidence: [evidence("DART 경보제약 정정 소집공고", "5. 의결권 행사 · 전자투표 행사기간",
          "2023년 3월 11일 09시 ~ 2023년 3월 20일 17시",
          dividendRowUrl(kbVoteNoticeAfter, "2023년 3월 11일 09시 ~ 2023년 3월 20일 17시"))]},
    ],
    comparison: {editions: ["2023.02.21 · 최초 소집공고", "2023.02.21 · 정정 소집공고"], rows: [
      {label: "종근당 · 삼성증권",
        before: {text: "기간 중 09~22시 · 마지막 날 17시", evidence: [
          evidence("DART 종근당 최초 접수", "5. 의결권 행사 · 전자투표 접속 시간", beforeVoteHours, dividendRowUrl(ckdVoteNoticeBefore, beforeVoteHours))]},
        after: {text: "첫날 09시 개시 · 기간 중 24시간 · 마지막 날 17시", evidence: [ckdVoteHours]}},
      {label: "종근당홀딩스 · 한국예탁결제원",
        before: {text: "기간 중 09~22시 · 마지막 날 17시", evidence: [
          evidence("DART 종근당홀딩스 최초 접수", "5. 의결권 행사 · 전자투표 접속 시간", beforeVoteHours,
            dividendRowUrl(holdVoteNoticeBefore, beforeVoteHours))]},
        after: {text: "첫날 09시 개시 · 기간 중 24시간 · 공휴일 가능 명시 · 마지막 날 17시", evidence: [holdVoteHours]}},
    ]},
    followUp: "소집공고 제출 전 관리기관의 안내와 행사기간, 첫날 개시와 마지막 날 마감, 공휴일 문구를 대조한다.",
    reviewReceipt: "20230221002580",
    detailHref: "https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20230221002580",
  },
  {
    id: "compensation",
    companies: allCompanies,
    topic: "임원 보수 공시",
    company: "종근당·종근당홀딩스·경보제약 · 2026년 반기·분기보고서",
    title: "임원 보수에 3년 성과와 주식기준보상 항목 추가",
    status: "2026.05.01 적용",
    notices: [
      {date: "2025-11-17", title: "금융위원회 공시 개선방안", detail: "임원 보수와 기업성과, 주식기준보상 기재의 개선안을 발표했다.",
        evidence: [evidence(compensationRules.proposal.label, "2. 기업성과와 임원보수 공시 개선", "임원 보수공시 강화는 ‘26년 반기보고서부터 적용", compensationRules.proposal.url)]},
      {date: "2026-01-28", title: "금융위원회 개정 의결", detail: "기업성과와 보수를 함께 기재하는 항목, 주식기준보상 지급·미실현 금액 구분을 확정했다.",
        evidence: [evidence(compensationRules.adoption.label, "3. 임원보수 공시 내실화", "총주주수익률(TSR), 영업이익 등을 임원 전체 보수총액에 병기", compensationRules.adoption.url)]},
      {date: "2026-04-27", title: "금감원 개정 작성기준 게시", detail: "5월 1일 시행 서식과 별지 제35호의 분기 적용 예외를 공개했다.",
        evidence: [evidence(compensationRules.notice.label, "2026.04.27 · 붙임 1~5", "기업공시서식 작성기준(2026.5.1. 시행)", compensationRules.notice.url),
          evidence(compensationRules.timing.label, "제4-3조제1항제3호 더목·러목 및 부칙 제1조", "2026년 5월 1일부터 시행한다.", compensationRules.timing.url)]},
    ],
    steps: [
      {title: "종전 보수 공시", detail: "2025년 사업보고서의 이사·감사 전체 표는 인원수, 보수총액과 1인당 평균 보수액을 기재했다."},
      {title: "2026년 반기부터 새 항목 적용", detail: "최근 3년 이사·감사 보수와 영업이익·총주주수익률(TSR)을 대조하고 주식기준보상 지급액과 미지급 보상 평가액을 나눠 적는다."},
      {title: "세 회사 반기보고서에서 반영 확인", detail: "실제 반기에서 전체 보수 표의 주식기준보상 열과 별도 성과표를 확인했다."},
      {title: "분기 기재 예외와 전기 수치 확인", detail: "종근당은 3분기 생략 문구를 기재했다. 홀딩스와 경보제약은 표를 포함했으며 반기와 다른 전기 수치가 있다.",
        evidence: [evidence(compensationRules.omission.label, "별지 제35호 · VIII.2 임원의 보수 등", "분기보고서의 경우에는 기업공시서식 작성기준 제9장 제2절을 기재하지 아니할 수 있다.", compensationRules.omission.url)]},
    ],
    stepLabels: ["종전 공시", "개정 기준", "실제 반기 공시", "후속 확인"],
    followUp: "반기·사업보고서의 보수대장, 주식기준보상 지급·잔액 자료와 성과 산정표를 확인한다. 전기 수치가 달라지면 결산 기준과 계산 근거를 대조한다.",
    detailHref: "#chat",
  },
  {
    id: "agm-charter",
    companies: allCompanies,
    topic: "세 회사 정관과 주총 안건",
    company: "종근당·종근당홀딩스·경보제약 · 2025년 결산 정기주총",
    title: "이사 임기 조항을 바꾸고 소집공고와 주총 결과를 대조",
    status: "세 회사 정관 변경 가결 · 종근당 결과 제목 확인",
    event: true,
    comparison: termComparison,
    stepLabels: ["이슈", "소집공고", "주총 결과", "정관 이력"],
    steps: [
      {title: "선임 안건의 임기를 주총에서 결정", detail: "세 회사는 정관 제28조의 임기를 일률적인 3년에서 3년 이하의 범위로 바꾸는 안건을 냈다."},
      {title: "소집공고에 신구대조와 후보별 임기 기재", detail: "각 회사의 소집공고에서 제28조 신구대조를 확인했다. 종근당은 사내이사 후보에 각각 2년과 3년을 제시했다."},
      {title: "2026.03.26 주총에서 별도 특별결의", detail: "종근당 제2-2호, 종근당홀딩스 제2호, 경보제약 제2호의 가결 행을 대조했다."},
      {title: "분기보고서의 정관 변경 이력 확인", detail: "2026.05.15 공개된 각 1분기보고서에 이사 임기 조항의 변경 이력이 기재됐다."},
    ],
    followUp: "소집공고와 주총 결과의 안건 번호와 제목을 먼저 맞춘다. 표기가 다르면 의사록과 제출 이력을 대조해 정정 필요 여부를 판단한다.",
    detailHref: "#chat",
  },
  {
    id: "ckd-annual-amendment",
    companies:["ckd"],
    topic:"종근당 2024년 사업보고서 정정",
    company:"종근당 · 2024년 결산",
    title:"손익계산서·자본변동표·주석의 정정",
    status:"최초·정정 원문 대조",
    event:true,
    reviewReceipt:annualAmendmentCorrected,
    comparison:ckdAnnualAmendment,
    equityComparison:ckdAnnualEquityAmendment,
    noteComparison:ckdAnnualNoteAmendment,
    stepLabels:["확인 계기","정정신고","최초 본문","정정 본문"],
    steps:[
      {title:"2024년 결산의 당기 열 대조",detail:"연결 손익계산서 비용 네 행의 괄호 표기가 달랐다. 연결·별도 자본변동표에서는 2024년의 네 행을 각 열 이름에 맞춰 비교하고, 원문의 공란과 0을 구분했다."},
      {title:"정정신고에 적힌 연결·별도 수정 범위",detail:"주1은 연결 손익계산서·자본변동표·주석, 주2는 별도 자본변동표·주석의 범위를 기재했다.",
        evidence:[...annualAmendmentRow(annualAmendmentCorrected,"revisionScopeConsolidated").evidence,
          ...annualAmendmentRow(annualAmendmentCorrected,"revisionScopeSeparate").evidence]},
      {title:"3월 18일 최초 제출",detail:"DART 최초본 연결 손익계산서의 매출원가·판관비·경상연구개발비는 당기 열에 괄호 없이 표시됐다."},
      {title:"3월 25일 기재정정",detail:"같은 행의 금액에 괄호가 붙었다. 법인세비용의 당기 금액에서는 괄호가 빠졌다."},
    ],
    followUp:"공시를 작성할 때 결산기·연결 범위·당기 열의 부호를 함께 대조한다. 표기가 달라진 구체적 원인은 확인되는 근거가 확보되면 기록한다.",
    detailHref:"#chat",
  },
  {
    id: "kb-annual-audit",
    companies: ["kb"],
    topic: "경보제약 결산 감사 전후",
    company: "경보제약 · 2025년 결산",
    title: "감사보고서 제출 뒤 달라진 당기순이익",
    status: "공시 3건 확인",
    event: true,
    stepLabels: ["확인 계기", "감사 전 공시", "감사보고서 제출", "사업보고서 대조"],
    steps: [
      {title:"같은 회계연도의 당기순이익을 대조",detail:"결산 손익구조 변경 공시와 감사보고서 제출 공시의 개별 손익표를 확인했다."},
      {title:"천원 단위의 감사 전 수치",detail:"2026년 2월 2일 공개된 손익구조 변경 공시의 당해사업연도 행이다."},
      {title:"원 단위의 감사보고서 수치",detail:"2026년 3월 16일 감사보고서 제출 공시의 같은 손익 항목을 확인했다."},
      {title:"동일 값의 후속 사업보고서",detail:"2026년 3월 18일 사업보고서의 개별 포괄손익계산서에서 해당 값을 다시 확인했다."},
    ],
    followUp:"같은 결산기와 재무제표 범위를 확인하고 단위를 맞춘 뒤 차이를 기록한다. 수치가 달라진 원인은 확인 가능한 근거가 확보되면 검토한다.",
    detailHref:"#chat",
  },
  {
    id:"ckd-treasury-trust",
    companies:["ckd"],
    topic:"종근당 자기주식 신탁계약",
    company:"종근당",
    title:"자기주식 신탁의 계약금액과 실제 취득 대조",
    status:"체결·중간 매수·만기 해지·결과보고 확인",
    event:true,
    timeline:ckdTrustTimeline,
    comparison:ckdTrustComparison,
    comparisonAvailableOn:"2025-01-24",
    comparisonPendingText:"조회 기준일까지 해지 결과보고서의 최종 실제 취득액은 미확인입니다.",
    stepLabels:["체결 공시","중간 매수","만기 해지","담당자 확인"],
    steps:ckdTrustTimeline,
    followUp:"신탁으로 취득한 149,997주와 기존 주식을 합산한 531,021주를 구분한다. 실제 입고일은 계좌 증빙을 확인한다.",
    detailHref:"#chat",
  },
  {
    id:"ckd-bonus",
    companies:["ckd"],
    topic:"종근당 무상증자",
    company:"종근당",
    title:"무상증자의 결정·권배락·추가상장과 발행주식총수",
    status:"결정, 거래소 공지, 후속 보고서 대조",
    event:true,
    timeline:ckdBonusTimeline,
    comparison:ckdBonusComparison,
    comparisonAvailableOn:"2025-01-17",
    followUpComparison:{availableOn:"2025-05-15",table:ckdBonusQuarterComparison},
    comparisonPendingText:"조회 기준일까지 거래소의 추가상장 공지는 미확인입니다.",
    stepLabels:["회사 결정","거래소 권배락","추가상장 공지","후속 발행 확인"],
    steps:[ckdBonusTimeline[0],ckdBonusTimeline[2],ckdBonusTimeline[3],ckdBonusTimeline[4]],
    followUp:"신주배정기준일, 배당기산일, 권배락 적용일, 공지된 상장일을 각각 기록한다. 실제 시장 거래와 개별 단주대금 지급일은 미확인이다.",
    detailHref:"#chat",
  },
  {
    id:"hold-bond-offering",
    companies:["hold"],
    topic:"홀딩스 회사채 발행조건과 발행실적",
    company:"종근당홀딩스",
    title:"제4회 회사채의 모집금액 정정과 발행",
    status:"모집·금리확정·발행실적을 구분",
    event:true,
    timeline:holdDebtTimeline,
    comparison:holdDebtComparison,
    comparisonAvailableOn:"2026-07-01",
    followUpComparison:{availableOn:"2026-11-16",table:holdDebtUsageComparison},
    comparisonPendingText:"조회 기준일까지 증권발행실적보고서의 실제 발행금액과 납입기일은 미확인입니다.",
    stepLabels:["공시가 나온 계기","모집총액 정정","발행금리 확정","담당자 확인"],
    steps:[
      {title:"공모를 위한 증권신고서",detail:"회차별 모집금액과 이자율 공란을 확인한다.",
        evidence:publicCaseEvidence(holdDebtOffer,"pendingCoupon42").evidence},
      {title:"수요예측 결과에 따른 증액",detail:"정정표 표지의 전후 모집총액과 증액 뒤 두 회차 금액을 대조한다.",
        evidence:publicCaseEvidence(holdDebtRevision,"revisedTotal").evidence},
      {title:"발행금리 최초 수치 기재",detail:"각각의 약정 이자율과 기준금리 확정에 따른 정정 사유를 확인한다.",
        evidence:[...publicCaseEvidence(holdDebtFinalTerms,"coupon41").evidence,...publicCaseEvidence(holdDebtFinalTerms,"coupon42").evidence]},
      {title:"발행실적보고서에 적힌 상장일",detail:"7월 1일 발행실적보고서는 증권상장일을 7월 2일로 기재했다.",
        evidence:publicCaseEvidence(holdDebtIssued,"listed").evidence},
    ],
    followUp:"검토표에서 회차별 모집금액·확정이자율·실제 발행금액과 납입·상장 관련 날짜를 각각 대조한다.",
    detailHref:"#chat",
  },
  {
    id:"hold-audit-followup",
    companies:["hold"],
    topic:"홀딩스 2024년 결산 후속 공시",
    company:"종근당홀딩스",
    title:"앞선 손익구조 공시의 정정을 갈음한 감사보고서",
    status:"후속 공시의 정정 갈음 문장 확인",
    event:true,
    timeline:[
      {date:"2025-02-17",title:"감사 전 손익구조 변경 공시",detail:"회사가 작성한 결산자료이며 외부감사 결과에 따라 달라질 수 있다고 밝혔다.",
        evidence:publicCaseEvidence(holdPreliminaryNotice,"warning").evidence},
      {date:"2025-03-18",title:"감사보고서 제출 공시에서 정정을 갈음",
        detail:"후속 제출은 2월 17일 공시의 정정을 갈음한다는 문장과 해당 공시의 링크를 함께 실었다.",
        evidence:[...publicCaseEvidence(holdFiledAudit,"replacementNotice").evidence,...publicCaseEvidence(holdFiledAudit,"replacementLink").evidence]},
    ],
    comparison:holdAuditComparison,
    comparisonAvailableOn:"2025-03-18",
    comparisonPendingText:"조회 기준일까지 감사보고서 제출 공시에서 정정을 갈음했다는 원문은 미확인입니다.",
    stepLabels:["확인 계기","감사 전 공시","감사 후 공시","담당자 확인"],
    steps:[
      {title:"같은 결산기와 같은 회계범위",detail:"두 공시의 2024년 연결 당기순이익을 대조한다."},
      {title:"천원 단위의 감사 전 표시값",detail:"2월 17일 손익구조 공시의 당기 항목이다.",
        evidence:publicCaseEvidence(holdPreliminaryNotice,"netIncome").evidence},
      {title:"정정을 갈음한다고 밝힌 후속 제출",detail:"감사보고서 제출 공시의 기타 투자판단 참고사항과 관련공시를 확인한다.",
        evidence:[...publicCaseEvidence(holdFiledAudit,"replacementNotice").evidence,...publicCaseEvidence(holdFiledAudit,"replacementLink").evidence]},
      {title:"공시 방식과 차액 사유 확인",detail:"별도의 정정 접수와 금액 차이가 발생한 구체적 원인은 미확인이다."},
    ],
    followUp:"검토표에 앞선 접수와 후속 감사보고서 접수, 정정을 갈음하는 문장, 회계범위와 단위를 기록한다.",
    detailHref:"#chat",
  },
  {
    id:"kb-supply-contract",
    companies:["kb","hold"],
    topic:"경보제약 공급계약 체결·해지",
    company:"경보제약·종근당홀딩스",
    title:"공급계약 체결금액과 해지 시 미이행 잔액",
    status:"최초 계약액과 해지금액 확인",
    event:true,
    timeline:supplyTimeline,
    comparison:supplyComparison,
    comparisonAvailableOn:"2026-04-10",
    comparisonPendingText:"조회 기준일까지 해지 공시의 원문은 미확인입니다.",
    stepLabels:["공시가 나온 계기","최초 계약 공시","해지 공시","담당자 확인"],
    steps:[
      {title:"거래상대방이 해지를 통보",detail:"회사는 해지 공문을 받은 날짜와 통보 사유를 공시했다.",
        evidence:[...publicCaseEvidence(kbSupplyEnd,"reason").evidence,...publicCaseEvidence(kbSupplyEnd,"noticeMeaning").evidence]},
      {title:"최초 계약금액과 주문 조건",detail:"최초 공시는 계약금액을 달러로도 적고 연간 주문수량에 따라 늘어날 수 있다고 기재했다.",
        evidence:[...publicCaseEvidence(kbSupplyOriginal,"initialFx").evidence,...publicCaseEvidence(kbSupplyOriginal,"orderCondition").evidence]},
      {title:"기존 계약의 미이행 잔액",detail:"해지 공시는 최초 계약금액에서 이행금액을 뺀 나머지에 최초 적용 환율을 적용했다고 기재했다.",
        evidence:publicCaseEvidence(kbSupplyEnd,"calculation").evidence},
      {title:"수금과 손실 자료",detail:"실제 수금액, 최종 이행액, 손해배상과 확정 손실은 미확인이다."},
    ],
    followUp:"해지 공시를 작성할 때 최초 공시의 계약금액과 적용환율, 해지 공문의 접수일, 미이행 분 산정 근거를 대조한다.",
    detailHref:"#chat",
  },
  {
    id: "kb-investment",
    companies: ["kb", "hold"],
    topic: "경보제약 시설투자",
    company: "경보제약 · ADC 공장 신설",
    title: "투자금액 854.6억 원에서 960억 원으로 정정",
    status: "정정 반영 확인",
    event: true,
    kyongboEvent: "investment",
    reviewReceipt: "20260202800827",
    steps: [
      { title: "ADC 생산시설 투자금 증액", detail: "생산설비 증가와 설계 변경으로 공시한 투자금액이 달라졌다.", evidence: [kbInvestment.reason] },
      { title: "2026.02.02 투자내역 정정", detail: "투자금액과 2023년 말 별도 자기자본 대비 비율, 증액 사유를 공시했다.", evidence: [kbInvestment.amount, kbInvestment.ratio] },
      { title: "854.6억 원 · 59.19%", detail: "2024.08.14 최초 제출본에는 ADC 공장 투자금액 85,460,000,000원과 자기자본 대비 59.19%를 기재했다.", evidence: [kbInvestment.original] },
      { title: "960억 원 · 66.49%", detail: "2026.02.02 정정본의 투자금액은 96,000,000,000원이다. 본문상 투자 종료 예정일은 2026.12.31이다.", evidence: [kbInvestment.bodyAmount, kbInvestment.bodyRatio, kbInvestment.deadline] },
    ],
    followUp: "승인된 투자 예산과 자기자본 기준을 대조해 정정표와 본문을 함께 갱신한다. 투자 완료 여부는 실제 준공과 후속 공시로 확인한다.",
    detailHref: "#chat",
  },
  {
    id:"ckd-subsidiary-note",
    topic:"종근당 별도 재무제표 주석 정정",
    company:"종근당",
    companies:["ckd"],
    title:"2026년 3분기 종속기업투자 주석의 최초본과 정정본",
    status:"누락된 주석의 정정 공시 확인",
    event:true,
    timeline:[
      {date:"2026-11-16",publishedAt:"17:09",title:"최초 분기보고서",detail:"KIND에서 확인한 공개 시각입니다. 최초본의 별도 주석 11에는 제목만 기재돼 있습니다.",evidence:initialSubsidiaryNote},
      {date:"2026-11-16",publishedAt:"17:58",title:"분기보고서 기재정정",detail:"KIND에서 확인한 공개 시각입니다. 정정표에서 누락을 확인하고 정정 본문의 종속기업 행을 대조합니다.",evidence:[...subsidiaryCorrection,...amendedSubsidiaryRow]},
    ],
    comparison:ckdSubsidiaryComparison,
    comparisonAvailableOn:"2026-11-16",
    comparisonPendingText:"조회 기준일까지 이 보고서의 최초·정정 주석을 대조할 수 없습니다.",
    stepLabels:["정정 계기","최초 공시","정정 본문","담당자 확인"],
    steps:[
      {title:"정정표에서 누락 범위를 확인",detail:"정정 항목은 별도 재무제표 주석 11 종속기업투자입니다.",evidence:subsidiaryCorrection},
      {title:"최초 판본의 주석 제목을 확인",detail:"해당 판본의 주석 11에서 당분기말 세 수치는 미확인입니다.",evidence:initialSubsidiaryNote},
      {title:"정정본 별도 주석의 해당 행 대조",detail:"㈜뉴라테온 행의 당분기말 지분율, 취득원가, 장부금액을 천원 단위로 대조합니다.",evidence:amendedSubsidiaryRow},
      {title:"제출 전 주석 본문 누락 점검",detail:"제출할 보고서의 별도 주석 11 제목 아래 표가 들어갔는지 확인하고, 회사별 당분기말 열과 전기말 열에 각각 근거를 연결합니다."},
    ],
    followUp:"두 접수의 원문을 열어 제목과 본문 행을 대조한 뒤 검토 기록에 정정 위치를 남깁니다.",
    detailHref:"#changes-ckd-subsidiary-note",
  },
  {
    id: "kb-director-appointments",
    topic: "경보제약 독립이사 선임 신고",
    company: "경보제약",
    companies: ["kb"],
    title: "경보제약 독립이사 선임 신고의 기재 항목 대조",
    status: "2024년·2026년 선임 신고",
    timeline: kbDirectorTimeline,
    comparison: kbDirectorComparison,
    comparisonAvailableOn: "2026-03-26",
    comparisonPendingText: "조회 기준일까지 공개된 선임 신고는 위 이력에서 확인할 수 있습니다. 2026년 선임 신고는 이 날짜에 미확인입니다.",
    event: true,
    stepLabels: ["접수 대조", "작성 위치", "수량 확인", "제출 전 확인"],
    steps: [
      {title:"공개일과 접수번호 확인",detail:"두 신고는 각각의 선임 건입니다. 조회 기준일에 공개된 접수만 선택합니다."},
      {title:"선임자 표의 임기 열 대조",detail:"‘임기’와 ‘사외이사 총 재직기간(현 임기 포함)’을 각각 원문 열에서 확인합니다."},
      {title:"이사 변경 후 인원과 비율 대조",detail:"해당 접수의 등기이사 총수, 사외이사 수와 비율을 확인합니다."},
      {title:"이사회 전체 여성 이사 수 확인",detail:"선임 신고만으로 이사회 전체 여성 이사 수는 미확인입니다. 필요한 경우 같은 시점의 이사회 구성 근거와 대조합니다."},
    ],
    followUp: "선임 신고와 전체 이사회 구성 자료를 대조하고 확인이 필요한 항목을 기록합니다.",
    detailHref: "#changes-kb-director-appointments",
  },
  {
    id: "kb-suspension",
    companies: ["kb", "hold"],
    topic: "경보제약 영업정지",
    company: "경보제약 · 주요사항보고서(영업정지)",
    title: "집행정지 인용과 종료 조건을 정정 공시에 반영",
    status: "집행정지 인용 · 본안 결과 미확인",
    event: true,
    kyongboEvent: "suspension",
    reviewReceipt: "20260930000336",
    comparison: {
      editions: ["8.31 직전 정정", "9.30 정정"],
      rows: [
        {label: "5. 향후대책", before: {text: "1심 패소 확인 · 항소 제기 · 집행정지 신청 예정", evidence: [kbSuspension.priorPlan]},
          after: {text: "집행정지 인용 결정문 수령 · 본안 선고일 + 30일까지 효력정지", evidence: [kbSuspension.updatedPlan, kbSuspension.condition]}},
        {label: "6. 영업정지영향", before: {text: "집행정지 신청과 취소 소송으로 피해 대응", evidence: [kbSuspension.priorImpact]},
          after: {text: "취소 소송으로 피해 대응 · 본안 결과와 실제 종료일 미확인", evidence: [kbSuspension.updatedImpact]}},
      ],
    },
    steps: [
      { title: "일부 의약품 품목허가취소", detail: "경보제약은 2025.06.12 일부 품목의 허가취소 관련 영업정지를 최초 공시했다.", evidence: [kbSuspension.original] },
      { title: "항소심 재판부가 집행정지 인용", detail: "경보제약은 2026.09.30 인용 결정문을 송달받았다고 공시했다.", evidence: [kbSuspension.september] },
      { title: "2026.08.31 항소 제기 · 집행정지 신청 예정", detail: "제1심 패소 판결문을 확인했고, 항소를 제기했으며 집행정지를 신청할 예정이라고 기재했다.", evidence: [kbSuspension.august] },
      { title: "2026.09.30 집행정지 인용 · 종료 조건 명시", detail: "효력정지 종료 조건은 항소심 본안 판결 선고일로부터 30일이 되는 날이다. 판결 결과·선고일·실제 종료일은 확인한 공시에서 미확인이다.", evidence: [kbSuspension.condition] },
    ],
    followUp: "본안 판결문이 확인되면 선고일과 집행정지 종료일을 확인하고 재공시를 검토한다.",
    detailHref: "#chat",
  },
  {
    id:"kb-appeal-notices",
    companies:["kb"],
    topic:"경보제약 집행정지와 보험급여",
    company:"경보제약",
    title:"영업정지 정정과 기관 안내의 날짜 대조",
    status:"결정일과 송달일의 출처 확인",
    event:true,
    timeline:kyongboNoticeTimeline,
    comparison:healthCoverageComparison,
    comparisonAvailableOn:"2026-10-06",
    comparisonPendingText:"공개된 자료에서 재판부의 항소심 집행정지 인용일을 대조할 기관 안내는 미확인입니다.",
    steps:[
      {title:"잠정 집행정지",detail:"심사평가원은 2025년 6월 20일 대전지방법원 잠정 집행정지에 따라 급여 적용 약제를 안내했다."},
      {title:"항소심 결정문 송달",detail:"경보제약 9월 30일 정정에서 송달·확인과 허가취소 효력 정지 조건을 확인했다."},
      {title:"기관이 안내한 급여 유지",detail:"협회 안내의 급여 적용 범위와 날짜를 회사의 품목허가취소 범위와 구분한다."},
      {title:"본안 선고 확인",detail:"항소심 판결과 선고일, 실제 집행정지 종료일은 미확인이다."},
    ],
    reviewReceipt:"20260930000336",
    followUp:"공시 정정과 기관 공지의 날짜와 대상 범위를 대조한다. 이후 본안 판결이 공개되면 선고일과 적용 종료일을 확인한다.",
    detailHref:"#chat",
  },
  {
    id:"kb-facility-funding",
    companies:["kb"],
    topic:"경보제약 시설투자와 정책자금",
    company:"경보제약",
    title:"공장 투자금액과 정책자금의 근거 대조",
    status:"회사 투자계획과 정책자금",
    event:true,
    timeline:facilityFundingTimeline,
    comparisonAvailableOn:fundingAgency.publishedOn,
    comparisonPendingText:"조회 기준일까지 금융위 홈페이지 게시는 미확인입니다.",
    steps:[
      {title:"회사 공시의 투자계획",detail:"선택한 보고서의 생산설비 항목에서 공장 투자계획과 보고기간을 확인한다."},
      {title:"기관 보도자료 확인",detail:"금융위는 8월 27일의 자금지원 승인을 설명하고, 대출 신청금액 200억원을 기재했다."},
      {title:"금액의 포함 범위",detail:"회사 공시 960억원과 금융위 자료 406억원에 어떤 시설·비용이 각각 포함되는지는 미확인이다."},
      {title:"신규 약정 안건과 실행 근거",detail:"선택한 공시에서 이사회 결의를 대조한다. 실제 약정서 체결일·계약금액, 대출 실행액·금리·실행일과 공장 준공은 미확인이다."},
    ],
    followUp:"회사 공시와 금융위 자료의 금액을 각각 기록하고, 실제 투자 집행과 대출 실행은 후속 원문을 대조한다.",
    detailHref:"#chat",
  },
  {
    id: "merger",
    topic: "합병가액 공시",
    company: "메디포스트·이뮤니크 · 회사합병 결정",
    title: "합병 공시에 공정가액 산정 근거를 기재",
    status: "개정 서식 적용 예시",
    reference: true,
    steps: [
      { title: "개정 전 결의의 공시와 새 서식 대조", detail: "2026.12.07 결의한 합병을 종전 제출 사례로 삼아 개정 이후 필요한 기재 항목을 비교했다." },
      {
        title: "공정가액 산정과 공시 기준 변경",
        detail: "2026.12.09부터 이사회에서 결의하는 대상 합병에는 주식가격·자산가치·수익가치 등을 종합한 공정가액 기준을 적용한다.",
        evidence: [evidence("금융위 고시 제2026-50호", "1. 개정사유",
          "합병 등의 가액 산정방식을 “시가”가 아닌 “공정가액” 기준으로 변경",
          "https://www.fsc.go.kr/po040200/88327")],
      },
      {
        title: "기준시가와 본질가치로 합병비율 산정",
        detail: "종전 제출본은 메디포스트에 기준시가, 이뮤니크에 본질가치를 적용한 근거를 5번에 기재했다.",
        evidence: [evidence("DART 기존 회사합병 결정", "2026.12.07 · 5. 합병비율 산출근거",
          "합병법인(메디포스트(주), 코스닥 상장)은 기준시가를, 피합병법인(이뮤니크(주), 비상장)은 본질가치",
          "https://dart.fss.or.kr/report/viewer.do?rcpNo=20261207000380&dcmNo=11693071&eleId=2&offset=3377&length=36480&dtd=dart4.xsd")],
      },
      {
        title: "회사별 고려 요소와 미반영 사유를 명시",
        detail: "개정 서식에 회사별 고려 가치, 산정 방법·시점과 미반영 사유를 기재하고 합병비율과 연결한다.",
        evidence: [evidence("금감원 개정 별지 제38-44호", "PDF 558쪽 · 5. 합병비율 산출근거",
          "주식가격 · 자산가치 · 수익가치 · 기타 평가가치 · 법인가치",
          "https://www.fss.or.kr/fss/cmmn/file/fileDown.do?atchFileId=a3df6e23f8f1439690258d8165baf444&fileSn=5#page=558")],
      },
    ],
    followUp: "메디포스트 공시는 종전 기준 적용 사례다. 개정 서식 적용 여부는 대상 거래의 이사회 결의일로 판단한다.",
    detailHref: "#rules-merger-fair-value",
  },
];

const previousHoldVote = agmVoteMeeting("hold", "2024", agmVoteCheckedThrough)?.legacy;
const holdVote = agmVoteMeeting("hold", "2025", agmVoteCheckedThrough);
const holdVoteRatio = holdVote?.rows["2"];
const holdVoteCount = holdVote?.quarterCounts["2"];

export const featuredChanges: FeaturedChange[] = [
  {
    company: "종근당",
    title: "반기 자기주식보고서 누락",
    triggerLabel: "기관 공지 · 2026.06.30",
    trigger: "금감원 개정 서식 시행. 자기주식 보유 상장사로 작성 대상이 확대됐다.",
    before: "8.14 최초본. 총수 표에 626,712주, 상세 내역 생략, 보고서 미첨부.",
    after: "10.22 17:46 KIND 공개 판본에 626,712주(4.54%)와 교환권 행사기간을 기재했다. DART 첨부 목록은 10월 22일 게시를 표시한다.",
    followUp: "미교환 수량과 이사회 승인·첨부를 대조한다. 10.22 최초 첨부 접수는 미확인.",
    evidence: [treasuryNotices[2].evidence[0], treasuryRule, ckdInitial, ckdCorrection],
    href: "#changes-treasury",
  },
  {
    company: "종근당홀딩스",
    title: "주총 결과에 의안별 표결 공개",
    triggerLabel: "기관 공지 · 2026.01.28",
    trigger: "금융위 개정 의결. 3.1 이후 주총 당일은 비율, 정기보고서는 주식수를 기재한다.",
    before: "2025.03.26 당일 공시. 의안별 승인 결과를 기재.",
    after: holdVoteRatio && holdVoteCount
      ? `2026.03.26 제2호 찬성. 발행 기준 ${holdVoteRatio.forOfEligible}%, 행사 기준 ${holdVoteRatio.forOfExercised}%. 5.15 분기보고서 찬성 ${holdVoteCount.approved}주.`
      : "제2호의 비율과 주식수 미확인.",
    followUp: "의결권 있는 발행주식과 실제 행사 주식 분모를 구분해 집계표·정기보고서와 대조한다.",
    evidence: [
      evidence(agmVoteAdoption.label, "2026.01.28 · 2. 주주총회 표결결과 공시 강화", agmVoteAdoption.excerpt ?? "", agmVoteAdoption.url),
      ...(previousHoldVote ? [evidence("DART 홀딩스 종전 주총 결과", "2025.03.26 · 기타 결의내용", previousHoldVote.excerpt, previousHoldVote.url)] : []),
      ...(holdVoteRatio ? [evidence("DART 홀딩스 주총 결과", "2026.03.26 · 제2호 의안", holdVoteRatio.excerpt, holdVoteRatio.url)] : []),
      ...(holdVoteCount ? [evidence("DART 홀딩스 1분기보고서", "2026.05.15 · 제2호 찬반 주식수", holdVoteCount.excerpt, holdVoteCount.url)] : []),
    ],
    href: "#changes-agm-vote?company=hold&agenda=2",
  },
  {
    company: "경보제약",
    title: "ADC 공장 투자금 증액 정정",
    triggerLabel: "정정 사유 · 2026.02.02",
    trigger: "생산설비 증가와 설계 변경으로 투자금액이 바뀌었다.",
    before: "2024.08.14 최초본. 투자금액 854.6억 원, 자기자본 대비 59.19%.",
    after: "2026.02.02 정정본. 960억 원, 자기자본 대비 66.49%.",
    followUp: "정정표와 본문 금액을 맞추고 관련 공시 제출일을 확인한다. 실제 준공은 미확인.",
    evidence: [kbInvestment.reason, kbInvestment.original, kbInvestment.amount, kbInvestment.bodyAmount],
    href: "#changes-kb-investment",
  },
];
