import snapshot from "./group-asset-rows.json";
import {dividendRowUrl, verifiedAnnualApproval} from "./dividend-review";
import type {ChatCompany, ChatSource} from "./disclosure-library";

export const groupAssetCompanies = {ckd: "종근당", hold: "종근당홀딩스", kb: "경보제약"};
export const groupAssetCheckedThrough = snapshot.checkedThrough;
const periods = {annual: "2025-12-31", quarter: "2026-09-30"};

type Amount = (typeof snapshot.assets)[number];

function exactAmount(row: Amount | undefined) {
  if (!row) return;
  return {...row, valueWon: BigInt(row.scaledWon), source: {
    label: `DART ${row.scope === "separate" ? "별도" : "연결"} 자산총계 · ${row.receipt}`,
    url: dividendRowUrl(row.url, "자산총계"), excerpt: `자산총계 | ${row.header} | ${row.display}${row.unit}`,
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
      url: dividendRowUrl(missing.url, "해당사항 없습니다."), excerpt: missing.excerpt};
    return {separate, consolidated, noConsolidated};
  }
  const annual = report(periods.annual);
  const approval = annual ? verifiedAnnualApproval(company, periods.annual.slice(0, 4), asOf) : undefined;
  return {annual, approval, quarter: report(periods.quarter)};
}
