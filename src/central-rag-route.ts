import {minuteDisclosureCutoff} from './disclosure-cutoff-base.mjs';
import {hasOutsideCorpusIssuer, knownPublicationDay} from './disclosure-query-base.mjs';
import type {chatQuery} from './disclosure-library';

type Company = 'ckd' | 'hold' | 'kb';
type FilingScope = {company: Company; receipt: string; asOf: string; periodEnd?: string; kindClock?: string};
type RuleScope = {series: string; article: string; asOf: string};
export type CentralFilingPlan = Required<FilingScope> & {query: string; focusQuery: string};
export type CentralAnnualPeriodPlan = Omit<CentralFilingPlan, 'receipt' | 'query' | 'focusQuery'> & {authority?: 'DART' | 'KIND'};

const receiptShape = /^[0-9]{14}$/u;
const dateShape = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/u;
const isCompany = (value: string | null): value is Company => value === 'ckd' || value === 'hold' || value === 'kb';
const closingDay: Record<string,string> = {'1분기':'03-31',반기:'06-30','3분기':'09-30',사업:'12-31'};
const navigationTerms = new Set(['원문','접수','접수번호','번호','중앙','db','색인','검색','근거','보기','보여줘','찾아줘','찾아주세요']);
const comparisonIntent = /비교|전후|전\s*[·/→-]\s*후|나란히|바뀐|바뀌|달라|차이/u;

export function centralFilingPlan(scope: ReturnType<typeof chatQuery>): CentralFilingPlan | undefined {
  const {companies,receipts,cutoff,titlePeriods,year,periods,terms} = scope;
  if (companies.length !== 1 || receipts.length !== 1 || scope.externalCompanies.length || hasOutsideCorpusIssuer(cutoff.text) ||
      cutoff.state === 'ambiguous' || titlePeriods.some(period => !period.periodEnd)) return;
  const [company] = companies;
  const [receipt] = receipts;
  const receiptDay = `${receipt.slice(0,4)}-${receipt.slice(4,6)}-${receipt.slice(6,8)}`;
  const parsed = new Date(receiptDay);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0,10) !== receiptDay) return;
  const explicitPeriods = [...new Set(titlePeriods.flatMap(period => period.periodEnd ?? []))];
  if (explicitPeriods.length > 1 || !explicitPeriods.length && periods.length > 1 || /하반기/u.test(cutoff.text)) return;
  const monthDay = periods.length === 1 ? closingDay[periods[0]] : undefined;
  const periodEnd = explicitPeriods[0] ?? (monthDay && year ? `${year}-${monthDay}` : '');
  const knownClock = scope.kindTreasury?.minute ?? scope.publicEvent?.kindMinute ?? scope.annualDividendMinute ?? scope.governanceMinute;
  const timed = cutoff.state === 'invalid' && cutoff.reason === 'intraday' && !/\bdart\b|전자\s*공시\s*시스템/iu.test(cutoff.text)
    ? minuteDisclosureCutoff(cutoff.text) : undefined;
  if (cutoff.state === 'invalid' && !timed) return;
  const asOf = cutoff.state === 'dated' ? cutoff.date : timed?.cutoff.date ?? knownPublicationDay(company,receipt) ?? receiptDay;
  const query = terms.filter(term => term !== receipt && !navigationTerms.has(term)).join(' ');
  const focusQuery = cutoff.text.replace(/\s+/gu,' ').trim();
  return {company, receipt, asOf, periodEnd, kindClock:knownClock ?? timed?.minute ?? '', query, focusQuery};
}

export function centralFilingComparisonPlan(scope: ReturnType<typeof chatQuery>): [CentralFilingPlan, CentralFilingPlan] | undefined {
  const [first, second] = scope.receipts;
  if (scope.receipts.length !== 2 || first === second || !comparisonIntent.test(scope.cutoff.text)) return;
  const left = centralFilingPlan({...scope, receipts:[first]});
  const right = centralFilingPlan({...scope, receipts:[second]});
  if (left && right) return [{...left,query:''},{...right,query:''}];
}

export function centralAnnualPeriodPlan(scope: ReturnType<typeof chatQuery>): CentralAnnualPeriodPlan | undefined {
  const {cutoff, companies, receipts, titlePeriods} = scope;
  if (companies.length !== 1 || receipts.length || scope.externalCompanies.length || hasOutsideCorpusIssuer(cutoff.text) ||
      cutoff.state === 'ambiguous' || !comparisonIntent.test(cutoff.text) || !/사업\s*보고서/u.test(cutoff.text)) return;
  const dateNames = [...new Set(titlePeriods.flatMap(period => period.periodEnd ?? []))];
  const fiscalYears = [...new Set([...cutoff.text.matchAll(/(20\d{2})\s*년\s*(?:(?:12월|말)\s*)?(?:결산|사업\s*보고서)/gu)]
    .map(match => `${match[1]}-12-31`))];
  const dates = [...new Set([...dateNames, ...fiscalYears])];
  if (dates.length !== 1 || !dates[0].endsWith('-12-31')) return;
  const kind = /\bkind\b|거래소/iu.test(cutoff.text);
  const dart = /\bdart\b|전자\s*공시\s*시스템/iu.test(cutoff.text);
  if (kind && dart) return;
  const timed = cutoff.state === 'invalid' && cutoff.reason === 'intraday' && !dart ? minuteDisclosureCutoff(cutoff.text) : undefined;
  if (cutoff.state === 'invalid' && !timed) return;
  const currentDay = new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format();
  return {company:companies[0],periodEnd:dates[0],asOf:cutoff.state === 'dated' ? cutoff.date : timed?.cutoff.date ?? currentDay,
    kindClock:timed?.minute ?? '',authority:kind || timed ? 'KIND' : dart ? 'DART' : undefined};
}

export function centralFilingHref({company, receipt, asOf, periodEnd, kindClock}: FilingScope) {
  return 'http://127.0.0.1:8770/#search?' + new URLSearchParams({company, receipt, asOf,
    ...(periodEnd && {periodEnd}), ...(kindClock && {kindClock})});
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
    const periodEnd = args.get('periodEnd') || undefined;
    const kindClock = args.get('kindClock') || undefined;
    if (periodEnd && !dateShape.test(periodEnd) || kindClock && !/^([01]\d|2[0-3]):[0-5]\d$/u.test(kindClock)) return;
    return {kind:'filing', company, receipt, asOf, periodEnd, kindClock};
  }
  const series = args.get('series');
  const article = args.get('article');
  if (series && /^[a-z][a-z0-9:-]{0,40}$/u.test(series) && article && /^(?:부칙)?[0-9][0-9의-]{0,30}$/u.test(article)) {
    return {kind:'regulation', series, article, asOf};
  }
}
