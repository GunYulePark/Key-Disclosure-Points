export function revisionPublicationScope(question: string): string[] | null;
export function matchesRevisionPublication(publishedOn: string, qualifiers: string[] | null): boolean;
export function asksForLatestRevision(question: string): boolean;
export function revisionFilingTopic(question: string): "suspension" | "investment" | "pay_total" | "business_purpose" | undefined;
export const revisionUnconfirmedLabels: Record<"actual_investment_completion" | "merits_ruling" | "responsibility" | "actual_treasury_attachment", string>;
export function unsupportedRevisionClaims(question: string): Array<keyof typeof revisionUnconfirmedLabels>;
