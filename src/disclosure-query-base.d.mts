export const disclosureCompanyNames: Readonly<{ckd: string; hold: string; kb: string}>;
type DisclosureCompany = keyof typeof disclosureCompanyNames;
export const disclosureStockCodes: Readonly<Record<DisclosureCompany, string>>;
export const explicitDisclosureCompany: RegExp;
export const meetingSubjectCompany: RegExp;
export const genericDisclosureSubject: RegExp;
export function asksForDividendApproval(text: string): boolean;
export function disclosureIssuerMentions(question: string): {
  companies: DisclosureCompany[];
  mentions: {company: DisclosureCompany; index: number; end: number}[];
  remaining: string;
};
export function excludedGroupIssuers(question: string, options?: {atStart?: boolean}): string[];
export function hasOutsideCorpusIssuer(question: string): boolean;
export function kyongboReportingIssuer(question: string): "hold" | "kb" | undefined;
export function reportTitlePeriods(question: string): {report: "사업" | "반기" | "분기"; periodEnd: string | null; index: number}[];
export function disclosureQueryScope(question: string): {
  issuers: string[];
  receipts: string[];
  periodEnds: string[];
  invalidReportTitlePeriod?: boolean;
  fiscalCycles?: string[];
  issuerDividendPeriods?: Record<string, string[]>;
  issuerDividendCycles?: Record<string, string[]>;
  issuerPeriods?: Record<string, string>;
};
export function dividendNoticeIntents(text: string, exactNotice?: boolean): {rights:boolean; noticeDate:boolean; noticeReceiptDate:boolean; noticeDeadline:boolean};
export function annualDividendTopic(text:string,voteOnly?:boolean):boolean;
