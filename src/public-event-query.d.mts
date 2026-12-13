import type catalog from './public-disclosure-events.json';
import type kindSources from './public-event-kind-rows.json';
import type {ChatSource} from './disclosure-library';

type Filing = (typeof catalog.filings)[number];
type Topic = 'investment_rumor' | 'facility_investment' | 'asset_acquisition' | 'land_progress' | 'regulatory_milestone' | 'marketing_approval' | 'contract_termination' | 'contract_signing' |
  'debt_offering' | 'treasury_trust' | 'bonus_issue' | 'value_plan' | 'director_change' | 'provisional_results' | 'annual_result_change';
type Lookup = {topic:Topic; text:string; contractLifecycle?:boolean; debtUse?:boolean; annualReplacement?:boolean; annualMode?:'audit' | 'business' | 'compare' | 'compare_business' | 'compare_filed';
  publicationDates:ReturnType<typeof import('./revision-query-base.mjs').revisionPublicationScope>};

export const publicEventTopics: Record<Topic, {title:string; match:RegExp; context:RegExp; fields:string[]}>;
export function publicEventKindReceipt(receipt:string): (typeof kindSources.filings)[number] | undefined;
export function publicEventKindRow(filing:Filing,row:Filing['rows'][number]): ChatSource | undefined;
export function requestedEventKindReceipt(filing:Filing,receipts:string[]): (typeof kindSources.filings)[number] | undefined;
export function publicEventRowForReceipt(filing:Filing,row:Filing['rows'][number],receipts:string[]): ChatSource | undefined;
export function publicEventPairedDart(receipt:string): Filing | undefined;
export function publicEventAlternateReceipt(filing:Filing): string | undefined;
export function usesPairedDartReceipt(filing:{receipt:string;dartReceipt?:string}, receipts:string[]): boolean;
export function resolvePublicEventReceipts(receipts:string[]): string[];
export function isPublicEventAmendment(receipt:string): boolean;
export function publicEventLookup(text:string, receipts:string[]): Lookup | undefined;
export function bondSeries(text:string): string[][];
export function asksForPostBondUse(text:string): boolean;
export function eventAnswerRows(filing:Filing, lookup:Lookup, requestedBasis?:'별도' | '연결'): Filing['rows'];
export function annualIncomeMeasures(text:string, fallback?:boolean): ('sales' | 'profit' | 'pretax' | 'netIncome')[];
export function asksForAnnualReplacementAmounts(text:string): boolean;
export function annualAuditReplacementRows(filing:Filing, filings:Filing[]): Filing['rows'];
export function asksForAnnualNoticePeriod(text:string): boolean;
export function asksForAnnualIncomeReconciliation(text:string): boolean;
export function asksForPreliminaryTax(text:string): boolean;
export function annualExpenseMeasures(text:string): {key:string;label:string}[];
export function asksForAnnualEquity(text:string): boolean;
export function asksForFinancialRevisionNotes(text:string): boolean;
export function asksForAnnualFinancialNotes(text:string): boolean;
export function annualNoteMeasures(text:string): {key:string;label:string}[];
export function comparesAnnualBusinessEditions(text:string): boolean;
export function requestedStatementBasis(text:string): '별도' | '연결' | undefined;
export function requestedStatementBases(text:string): ('별도' | '연결')[];
export function eventStatementBasis(filing?:Filing): '별도' | '연결' | undefined;
export function annualComparisonBasis(lookup:Lookup, issuer:string, filings:Filing[]): '별도' | '연결' | undefined;
export function eventFilingScope(lookup:Lookup, companies:string[], receipts:string[], asOf:string):
  {state:'evidence' | 'no_evidence' | 'no_verified_fact' | 'ambiguous_period' | 'choose_revision'; filings:Filing[];
    requestedBasis?:'별도' | '연결'; basisMismatches?:Filing[]; supplementary?:{filing:Filing; row:Filing['rows'][number]}[]};
