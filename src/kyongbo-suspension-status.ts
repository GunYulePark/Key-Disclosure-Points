import status from "./kyongbo-suspension-status.json";
import type {ChatDetail} from "./disclosure-library";
import type {RevisionSource} from "./revision-review";
import {kyongboSuspensionLookup, matchesRevisionPublication} from "./revision-query-base.mjs";
import {kbSuspension} from "./kyongbo-filings";

export const kyongboSuspensionReport = {receipt:status.receipt, publishedOn:status.publishedOn, periodEnd:status.periodEnd, sha256:status.sha256};
export const kyongboSuspensionFields = {
  order: {label:"3분기보고서에 적힌 집행정지 인용 일자", text:"2026-09-29"},
  groupThirteen: {label:"13개 품목 허가취소 처분", text:"집행정지 인용 · 항소심 진행 중"},
  groupTen: {label:"10개 품목 허가취소 처분", text:"집행정지 인용 · 항소심 진행 중"},
} as const;
export type SuspensionField = keyof typeof kyongboSuspensionFields;

export function kyongboSuspensionSource(field: SuspensionField): RevisionSource {
  return {...status.rows[field], sha256:status.sha256};
}

export function latestKyongboSuspension(receipt: string, asOf: string | undefined) {
  return receipt === status.anchorReceipt && (!asOf || asOf >= status.publishedOn) ? kyongboSuspensionReport : undefined;
}

export function kyongboSuspensionDetails(lookup: NonNullable<ReturnType<typeof kyongboSuspensionLookup>>, available: boolean, includeCorrection: boolean): ChatDetail[] {
  const result: ChatDetail[] = [];
  if ((lookup.order || lookup.progress) && !available) result.push({label:"3분기보고서 근거", text:"미확인"});
  if (available) {
    const fields: SuspensionField[] = [...(lookup.order ? ["order"] as const : []),
      ...(lookup.progress ? ["groupThirteen", "groupTen"] as const : [])];
    for (const field of fields) {
      const {label, text} = kyongboSuspensionFields[field];
      result.push({label,text,source:{...kyongboSuspensionSource(field), label:`3분기 · ${label} DART 원문`}});
    }
    if (lookup.service && includeCorrection) result.push({label:"9월 정정의 결정문 송달일",text:"2026-09-30", source:kbSuspension.updatedPlan});
  }
  result.push({label:"항소심 본안 결과와 실제 집행정지 종료일",text:"미확인"});
  return result;
}

export function kyongboSuspensionAvailable(lookup: NonNullable<ReturnType<typeof kyongboSuspensionLookup>>,
  {company, receipts, asOf, periods, year}: {company?: string; receipts: string[]; asOf?: string; periods: string[]; year: string}) {
  return (company === "kb" || !company && receipts[0] === status.receipt) &&
    (!receipts.length || receipts.length === 1 && receipts[0] === status.receipt) && (!asOf || asOf >= status.publishedOn) &&
    (!periods.length || periods.length === 1 && periods[0] === "3분기") && (!year || year === "2026") &&
    matchesRevisionPublication(status.publishedOn, lookup.publicationDates);
}
