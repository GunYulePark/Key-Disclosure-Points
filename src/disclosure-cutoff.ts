type Cutoff = {state: "none" | "invalid" | "ambiguous"; text: string}
  | {state: "dated"; text: string; date: string};

const dateSuffix = /^\s*(?:[을를]?\s*(?:(?:판단|검토|조회|검색)\s*)?기준(?:으로|일)?|당시|시점|현재|이후\s*(?:에\s*)?(?:공개|발표|게시|제출|공시|자료)|까지\s*(?:의\s*)?(?:공개|발표|게시|제출|공시|자료))/u;
const datePrefix = /(?:(?:판단|검토|조회|검색)\s*기준(?:일)?|(?:^|(?<=[.!?,;\n]))\s*기준일)\s*(?:은|는|이|을|[:=])?\s*$/u;
const dateToken = /(?<!\d)(20\d{2})(?:\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일|\s*([.\/-])\s*(\d{1,2})\s*\4\s*(\d{1,2}))(?!\d)/gu;
const dateJoin = /^\s*(?:과|와|및|또는|부터|에서|[·,~～])\s*$/u;

function calendarDate([, year, koreanMonth, koreanDay, , numericMonth, numericDay]: RegExpMatchArray) {
  const date = [year, (koreanMonth ?? numericMonth).padStart(2, "0"),
    (koreanDay ?? numericDay).padStart(2, "0")].join("-");
  const calendar = new Date(date);
  return Number.isFinite(calendar.getTime()) && calendar.toISOString().slice(0, 10) === date ? date : null;
}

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

export function disclosureCutoff(text: string): Cutoff {
  const datesInText = [...text.matchAll(dateToken)];
  const endOf = (match: RegExpMatchArray) => match.index! + match[0].length;
  const scoped = datesInText.filter(match =>
    datePrefix.test(text.slice(0, match.index)) || dateSuffix.test(text.slice(endOf(match))));
  const matches = datesInText.filter((match, index) =>
    scoped.includes(match) || ([datesInText[index - 1], datesInText[index + 1]].some(neighbor =>
      neighbor && scoped.includes(neighbor) && dateJoin.test(neighbor.index! < match.index!
        ? text.slice(endOf(neighbor), match.index) : text.slice(endOf(match), neighbor.index)))));
  if (!matches.length) {
    const explicit = /(?:판단|검토|조회|검색)\s*기준(?:일)?\s*(?:은|는|이|을|[:=]|\d|$)|(?:^|[.!?,;\n])\s*기준일\s*[:=]/u.test(text);
    return {state: explicit ? "invalid" : "none", text};
  }
  const dates = matches.map(calendarDate);
  if (dates.some(date => !date)) return {state: "invalid", text};
  if (new Set(dates).size > 1) return {state: "ambiguous", text};

  let reportText = text;
  for (const match of matches.reverse()) {
    const left = reportText.slice(0, match.index);
    const right = reportText.slice(match.index + match[0].length);
    const from = datePrefix.exec(left)?.index ?? left.length;
    const to = dateSuffix.exec(right)?.[0].length ?? 0;
    reportText = left.slice(0, from) + " " + right.slice(to);
  }
  return {state: "dated", date: dates[0]!, text: reportText};
}
