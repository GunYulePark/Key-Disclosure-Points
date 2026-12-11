export function disclosureQueryScope(question: string): {
  issuers: string[];
  receipts: string[];
  periodEnds: string[];
  fiscalCycles?: string[];
  issuerDividendPeriods?: Record<string, string[]>;
  issuerDividendCycles?: Record<string, string[]>;
  issuerPeriods?: Record<string, string>;
};
