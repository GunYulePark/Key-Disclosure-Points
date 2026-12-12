import type registry from './hold-bond-registry.json';

export const holdBondRegistry: typeof registry;
export function holdBondCodes(text:string): string[];
export function holdBondCodeSeries(isin:string): string[] | undefined;
export function asksForBondRegistry(text:string): boolean;
export function holdBondRegistryEvidence(lookup:{topic:string;text:string}, filings:{issuer:string;receipt:string}[], receipts:string[],
  asOf:string, requestedSeries:string[][]): (typeof registry.bonds)[number][];
