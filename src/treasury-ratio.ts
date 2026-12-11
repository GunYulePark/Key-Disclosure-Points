import raw from "./treasury-ratio-rows.json";
import {asksForStockRatio, treasuryRatioEdition} from "./treasury-ratio-query-base.mjs";
import type {ChatDetail} from "./disclosure-library";

type Field = "stock_ratio" | "stock_deemed_ratio" | "stock_omitted";
type Row = {field: string; value: string; url: string; excerpt: string};
type Filing = {company: string; receipt: string; publishedOn: string; periodEnd: string; version: string; rows: Partial<Record<Field, Row>>};
const filings: Filing[] = raw.filings;
export const treasuryRatioCheckedThrough = raw.checkedThrough;

export function treasuryRatioOriginals(receipt: string) {
  return filings.find(filing => filing.receipt === receipt)?.rows;
}

const titles: Record<Field, string> = {
  stock_ratio: "주식총수 표의 보유비율", stock_deemed_ratio: "처분간주 주석의 보유비율", stock_omitted: "상세 보유현황 생략 문구",
};
const unknown = "지정한 판본의 원문에서 미확인입니다.";

function rowDetail(filing: Filing, field: Field) {
  const row = filing.rows[field];
  const text = !row ? unknown : field === "stock_omitted" ? row.excerpt : row.value === "-" ? "표의 합계는 ‘-’로 기재했습니다." : `${row.value}%`;
  const label = filing.version === "correction" ? "정정본" : "최초본";
  return {label: `${label} · ${titles[field]}`,
    text: `${filing.publishedOn} 접수 ${filing.receipt}. ${text}`,
    source: row && {label: `DART ${titles[field]} · ${filing.receipt}`, url: row.url, excerpt: row.excerpt}} satisfies ChatDetail;
}

export function treasuryRatioDetails(question: string, company: string, receipts: string[], periods: string[], year: string, asOf: string): {
  title: string; details: ChatDetail[]; receiptChoices?: {receipt: string; publishedOn: string}[];
} {
  const visible = filings.filter(filing => filing.company === company && filing.publishedOn <= asOf &&
    (!year || filing.periodEnd.startsWith(year + "-")) && (!periods.length ||
      (periods.length === 1 && (periods[0] === "반기" && filing.periodEnd.endsWith("-06-30") || periods[0] === "3분기" && filing.periodEnd.endsWith("-09-30")))) &&
    (!receipts.length || receipts.length === 1 && filing.receipt === receipts[0]))
    .sort((left, right) => left.receipt.localeCompare(right.receipt));
  if (!visible.length || new Set(visible.map(filing => filing.periodEnd)).size !== 1) {
    return {title: "미확인 · 자기주식 비율 원문", details: [{label: "조회 범위", text: "조회 기준일까지 확인되는 회사의 보고기간 또는 정확한 접수번호를 지정해 주세요."}]};
  }
  const {initial, correction, latest} = treasuryRatioEdition(question);
  const corrected = visible.filter(filing => filing.version === "correction");
  if (!receipts.length && correction && !latest && corrected.length > 1) return {title: "정정 접수 선택",
    details: corrected.map(filing => ({label: `정정 접수 · ${filing.receipt}`, text: `${filing.publishedOn} · ${filing.receipt}`})),
    receiptChoices: corrected.map(({receipt, publishedOn}) => ({receipt, publishedOn}))};
  const editions = receipts.length ? visible : [
    ...(initial ? visible.filter(filing => filing.version === "initial").slice(0, 1) : []),
    ...(correction ? corrected.slice(-1) : initial ? [] : visible.slice(-1)),
  ];
  const wantsRatio = asksForStockRatio(question);
  const wantsOmission = /생략|미기재/u.test(question);
  const fields: Field[] = [...(wantsRatio ? ["stock_ratio" as const] : []), "stock_deemed_ratio", ...(wantsOmission ? ["stock_omitted" as const] : [])];
  const details: ChatDetail[] = editions.flatMap(filing => fields.map(field => rowDetail(filing, field)));
  if (!editions.length || initial && correction && editions.length < 2) details.push({label: "선택한 판본", text: unknown});
  if (editions.some(filing => filing.rows.stock_deemed_ratio)) details.push({label: "실제 거래 확인",
    text: "표의 합계 비율과 발행일에 처분한 것으로 본 주석은 각각의 기재값입니다. 이 근거의 실제 처분일 미확인."});
  return {title: details.some(detail => detail.source) ? "자기주식 보유비율 · 표와 처분간주 주석" : "미확인 · 자기주식 비율 원문", details};
}
