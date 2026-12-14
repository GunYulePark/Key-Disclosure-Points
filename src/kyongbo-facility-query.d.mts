import type funding from './kyongbo-facility-funding.json';

type FundPlan = (typeof funding.plans)[number] | (typeof funding.decisions)[number];
type CompanyPlan = Omit<FundPlan, 'periodEnd'> & {
  periodEnd:string | null; authority:'DART' | 'KIND'; displayTitle:string; publishedAt?:string;
};
export const kyongboFundingFilings: CompanyPlan[];
export function kyongboFundingMirrorReceipt(receipt:string): string | undefined;
export const kyongboFundingNoticeId: 'fsc:87609';
export function kyongboFundingAgency(edition:'fsc'|'korea'|'motir'): {
  documentId:string; publishedOn:string; publisher:string; authority:'FSC'|'MOTIR';
  proofs:typeof funding.agency.proofs; paragraphs:Record<string,string>;
};
export function asksForKyongboFacilityFunding(text:string): boolean;
export function kyongboFundingScope(text:string, companies:string[], receipts:string[], asOf:string): {
  companyMatches:boolean;
  plans:CompanyPlan[];
  missingReceipts:string[];
  agencyFields:(keyof typeof funding.agency.proofs)[];
  industryFields:(keyof typeof funding.agency.proofs)[];
  unavailable:string[];
};
