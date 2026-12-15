type Company = 'ckd' | 'hold' | 'kb';
type FilingScope = {company: Company; receipt: string; asOf: string};

const receiptShape = /^[0-9]{14}$/u;
const dateShape = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/u;
const isCompany = (value: string | null): value is Company => value === 'ckd' || value === 'hold' || value === 'kb';

export function centralFilingHref({company, receipt, asOf}: FilingScope) {
  return 'http://127.0.0.1:8770/#search?' + new URLSearchParams({company, receipt, asOf});
}

export function centralFilingScope(hash: string): FilingScope | undefined {
  if (!hash.startsWith('#search?')) return;
  const args = new URLSearchParams(hash.slice('#search?'.length));
  const company = args.get('company');
  const receipt = args.get('receipt');
  const asOf = args.get('asOf');
  if (isCompany(company) && receipt && receiptShape.test(receipt) && asOf && dateShape.test(asOf)) {
    return {company, receipt, asOf};
  }
}
