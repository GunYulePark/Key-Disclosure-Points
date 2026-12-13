import type funding from './kyongbo-facility-funding.json';

type FundPlan = (typeof funding.plans)[number] | (typeof funding.decisions)[number];
type CompanyPlan = Omit<FundPlan, 'periodEnd'> & {periodEnd:string | null; amount:string};
export const kyongboCompanyFundingPlans: CompanyPlan[];
export const kyongboFundingNoticeId: 'fsc:87609';
export function asksForKyongboFacilityFunding(text:string): boolean;
export function kyongboFundingScope(text:string, companies:string[], receipts:string[], asOf:string): {
  companyMatches:boolean;
  plans:CompanyPlan[];
  missingReceipts:string[];
  agencyFields:(keyof typeof funding.agency.proofs)[];
  unavailable:string[];
};
