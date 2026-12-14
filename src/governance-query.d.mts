import type evidence from './governance-preparation-evidence.json';
import type registry from './governance-verified-editions.json';
import type {disclosureCutoff,minuteDisclosureCutoff} from './disclosure-cutoff-base.mjs';

type Company = keyof typeof evidence.companies;
export type GovernanceTopic = 'board'|'gender'|'voting'|'audit';
export const governanceFields: Record<'board'|'nomination'|'executives'|'voting'|'audit',{topic:GovernanceTopic;label:string}>;
type Authority = 'DART'|'KIND';
type Edition = 'initial'|'amended';
export type GovernanceQuestion = {topics:Set<GovernanceTopic>;plan:boolean;completePlan:boolean;releasedPeriod:boolean;
  transition:boolean;electronic:boolean;authority:Authority|'mixed';history:boolean;compare:boolean;preferred?:Edition};
export type GovernanceEdition = {receipt:string;company:Company;edition:Edition;authority:Authority;publishedOn:string;publishedAt?:string;
  periodEnd:string;filing:(typeof evidence.companies)[Company] & {authority:Authority}};
export const governanceEditions: typeof registry.editions;
export function governancePreparationQuestion(text:string): GovernanceQuestion | undefined;
export function governanceFiling(company:Company,cutoff:string,receipts?:string[]): (typeof evidence.companies)[Company] | undefined;
export function governanceCompanyForReceipt(receipts:string[]): Company | undefined;
export function governanceKindCutoff(text:string,standard:ReturnType<typeof disclosureCutoff>): ReturnType<typeof minuteDisclosureCutoff>;
export function governanceEditionForReceipt(receipt:string): GovernanceEdition | undefined;
export function governanceSelection(request:GovernanceQuestion,companies:Company[],receipts:string[],asOf:string,minute?:string,external?:boolean):
  {state:'evidence'|'no_evidence'|'choose_revision'|'out_of_scope';editions:GovernanceEdition[]};
