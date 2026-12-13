import type {ChatCompany,ChatSource} from './disclosure-library';
import type {assetStatementLookup} from './group-asset-query.mjs';
import guide from './electronic-agm-guide.json';

export type ElectronicAgmField = keyof typeof guide.sections;
export type ElectronicAgmQuery = {fields:ElectronicAgmField[];actual:boolean;fiscalYears:string[];quarter:boolean;
  consolidated:boolean;authority?:'KIND';hypothetical:boolean};
export const electronicAgmGuideAnnouncement: ChatSource;
export const electronicAgmDecree: ChatSource;
export const electronicAgmConveningDecree: ChatSource;
export function electronicAgmGuideSource(field:ElectronicAgmField): ChatSource & {sha256:string;excerpt:string};
export function electronicAgmQuery(text:string,receipts:string[]): ElectronicAgmQuery|undefined;
export function electronicAgmCompanies(text:string,companies:ChatCompany[]): ChatCompany[];
export function electronicAgmAssetLookup(query:ElectronicAgmQuery,asOf:string): NonNullable<ReturnType<typeof assetStatementLookup>>;
