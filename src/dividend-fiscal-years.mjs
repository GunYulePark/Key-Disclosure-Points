const closingYears = /(?<!\d)(20\d{2}(?:(?:\s*년(?:도)?)?\s*(?:과|와|및|,|·|ㆍ|\/|또는)\s*20\d{2})*)\s*년(?:도)?\s*(?:사업\s*연도(?:의)?\s*)?(?:말\s*)?결산/gu;

export function dividendFiscalGroups(question) {
  return [...question.normalize('NFKC').matchAll(closingYears)].map(match =>
    ({index: match.index, years: match[1].match(/20\d{2}/g)}));
}

export function dividendFiscalYears(question) {
  return [...new Set(dividendFiscalGroups(question).flatMap(group => group.years))];
}
