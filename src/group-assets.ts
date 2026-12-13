import snapshot from "./group-asset-rows.json";
import kindSnapshot from "./group-asset-kind-rows.json";
import annualMeetings from "./treasury-approval-meetings.json";
import {dividendRowUrl, verifiedAnnualApproval} from "./dividend-review";
import type {ChatCompany, ChatDetail, ChatSource} from "./disclosure-library";

export const groupAssetCompanies = {ckd: "종근당", hold: "종근당홀딩스", kb: "경보제약"};
export const groupAssetCheckedThrough = snapshot.checkedThrough;
const periods = {annual: "2025-12-31", quarter: "2026-09-30"};
export const groupAssetPeriods = [
  {periodEnd:periods.annual,name:"2025년 사업연도 말",comparison:"2025년 말",annual:true},
  {periodEnd:"2026-03-31",name:"2026년 1분기 말",comparison:"2026년 1분기 말",annual:false},
  {periodEnd:"2026-06-30",name:"2026년 반기 말",comparison:"2026년 반기 말",annual:false},
  {periodEnd:periods.quarter,name:"2026년 3분기 말",comparison:"2026년 3분기 말",annual:false},
];

type Amount = (typeof snapshot.assets)[number];
type AssetField = "separate" | "consolidated" | "noConsolidated";
const kindByDart = new Map(kindSnapshot.editions.map(edition => [edition.dartReceipt,edition]));
const kindByReceipt = new Map(kindSnapshot.editions.map(edition => [edition.kindReceipt,edition]));
const assetFieldLabels = {separate:"별도 자산총계",consolidated:"연결 자산총계",noConsolidated:"연결재무제표 해당사항 없음"};

function exactAmount(row: Amount) {
  return {...row, valueWon: BigInt(row.scaledWon), source: {
    label: `DART ${row.scope === "separate" ? "별도" : "연결"} 자산총계 · ${row.receipt}`,
    url: row.rowUrl ?? dividendRowUrl(row.url, "자산총계"), excerpt: `자산총계 | ${row.header} | ${row.display}${row.unit}`,
    xpath:row.rowPath, sha256:row.sha256,
  } satisfies ChatSource};
}

function visibleAssetFilings(company: ChatCompany, asOf: string, periodEnd: string) {
  return snapshot.assets.filter(row => row.companyId === company && row.scope === "separate" &&
    row.periodEnd === periodEnd && row.publishedOn <= asOf);
}

function assetReport(standalone?: Amount) {
  if (!standalone) return;
  const {receipt,companyId,periodEnd} = standalone;
  const sameFiling = (row: {receipt: string; companyId: string; periodEnd: string}) =>
    row.receipt === receipt && row.companyId === companyId && row.periodEnd === periodEnd;
  const consolidated = snapshot.assets.find(row => row.scope === "consolidated" && sameFiling(row));
  const missing = snapshot.consolidatedNotApplicable.find(sameFiling);
  const noConsolidated: ChatSource | undefined = missing && {label: `DART 연결재무제표 해당사항 없음 · ${receipt}`,
    url: dividendRowUrl(missing.url, "해당사항 없습니다."), excerpt: missing.excerpt, xpath:missing.path, sha256:missing.sha256};
  const mirror = kindByDart.get(receipt);
  const kindSource = (field: AssetField): ChatSource | undefined => {
    const proof = mirror?.sources[field];
    return proof && {...proof,label:`KIND ${assetFieldLabels[field]} · ${mirror.kindReceipt}`};
  };
  return {separate:exactAmount(standalone),consolidated:consolidated && exactAmount(consolidated),noConsolidated,kindSource};
}

export function groupAssetReport(company: ChatCompany, asOf: string, periodEnd: string) {
  return assetReport(visibleAssetFilings(company,asOf,periodEnd)[0]);
}

export function groupAssetEvidence(company: ChatCompany, asOf: string) {
  const annual = groupAssetReport(company,asOf,periods.annual);
  const approval = annual ? verifiedAnnualApproval(company, periods.annual.slice(0, 4), asOf) : undefined;
  return {annual, approval, quarter:groupAssetReport(company,asOf,periods.quarter)};
}

export function kindAssetApproval(company: ChatCompany, approvalDate: string): ChatSource | undefined {
  if (approvalDate !== annualMeetings.meetingDate) return;
  const {finance,receipt} = annualMeetings.companies[company].KIND;
  if (finance.state === "가결") return {...finance,label:`KIND 재무제표 승인 가결 행 · ${receipt}`};
}

