import snapshot from "./group-asset-rows.json";
import {dividendRowUrl, verifiedAnnualApproval} from "./dividend-review";
import type {ChatCompany, ChatDetail, ChatSource} from "./disclosure-library";

export const groupAssetCompanies = {ckd: "종근당", hold: "종근당홀딩스", kb: "경보제약"};
export const groupAssetCheckedThrough = snapshot.checkedThrough;
const periods = {annual: "2025-12-31", quarter: "2026-09-30"};

type Amount = (typeof snapshot.assets)[number];

function exactAmount(row: Amount | undefined) {
  if (!row) return;
  return {...row, valueWon: BigInt(row.scaledWon), source: {
    label: `DART ${row.scope === "separate" ? "별도" : "연결"} 자산총계 · ${row.receipt}`,
    url: dividendRowUrl(row.url, "자산총계"), excerpt: `자산총계 | ${row.header} | ${row.display}${row.unit}`,
    xpath:row.rowPath, sha256:row.sha256,
  } satisfies ChatSource};
}

export function groupAssetEvidence(company: ChatCompany, asOf: string) {
  const visible = snapshot.assets.filter(row => row.companyId === company && row.publishedOn <= asOf);
  function report(periodEnd: string) {
    const separate = exactAmount(visible.find(row => row.periodEnd === periodEnd && row.scope === "separate"));
    if (!separate) return;
    const consolidated = exactAmount(visible.find(row => row.periodEnd === periodEnd && row.scope === "consolidated"));
    const missing = snapshot.consolidatedNotApplicable.find(row => row.companyId === company && row.periodEnd === periodEnd &&
      row.receipt === separate.receipt && row.publishedOn <= asOf);
    const noConsolidated: ChatSource | undefined = missing && {label: `DART 연결재무제표 해당사항 없음 · ${missing.receipt}`,
      url: dividendRowUrl(missing.url, "해당사항 없습니다."), excerpt: missing.excerpt, xpath:missing.path, sha256:missing.sha256};
    return {separate, consolidated, noConsolidated};
  }
  const annual = report(periods.annual);
  const approval = annual ? verifiedAnnualApproval(company, periods.annual.slice(0, 4), asOf) : undefined;
  return {annual, approval, quarter: report(periods.quarter)};
}

export function assetStatementLookup(text: string, titlePeriods: string[], receipts: string[]) {
  if (!/자산\s*(?:총계|총액)/u.test(text) || /2\s*조|대규모\s*법인|도달|가정|의무/u.test(text)) return;
  const annual = [...text.matchAll(/(?<!\d)(20\d{2})\s*년(?:도)?\s*(?:사업연도\s*)?(?:말|결산|12\s*월\s*31\s*일)/gu)]
    .map(([,year]) => `${year}-12-31`);
  const quarter = [...text.matchAll(/(?<!\d)(20\d{2})\s*년(?:도)?\s*([1-3])\s*분기/gu)]
    .map(([,year,number]) => `${year}-${({1:"03-31",2:"06-30",3:"09-30"} as Record<string,string>)[number]}`);
  const numbered = receipts.length === 1 ? snapshot.assets.filter(row => row.receipt === receipts[0]).map(row => row.periodEnd) : [];
  const exactDates = [...text.matchAll(/(?<!\d)(20\d{2})[-./](12[-./]31|09[-./]30|06[-./]30|03[-./]31)(?!\d)/gu)]
    .map(([,year,day]) => `${year}-${day.replace(/[./]/u,"-")}`);
  const requestedPeriods = [...new Set([...annual, ...quarter, ...titlePeriods, ...numbered, ...exactDates])];
  const separate = /별도|개별/u.test(text);
  const consolidated = /연결/u.test(text);
  return {periodEnds:receipts.length && requestedPeriods.length > 1 ? [] : requestedPeriods.sort(),
    includeSeparate:separate || !consolidated, includeConsolidated:consolidated,
    asksApproval:/승인|가결|정기\s*주주총회|주총/u.test(text), asksComparison:/비교|대조|차이|증감|늘었|줄었/u.test(text)};
}

export function assetStatementDetails(company: ChatCompany, lookup: NonNullable<ReturnType<typeof assetStatementLookup>>, asOf: string, receipts: string[]): ChatDetail[] {
  const {annual,quarter,approval} = groupAssetEvidence(company, asOf);
  const multi = lookup.periodEnds.length > 1;
  const missing = "조회일과 보고기간·접수번호에 해당하는 원문 근거는 미확인입니다.";
  if (!lookup.periodEnds.length || receipts.length > 1) return [{label:"지정 보고기간의 자산총계",text:missing}];
  const rows = lookup.periodEnds.flatMap<ChatDetail>(periodEnd => {
    const fiscal = periodEnd === periods.annual;
    const report = fiscal ? annual : periodEnd === periods.quarter ? quarter : undefined;
    const label = (name: string) => multi ? `${periodEnd} · ${name}` : name;
    if (!report || receipts.length && report.separate.receipt !== receipts[0]) return [{label:label("자산총계"),text:missing}];
    const period = `${periodEnd} 기준 · ${report.separate.publishedOn} 공개`;
    const details: ChatDetail[] = [];
    if (lookup.includeSeparate) details.push({label:label("별도 자산총계"),
      text:`${report.separate.display}${report.separate.unit} · ${period}`,source:report.separate.source});
    if (lookup.includeConsolidated) details.push({label:label("연결 자산총계"),
      text:report.consolidated ? `${report.consolidated.display}${report.consolidated.unit} · ${period}` :
        report.noConsolidated ? "공시상 연결재무제표 해당사항 없음" : "공시 원문에서 미확인",
      source:report.consolidated?.source ?? report.noConsolidated});
    if (lookup.asksApproval && (fiscal || !multi)) details.push({label:label("주주총회 승인"),
      text:fiscal && approval && !receipts.length ? `${approval.date} 정기주총 재무제표 승인 확인` :
        fiscal ? "조회 범위에서 주주총회 승인 여부는 미확인입니다." : "분기 수치는 별도 연말 결산의 주주총회 승인 근거가 아닙니다.",
      source:fiscal && !receipts.length ? approval?.evidence : undefined});
    return details;
  });
  if (lookup.asksComparison && annual && quarter && lookup.periodEnds.join(",") === `${periods.annual},${periods.quarter}`) {
    for (const [wanted, scope, label] of [[lookup.includeSeparate,"separate","별도"], [lookup.includeConsolidated,"consolidated","연결"]] as const) {
      const early = annual[scope];
      const later = quarter[scope];
      if (!wanted || !early || !later) continue;
      const difference = later.valueWon - early.valueWon;
      const absolute = difference < 0n ? -difference : difference;
      rows.push({label:`${label} 자산총계 차이`,text:difference === 0n ? "원 단위 공시 금액이 같습니다." :
        `2025년 말 대비 2026년 3분기 말 ${absolute.toLocaleString("ko-KR")}원 ${difference > 0n ? "증가" : "감소"}`});
    }
  }
  return rows;
}
