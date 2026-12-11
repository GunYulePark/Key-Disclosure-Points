import {compareFilingValues, type CorrectionComparison} from "./correction-conflict";
import {correctionAfterValue, correctionHistoryVersions, correctionReference, dartViewer, encodeDartText, matchesCorrectionField} from "./correction-reference-cases";
import {dividendBodyRows} from "./dividend-version-comparison";
import type {ChatEvidence, ChatSource, chatQuery} from "./disclosure-library";

const kindDocuments = new Map([
  ["20260205801275", "https://kind.krx.co.kr/external/2026/02/05/001275/20260205003085/61500.htm"],
  ["20260311802453", "https://kind.krx.co.kr/external/2026/03/11/002453/20260310004627/61500.htm"],
  ["20260331804256", "https://kind.krx.co.kr/external/2026/03/31/004256/20260331000380/91482.htm"],
]);

function bodyRows(receipt: string) {
  if (receipt !== "20260331804256") return dividendBodyRows(receipt);
  const anchor = encodeDartText("재선임") + ",-" + encodeDartText("[現] ㈜스펙트라 자문역");
  return [{field: "election" as const, label: "심성훈 사외이사 선임 구분", body: {
    value: "재선임",
    source: {label: "심성훈 사외이사 선임 구분 본문 행",
      url: dartViewer(receipt, "11215581") + "#XFormG3_Form0_RepeatTable0:~:text=" + anchor},
  }}];
}

function withKindSource(value: {value: string; source: ChatSource} | undefined, kindUrl: string, label: string) {
  return value && {...value, alternative: {label, url: kindUrl + new URL(value.source.url).hash}};
}

export function compareRegisteredCorrectionBody(query: ReturnType<typeof chatQuery>, selectedReceipt?: string): ChatEvidence | undefined {
  const {correctionFamily, correctionHistoryThrough, knowledgeDate} = query;
  if (selectedReceipt && (query.receipts.length || !correctionFamily || !correctionHistoryThrough ||
      !correctionHistoryVersions(correctionFamily, correctionHistoryThrough).some(version => version.receipt === selectedReceipt && !version.original))) return;
  const receipt = selectedReceipt ?? (query.receipts.length === 1 ? query.receipts[0] : undefined);
  const kindUrl = receipt && !query.companies.length ? kindDocuments.get(receipt) : undefined;
  if (!receipt || !kindUrl) return;
  const filing = correctionReference(receipt, correctionFamily, query.fiscalYears);
  if (!filing || (knowledgeDate && filing.date > knowledgeDate) ||
      query.externalCompanies.some(company => company !== filing.company)) return;
  if (receipt === "20260331804256" && /이진희|박기준|박기환/u.test(query.cutoff.text)) return;
  const comparisons = bodyRows(receipt).map(row => {
    const equity = "equity" in row ? row.equity : undefined;
    return {field: row.field, equity, comparison: compareFilingValues(row.label, receipt,
      withKindSource(correctionAfterValue(receipt, row.field, equity), kindUrl, "KIND 정정표 행"),
      withKindSource(row.body, kindUrl, "KIND 본문 행"))};
  });
  const requested = query.correctionFields;
  const selected = requested.length ? comparisons.filter(row => requested.some(field => matchesCorrectionField(row, field))) :
    comparisons.filter(row => row.comparison.correction);
  const missing: CorrectionComparison[] = requested.filter(field => !selected.some(row => matchesCorrectionField(row, field)))
    .map(({label}) => compareFilingValues(label, receipt));
  const correctionComparisons = [...selected.map(row => row.comparison), ...missing];
  const links = correctionComparisons.flatMap(item => [item.correction?.source, item.body?.source].filter(source => source !== undefined));
  return {id: receipt, title: filing.title, company: filing.company, date: filing.date, availableOn: filing.date, kind: "example",
    text: correctionComparisons.map(item => item.field).join("\n"), correctionComparisons, links};
}