export function assetStatementIssuer(receipts: string[]) {
  if (receipts.length !== 1) return;
  const mirror = kindByReceipt.get(receipts[0]);
  if (mirror) return mirror.companyId as ChatCompany;
  const registered = snapshot.assets.find(row => row.receipt === receipts[0]);
  return registered?.companyId as ChatCompany | undefined;
}

export function assetStatementAmendment(receipt: string) {
  const mirror = kindByReceipt.get(receipt);
  const dartReceipt = mirror?.dartReceipt ?? receipt;
  if (!snapshot.assets.some(row => row.receipt === dartReceipt && row.edition === "amended")) return;
  return {dartReceipt,kindReceipt:mirror?.kindReceipt};
}

export function assetStatementLookup(text: string, titlePeriods: string[], receipts: string[]) {
  if (!/자산\s*(?:총계|총액)/u.test(text) || /2\s*조|대규모\s*법인|도달|가정|의무/u.test(text)) return;
  const annual = [...text.matchAll(/(?<!\d)(20\d{2})\s*년(?:도)?\s*(?:사업연도\s*)?(?:말|결산|12\s*월\s*31\s*일)/gu)]
    .map(([,year]) => `${year}-12-31`);
  const quarter = [...text.matchAll(/(?<!\d)(20\d{2})\s*년(?:도)?\s*([1-3])\s*분기/gu)]
    .map(([,year,number]) => `${year}-${({1:"03-31",2:"06-30",3:"09-30"} as Record<string,string>)[number]}`);
  const half = [...text.matchAll(/(?<!\d)(20\d{2})\s*년(?:도)?\s*(?:반기|상반기)/gu)].map(([,year]) => `${year}-06-30`);
  const identified = receipts.length === 1 ? kindByReceipt.get(receipts[0]) : undefined;
  const numbered = identified ? [identified.periodEnd]
    : receipts.length === 1 ? snapshot.assets.filter(row => row.receipt === receipts[0]).map(row => row.periodEnd) : [];
  const exactDates = [...text.matchAll(/(?<!\d)(20\d{2})[-./](12[-./]31|09[-./]30|06[-./]30|03[-./]31)(?!\d)/gu)]
    .map(([,year,day]) => `${year}-${day.replace(/[./]/u,"-")}`);
  const requestedPeriods = [...new Set([...annual, ...quarter, ...half, ...titlePeriods, ...numbered, ...exactDates])];
  const separate = /별도|개별/u.test(text);
  const consolidated = /연결/u.test(text);
  const wantsKind = /\bkind\b|거래소\s*(?:원문|접수)/iu.test(text);
  const wantsDart = /\bdart\b|금감원\s*(?:원문|접수)/iu.test(text);
  return {periodEnds:receipts.length && requestedPeriods.length > 1 ? [] : requestedPeriods.sort(),
    authority:wantsKind === wantsDart ? undefined : wantsKind ? "KIND" : "DART",
    edition: /정정/u.test(text) ? "amended" : /최신|최종/u.test(text) ? "latest" : /최초|첫\s*제출/u.test(text) ? "original" : "registered",
    includeSeparate:separate || !consolidated, includeConsolidated:consolidated,
    asksApproval:/승인|가결|정기\s*주주총회|주총/u.test(text), asksComparison:/비교|대조|차이|증감|늘었|줄었/u.test(text)};
}

