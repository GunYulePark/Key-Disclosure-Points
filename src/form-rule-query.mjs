import {calendarDate,dateToken,disclosureCutoff} from "./disclosure-cutoff-base.mjs";

const instrument = /기업\s*공시\s*서식\s*작성\s*기준|금감원\s*(?:기업\s*)?공시\s*서식/u;
const otherTask = /(?<!\d)\d{14}(?!\d)|초안|실제\s*(?:최초|첨부|거래)|별도\s*재무|연결\s*재무/u;
const articles = [
  ["2-1-3",/공모\s*가격|수요\s*조사|코너스톤/u],
  ["3-4-2",/자기\s*주식|자사주|미교환/u],
  ["7-3-6",/주주\s*총회\s*의사록|주총\s*(?:의사록|회의록)/u],
  ["9-2-1",/임원\s*보수|이사.{0,9}보수|감사.{0,9}보수/u],
  ["12-2-1",/합병|공정\s*가액|조직\s*개편/u],
];

export function formRuleQuery(question) {
  const text = question.normalize("NFKC").trim();
  if (!instrument.test(text) || otherTask.test(text)) return;
  const cutoff = disclosureCutoff(text);
  const codes = [...new Set([...cutoff.text.matchAll(/제?\s*(\d+-\d+-\d+(?:-\d+)?)\s*조(?:의(\d+))?/gu)]
    .map(([,code,addition]) => addition ? code + "의" + addition : code))];
  const topics = articles.filter(([,pattern]) => pattern.test(cutoff.text)).map(([code]) => code);
  const editions = [...new Set([...cutoff.text.matchAll(dateToken)].filter(match =>
    /^\s*시행\s*(?:본|판|기준)?/u.test(cutoff.text.slice(match.index+match[0].length))).map(calendarDate))];
  const outOfScope = codes.some(code => !articles.some(([supported]) => supported === code));
  return {cutoff,codes:codes.length ? codes : topics,editions,outOfScope,
    compare:/신\s*구|(?:개정|시행)\s*전\s*(?:과|[·/→-])?\s*후|이전\s*(?:판|판본).{0,8}비교|판본\s*비교/u.test(cutoff.text)};
}
