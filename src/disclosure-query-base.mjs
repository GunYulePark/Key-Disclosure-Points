import {dividendFiscalGroups} from './dividend-fiscal-years.mjs';
import publicationDates from '../research/disclosure-publication-dates.json' with {type:'json'};

export const disclosureCompanyNames = Object.freeze({ckd:'종근당', hold:'종근당홀딩스', kb:'경보제약'});
export const disclosureStockCodes = Object.freeze({ckd:'185750', hold:'001630', kb:'214390'});
export function matchesReceiptPublication(authority, company, receipt, publishedOn, publishedAt) {
  const listed = publicationDates[receipt];
  return listed ? listed.authority === authority && listed.company === company && listed.publishedOn === publishedOn &&
    listed.publishedAt === publishedAt : receipt.slice(0,8) === publishedOn.replaceAll('-','');
}

export function knownPublicationDay(company, receipt) {
  const listed = publicationDates[receipt];
  return listed?.company === company ? listed.publishedOn : undefined;
}
export const asksForDividendApproval = text => /승인|가결|부결|확정|최종|주총일/u.test(text);
const issuerAliases = [
  ['hold', /종근당\s*홀딩스|\bckd[\s\-–‑]*홀딩스|\b(?:ckd[\s\-–‑]*holdings|chong\s+kun\s+dang\s+holdings)\b(?:\s+corp\.?)?|\b(?:ckdhd|001630)\b/giu],
  ['kb', /경보\s*제약|\b(?:kbp|kb\s+pharma|kyongbo\s+pharm(?:aceutical|a)?)\b(?:\s+co\.?,?\s+ltd\.?)?|\b214390\b/giu],
  ['ckd', /종근당(?!\s*(?:바이오|건강|홀딩스|산업))|\b(?:chong\s+kun\s+dang\s+pharmaceutical|ckd[\s\-–‑]+pharm(?:aceutical)?)\b(?:\s+corp\.?)?|\bckd\b(?![\s\-–‑]*(?:\d|bio\b|health(?:care)?\b|industry\b|otto\b|바이오|건강|산업))|\b185750\b/giu],
];
const excludedGroupAliases = [
  ['종근당바이오', /종근당\s*바이오|\b(?:ckd|chong\s*kun\s*dang)[\s\-–‑]*bio\b|\bckd[\s\-–‑]*바이오/iu],
  ['종근당건강', /종근당\s*건강|\b(?:ckd|chong\s*kun\s*dang)[\s\-–‑]*health(?:care)?\b|\bckd[\s\-–‑]*건강/iu],
  ['종근당산업', /종근당\s*산업|\b(?:ckd|chong\s*kun\s*dang)[\s\-–‑]*industry\b|\bckd[\s\-–‑]*산업/iu],
];
const referenceIssuer = /툴젠|\btoolgen\b|jw\s*중외(?:\s*제약)?|녹십자|한미\s*약품/iu;
export const explicitDisclosureCompany = /(?:^|[.!?\n])\s*(?:대상\s*회사|회사명)\s*[:=：]\s*["“]?(?:(?:\(주\)|주식회사)\s*)?([a-z가-힣][a-z가-힣0-9&-]{1,39}|\d{6}(?!\d))/iu;
export const meetingSubjectCompany = /^\s*(?:[.,]\s*)?(?:\(주\)\s*)?([a-z가-힣][a-z가-힣0-9&-]{1,39}?)\s*(?:의|은|는|이|가)?\s+(?=(?:(?:20\d{2}\s*년|올해|작년|내년)\s*)?(?:\d{1,2}\s*월\s*\d{1,2}\s*일\s*)?(?:결산\s*)?(?:(?:정기|임시)\s*)?(?:전자\s*)?(?:주총|주주총회))/iu;
export const genericDisclosureSubject = /^(?:올해|작년|이번|다음|당사|우리|우리회사|대상회사|상장회사|상장사|기업|유가증권|코스피|코스닥|코넥스|공시|반기|분기|연간|사업|반기보고서|분기보고서|사업보고서|자기주식|자사주|정정|최초|기존|해당|타사|다른|일반)(?:의|은|는|이|가|도)?$/u;
const reportingPeriods = {'1분기': '03-31', 반기: '06-30', 상반기: '06-30', '2분기': '06-30', '3분기': '09-30',
  사업보고서: '12-31', 연간: '12-31', '4분기': '12-31', 결산: '12-31'};
const explicitReportTitle = /(사업|반기|분기)\s*보고서\s*(?:\(\s*일반법인\s*\)\s*)?\(\s*(20\d{2})\s*[.-]\s*(\d{1,2})\s*\)/gu;
const closingCycles = /제\s*(\d{1,4}(?:(?:\s*기)?\s*(?:과|와|및|,|·|ㆍ|\/|또는)\s*(?:제\s*)?\d{1,4})*)\s*기/gu;
const adjacentAlias = /^[\s([\]),/·]*?(?:(?:종목\s*코드|회사\s*코드|코드)\s*[:=]?\s*)?$/u;
const issuerConjunction = /^[\s)\]]*(?:와|과|및|·|ㆍ|,|하고|이랑|랑)\s*$/u;

