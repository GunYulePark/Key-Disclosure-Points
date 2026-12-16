import snapshot from "./group-asset-rows.json";
import annualMeetings from "./treasury-approval-meetings.json";
import {dividendRowUrl, verifiedAnnualApproval} from "./dividend-review";
import {assetEditionSelection,assetFilingChoices,assetPriorMatches,assetStatementLookup,financialEquityLabels,kindByDart,kindByReceipt,visibleAssetFilings,type EquityField} from "./group-asset-query.mjs";
export {assetStatementIssuer,assetStatementLookup} from "./group-asset-query.mjs";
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
type AssetAuthority = "DART" | "KIND";
type AssetLookup = NonNullable<ReturnType<typeof assetStatementLookup>>;
type AssetReceiptOption = {receipt:string;publishedOn:string;publishedAt?:string;title:string;compareTo?:string};
type EditionColumn = AssetReceiptOption & {details:ChatDetail[]};
export type AssetEditionComparison = {periodEnd?:string;before?:EditionColumn;after?:EditionColumn;differences:ChatDetail[]};
const assetFieldLabels = {separate:"별도 자산총계",consolidated:"연결 자산총계",noConsolidated:"연결재무제표 해당사항 없음"};

function exactAmount(row: Amount) {
  return {...row, valueWon: BigInt(row.scaledWon), source: {
    label: `DART ${row.scope === "separate" ? "별도" : "연결"} 자산총계 · ${row.receipt}`,
    url: row.rowUrl ?? dividendRowUrl(row.url, "자산총계"), excerpt: `자산총계 | ${row.header} | ${row.display}${row.unit}`,
    xpath:row.rowPath, sha256:row.sha256,
  } satisfies ChatSource};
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
    return proof && {url:proof.url,xpath:proof.xpath,sha256:proof.sha256,excerpt:proof.excerpt,
      label:`KIND ${assetFieldLabels[field]} · ${mirror.kindReceipt}`};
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

export function assetStatementAmendment(receipt: string) {
  const mirror = kindByReceipt.get(receipt);
  const dartReceipt = mirror?.dartReceipt ?? receipt;
  if (!snapshot.assets.some(row => row.receipt === dartReceipt && row.edition === "amended")) return;
  return {dartReceipt,kindReceipt:mirror?.kindReceipt};
}

function assetReceiptOption(row: Amount, authority: AssetAuthority): AssetReceiptOption {
  const mirror = authority === "KIND" ? kindByDart.get(row.receipt) : undefined;
  return {receipt:mirror?.kindReceipt ?? row.receipt,publishedOn:mirror?.publishedOn ?? row.publishedOn,publishedAt:mirror?.publishedAt,
    title:`${authority} ${row.edition === "amended" ? "기재정정" : "접수"}`};
}

function equityAmounts(row:Amount, lookup:AssetLookup, authority:AssetAuthority, allowMirror:boolean, prefix = "") {
  const sameFiling = snapshot.assets.filter(source => source.receipt === row.receipt && source.companyId === row.companyId && source.periodEnd === row.periodEnd);
  const mirror = kindByDart.get(row.receipt);
  const absent = snapshot.consolidatedNotApplicable.some(item => item.receipt === row.receipt);
  const details:ChatDetail[] = [];
  const values:Partial<Record<EquityField,bigint>> = {};
  for (const field of lookup.equityFields ?? []) {
    const amount = sameFiling.flatMap(item => item.equity[field] ?? [])[0];
    const kind = mirror?.sources[field];
    const label = financialEquityLabels[field];
    const source = authority === "KIND" ? kind && {...kind,label:`KIND ${label} · ${mirror.kindReceipt}`}
      : amount && {...amount,label:`DART ${label} · ${row.receipt}`};
    if (source && amount) values[field] = BigInt(amount.scaledWon);
    const receipt = authority === "KIND" ? mirror?.kindReceipt : row.receipt;
    const absence = !amount && field !== "separateEquity" && absent ? assetReport(row) : undefined;
    details.push({label:prefix + label,text:source && amount ? `${amount.display}원 · ${row.periodEnd} 기준 · ${authority} 접수 ${receipt}` :
      absence ? "미확인 · 해당 접수에 연결재무제표 해당사항이 없다고 기재돼 있습니다." : "지정 보고기간·접수의 재무상태표에서 미확인입니다.",
      source:source ?? (authority === "KIND" ? absence?.kindSource("noConsolidated") : absence?.noConsolidated),
      alternative:allowMirror && kind && {...kind,label:`KIND ${label} · ${mirror.kindReceipt}`} || undefined});
  }
  if (lookup.separateNci) details.push({label:prefix + "별도 비지배지분",text:"별도 재무상태표에 비지배지분으로 표시한 금액은 미확인입니다."});
  if (lookup.ratioRequested) {
    const {noncontrollingInterest,consolidatedEquity} = values;
    const ratio = noncontrollingInterest !== undefined && consolidatedEquity !== undefined && equityRatio(noncontrollingInterest,consolidatedEquity);
    details.push({label:prefix + "연결 자본총계 대비 비지배지분 비율",text:ratio ?
      `${ratio} · 같은 판본의 연결 비지배지분을 연결 자본총계로 나눠 계산했습니다.` : "같은 연결 재무상태표의 두 금액으로 비율을 산출할 수 있는지 미확인입니다."});
  }
  return {details,values};
}

function equityRatio(interest:bigint, total:bigint) {
  if (total === 0n) return;
  const negative = (interest < 0n) !== (total < 0n);
  const denominator = total < 0n ? -total : total;
  const numerator = (interest < 0n ? -interest : interest) * 10_000n;
  const hundredths = (numerator + denominator / 2n) / denominator;
  return `${negative && hundredths !== 0n ? "-" : ""}${hundredths / 100n}.${String(hundredths % 100n).padStart(2,"0")}%`;
}

export function assetEditionDetails(company:ChatCompany, lookup:AssetLookup, asOf:string, receipts:string[]): {
  details:ChatDetail[];receiptChoices?:AssetReceiptOption[];editionComparison?:AssetEditionComparison;
} {
  const {authority,periodEnd,before,amendments} = assetEditionSelection(company,lookup,asOf,receipts);
  if (!before) return {details:[{label:"최초·정정 공시",text:"같은 회사·기관·보고기간의 최초본과 정정본 조합은 조회일까지 미확인입니다."}]};
  if (amendments.length > 1) return {details:[],receiptChoices:amendments.map(row => ({...assetReceiptOption(row,authority),
    compareTo:assetReceiptOption(before,authority).receipt}))};
  const original = assetReport(before)!;
  const corrected = assetReport(amendments[0]);
  const requested = [lookup.includeSeparate && "separate",lookup.includeConsolidated && "consolidated"]
    .filter((field):field is "separate"|"consolidated" => Boolean(field));
  const column = (row: Amount, report: NonNullable<ReturnType<typeof assetReport>>, edition: string): EditionColumn => {
    const receipt = assetReceiptOption(row,authority);
    const details = requested.map<ChatDetail>(field => {
      const amount = report[field];
      const proof = amount ? amount.source : field === "consolidated" ? report.noConsolidated : undefined;
      const kind = report.kindSource(amount ? field : "noConsolidated");
      return {label:`${edition} · ${assetFieldLabels[field]}`,text:amount ? `${amount.display}${amount.unit}` :
        proof ? "공시상 연결재무제표 해당사항 없음" : "해당 표의 자산총계는 미확인입니다.",
        source:authority === "KIND" ? kind : proof};
    });
    details.push(...equityAmounts(row,lookup,authority,false,`${edition} · `).details);
    return {...receipt,details};
  };
  const originalColumn = column(before,original,"최초");
  if (!corrected) {
    const missing = {label:"정정 공시",text:"조회일까지 이 보고기간의 정정 자산총계는 미확인입니다."};
    return {details:[...originalColumn.details,missing],editionComparison:{periodEnd,before:originalColumn,differences:[missing]}};
  }
  const correctedColumn = column(amendments[0],corrected,"정정");
  const differences = requested.map<ChatDetail>(field => {
    const label = `${assetFieldLabels[field]} 전후 차이`;
    const from = original[field]?.valueWon;
    const to = corrected[field]?.valueWon;
    if (from === undefined || to === undefined) return {label,text:"두 판본에서 비교할 원 단위 금액은 미확인입니다."};
    const change = to - from;
    return {label,text:change === 0n ? "원 단위 공시 금액이 같습니다." :
      `${(change < 0n ? -change : change).toLocaleString("ko-KR")}원 ${change < 0n ? "감소" : "증가"}`};
  });
  if (lookup.equityFields?.length) {
    const initial = equityAmounts(before,lookup,authority,false).values;
    const amended = equityAmounts(amendments[0],lookup,authority,false).values;
    for (const field of lookup.equityFields) {
      const from = initial[field];
      const to = amended[field];
      const delta = from === undefined || to === undefined ? undefined : to - from;
      differences.push({label:`${financialEquityLabels[field]} 전후 차이`,text:delta === undefined ? "두 판본의 비교 금액은 미확인입니다." :
        delta === 0n ? "원 단위 공시 금액이 같습니다." : `${(delta < 0n ? -delta : delta).toLocaleString("ko-KR")}원 ${delta < 0n ? "감소" : "증가"}`});
    }
  }
  return {details:[...originalColumn.details,...correctedColumn.details,...differences],
    editionComparison:{periodEnd,before:originalColumn,after:correctedColumn,differences}};
}

export function assetStatementDetails(company: ChatCompany, lookup: AssetLookup, asOf: string, receipts: string[]) {
  const {authority,exact,periods:filings} = assetFilingChoices(company,lookup,asOf,receipts);
  const multi = filings.length > 1;
  const missing = "조회일과 보고기간·접수번호에 해당하는 원문 근거는 미확인입니다.";
  if (!filings.length) return {details:[{label:"지정 보고기간의 재무상태표",text:missing}]};
  const showReceipt = (row: Amount) => authority === "KIND" ? kindByDart.get(row.receipt)!.kindReceipt : row.receipt;
  const filed = filings.map(filing => ({...filing,report:assetReport(filing.choices.length === 1 ? filing.choices[0] : undefined)}));
  if (!multi && filed[0].choices.length > 1) return {details:[],receiptChoices:filed[0].choices.map(row => assetReceiptOption(row,authority))};
  const rows = filed.flatMap<ChatDetail>(({periodEnd,choices,report}) => {
    const fiscal = periodEnd === periods.annual;
    const label = (name: string) => multi ? `${periodEnd} · ${name}` : name;
    const equity = Boolean(lookup.equityFields?.length || lookup.separateNci);
    if (!report) return [{label:label(equity ? "자본과 비지배지분" : "자산총계"),text:choices.length > 1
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
    if (lookup.asksPriorAssets && !multi) {
      for (const [wanted,field] of [[lookup.includeSeparate,"separate"],[lookup.includeConsolidated,"consolidated"]] as const) {
        if (!wanted) continue;
        const amount = report[field];
        const kindPrior = kindByDart.get(report.separate.receipt)?.sources[field]?.prior;
        const prior = authority === "KIND" ? kindPrior : amount?.prior;
        const comparison = lookup.priorPeriod ?? (lookup.priorQuarter ? "직전 분기" : "직전");
        const name = label(`${comparison} ${assetFieldLabels[field]}`);
        if (!amount || !prior || !assetPriorMatches(lookup,prior.periodEnd)) {
          details.push({label:name,text:"지정 판본의 요청한 비교 열에서 미확인입니다."});
          continue;
        }
        const originalRow = original(field,amount.source);
        const excerpt = `자산총계 | ${prior.header} (${prior.periodEnd}) | ${prior.display}${amount.unit}`;
        details.push({label:name,text:`${prior.display}${amount.unit} · ${prior.header} (${prior.periodEnd}) · 같은 판본의 비교 열`,
          source:originalRow.source && {...originalRow.source,url:prior.url,excerpt},
          alternative:originalRow.alternative && kindPrior ? {...originalRow.alternative,url:kindPrior.url,excerpt} : undefined});
      }
    }
    if (lookup.threshold) {
      const assets = report.consolidated?.valueWon;
      const limit = 2_000_000_000_000n;
      const relation = assets === undefined ? undefined : assets === limit ? "2조원과 같음" : assets > limit ? "2조원 초과" : "2조원 미만";
      details.push({label:label("보고기간 말 연결 자산과 2조원 대조"),
        text:relation ? `${periodEnd} 기준 ${relation}입니다.` : "공시에서 연결 자산총계를 확인할 수 없어 미확인입니다.",
        ...original(report.consolidated ? "consolidated" : "noConsolidated",report.consolidated?.source ?? report.noConsolidated)});
      if (lookup.laterThreshold) details.push({label:label("이후 2조원 도달 여부"),
        text:"이 공시의 재무상태표 기준일 이후 2조원에 도달했는지는 미확인입니다."});
    }
    if (equity) details.push(...equityAmounts(choices[0],lookup,authority,!exact && !lookup.authority,multi ? `${periodEnd} · ` : "").details);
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
