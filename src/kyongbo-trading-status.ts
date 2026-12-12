import trading from "./kyongbo-trading-status.json";
import type {ChatDetail} from "./disclosure-library";
import type {RevisionSource} from "./revision-review";
import {matchesRevisionPublication, revisionPublicationScope} from "./revision-query-base.mjs";

const fields = {
  halt: {label:"거래소 공시의 매매거래정지 일자", text:"2024-03-28 · 공시 2024-03-27"},
  release: {label:"거래소 공시의 매매거래정지 해제일시", text:"2024-12-30 09:00 · 공시 2024-12-27"},
  reason: {label:"거래소 공시의 해제 사유", text:"조회공시 답변"},
  confirmed: {label:"사업보고서에 기재된 실제 해제일", text:"2024-12-30 · 사업보고서 공개 2025-03-18"},
} as const;
type TradingField = keyof typeof fields;
const allFields = Object.keys(fields) as TradingField[];
const receipts = new Set(Object.values(trading).map(item => item.receipt));

export function isKyongboTradingReceipt(receipt: string) {
  return receipts.has(receipt);
}

export function kyongboTradingLookup(question: string, asOf?: string) {
  if (!/(?:매매\s*)?거래\s*(?:정지|중단|재개|해제)|주권.{0,8}(?:거래|정지|해제)/u.test(question)) return;
  const oldCase = /(?<!\d)2024(?!\d)|횡령.{0,12}조회\s*공시/u.test(question) || asOf?.startsWith("2024-") ||
    [...receipts].some(receipt => question.includes(receipt));
  const resume = /해제|재개|경과|이력/u.test(question);
  const halt = !resume || /시작|중단(?:부터|일)|정지(?:부터|\s*일시)|처음/u.test(question);
  return {oldCase, halt:halt || /경과|이력/u.test(question), resume, reason:/이유|사유|왜|조회\s*공시.{0,10}답변/u.test(question),
    court:/본안|판결|혐의.{0,8}확정/u.test(question), publicationDates:revisionPublicationScope(question)};
}

export function kyongboTradingEvidence(asOf?: string) {
  return allFields.flatMap(field => {
    const item = trading[field];
    if (asOf && item.publishedOn > asOf) return [];
    const source: RevisionSource = {...item.row, sha256:item.sha256};
    return [{...fields[field], field, receipt:item.receipt, publishedOn:item.publishedOn, source}];
  });
}

export function kyongboTradingForRevision(receipt: string, asOf?: string) {
  return receipt === "20240729800789" ? kyongboTradingEvidence(asOf) : [];
}

export function kyongboTradingDetails(lookup: NonNullable<ReturnType<typeof kyongboTradingLookup>>, issuer: string | undefined,
  requestedReceipts: string[], asOf?: string): ChatDetail[] {
  if (!lookup.oldCase || (issuer !== "kb" && (issuer || !receipts.has(requestedReceipts[0]))) || requestedReceipts.length > 1 ||
      requestedReceipts.length && !receipts.has(requestedReceipts[0])) return [{label:"지정 범위의 매매거래 상태", text:"미확인"}];
  const evidence = kyongboTradingEvidence(asOf).filter(row => matchesRevisionPublication(row.publishedOn,lookup.publicationDates));
  const requested: TradingField[] = requestedReceipts.length ? allFields.filter(field => trading[field].receipt === requestedReceipts[0] &&
    (field !== "reason" || lookup.reason)) : [...(lookup.halt ? ["halt"] as const : []),
    ...(lookup.resume ? ["release", "confirmed"] as const : []), ...(lookup.reason ? ["reason"] as const : [])];
  const results: ChatDetail[] = requested.map(field => {
    const confirmed = evidence.find(item => item.field === field);
    return confirmed ? {label:confirmed.label,text:confirmed.text,source:{...confirmed.source,label:confirmed.label + " DART 원문"}}
      : {label:fields[field].label,text:"미확인"};
  });
  if (lookup.court) results.push({label:"법원 최종 판결·확정 손실액",text:"미확인"});
  return results;
}
