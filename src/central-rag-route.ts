import {minuteDisclosureCutoff} from './disclosure-cutoff-base.mjs';
import {hasOutsideCorpusIssuer, knownPublicationDay} from './disclosure-query-base.mjs';
import {eventPublicationDates} from './public-event-query.mjs';
import type {chatQuery} from './disclosure-library';

type Company = 'ckd' | 'hold' | 'kb';
type FilingScope = {company: Company; receipt: string; asOf: string; periodEnd?: string; kindClock?: string};
type RuleScope = {series: string; article: string; asOf: string};
export type CentralFilingPlan = Required<FilingScope> & {query: string; focusQuery: string};
export type CentralAnnualPeriodPlan = Omit<CentralFilingPlan, 'receipt' | 'query' | 'focusQuery'> & {authority?: 'DART' | 'KIND'};
const reviewTitles = {
  agm_convocation: /주주\s*총회\s*소집\s*결의|주총\s*소집\s*결의/u,
  agm_result: /(?:정기|임시)?\s*(?:주주\s*총회|주총)\s*결과/u,
  treasury_disposal_result: /(?:자기\s*주식|자사주)\s*처분\s*결과\s*(?:보고서)?/u,
  treasury_disposal_decision: /(?:자기\s*주식|자사주)\s*처분\s*결정/u,
  cash_dividend: /현금\s*(?:[ㆍᆞ·･.]?\s*현물\s*)?배당\s*결정/u,
  annual_result_change: /매출액\s*또는\s*손익\s*구조|손익\s*구조\s*(?:변경|변동)/u,
  provisional_results: /영업\s*\(?잠정\)?\s*실적/u,
  periodic_statement: /(?:(?:20\d{2})\s*년\s*)?(?:[1-3]\s*)?(?:반기|분기|사업)\s*보고서/u,
  contract_termination: /(?:단일\s*판매\s*[ㆍᆞ·･.]?\s*)?공급\s*계약\s*해지/u,
  marketing_approval: /품목\s*허가/u,
};
type ReviewFamily = keyof typeof reviewTitles;
const productApprovalName = /([가-힣A-Za-z0-9-]{2,25}(?:캡슐|시럽|크림|정|주|액|펜)|ckd-?\d{2,6})(?:\([^)]{1,28}\))?\s*(?:의\s*)?(?=품목\s*허가)/iu;
const issuerQualifier = /(?:(?:자체|자회사의|종속회사의)\s*)?/u;
const publicationModifiers: Partial<Record<ReviewFamily, RegExp>> = {
  annual_result_change: /(?:(?:자체|자회사의|종속회사의)\s*)?(?:(?:20\d{2})\s*년(?:도)?\s*(?:결산|연간)\s*)?/u,
  marketing_approval: new RegExp(`(?:${productApprovalName.source})?`, 'iu'),
};
export type CentralFilingReviewPlan = {
  company: Company; family: ReviewFamily; question: string; as_of: string; receipt?: string;
  published_on?: string; period_end?: string; authority?: 'DART' | 'KIND'; kind_clock?: string;
  edition?: 'original' | 'amended'; variant?: 'own' | 'subsidiary' | 'regular' | 'extraordinary' | 'annual' | 'half' | 'quarter';
  statement_basis?: '연결' | '별도';
  product?: string;
  subject?: 'ckd' | 'kb';
  prior_period?: string;
};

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

function supportedReviewFamily(scope: ReturnType<typeof chatQuery>, text: string): ReviewFamily | undefined {
  const topics = (Object.keys(reviewTitles) as ReviewFamily[]).filter(family => reviewTitles[family].test(text));
  if (topics.length === 1) return topics[0];
  if (topics.includes('agm_convocation') && topics.includes('agm_result') && !/비교|대조|두\s*공시/u.test(text)) return 'agm_convocation';
  const registered = scope.publicEvent?.topic;
  if (!topics.length && scope.receipts.length === 1 && registered && Object.hasOwn(reviewTitles, registered)) {
    return registered as ReviewFamily;
  }
}

