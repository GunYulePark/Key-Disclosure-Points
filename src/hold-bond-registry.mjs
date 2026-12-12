import registry from './hold-bond-registry.json' with {type:'json'};

export const holdBondRegistry = registry;
const byIsin = new Map(registry.bonds.map(bond => [bond.isin,bond]));

export function holdBondCodes(text) {
  return [...new Set((text.match(/\bkr[a-z0-9]{10}\b/giu) ?? []).map(isin => isin.toUpperCase()))];
}

export function holdBondCodeSeries(isin) {
  return byIsin.get(isin)?.series.split('-');
}

export function asksForBondRegistry(text) {
  return /상장/u.test(text) && (!/예정\s*(?:일|일자)|보고서에\s*적힌|보고서의\s*증권\s*상장/u.test(text) ||
    /실제(?:로)?\s*상장|예탁결제원|\bksd\b/iu.test(text));
}

export function holdBondRegistryEvidence(lookup,filings,receipts,asOf,requestedSeries) {
  if (lookup.topic !== 'debt_offering' || !asksForBondRegistry(lookup.text) || receipts.length ||
      !filings.some(({issuer,receipt}) => issuer === registry.issuer && receipt === registry.issuedReceipt)) return [];
  return registry.bonds.filter(bond => bond.listedOn <= asOf &&
    (!requestedSeries.length || requestedSeries.some(series => series.join('-') === bond.series)));
}