export function assetStatementDetails(company: ChatCompany, lookup: NonNullable<ReturnType<typeof assetStatementLookup>>, asOf: string, receipts: string[]) {
  const multi = lookup.periodEnds.length > 1;
  const missing = "조회일과 보고기간·접수번호에 해당하는 원문 근거는 미확인입니다.";
  const exact = receipts[0];
  const pinnedKind = exact && kindByReceipt.get(exact);
  const authority = exact ? pinnedKind ? "KIND" : "DART" : lookup.authority ?? "DART";
  if (!lookup.periodEnds.length || receipts.length > 1 || exact && lookup.authority && lookup.authority !== authority) {
    return {details:[{label:"지정 보고기간의 자산총계",text:missing}]};
  }
  const selected = pinnedKind ? pinnedKind.dartReceipt : exact;
  const showReceipt = (row: Amount) => authority === "KIND" ? kindByDart.get(row.receipt)!.kindReceipt : row.receipt;
  const filed = lookup.periodEnds.map(periodEnd => {
    const visible = visibleAssetFilings(company,asOf,periodEnd).filter(row => {
      const mirror = kindByDart.get(row.receipt);
      return authority === "DART" || Boolean(mirror && mirror.publishedOn <= asOf);
    });
    const ordered = [...visible].sort((a,b) => a.receipt.localeCompare(b.receipt));
    const choices = exact ? visible.filter(row => row.receipt === selected)
      : lookup.edition === "latest" ? ordered.filter(row => row.publishedOn === ordered.at(-1)?.publishedOn)
      : lookup.edition === "amended" ? ordered.filter(row => row.edition === "amended")
      : lookup.edition === "original" ? ordered.filter(row => row.edition !== "amended").slice(0,1) : visible.slice(0,1);
    return {periodEnd,choices,report:assetReport(choices.length === 1 ? choices[0] : undefined)};
  });
  if (!multi && filed[0].choices.length > 1) return {details:[],receiptChoices:filed[0].choices.map(row => ({
    receipt:showReceipt(row),publishedOn:row.publishedOn,title:`${authority} ${row.edition === "amended" ? "기재정정" : "접수"}`,
    publishedAt:authority === "KIND" ? kindByDart.get(row.receipt)?.publishedAt : undefined,
  }))};
  const rows = filed.flatMap<ChatDetail>(({periodEnd,choices,report}) => {
    const fiscal = periodEnd === periods.annual;
    const label = (name: string) => multi ? `${periodEnd} · ${name}` : name;
    if (!report) return [{label:label("자산총계"),text:choices.length > 1
      ? `정정·최신 판본이 여러 건입니다. 접수번호 ${choices.map(showReceipt).join(", ")} 중 하나를 지정해 주세요.` : missing}];
    const mirror = authority === "KIND" ? kindByDart.get(report.separate.receipt) : undefined;
    const period = `${periodEnd} 기준 · ${mirror?.publishedOn ?? report.separate.publishedOn}${mirror ? ` ${mirror.publishedAt}` : ""} 공개`;
    const original = (field: AssetField, dart?: ChatSource) => ({source:authority === "KIND" ? report.kindSource(field) : dart,
      alternative:!exact && !lookup.authority ? report.kindSource(field) : undefined});
    const details: ChatDetail[] = [];
    if (lookup.includeSeparate) details.push({label:label("별도 자산총계"),
      text:`${report.separate.display}${report.separate.unit} · ${period}`,...original("separate",report.separate.source)});
    if (lookup.includeConsolidated) details.push({label:label("연결 자산총계"),
      text:report.consolidated ? `${report.consolidated.display}${report.consolidated.unit} · ${period}` :
        report.noConsolidated ? "공시상 연결재무제표 해당사항 없음" : "공시 원문에서 미확인",
      ...original(report.consolidated ? "consolidated" : "noConsolidated",report.consolidated?.source ?? report.noConsolidated)});
    const approval = fiscal && !receipts.length ? verifiedAnnualApproval(company,periodEnd.slice(0,4),asOf) : undefined;
    const kindApproval = approval && kindAssetApproval(company,approval.date);
    const supportedApproval = approval && (authority === "DART" || kindApproval);
    if (lookup.asksApproval && (fiscal || !multi)) details.push({label:label("주주총회 승인"),
      text:supportedApproval ? `${approval.date} 정기주총 재무제표 승인 확인` :
        fiscal ? "조회 범위에서 주주총회 승인 여부는 미확인입니다." : "분기 수치는 별도 연말 결산의 주주총회 승인 근거가 아닙니다.",
      source:authority === "KIND" ? kindApproval : approval?.evidence,
      alternative:!exact && !lookup.authority ? kindApproval : undefined});
    return details;
  });
  if (lookup.asksComparison && filed.length === 2) {
    const [earlier,later] = filed;
    const dateLabel = (value: string) => groupAssetPeriods.find(row => row.periodEnd === value)?.comparison ?? value;
    for (const [wanted, scope, label] of [[lookup.includeSeparate,"separate","별도"], [lookup.includeConsolidated,"consolidated","연결"]] as const) {
      const before = earlier.report?.[scope];
      const after = later.report?.[scope];
      if (!wanted || !before || !after) continue;
      const difference = after.valueWon - before.valueWon;
      const absolute = difference < 0n ? -difference : difference;
      rows.push({label:`${label} 자산총계 차이`,text:difference === 0n ? "원 단위 공시 금액이 같습니다." :
        `${dateLabel(earlier.periodEnd)} 대비 ${dateLabel(later.periodEnd)} ${absolute.toLocaleString("ko-KR")}원 ${difference > 0n ? "증가" : "감소"}`});
    }
  }
  return {details:rows};
}
