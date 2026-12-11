import {encodeDartText} from "./correction-reference-cases";

export const electronicMeetingThresholdWon = 2_000_000_000_000n;
const kind = "https://kind.krx.co.kr/external/";

function assetRow(document: string, section: string, amount: string) {
  return kind + document + "#" + section + ":~:text=" + encodeDartText("자산총계") + "-," + encodeDartText(amount);
}

export function assetGapToElectronicMeetingThreshold(valueWon: bigint) {
  return electronicMeetingThresholdWon - valueWon;
}

export const ckdAssetReview = {
  reviewedOn: "2026-12-11",
  annual: {periodEnd: "2025-12-31", valueWon: 1_786_937_713_807n,
    url: assetRow("2026/03/18/001977/20260318009103/11011.htm", "toc_21", "1,786,937,713,807")},
  quarter: {periodEnd: "2026-09-30", valueWon: 1_861_633_663_043n,
    url: assetRow("2026/11/16/002562/20261116006074/11013.htm", "toc_22", "1,861,633,663,043")},
  approval: {date: "2026-03-26", receipt: "20260326801137",
    url: kind + "2026/03/26/001137/20260326002996/91482.htm#:~:text=" + encodeDartText("1. 재무제표") + "," + encodeDartText("승인")},
  guideNotice: "https://www.moj.go.kr/bbs/moj/495/612621/artclView.do",
  guide: "https://www.moj.go.kr/bbs/moj/495/502356/download.do#page=8",
};

export function ckdElectronicMeetingScenario(annualAmount: string, approvalOn: string) {
  const value = annualAmount.trim();
  if (!value) return {state: "missing-amount"} as const;
  if (!/^(?:\d{1,3}(?:,\d{3})+|\d+)$/u.test(value) || value.replaceAll(",", "").length > 18) {
    return {state: "invalid-amount"} as const;
  }
  const valueWon = BigInt(value.replaceAll(",", ""));
  if (valueWon < electronicMeetingThresholdWon) return {state: "below", valueWon} as const;
  if (!approvalOn) return {state: "missing-approval", valueWon} as const;
  const approval = new Date(approvalOn);
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(approvalOn) || !Number.isFinite(approval.getTime()) ||
      approval.toISOString().slice(0, 10) !== approvalOn || approvalOn <= "2026-12-31") {
    return {state: "invalid-approval", valueWon} as const;
  }
  return {state: "after-approval", valueWon, approvalOn} as const;
}
