import type catalog from './public-disclosure-events.json';

type Filing = (typeof catalog.filings)[number];
type Topic = 'investment_rumor' | 'facility_investment' | 'regulatory_milestone' | 'contract_termination' |
  'debt_offering' | 'value_plan' | 'director_change' | 'provisional_results' | 'annual_result_change';
type Lookup = {topic:Topic; text:string; publicationDates:ReturnType<typeof import('./revision-query-base.mjs').revisionPublicationScope>};

export const publicEventTopics: Record<Topic, {title:string; match:RegExp; context:RegExp; fields:string[]}>;
export function publicEventLookup(text:string, receipts:string[]): Lookup | undefined;
export function eventAnswerRows(filing:Filing, lookup:Lookup): Filing['rows'];
export function eventStatementBasis(filing:Filing): '별도' | '연결' | undefined;
export function eventFilingScope(lookup:Lookup, companies:string[], receipts:string[], asOf:string):
  {state:'evidence' | 'no_evidence' | 'no_verified_fact' | 'ambiguous_period'; filings:Filing[];
    requestedBasis?:'별도' | '연결'; basisMismatches?:Filing[]; supplementary?:{filing:Filing; row:Filing['rows'][number]}[]};
