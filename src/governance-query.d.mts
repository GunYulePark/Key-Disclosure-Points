import type evidence from './governance-preparation-evidence.json';

type Company = keyof typeof evidence.companies;
export type GovernanceTopic = 'board'|'gender'|'voting'|'audit';
export const governanceFields: Record<'board'|'nomination'|'executives'|'voting'|'audit',{topic:GovernanceTopic;label:string}>;
export function governancePreparationQuestion(text:string): {topics:Set<GovernanceTopic>;plan:boolean;completePlan:boolean;
  releasedPeriod:boolean;transition:boolean;electronic:boolean;dartOriginal:boolean} | undefined;
export function governanceFiling(company:Company,cutoff:string,receipts?:string[]): (typeof evidence.companies)[Company] | undefined;
export function governanceCompanyForReceipt(receipts:string[]): Company | undefined;
