import {correctionReference, dartRowBelongsTo, dartViewer, encodeDartText, type CorrectionChange} from "./correction-reference-cases";
import type {ChatEvidence, ChatSource} from "./disclosure-library";

export const jwDividendOriginal = "20260205801177";
export const jwDividendCheckedOn = "2026-12-11";

const fields = [
  {key: "recordDate", label: "배당기준일", field: "recordDate"},
  {key: "common", label: "보통주 주당 배당금", field: "perShare", equity: "보통주식"},
  {key: "preferred1", label: "1우선주 주당 배당금", field: "perShare", equity: "1우선주"},
  {key: "preferred2", label: "2우선주 주당 배당금", field: "perShare", equity: "2우선주"},
  {key: "preferred6", label: "6우선주 주당 배당금", field: "perShare", equity: "6우선주"},
  {key: "total", label: "배당금 총액", field: "total"},
] as const;

type DividendField = typeof fields[number]["key"];
type DividendValue = {value: string; source: ChatSource};
export type DividendVersionEvidence = {
  values: Partial<Record<DividendField, DividendValue>>;
  corrections: CorrectionChange[];
};

const initialAmounts = {common: "500", preferred1: "525", preferred2: "500", preferred6: "500", total: "12,087,046,950"};
// Each set of values was read from that receipt's body, including identical amounts.
const bodies = new Map<string, {document: string; previous?: string; cells: Record<DividendField, string>}>([
  [jwDividendOriginal, {document: "11001613", cells: {...initialAmounts, recordDate: "2025-04-01"}}],
  ["20260205801275", {document: "11001671", previous: jwDividendOriginal, cells: {...initialAmounts, recordDate: "2026-04-01"}}],
  ["20260311802453", {document: "11111171", previous: "20260205801275",
    cells: {recordDate: "2026-04-01", common: "650", preferred1: "675", preferred2: "650", preferred6: "650", total: "15,710,630,400"}}],
]);

export function dividendVersionEvidence(receipt: string): DividendVersionEvidence | undefined {
  const body = bodies.get(receipt);
  if (!body) return;
  const viewer = dartViewer(receipt, body.document);
  const values = Object.fromEntries(fields.map(field => {
    const value = body.cells[field.key];
    const preferred = "equity" in field && field.equity.endsWith("우선주");
    const start = "equity" in field ? field.equity : field.key === "total" ? "5. 배당금총액(원)" : "6. 배당기준일";
    const table = preferred ? "XFormG1_Form0_RepeatTable0" : "XFormD1_Form0_Table0";
    // Require the body label directly before the value so an earlier correction
    // table carrying the same final value cannot be selected by the browser.
    const context = preferred ? "우선주" : field.key === "common" ? "3. 1주당 배당금(원)" : start;
    const directive = `${encodeDartText(context)}-,${"equity" in field ? encodeDartText(start) + "," : ""}${encodeDartText(value)}`;
    return [field.key, {value: value + (field.key === "recordDate" ? "" : "원"),
      source: {label: `${field.label} 본문 행`, url: `${viewer}#${table}:~:text=${directive}`}}];
  }));
  return {values, corrections: correctionReference(receipt)?.changes ?? []};
}

export function dividendBodyRows(receipt: string) {
  const body = dividendVersionEvidence(receipt);
  return body ? fields.map(({key, ...field}) => ({...field, body: body.values[key]})) : [];
}

type DividendChange = {state: "same" | "unconfirmed"} | {state: "changed"; text: string; source: ChatSource};

export function buildDividendVersionComparison(versions: ChatEvidence[]) {
  const columns = versions.filter(version => bodies.has(version.id)).sort((left, right) => left.id.localeCompare(right.id));
  const verifiedValue = (version: ChatEvidence | undefined, key: DividendField) => {
    const value = version?.dividendVersion?.values[key];
    return version && value && dartRowBelongsTo(version.id, value.source) ? value : undefined;
  };
  const rows = fields.map(({key, label, field, ...scope}) => ({label, cells: columns.map(version => {
    const current = verifiedValue(version, key);
    const previousReceipt = bodies.get(version.id)?.previous;
    const previous = verifiedValue(columns.find(entry => entry.id === previousReceipt), key);
    const correction = version.dividendVersion?.corrections.find(item => item.field === field &&
      item.equity === ("equity" in scope ? scope.equity : undefined));
    let change: DividendChange | undefined;
    if (previousReceipt) {
      change = {state: "unconfirmed"};
      if (previous && current) {
        const text = `${previous.value} → ${current.value}`;
        if (previous.value === current.value && !correction) change = {state: "same"};
        if (correction?.text === text && dartRowBelongsTo(version.id, correction.source)) {
          change = {state: "changed", text, source: correction.source};
        }
      }
    }
    return {receipt: version.id, current, change};
  })}));
  return {columns, rows};
}
