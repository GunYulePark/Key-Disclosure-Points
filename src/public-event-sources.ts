import catalog from "./public-disclosure-events.json";
import kindMirrors from "./public-event-kind-rows.json";
import {publicEventKindReceipt, publicEventKindRow, publicEventPairedDart, type subsidiaryInvestmentText} from "./public-event-query.mjs";
import {kyongboFundingFilings} from "./kyongbo-facility-query.mjs";
import type {ChatCompany, ChatSource} from "./disclosure-library";

type Filing = (typeof catalog.filings)[number];
type Row = Filing["rows"][number] & {dartSource?: ChatSource;investment?:Parameters<typeof subsidiaryInvestmentText>[0]};

const byReceipt = new Map(catalog.filings.map(filing => [filing.receipt, filing]));
const verifiedLinks = new Map(kindMirrors.filings.map(row => [row.dartReceipt,row]));
const holdAuditCase = new Set(["20250217801181","20250318800944"]);
export const directorReviewUnconfirmed = "이 선임 신고만으로 변경 후 이사회 전체 여성 이사 수는 미확인입니다.";
export const directorRecordRoute = "#changes-director-review";
export const directorRecordReceipts = catalog.filings.filter(filing => filing.topic === "director_change").map(filing => filing.receipt);
const primaryFields: Partial<Record<string,string>> = {
  asset_acquisition: "amount",
  land_progress: "completion",
  facility_investment: "amount",
  investment_rumor: "scale",
  marketing_approval: "milestone",
  contract_signing: "signedAmount",
  contract_termination: "amount",
  provisional_results: "sales",
  annual_result_change: "sales",
};

const caseLinks: Partial<Record<string,{href:string;label:string;timeline?:boolean}>> = {
  asset_acquisition:{href:"#changes-ckd-bay-investment",label:"토지 취득과 시설투자 비교",timeline:true},
  investment_rumor:{href:"#changes-ckd-bay-investment",label:"배곧 공시 진행 이력",timeline:true},
  land_progress:{href:"#changes-ckd-bay-investment",label:"배곧 공시 진행 이력",timeline:true},
  facility_investment:{href:"#changes-ckd-bay-investment",label:"배곧 공시 진행 이력",timeline:true},
  marketing_approval:{href:"#changes-ckd-marketing-approval",label:"품목허가 최초·정정 비교"},
  contract_signing:{href:"#changes-kb-supply-contract",label:"공급계약 체결·해지 비교",timeline:true},
  contract_termination:{href:"#changes-kb-supply-contract",label:"공급계약 체결·해지 비교",timeline:true},
  debt_offering:{href:"#changes-hold-bond-offering",label:"회사채 모집금액과 실제 발행 비교",timeline:true},
  treasury_trust:{href:"#changes-ckd-treasury-trust",label:"자기주식 신탁계약 검토",timeline:true},
  bonus_issue:{href:"#changes-ckd-bonus",label:"무상증자 결정·권배락·발행 검토",timeline:true},
  director_change:{href:"#changes-kb-director-appointments",label:"독립이사 선임 이력과 검토 기록",timeline:true},
  separate_investment_note:{href:"#changes-ckd-subsidiary-note",label:"별도 주석 최초·정정 대조",timeline:true},
};

const stageFields: Partial<Record<string,Partial<Record<string,string>>>> = {
  debt_offering:{offer:"offerTotal",offer_revision:"revisedTotal",spread_terms:"stageReason",terms:"coupon41",
    issued:"issued41",funds_usage:"useDebt41"},
  treasury_trust:{trust_signed:"trustPlan",trust_progress:"trustProgress",trust_decision:"trustScheduledShares",trust_result:"trustResult"},
  bonus_issue:{bonus_decision:"bonusPlanShares",bonus_ex:"bonusExDate",bonus_listing:"bonusListed",bonus_quarter:"bonusTotals",bonus_record:"bonusRecordPurpose"},
};

export const publicEventKindSource = publicEventKindRow;

export function publicEventDartSource(row: Row): ChatSource | undefined {
  return row.dartSource;
}

export function publicEventKindTime(filing: Filing) {
  if (filing.primaryAuthority === "KIND") return filing.publishedAt;
  const mirror = verifiedLinks.get(filing.receipt);
  if (mirror?.company === filing.issuer && mirror.publishedOn === filing.publishedOn &&
      filing.rows.some(row => publicEventKindSource(filing,row))) return mirror.kindPublishedAt;
}

