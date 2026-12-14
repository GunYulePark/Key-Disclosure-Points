import registry from "./ckd-cp-filings.json" with {type:"json"};
import {disclosureIssuerMentions, explicitDisclosureCompany, genericDisclosureSubject, hasOutsideCorpusIssuer} from "./disclosure-query-base.mjs";

export const ckdCpFilings = registry.filings;
export const ckdCpCheckedThrough = registry.checkedThrough;
const filings = Object.values(ckdCpFilings);
const cpSubject = /^\s*(?:[.,]\s*)?(?:혹시\s+)?(?:\(주\)\s*)?([a-z가-힣][a-z가-힣0-9&-]{1,39}?)\s*(?:의|은|는|이|가|도)?\s+(?=(?:20\d{2}\s*년(?:도)?\s*)?(?:cp(?=$|[^\da-z])|공정거래\s*자율준수))/iu;

export function cpReviewQuestion(text) {
  return /공정거래\s*자율준수|\bcp(?=$|[^\da-z])/iu.test(text) &&
    /평가|등급|결과|유효\s*기간|우수기업|지정|포럼|안내공시/u.test(text);
}

function outsideIssuer(text) {
  if (hasOutsideCorpusIssuer(text)) return true;
  const match = explicitDisclosureCompany.exec(text) ?? cpSubject.exec(text);
  return Boolean(match && !genericDisclosureSubject.test(match[1]) &&
    !disclosureIssuerMentions(match[1]).companies.includes(registry.issuer));
}

export function cpFilingSelection(text, companies, receipts, asOf) {
  const [receipt] = receipts;
  const exact = receipt && filings.find(item => item.dart.receipt === receipt || item.kind.receipt === receipt);
  const years = [...text.matchAll(/(?<!\d)(20\d{2})\s*년(?:도)?(?!\s*\d{1,2}\s*월)/gu)];
  const evaluationYears = years.filter(match =>
    /^\s*(?:평가|등급|(?:종근당(?:의)?\s*)?(?:cp\b|공정거래))/iu.test(text.slice(match.index + match[0].length)));
  const requestedYears = [...new Set((evaluationYears.length ? evaluationYears : years).map(match => match[1]))];
  const [year = exact?.year ?? "2026"] = requestedYears;
  if (outsideIssuer(text) || companies.some(item => item !== registry.issuer) || !companies.length && !receipt) {
    return {state:"out_of_scope", year, receipt, filings:[]};
  }
  if (receipts.length > 1 || receipt && (!exact || exact.year !== year || exact.publishedOn > asOf)
      || requestedYears.length > 1 || !filings.some(item => item.year === year)) {
    return {state:"no_evidence", year, receipt, filings:[]};
  }
  return {state:"in_scope", year, receipt,
    filings:(exact ? [exact] : filings).filter(item => item.year === year && item.publishedOn <= asOf)};
}