export function disclosureIssuerMentions(question) {
  const text = question.normalize('NFKC');
  const companies = [];
  const found = [];
  let remaining = text;
  for (const [company, aliases] of issuerAliases) {
    const matches = [...remaining.matchAll(aliases)];
    if (matches.length) companies.push(company);
    found.push(...matches.map(match => ({company, index:match.index, end:match.index + match[0].length})));
    remaining = remaining.replace(aliases, alias => ' '.repeat(alias.length));
  }
  const mentions = [];
  for (const match of found.sort((a,b) => a.index - b.index)) {
    const previous = mentions.at(-1);
    if (previous?.company === match.company && adjacentAlias.test(text.slice(previous.end, match.index))) {
      previous.end = match.end;
    } else {
      mentions.push(match);
    }
  }
  return {companies, mentions, remaining};
}

export function correctedDisclosureIssuerText(text) {
  if (!/(?:이|가)\s*아니라|말고/u.test(text)) return text;
  const leadingText = text.trimStart().replace(/^(?:입니다[.]\s*|[,，]\s*)/u,'');
  const first = disclosureIssuerMentions(leadingText).mentions.find(mention => mention.index === 0);
  const outside = [...excludedGroupAliases.map(([,pattern]) => pattern), referenceIssuer]
    .map(pattern => pattern.exec(leadingText)).find(match => match?.index === 0);
  const nameEnd = first?.end ?? outside?.[0].length;
  if (!nameEnd) return text;
  const replacement = /^\s*(?:(?:이|가)\s*아니라|말고)\s*[,，]?\s+/u.exec(leadingText.slice(nameEnd));
  if (!replacement) return text;
  const rest = leadingText.slice(nameEnd + replacement[0].length);
  const target = disclosureIssuerMentions(rest).mentions.find(mention => mention.index === 0);
  if (!target || target.company === first?.company || /^\s*(?:도|역시)(?=[\s,.?!]|$)/u.test(rest.slice(target.end))) return text;
  return rest;
}

export function excludedGroupIssuers(question, {atStart = false} = {}) {
  const text = question.normalize('NFKC');
  return excludedGroupAliases.flatMap(([company, pattern]) => {
    const match = pattern.exec(text);
    return match && (!atStart || match.index === 0) ? [company] : [];
  });
}

export function hasOutsideCorpusIssuer(question) {
  return excludedGroupIssuers(question).length > 0 || referenceIssuer.test(question.normalize('NFKC'));
}

export function kyongboReportingIssuer(question) {
  const text = question.normalize('NFKC');
  const {mentions} = disclosureIssuerMentions(text);
  const holdings = mentions.find(mention => mention.company === 'hold');
  const kyongbo = mentions.find(mention => mention.company === 'kb');
  if (!holdings || !kyongbo) return;
  const after = mention => text.slice(mention.end).replace(/^[\s)\]]+/u, '');
  const explicit = mention => /(?:제출회사|제출인)\s*[:=]\s*(?:\(주\)\s*)?$/u
    .test(text.slice(Math.max(0, mention.index - 32), mention.index)) ||
    /^(?:(?:이|가|에서|의)?\s*(?:직접|자체)(?:가|로|에서)?\s*(?:제출|공시)|(?:이|가|에서)\s*(?:제출|공시(?:하|했|한)))/u
      .test(after(mention));
  const reporters = new Set(mentions.filter((mention, index) => {
    if (mention.company === 'ckd' || !explicit(mention)) return false;
    const previous = mentions[index - 1];
    return !previous || previous.company === mention.company || previous.company === 'ckd' ||
      !issuerConjunction.test(text.slice(previous.end, mention.index));
  }).map(mention => mention.company));
  if (reporters.size) return reporters.size === 1 ? reporters.values().next().value : undefined;
  const between = text.slice(holdings.end, kyongbo.index);
  if (holdings.index < kyongbo.index && /^[\s)\]]*(?:가|의|에서).{0,24}(?:자회사|종속회사)/u.test(between) &&
      !/두\s*회사|각\s*회사|양사|공시를\s*각각/u.test(text)) return 'hold';
}

