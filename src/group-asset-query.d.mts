import assets from './group-asset-rows.json';
import kindAssets from './group-asset-kind-rows.json';
import type {disclosureCompanyNames} from './disclosure-query-base.mjs';

type Company = keyof typeof disclosureCompanyNames;
type Asset = typeof assets.assets[number];
type KindEdition = typeof kindAssets.editions[number];
type Authority = 'DART' | 'KIND';
export type EquityField = 'noncontrollingInterest' | 'consolidatedEquity' | 'separateEquity';
type AssetLookup = {periodEnds:string[];issuerPeriods?:Record<string,string>;authority?:Authority;
  publicationDates?:(string|null)[];threshold?:boolean;laterThreshold?:boolean;asksPriorAssets?:boolean;priorPeriod?:string;priorQuarter?:boolean;
  edition:'registered'|'original'|'amended'|'latest'|'compare';includeSeparate:boolean;includeConsolidated:boolean;asksApproval:boolean;asksComparison:boolean;
  equityFields?:EquityField[];ratioRequested?:boolean;separateNci?:boolean};

export const financialEquityLabels: Record<EquityField,string>;
export const kindByDart: ReadonlyMap<string,KindEdition>;
export const kindByReceipt: ReadonlyMap<string,KindEdition>;
export function assetPriorMatches(lookup:AssetLookup, priorPeriodEnd?:string): boolean;
export function visibleAssetFilings(company:Company, asOf:string, periodEnd:string): Asset[];
export function assetStatementIssuer(receipts:string[]): Company | undefined;
export function assetStatementLookup(text:string, titlePeriods:string[], receipts:string[]): AssetLookup | undefined;
export function assetEditionSelection(company:Company, lookup:AssetLookup, asOf:string, receipts:string[]): {
  authority:Authority;periodEnd:string|undefined;before?:Asset;amendments:Asset[];
};
export function assetFilingChoices(company:Company, lookup:AssetLookup, asOf:string, receipts:string[]): {
  authority:Authority;exact:string|undefined;periods:{periodEnd:string;choices:Asset[]}[];
};