export function publicEventRow(receipt: string, field: string) {
  const filing = byReceipt.get(receipt);
  const row: Row | undefined = filing?.rows.find(item => item.key === field);
  if (!filing || !row) return;
  const alternative = publicEventDartSource(row) ?? publicEventKindSource(filing,row);
  return {label:row.label, value:row.value, source:row.source, alternative, investment:row.investment};
}

function candidateSource(receipt: string, issuer: ChatCompany, publishedOn: string, editionReceipt = receipt) {
  const filing = byReceipt.get(receipt);
  if (filing?.issuer !== issuer || filing.publishedOn !== publishedOn) return;
  const amendedApproval = filing.topic === "marketing_approval" && filing.edition === "amended";
  const field = filing.replacesNotice ? "replacementNotice" : stageFields[filing.topic]?.[filing.role ?? ""] ?? (
    amendedApproval ? "correctionReason" : filing.role === "director_agm_result" || filing.topic === "separate_investment_note" ? filing.rows[0]?.key : filing.topic === "director_change" ?
      filing.rows.find(row => row.key === "appointment" || row.key.startsWith("directorAppointment:"))?.key :
      filing.topic === "investment_rumor" && !filing.rows.some(row => row.key === "scale")
    ? "uncertain" : primaryFields[filing.topic]);
  const row = field && publicEventRow(receipt,field);
  if (!row) return;
  const alternateRequested = editionReceipt !== receipt;
  const original = alternateRequested ? row.alternative : row.source;
  if (!original?.xpath || !original.excerpt) return;
  return {label:row.label, url:original.url, location:original.xpath, excerpt:original.excerpt,
    primaryAuthority:alternateRequested ? editionReceipt === filing.dartReceipt ? "DART" : "KIND" : filing.primaryAuthority ?? "DART",
    alternative:alternateRequested ? row.source : row.alternative, caseReceipt:editionReceipt, caseLink:holdAuditCase.has(receipt)
      ? {href:"#changes-hold-audit-followup",label:"감사 전 공시와 감사보고서 제출 대조",timeline:true}
      : filing.role === "director_agm_result" || filing.topic === "director_change" && issuer !== "kb" ?
        {href:directorRecordRoute,label:"주총·독립이사 선임 검토 기록",timeline:true}
      : filing.topic !== "marketing_approval" || amendedApproval ? caseLinks[filing.topic] : undefined};
}

function fundingCandidateSource(receipt: string, issuer: ChatCompany, publishedOn: string, authority:"DART" | "KIND", publishedAt?:string) {
  const plan = issuer === "kb" && kyongboFundingFilings.find(row => row.periodEnd && row.receipt === receipt &&
    row.publishedOn === publishedOn && row.authority === authority && row.publishedAt === publishedAt);
  if (plan) return {label:"공장 투자계획",url:plan.source.url,location:plan.source.xpath,excerpt:plan.source.excerpt,
    primaryAuthority:authority,alternative:undefined,caseReceipt:receipt,
    caseLink:{href:"#changes-kb-facility-funding",label:"시설투자와 정책자금 비교",timeline:true}};
}

export function publicEventCandidateSource(receipt: string, issuer: ChatCompany, publishedOn: string) {
  const funding = fundingCandidateSource(receipt,issuer,publishedOn,"DART");
  if (funding) return funding;
  const paired = publicEventPairedDart(receipt);
  if (paired) return candidateSource(paired.receipt,issuer,publishedOn,receipt);
  if (byReceipt.get(receipt)?.primaryAuthority !== "KIND") return candidateSource(receipt,issuer,publishedOn);
}

export function publicEventKindCandidateSource(receipt: string, issuer: ChatCompany, publishedOn: string, publishedAt?: string) {
  const funding = fundingCandidateSource(receipt,issuer,publishedOn,"KIND",publishedAt);
  if (funding) return funding;
  const original = byReceipt.get(receipt);
  if (original?.primaryAuthority === "KIND" && original.publishedAt === publishedAt) return candidateSource(receipt,issuer,publishedOn);
  const mirror = publicEventKindReceipt(receipt);
  if (mirror?.company !== issuer || mirror.publishedOn !== publishedOn || mirror.kindPublishedAt !== publishedAt) return;
  return candidateSource(mirror.dartReceipt,issuer,publishedOn,receipt);
}
