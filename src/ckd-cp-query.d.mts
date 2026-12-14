import type registry from "./ckd-cp-filings.json";
import type {ChatCompany} from "./disclosure-library";

export const ckdCpFilings: typeof registry.filings;
export const ckdCpCheckedThrough: string;
type CpFiling = (typeof ckdCpFilings)[keyof typeof ckdCpFilings];
export function cpReviewQuestion(text: string): boolean;
export function cpFilingSelection(text: string, companies: readonly ChatCompany[], receipts: readonly string[], asOf: string): {
  state: "out_of_scope" | "no_evidence" | "in_scope";
  year: string;
  receipt?: string;
  filings: CpFiling[];
};