export function centralFilingReviewPlan(scope: ReturnType<typeof chatQuery>): CentralFilingReviewPlan | undefined {
  const {companies, receipts, cutoff, publicEvent} = scope;
  const text = cutoff.text.replace(/\s+/gu, ' ').trim();
  if (!companies.length || receipts.length > 1 || scope.externalCompanies.length || hasOutsideCorpusIssuer(text) ||
      cutoff.state === 'ambiguous' || /최초.{0,10}정정.{0,14}(?:비교|동시에)|정정\s*이력|공시\s*정정\s*목록/u.test(text)) return;
  const family = supportedReviewFamily(scope, text);
  if (!family || (family === 'annual_result_change' || family === 'provisional_results') &&
      (publicEvent?.annualMode || /감사\s*보고서.{0,14}(?:비교|대조)|(?:연결|별도).{0,7}(?:둘\s*다|각각)/u.test(text))) return;
  if (family === 'contract_termination' && (publicEvent?.contractLifecycle || /당초\s*체결|계약\s*체결\s*후/u.test(text))) return;
  const namedSubsidiary = family === 'annual_result_change' && companies.length === 2 && companies.includes('hold') &&
    /종근당\s*홀딩스(?:가|의)는?\s+(?:자회사인?\s+)?(경보제약|종근당)(?!홀딩스)(?:\s*에\s*(?:대해|대한)|의|\s*자회사)/u.exec(text)?.[1];
  const subject = namedSubsidiary === '경보제약' ? 'kb' : namedSubsidiary === '종근당' ? 'ckd' : undefined;
  if (companies.length !== 1 && !subject) return;
  const asset = scope.assetStatement;
  if (family === 'periodic_statement' &&
      (!/(?:자산|부채|자본)\s*(?:총계|총액|합계)|비지배\s*지분|사업\s*연도.{0,12}(?:시작|종료|기간)/u.test(text) ||
       asset?.ratioRequested || asset?.priorQuarter || asset?.edition === 'compare' || asset?.asksApproval ||
       (asset?.threshold && !/연결.{0,12}자산/u.test(text)) ||
       /의무|대규모\s*법인|적용\s*대상|비율|비중|정정\s*전후|직전\s*분기|전\s*분기/u.test(text))) return;

  const kind = /\bkind\b|한국\s*거래소|거래소\s*(?:에|에서)/iu.test(text);
  const dart = /\bdart\b|전자\s*공시\s*시스템/iu.test(text);
  if (kind && dart && /비교|대조|차이|모두/u.test(text)) return;
  const timed = cutoff.state === 'invalid' && cutoff.reason === 'intraday' && !dart ? minuteDisclosureCutoff(text) : undefined;
  if (cutoff.state === 'invalid' && !timed) return;
  const kindTime = publicEvent?.kindMinute ?? timed?.minute;
  const authority = kindTime || kind && !dart ? 'KIND' : dart && !kind ? 'DART' : undefined;

  const contextual = family === 'periodic_statement' ? asset?.publicationDates?.filter((value): value is string => Boolean(value)) ?? [] :
    publicEvent?.topic === family ? publicEvent.publicationDates : [];
  const modifier = publicationModifiers[family] ?? issuerQualifier;
  const title = reviewTitles[family];
  const publicationTitle = new RegExp(`${modifier.source}(?:${title.source})`, modifier.flags);
  const anchored = eventPublicationDates(text, publicationTitle);
  if (!contextual || !anchored) return;
  const dateReference = timed?.cutoff.date ?? (cutoff.state === 'dated' ? cutoff.date : undefined);
  const sameDay = dateReference && /(?:이날|그날|같은\s*날|당일)[^.?!]{0,34}(?:공개|공시|제출|에\s*낸)/u.test(text) ? dateReference : '';
  const exactDates = [...new Set([...contextual, ...anchored, sameDay].filter(value => dateShape.test(value)))];
  if (exactDates.length > 1) return;
  const [published_on] = exactDates;
  const [receipt] = receipts;
  const product = family === 'marketing_approval' ? (
    new RegExp(`(?:^|\\s)${productApprovalName.source}`, productApprovalName.flags).exec(text)?.[1] ??
    /\b(ckd-?\d{2,6})\b/iu.exec(text)?.[1]) : undefined;
  if (family === 'marketing_approval' && !receipt && !product) return;
  const exact = receipt ? centralFilingPlan(subject ? {...scope, companies: ['hold']} : scope) : undefined;
  if (receipt && !exact) return;
  const fiscal = [...new Set([...scope.titlePeriods.flatMap(period => period.periodEnd ?? []),
    ...(family === 'periodic_statement' ? asset?.periodEnds ?? [] : [])])];
  if (fiscal.length > 1 || scope.titlePeriods.some(period => !period.periodEnd)) return;
  const annualYear = family === 'annual_result_change' ? /(?<!\d)(20\d{2})\s*년(?:도)?\s*(?:말|결산)/u.exec(text)?.[1] : undefined;
  const period_end = exact?.periodEnd || fiscal[0] || (annualYear && `${annualYear}-12-31`);
  const datedPeriod = dateReference && period_end && (family === 'annual_result_change' || family === 'provisional_results');
  if (!receipt && !published_on && !datedPeriod) return;
  const company = subject ? 'hold' : companies[0];
  const as_of = timed?.cutoff.date ?? (cutoff.state === 'dated' ? cutoff.date : undefined) ??
    published_on ?? exact?.asOf ?? '';
  if (!dateShape.test(as_of)) return;
  const kind_clock = exact?.kindClock || kindTime;
  const correction = /\[(?:기재|첨부)?정정\]|정정\s*본|정정\s*공시/u.test(text);
  const original = /최초\s*본|최초\s*공시|원\s*공시/u.test(text);
  if (correction && original) return;
  const edition = correction ? 'amended' : original ? 'original' : undefined;
  const variant = family === 'periodic_statement' ? /사업\s*보고서/u.test(text) ? 'annual' :
    /반기\s*보고서/u.test(text) ? 'half' : 'quarter' : subject || /자회사(?:의|인)|종속회사(?:의|인)/u.test(text) ? 'subsidiary' :
    /자체\s*(?:공시|결산|20\d{2}\s*년)/u.test(text) ? 'own' : family === 'agm_result' ?
    /임시\s*(?:주주\s*총회|주총)/u.test(text) ? 'extraordinary' :
      /정기\s*(?:주주\s*총회|주총)/u.test(text) ? 'regular' : undefined : undefined;
  const separate = /별도|개별/u.test(text);
  const connected = /연결/u.test(text);
  const statement_basis = (family === 'annual_result_change' || family === 'provisional_results') && separate !== connected
    ? separate ? '별도' : '연결' : undefined;
  return {company, family, question:text, as_of, receipt, published_on, period_end, authority, kind_clock, edition, variant,
    statement_basis, product, subject, prior_period: family === 'periodic_statement' ? asset?.priorPeriod : undefined};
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
