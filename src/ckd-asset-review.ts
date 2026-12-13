import {groupAssetCheckedThrough, groupAssetCompanies, groupAssetEvidence} from "./group-assets";
import {electronicAgmGuideAnnouncement, electronicAgmGuideSource} from "./electronic-agm-query.mjs";
import type {ChatCompany} from "./disclosure-library";

export const assetReviewPath = "#changes-assets";
export type AssetReviewScope = {company:ChatCompany; asOf:string};

export function assetReviewHref({company,asOf}:AssetReviewScope) {
  return `${assetReviewPath}?${new URLSearchParams({company,asOf})}`;
}

export function assetReviewLocation(query?:string): AssetReviewScope | null {
  const params = new URLSearchParams(query);
  const company = params.get("company") ?? "ckd";
  const asOf = params.get("asOf") ?? groupAssetCheckedThrough;
  const day = new Date(asOf);
  if (!Object.hasOwn(groupAssetCompanies,company) || params.getAll("company").length > 1 || params.getAll("asOf").length > 1 ||
      !/^20\d{2}-\d{2}-\d{2}$/u.test(asOf) || !Number.isFinite(day.getTime()) || day.toISOString().slice(0,10) !== asOf) return null;
  return {company:company as ChatCompany,asOf};
}

export const electronicMeetingThresholdWon = 2_000_000_000_000n;
export function assetGapToElectronicMeetingThreshold(valueWon: bigint) {
  return electronicMeetingThresholdWon - valueWon;
}

const {annual, quarter, approval} = groupAssetEvidence("ckd", groupAssetCheckedThrough);
export const ckdAssetReview = {
  reviewedOn: groupAssetCheckedThrough,
  annual: {...annual!.separate, url: annual!.separate.source.url},
  quarter: {...quarter!.separate, url: quarter!.separate.source.url},
  approval: {...approval!, url: approval!.evidence.url},
  guideNotice: electronicAgmGuideAnnouncement.url,
  guide: electronicAgmGuideSource("approvalTiming").url,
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
