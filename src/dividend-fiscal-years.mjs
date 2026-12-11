const closingYears = /(?<!\d)(20\d{2}(?:(?:\s*년(?:도)?)?\s*(?:과|와|및|,|·|ㆍ|\/|또는)\s*20\d{2})*)\s*년(?:도)?\s*(?:사업\s*연도(?:의)?\s*)?(?:말\s*)?결산/gu;

export function dividendFiscalYears(question) {
  const years = new Set();
  for (const [, group] of question.normalize('NFKC').matchAll(closingYears)) {
    for (const year of group.match(/20\d{2}/g)) years.add(year);
  }
  return [...years];
}