export function reportTitlePeriods(question) {
  return [...question.normalize('NFKC').matchAll(explicitReportTitle)].map(match => {
    const [, report, year, month] = match;
    const n = Number(month);
    const day = n >= 1 && n <= 12 ? new Date(Date.UTC(Number(year), n, 0)).getUTCDate() : null;
    const periodEnd = day === null ? null : `${year}-${month.padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    return {report, periodEnd, index: match.index};
  });
}

function pairIssuerQualifiers(mentions, groups) {
  if (!groups.length || groups[0].index < mentions[0].index) return;
  const byIssuer = new Map();
  for (const [position, {issuer, index}] of mentions.entries()) {
    const nextMention = mentions[position + 1]?.index ?? Infinity;
    const assigned = groups.filter(group => group.index > index && group.index < nextMention);
    if (!assigned.length) return;
    const values = assigned.flatMap(group => group.values);
    byIssuer.set(issuer, [...new Set([...(byIssuer.get(issuer) ?? []), ...values])]);
  }
  return Object.fromEntries(byIssuer);
}

export function disclosureQueryScope(question) {
  const text = question.normalize('NFKC');
  const {companies, mentions} = disclosureIssuerMentions(text);
  const issuers = companies.map(company => disclosureCompanyNames[company]);
  const issuerMentions = mentions.map(({company,index}) => ({issuer:disclosureCompanyNames[company], index}));
  const receipts = [...new Set(text.match(/(?<!\d)\d{14}(?!\d)/gu) ?? [])];
  const titlePeriods = reportTitlePeriods(text);
  const invalidReportTitlePeriod = titlePeriods.some(period => !period.periodEnd);
  const describedPeriods = [...text.matchAll(/(?<!\d)(20\d{2})\s*년(?:도)?\s*(?:사업\s*연도(?:의)?\s*)?(?:말\s*)?(반기|상반기|[1-4]\s*분기|사업보고서|연간|결산)/gu)]
    .map(match => ({periodEnd: match[1] + '-' + reportingPeriods[match[2].replace(/\s+/g, '')], index: match.index}));
  const periods = [...describedPeriods, ...titlePeriods.filter(period => period.periodEnd)].sort((a,b) => a.index - b.index);
  const dividend = /배당/u.test(text);
  const dividendGroups = dividend ? dividendFiscalGroups(text).map(({index, years}) =>
    ({index, values: years.map(year => year + '-12-31')})) : [];
  const dividendPeriods = dividendGroups.flatMap(group => group.values);
  const periodEnds = [...new Set([...dividendPeriods, ...periods.map(period => period.periodEnd)])];
  const cycleGroups = [...text.matchAll(dividend ? closingCycles : /제\s*(\d{1,4})\s*기/gu)]
    .map(match => ({index: match.index, values: match[1].match(/\d{1,4}/g)}));
  const fiscalCycles = [...new Set(cycleGroups.flatMap(group => group.values))];
  const issuerDividendPeriods = issuers.length > 1 && new Set(dividendPeriods).size > 1
    ? pairIssuerQualifiers(issuerMentions, dividendGroups) : undefined;
  const issuerDividendCycles = dividend && issuers.length > 1 && fiscalCycles.length > 1
    ? pairIssuerQualifiers(issuerMentions, cycleGroups) : undefined;
  const pairs = dividendGroups.every(group => group.values.length === 1) && issuerMentions.length === issuers.length &&
    issuers.length === periods.length && periodEnds.length > 1
    ? issuerMentions.flatMap(({issuer, index}, i) => {
      const period = periods[i];
      return period.index > index && period.index < (issuerMentions[i + 1]?.index ?? Infinity) ? [[issuer, period.periodEnd]] : [];
    }) : [];
  return {issuers, receipts, periodEnds, ...(fiscalCycles.length && {fiscalCycles}),
    ...(invalidReportTitlePeriod && {invalidReportTitlePeriod}),
    ...(issuerDividendPeriods && {issuerDividendPeriods}), ...(issuerDividendCycles && {issuerDividendCycles}),
    ...(pairs.length && pairs.length === issuers.length && {issuerPeriods: Object.fromEntries(pairs)})};
}

export function annualDividendTopic(text, voteOnly = false) {
  return (/배당/u.test(text) || voteOnly && /의결권(?:을)?[^.?!]{0,14}기준일/u.test(text)) &&
    !/(?:분기|중간|주식)\s*배당|기업\s*지배\s*구조|핵심지표|예측\s*가능성|6\s*주\s*전|정정|시행|요건|의무|절차|어떤.{0,6}공시|공시.{0,6}(?:해야|필요)|정관/u.test(text);
}

export function dividendNoticeIntents(text, exactNotice = false) {
  const noticeDate = /(?:안내\s*공시|사전\s*안내)(?:의)?\s*(?:결정\s*)?(?:\(\s*확인\s*\)|확인)\s*일|공시.{0,14}확인\s*일.{0,12}접수\s*일/u.test(text) ||
    exactNotice && /확인\s*일/u.test(text);
  return {
    rights: /배당.{0,16}권리|보유.{0,18}배당|주식\s*보유.{0,23}조건/u.test(text),
    noticeDate,
    noticeReceiptDate: noticeDate && /접수\s*(?:일|날짜|시점)|공개\s*(?:일|날짜|시점)/u.test(text),
    noticeDeadline: /기준일(?:을|의)?[^.?!]{0,16}(?:언제\s*공시|(?:공시|공개)\s*(?:예정|기한|시점))/u.test(text) ||
      exactNotice && /공시\s*(?:예정|시점|기한)/u.test(text),
  };
}
