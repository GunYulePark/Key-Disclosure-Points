export const disclosureCompanyNames: Readonly<{ckd: string; hold: string; kb: string}>;
type DisclosureCompany = keyof typeof disclosureCompanyNames;
export function disclosureIssuerMentions(question: string): {
  companies: DisclosureCompany[];
  mentions: {company: DisclosureCompany; index: number; end: number}[];
  remaining: string;
};
export function excludedGroupIssuers(question: string, options?: {atStart?: boolean}): string[];
export function hasOutsideCorpusIssuer(question: string): boolean;
export function disclosureQueryScope(question: string): {
  issuers: string[];
  receipts: string[];
  periodEnds: string[];
  fiscalCycles?: string[];
  issuerDividendPeriods?: Record<string, string[]>;
  issuerDividendCycles?: Record<string, string[]>;
  issuerPeriods?: Record<string, string>;
};
