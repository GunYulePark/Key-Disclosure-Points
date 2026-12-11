import {calendarDate, dateToken} from "./disclosure-cutoff-base.mjs";
export {disclosureCutoff} from "./disclosure-cutoff-base.mjs";

export function mergerResolution(text: string) {
  const matches = [...text.matchAll(dateToken)].filter(match =>
    /(?:이사회\s*)?결의일\s*(?:은|는|이|[:=])?\s*$/u.test(text.slice(0, match.index))
    || /^\s*(?:에\s*)?(?:이사회\s*)?결의/u.test(text.slice(match.index! + match[0].length)));
  const dates = [...new Set(matches.map(calendarDate))];
  if (dates.length) return dates.length === 1 ? dates[0] : null;
  return /(?:이사회\s*)?결의일\s*(?:은|는|[:=])\s*\d/u.test(text) ? null : undefined;
}

export function annualApprovalDate(text: string) {
  const matches = [...text.matchAll(dateToken)].filter(match =>
    /(?:결산|재무제표)\s*승인(?:\s*정기주(?:주)?총회?)?\s*일\s*(?:은|는|이|[:=])?\s*$/u.test(text.slice(0, match.index))
    || /^\s*(?:에\s*)?(?:열리는\s*)?정기\s*주(?:주)?총(?:회)?\s*(?:에서|에)\s*(?:(?:그|해당)\s*)?(?:결산|재무제표)\s*(?:을|를)?\s*승인/u
      .test(text.slice(match.index! + match[0].length)));
  const dates = [...new Set(matches.map(calendarDate))];
  return dates.length === 1 ? dates[0] : null;
}
