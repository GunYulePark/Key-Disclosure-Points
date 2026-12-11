import {dividendFiscalGroups} from './dividend-fiscal-years.mjs';

const issuerAliases = [
  ['종근당홀딩스', /종근당\s*홀딩스|\bckdhd\b|\b001630\b/giu],
  ['경보제약', /경보\s*제약|\b(?:kbp|kb\s+pharma|kyongbo\s+(?:pharma|pharmaceutical))\b|\b214390\b/giu],
  ['종근당', /종근당(?!\s*(?:바이오|건강|홀딩스))|\bckd\b(?![-\s]*\d)|\b185750\b/giu],
];
const reportingPeriods = {'1분기': '03-31', 반기: '06-30', 상반기: '06-30', '2분기': '06-30', '3분기': '09-30',
  사업보고서: '12-31', 연간: '12-31', '4분기': '12-31', 결산: '12-31'};

function pairDividendPeriods(mentions, groups) {
  if (!groups.length || groups[0].index < mentions[0].index) return;
  const periods = new Map();
  for (const [position, {issuer, index}] of mentions.entries()) {
    const nextMention = mentions[position + 1]?.index ?? Infinity;
    const assigned = groups.filter(group => group.index > index && group.index < nextMention);
    if (!assigned.length) return;
    const endings = assigned.flatMap(group => group.years.map(year => year + '-12-31'));
    periods.set(issuer, [...new Set([...(periods.get(issuer) ?? []), ...endings])]);
  }
  return Object.fromEntries(periods);
}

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
  const dividendGroups = /배당/u.test(text) ? dividendFiscalGroups(text) : [];
  const dividendPeriods = dividendGroups.flatMap(group => group.years.map(year => year + '-12-31'));
  const periodEnds = [...new Set([...dividendPeriods, ...periods.map(period => period.periodEnd)])];
  const fiscalCycles = [...new Set([...text.matchAll(/제\s*(\d{1,4})\s*기/gu)].map(match => match[1]))];
  issuerMentions.sort((a, b) => a.index - b.index);
  const issuerDividendPeriods = issuers.length > 1 && new Set(dividendPeriods).size > 1
    ? pairDividendPeriods(issuerMentions, dividendGroups) : undefined;
  const pairs = dividendGroups.every(group => group.years.length === 1) && issuerMentions.length === issuers.length &&
    issuers.length === periods.length && periodEnds.length > 1
    ? issuerMentions.flatMap(({issuer, index}, i) => {
      const period = periods[i];
      return period.index > index && period.index < (issuerMentions[i + 1]?.index ?? Infinity) ? [[issuer, period.periodEnd]] : [];
    }) : [];
  return {issuers, receipts, periodEnds, ...(fiscalCycles.length && {fiscalCycles}),
    ...(issuerDividendPeriods && {issuerDividendPeriods}),
    ...(pairs.length && pairs.length === issuers.length && {issuerPeriods: Object.fromEntries(pairs)})};
}
