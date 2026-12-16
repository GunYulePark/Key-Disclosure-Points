import {correctedDisclosureIssuerText} from './disclosure-query-base.mjs';

const dateSuffix = /^\s*(?:[을를]?\s*(?:(?:판단|검토|조회|검색)\s*)?기준(?:으로|일)?|당시|시점|현재|이후\s*(?:에\s*)?(?:공개|발표|게시|제출|공시|자료)|까지\s*(?:의\s*)?(?:공개|발표|게시|제출|공시|자료))/u;
const incompleteDateSuffix = /^\s*(?:[을를]?\s*(?:(?:판단|검토|조회|검색)\s*)?기준(?:으로|일)?|당시|시점|현재)/u;
const datePrefix = /(?:(?:판단|검토|조회|검색)\s*기준(?:일)?|(?:^|(?<=[.!?,;\n]))\s*기준일)\s*(?:은|는|이|을|[:=])?\s*$/u;
export const dateToken = /(?<!\d)(20\d{2})(?:\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일|\s*([.\/-])\s*(\d{1,2})\s*\4\s*(\d{1,2}))(?!\d)/gu;
const incompleteDateToken = /(?<![\d./-])(?:(?:20\d{2}\s*년\s*)?\d{1,2}\s*월(?:\s*(?:\d{1,2}\s*일|초|중순|말))?|(?:(?:20\d{2}|\d{2})\s*[./-]\s*)?\d{1,2}\s*[./-]\s*\d{1,2}|20\d{2}\s*[./-]\s*\d{1,2})(?![\d./-])/gu;
const dateJoin = /^\s*(?:과|와|및|또는|부터|에서|[·,~～])\s*$/u;
const timeAfterDate = /^(?:[Tt]\s*|\s*,?\s*)(?:(?:오전|오후)\s*)?(?:\d{1,2}\s*:\s*\d{2}(?:\s*:\s*\d{2}(?:\.\d+)?)?|\d{1,2}\s*시(?:\s*(?:\d{1,2}\s*분|반))?)(?!\d)(?:\s*(?:\([^\r\n()]{1,24}\)|Z|KST|UTC|[+-]\d{2}:?\d{2}))?/iu;
const timeCutoffSuffix = /^\s*(?:까지|이전|이후|보다\s*전)/u;
const timeCutoffPrefix = /(?:판단|검토|조회|검색)\s*기준\s*(?:시각|시간)\s*(?:은|는|이|을|[:=])?\s*$/u;
const minuteAfterDate = /^(?:T\s*|\s+)(?:(오전|오후)\s*)?([01]?\d|2[0-3])\s*(?::\s*([0-5]\d)|시\s*([0-5]?\d)\s*분)(?:\s*(?:\(\s*(?:한국\s*(?:표준시|시간)|KST)\s*\)|KST|\+09:?00))?/iu;
const unsupportedMinuteSuffix = /^\s*(?:[+\-:.]\s*\d|\d|\(|(?:UTC|GMT|JST|Z)\b)/iu;
const directionalMinuteSuffix = /^\s*(?:이전|이후|보다\s*전)/u;

export function calendarDate([, year, koreanMonth, koreanDay, , numericMonth, numericDay]) {
  const date = [year, (koreanMonth ?? numericMonth).padStart(2, "0"),
    (koreanDay ?? numericDay).padStart(2, "0")].join("-");
  const calendar = new Date(date);
  return Number.isFinite(calendar.getTime()) && calendar.toISOString().slice(0, 10) === date ? date : null;
}

export function disclosureCutoff(text) {
  const datesInText = [...text.matchAll(dateToken)];
  const endOf = (match) => match.index + match[0].length;
  const incomplete = new Set([...text.matchAll(incompleteDateToken)].filter(match =>
    !/제\s*$/u.test(text.slice(0, match.index)) &&
    !datesInText.some(full => full.index < endOf(match) && match.index < endOf(full))));
  const tokens = [...datesInText, ...incomplete].sort((left, right) => left.index - right.index);
  for (const match of tokens) {
    const left = text.slice(0, match.index);
    const right = text.slice(endOf(match));
    const time = timeAfterDate.exec(right);
    if (!time) continue;
    const afterTime = right.slice(time[0].length);
    if (datePrefix.test(left) || timeCutoffPrefix.test(left) || dateSuffix.test(afterTime) || timeCutoffSuffix.test(afterTime)) {
      return {state: "invalid", reason: "intraday", text};
    }
  }
  const scoped = tokens.filter(match => datePrefix.test(text.slice(0, match.index)) ||
    (incomplete.has(match) ? incompleteDateSuffix : dateSuffix).test(text.slice(endOf(match))));
  const matches = tokens.filter((match, index) =>
    scoped.includes(match) || ([tokens[index - 1], tokens[index + 1]].some(neighbor =>
      neighbor && scoped.includes(neighbor) && dateJoin.test(neighbor.index < match.index
        ? text.slice(endOf(neighbor), match.index) : text.slice(endOf(match), neighbor.index)))));
  if (!matches.length) {
    const explicit = /(?:판단|검토|조회|검색)\s*기준(?:일)?\s*(?:은|는|이|을|[:=]|\d|$)|(?:^|[.!?,;\n])\s*기준일\s*[:=]/u.test(text);
    return explicit ? {state:"invalid",text} : {state:"none",text:correctedDisclosureIssuerText(text)};
  }
  if (matches.some(match => incomplete.has(match))) {
    return {state: matches.length === 1 ? "invalid" : "ambiguous", text};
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
  return {state:"dated",date:dates[0],text:correctedDisclosureIssuerText(reportText)};
}

export function minuteDisclosureCutoff(text) {
  const candidates = [...text.matchAll(dateToken)].flatMap(match => {
    const position = match.index + match[0].length;
    const time = minuteAfterDate.exec(text.slice(position));
    if (!time) return [];
    const tail = text.slice(position + time[0].length);
    if (unsupportedMinuteSuffix.test(tail) || directionalMinuteSuffix.test(tail)) return [];
    const [, meridiem, hourText, colonMinutes, koreanMinutes] = time;
    const hour = Number(hourText);
    if (meridiem && (hour < 1 || hour > 12)) return [];
    const clockHour = meridiem ? hour % 12 + (meridiem === '오후' ? 12 : 0) : hour;
    const minute = `${String(clockHour).padStart(2,'0')}:${(colonMinutes ?? koreanMinutes).padStart(2,'0')}`;
    return [{day:calendarDate(match),remaining:text.slice(0,position) + tail,minute}];
  });
  if (candidates.length !== 1) return;
  const {day,remaining,minute} = candidates[0];
  const cutoff = disclosureCutoff(remaining);
  if (cutoff.state === 'dated' && cutoff.date === day) return {cutoff,minute};
}
