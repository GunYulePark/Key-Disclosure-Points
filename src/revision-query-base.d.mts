export function revisionPublicationScope(question: string): string[] | null;
export function matchesRevisionPublication(publishedOn: string, qualifiers: string[] | null): boolean;
export function asksForLatestRevision(question: string): boolean;
export function revisionFilingTopic(question: string): "suspension" | "investment" | "pay_total" | "business_purpose" |
  "agm_vote_hours" | "inquiry_reference" | "xbrl_metadata" | undefined;
export function inquiryFollowUpIssuer(receipt?: string): 'ckd' | 'hold' | 'kb' | undefined;
export function acceptsInquiryFollowUpTopic(question: string): boolean;
export function kyongboSuspensionLookup(question: string): {correction?: boolean; firstInstance?: boolean; order: boolean; progress: boolean; service: boolean; publicationDates: string[] | null} | undefined;
export function inquiryFollowUpIntent(question: string, exactReceipt?: boolean): {report: boolean; amount: boolean; final: boolean} | undefined;
export const revisionUnconfirmedLabels: Record<"actual_investment_completion" | "merits_ruling" | "suspension_decision_date" | "responsibility" |
  "actual_treasury_attachment" | "business_actual_investment" | "agm_explicit_holidays" | "inquiry_actual_followup" |
  "inquiry_final_result" | "xbrl_metadata_values", string>;
export function unsupportedRevisionClaims(question: string, exactInquiryReceipt?: boolean): Array<keyof typeof revisionUnconfirmedLabels>;
