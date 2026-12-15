import type funding from './kyongbo-facility-funding.json';

type FundPlan = (typeof funding.plans)[number] | (typeof funding.decisions)[number];
type CompanyPlan = Omit<FundPlan, 'periodEnd'> & {
  periodEnd:string | null; authority:'DART' | 'KIND'; displayTitle:string; publishedAt?:string;
};
export const kyongboFundingFilings: CompanyPlan[];
type BoardFiling = CompanyPlan & {decidedOn:string; outcome:string};
type ConstructionRow = {field:string;label:string;value:string;section:string;plan:CompanyPlan;source:CompanyPlan['source']};
export const kyongboConstructionRows: ConstructionRow[];
export const kyongboFundingBoardFilings: BoardFiling[];
export function kyongboFundingBoardForReceipt(receipt:string, asOf:string): BoardFiling | undefined;
export function kyongboFundingMirrorReceipt(receipt:string): string | undefined;
export const kyongboFundingNoticeId: 'fsc:87609';
export function kyongboFundingAgency(edition:'fsc'|'korea'|'motir'): {
  documentId:string; publishedOn:string; publisher:string; authority:'FSC'|'MOTIR';
  proofs:typeof funding.agency.proofs; paragraphs:Record<string,string>;
};
export function asksForKyongboFacilityFunding(text:string): boolean;
export function asksForKyongboConstruction(text:string): boolean;
export function kyongboFundingScope(text:string, companies:string[], receipts:string[], asOf:string): {
  companyMatches:boolean;
  plans:CompanyPlan[];
  planRows:CompanyPlan[];
  boardFilings:BoardFiling[];
  constructionRows:ConstructionRow[];
  missingReceipts:string[];
  missingPeriods:string[];
  agencyFields:(keyof typeof funding.agency.proofs)[];
  industryFields:(keyof typeof funding.agency.proofs)[];
  unavailable:string[];
};
