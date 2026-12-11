import {dividendFiscalYears} from '../../src/dividend-fiscal-years.mjs';

const issuerAliases = [
  ['종근당홀딩스', /종근당\s*홀딩스|\bckdhd\b|\b001630\b/giu],
  ['경보제약', /경보\s*제약|\b(?:kbp|kb\s+pharma|kyongbo\s+(?:pharma|pharmaceutical))\b|\b214390\b/giu],
  ['종근당', /종근당(?!\s*(?:바이오|건강|홀딩스))|\bckd\b(?![-\s]*\d)|\b185750\b/giu],
];
const reportingPeriods = {'1분기': '03-31', 반기: '06-30', 상반기: '06-30', '2분기': '06-30', '3분기': '09-30',
  사업보고서: '12-31', 연간: '12-31', '4분기': '12-31', 결산: '12-31'};

export function disclosureQueryScope(question) {
  const text = question.normalize('NFKC');
  const issuers = [];
  const issuerMentions = [];
  let remaining = text;
  for (const [issuer, aliases] of issuerAliases) {
    const matches = [...remaining.matchAll(aliases)];
    if (matches.length) issuers.push(issuer);
    issuerMentions.push(...matches.map(match => ({issuer, index: match.index})));
    remaining = remaining.replace(aliases, alias => ' '.repeat(alias.length));
  }
  const receipts = [...new Set(text.match(/(?<!\d)\d{14}(?!\d)/gu) ?? [])];
  const periods = [...text.matchAll(/(?<!\d)(20\d{2})\s*년(?:도)?\s*(?:사업\s*연도(?:의)?\s*)?(?:말\s*)?(반기|상반기|[1-4]\s*분기|사업보고서|연간|결산)/gu)]
    .map(match => ({periodEnd: match[1] + '-' + reportingPeriods[match[2].replace(/\s+/g, '')], index: match.index}));
  const dividendPeriods = /배당/u.test(text) ? dividendFiscalYears(text).map(year => year + '-12-31') : [];
  const periodEnds = [...new Set([...dividendPeriods, ...periods.map(period => period.periodEnd)])];
  const fiscalCycles = [...new Set([...text.matchAll(/제\s*(\d{1,4})\s*기/gu)].map(match => match[1]))];
  issuerMentions.sort((a, b) => a.index - b.index);
  const everyPeriodAttached = dividendPeriods.every(end => periods.some(period => period.periodEnd === end));
  const pairs = everyPeriodAttached && issuerMentions.length === issuers.length &&
    issuers.length === periods.length && periodEnds.length > 1
    ? issuerMentions.flatMap(({issuer, index}, i) => {
      const period = periods[i];
      return period.index > index && period.index < (issuerMentions[i + 1]?.index ?? Infinity) ? [[issuer, period.periodEnd]] : [];
    }) : [];
  return {issuers, receipts, periodEnds, ...(fiscalCycles.length && {fiscalCycles}),
    ...(pairs.length && pairs.length === issuers.length && {issuerPeriods: Object.fromEntries(pairs)})};
}

export function matchesDisclosureScope(chunk, scope) {
  return (!scope.issuers.length || scope.issuers.includes(chunk.company)) &&
    (!scope.receipts.length || scope.receipts.includes(chunk.receipt)) &&
    (!scope.periodEnds.length || scope.receipts.length ||
      (scope.issuerPeriods ? scope.issuerPeriods[chunk.company] === chunk.periodEnd : scope.periodEnds.includes(chunk.periodEnd))) &&
    (!scope.fiscalCycles?.length || !chunk.fiscalCycle || scope.fiscalCycles.includes(chunk.fiscalCycle));
}

export function rankTreasuryTotals(ranking, question, scope, chunks) {
  const text = question.normalize('NFKC');
  if (scope.issuers.length < 2 || (scope.periodEnds.length !== 1 && !scope.issuerPeriods) || scope.receipts.length ||
      !/자기\s*주식\s*(?:보유\s*)?(?:숫자|수량|수|주수)/u.test(text) || /최초|정정|변경|이력|전\s*후/u.test(text)) {
    return {ranking, promoted: []};
  }
  const stocks = ranking.filter(({id}) => {
    const chunk = chunks.get(id);
    return chunk.locations.some(location => location.kind === 'html-row') &&
      chunk.text.split('\n').some(line => /^\s*(?:Ⅴ|V)\.\s*자기주식수\s*\|/iu.test(line));
  });
  const promoted = scope.issuers.flatMap(issuer => {
    const candidates = stocks.filter(({id}) => chunks.get(id).company === issuer);
    candidates.sort((a, b) => chunks.get(b.id).publishedOn.localeCompare(chunks.get(a.id).publishedOn) ||
      chunks.get(b.id).receipt.localeCompare(chunks.get(a.id).receipt));
    return candidates[0] ?? [];
  });
  if (promoted.length !== scope.issuers.length) return {ranking, promoted: []};
  const selected = new Set(promoted.map(({id}) => id));
  return {ranking: [...ranking.filter(row => selected.has(row.id)), ...ranking.filter(row => !selected.has(row.id))],
    promoted: [...selected]};
}
