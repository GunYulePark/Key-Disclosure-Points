type Company = 'ckd' | 'hold' | 'kb';
type FilingScope = {company: Company; receipt: string; asOf: string};
type RuleScope = {series: string; article: string; asOf: string};

const receiptShape = /^[0-9]{14}$/u;
const dateShape = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/u;
const isCompany = (value: string | null): value is Company => value === 'ckd' || value === 'hold' || value === 'kb';

export function centralFilingHref({company, receipt, asOf}: FilingScope) {
  return 'http://127.0.0.1:8770/#search?' + new URLSearchParams({company, receipt, asOf});
}

export function centralRuleHref({series, article, asOf}: RuleScope) {
  return 'http://127.0.0.1:8770/#search?' + new URLSearchParams({series, article, asOf});
}

export function centralSearchScope(hash: string): ({kind: 'filing'} & FilingScope) | ({kind: 'regulation'} & RuleScope) | undefined {
  if (!hash.startsWith('#search?')) return;
  const args = new URLSearchParams(hash.slice('#search?'.length));
  const company = args.get('company');
  const receipt = args.get('receipt');
  const asOf = args.get('asOf');
  if (!asOf || !dateShape.test(asOf)) return;
  if (isCompany(company) && receipt && receiptShape.test(receipt) && asOf && dateShape.test(asOf)) {
    return {kind:'filing', company, receipt, asOf};
  }
  const series = args.get('series');
  const article = args.get('article');
  if (series && /^[a-z][a-z0-9:-]{0,40}$/u.test(series) && article && /^(?:부칙)?[0-9][0-9의-]{0,30}$/u.test(article)) {
    return {kind:'regulation', series, article, asOf};
  }
}
