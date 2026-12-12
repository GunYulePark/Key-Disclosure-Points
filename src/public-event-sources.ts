import catalog from "./public-disclosure-events.json";
import kindMirrors from "./public-event-kind-rows.json";
import {publicEventKindReceipt, publicEventPairedDart} from "./public-event-query.mjs";
import type {ChatCompany, ChatSource} from "./disclosure-library";

type Filing = (typeof catalog.filings)[number];
type Row = Filing["rows"][number] & {dartSource?: ChatSource};
type KindLink = string | {xpath:string;dartSha256:string;kindFragment?:string;navigationXPath?:string};

const byReceipt = new Map(catalog.filings.map(filing => [filing.receipt, filing]));
const verifiedLinks = new Map(kindMirrors.filings.map(row => [row.dartReceipt,row]));
const holdAuditCase = new Set(["20250217801181","20250318800944"]);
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
  marketing_approval:{href:"#changes-ckd-marketing-approval",label:"품목허가 최초·정정 비교"},
  contract_signing:{href:"#changes-kb-supply-contract",label:"공급계약 체결·해지 비교",timeline:true},
  contract_termination:{href:"#changes-kb-supply-contract",label:"공급계약 체결·해지 비교",timeline:true},
  debt_offering:{href:"#changes-hold-bond-offering",label:"회사채 모집금액과 실제 발행 비교",timeline:true},
};

export function publicEventKindSource(filing: Filing, row: Row): ChatSource | undefined {
  const mirror = verifiedLinks.get(filing.receipt);
  if (!mirror || mirror.company !== filing.issuer || mirror.publishedOn !== filing.publishedOn) return;
  const link = (mirror.fields as Partial<Record<string,KindLink>>)[row.key];
  if (!link || (typeof link === "string" ? mirror.dartSha256 : link.dartSha256) !== row.source.sha256) return;
  const fragment = (typeof link === "string" ? undefined : link.kindFragment) ?? new URL(row.source.url).hash;
  if (!fragment.startsWith("#:~:text=")) return;
  const xpath = typeof link === "string" ? link : link.xpath;
  return {label:`KIND ${row.label} · ${mirror.kindPublishedAt} · ${mirror.kindReceipt}`,
    url:mirror.kindUrl + fragment, xpath, sha256:mirror.kindSha256, excerpt:row.source.excerpt,
    navigationXPath:typeof link === "string" ? undefined : link.navigationXPath};
}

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
  const row = filing?.rows.find(item => item.key === field);
  if (!filing || !row) return;
  const alternative = publicEventDartSource(row) ?? publicEventKindSource(filing,row);
  return {label:row.label, value:row.value, source:row.source, alternative};
}

function candidateSource(receipt: string, issuer: ChatCompany, publishedOn: string, preferPairedDart = false) {
  const filing = byReceipt.get(receipt);
  if (filing?.issuer !== issuer || filing.publishedOn !== publishedOn) return;
  const amendedApproval = filing.topic === "marketing_approval" && filing.edition === "amended";
  const debtFields: Record<string,string> = {offer:"offerTotal",offer_revision:"revisedTotal",spread_terms:"stageReason",
    terms:"coupon41",issued:"issued41"};
  const field = filing.replacesNotice ? "replacementNotice" : filing.topic === "debt_offering" ? debtFields[filing.role ?? ""]
    : amendedApproval ? "correctionReason" : filing.topic === "investment_rumor" && !filing.rows.some(row => row.key === "scale")
    ? "uncertain" : primaryFields[filing.topic];
  const row = field && publicEventRow(receipt,field);
  if (!row) return;
  const original = preferPairedDart ? row.alternative : row.source;
  if (!original?.xpath || !original.excerpt) return;
  return {label:row.label, url:original.url, location:original.xpath, excerpt:original.excerpt,
    primaryAuthority:preferPairedDart ? "DART" : filing.primaryAuthority,
    alternative:preferPairedDart ? row.source : row.alternative, caseLink:holdAuditCase.has(receipt)
      ? {href:"#changes-hold-audit-followup",label:"감사 전 공시와 감사보고서 제출 대조",timeline:true}
      : filing.topic !== "marketing_approval" || amendedApproval ? caseLinks[filing.topic] : undefined};
}

export function publicEventCandidateSource(receipt: string, issuer: ChatCompany, publishedOn: string) {
  const paired = publicEventPairedDart(receipt);
  if (paired) return candidateSource(paired.receipt,issuer,publishedOn,true);
  if (byReceipt.get(receipt)?.primaryAuthority !== "KIND") return candidateSource(receipt,issuer,publishedOn);
}

export function publicEventKindCandidateSource(receipt: string, issuer: ChatCompany, publishedOn: string, publishedAt?: string) {
  const original = byReceipt.get(receipt);
  if (original?.primaryAuthority === "KIND" && original.publishedAt === publishedAt) return candidateSource(receipt,issuer,publishedOn);
  const mirror = publicEventKindReceipt(receipt);
  if (mirror?.company !== issuer || mirror.publishedOn !== publishedOn || mirror.kindPublishedAt !== publishedAt) return;
  const candidate = publicEventCandidateSource(mirror.dartReceipt,issuer,publishedOn);
  return candidate?.alternative ? candidate : undefined;
}
