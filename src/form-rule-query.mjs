import {calendarDate,dateToken,disclosureCutoff} from "./disclosure-cutoff-base.mjs";

const instrument = /기업\s*공시\s*서식\s*작성\s*기준|금감원\s*(?:기업\s*)?공시\s*서식/u;
const otherTask = /(?<!\d)\d{14}(?!\d)|초안|실제\s*(?:최초|첨부|거래)|별도\s*재무|연결\s*재무/u;
const articles = [
  ["1-1-6",/정정\s*(?:신고서|사유|대비표|전후)|자진\s*정정/u],
  ["2-1-3",/공모\s*가격|수요\s*조사|코너스톤/u],
  ["3-4-2",/자기\s*주식|자사주|미교환/u],
  ["4-2-10",/주요\s*계약|기술\s*(?:이전|도입)|비경상.{0,8}계약/u],
  ["4-2-11",/연구\s*개발|신약\s*개발/u],
  ["7-1-1",/이사회\s*구성|(?:독립|사외)\s*이사.{0,10}(?:변동|퇴임|해임)/u],
  ["7-1-2",/이사회.{0,12}(?:의결|찬반)|이사.{0,6}자기\s*거래/u],
  ["7-1-3",/이사회\s*내\s*위원회|위원회(?:별|의)?\s*(?:활동|소속\s*이사|설치\s*목적)/u],
  ["7-2-1",/감사\s*위원회|감사\s*위원.{0,12}(?:전문가|지원\s*조직|교육|독립성)/u],
  ["7-3-6",/주주\s*총회\s*의사록|주총\s*(?:의사록|회의록)/u],
  ["8-1-1",/최대\s*주주.{0,16}(?:특수\s*관계인|주식\s*소유)|주주\s*간\s*계약/u],
  ["8-1-2",/최대\s*주주.{0,12}(?:변동|변경)|인수\s*자금\s*조달/u],
  ["8-1-3",/주식(?:의)?\s*분포|5\s*(?:%|퍼센트)\s*이상\s*주주|소액\s*주주|우리\s*사주\s*조합/u],
  ["8-1-5",/주가.{0,12}(?:거래\s*실적|거래량)|주식\s*거래\s*실적|월별\s*(?:최고|최저|평균)\s*주가/u],
  ["9-2-1",/임원\s*보수|이사.{0,9}보수|감사.{0,9}보수/u],
  ["10-1-1",/(?:대\s*주주|특수\s*관계인).{0,18}(?:신용\s*공여|담보\s*제공|대여|보증)/u],
  ["12-2-1",/합병|공정\s*가액|조직\s*개편/u],
  ["12-2-3",/주당\s*순자산\s*가치|합병\s*자산\s*가치/u],
  ["12-2-4",/현금흐름\s*할인\s*모형|배당\s*할인\s*모형|합병\s*수익\s*가치/u],
  ["12-2-5",/기타\s*평가\s*가치/u],
  ["12-2-6",/합병.{0,16}외부\s*평가|외부\s*평가.{0,16}합병/u],
  ["12-6-2",/주식\s*매수\s*청구(?:권|가격)?.{0,16}외부\s*평가/u],
  ["12-10-1",/이사회\s*의견서/u],
  ["12-11-1",/특수\s*관계인.{0,7}이해\s*관계/u],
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

const bioTopics = [
  ["clinical-results", /임상(?:시험)?\s*(?:3상\s*)?(?:종료|결과)|\bcsr\b|top\s*line/iu],
  ["clinical-scope", /임상(?:시험)?\s*(?:계획|범위|[1-3]상)|바이오\s*시밀러|\bind\b/iu],
  ["approval", /품목\s*허가|보완\s*요구|\b(?:nda|bla)\b/iu],
  ["license-change", /개발\s*중단|계약.{0,10}(?:변경|해지|해제)/u],
  ["milestone-format", /누적|잔액|잔여|로열티|위약금/u],
  ["milestone", /마일\s*스톤|단계.{0,12}최종\s*(?:수령|지급)/u],
  ["partner", /상대방|비밀\s*유지|비공개/u],
  ["trial-note", /통계|유의성|평가\s*지표|p\s*값|\bp-value\b/iu],
  ["links", /관련\s*공시|직전\s*(?:·\s*)?최초|작성\s*(?:위치|례|예시)|정기\s*보고서|서식/u],
];

export function bioRuleQuery(question) {
  const text = question.normalize("NFKC").trim();
  if (!/제약(?:\s*[·ㆍ/]\s*)?\s*바이오/u.test(text) || !/포괄\s*공시/u.test(text) || otherTask.test(text)) return;
  const cutoff = disclosureCutoff(text);
  const mentionsPlan = /계획|범위|바이오\s*시밀러|\bind\b/iu.test(cutoff.text);
  const clinicalResult = bioTopics[0][1].test(cutoff.text);
  const codes = bioTopics.filter(([code,pattern]) => pattern.test(cutoff.text) &&
    (code !== "clinical-scope" || !clinicalResult || mentionsPlan)).map(([code])=>code);
  if (/기술\s*이전|기술\s*도입|라이선스(?:인|아웃)?|license/iu.test(cutoff.text) &&
      !codes.includes("milestone") && !codes.includes("license-change") && !codes.includes("partner")) codes.push("license");
  return {cutoff,codes,otherMarket:/코스닥|코넥스/u.test(cutoff.text)};
}

const governanceTopics = [
  ["period",/대상\s*기간|제출\s*(?:기한|시한|언제)|5\s*월\s*31\s*일|임시\s*저장|시행\s*일/u],
  ["1-1",/소집\s*공고|사업보고서.{0,10}(?:제출|공시)|[24]\s*주\s*전/u],
  ["1-2",/전자\s*(?:주총|주주총회|투표)|의결권\s*행사|안건별\s*찬반/u],
  ["1-4",/배당\s*(?:기준일|예측|확정|결정)|6\s*주|주주\s*환원\s*정책/u],
  ["1-5",/자기\s*주식|자사주/u],
  ["2-3",/합병|분할|자본\s*조달|유상\s*증자|영업\s*양수도/u],
  ["4-3",/집중\s*투표|이사.{0,4}(?:임기|인원)/u],
  ["7-1",/이해\s*상충/u],
  ["7-2",/이사회.{0,9}의사록|녹취록/u],
  ["9-1",/감사\s*위원|분리\s*선출|내부\s*감사\s*기구/u],
];

export function governanceRuleQuery(question) {
  const text = question.normalize("NFKC").trim();
  if (!/기업\s*지배\s*구조\s*보고서/u.test(text) || !/가이드라인|작성\s*(?:기준|방법|요건)|세부\s*원칙/u.test(text) ||
      otherTask.test(text)) return;
  const cutoff = disclosureCutoff(text);
  const requested = Array.from(cutoff.text.matchAll(/세부\s*원칙\s*(\d+)\s*[-–]\s*(\d+)/gu),([,part,item])=>`${part}-${item}`);
  const inferred = governanceTopics.filter(([,pattern])=>pattern.test(cutoff.text)).map(([code])=>code);
  if (!inferred.length && /가이드라인\s*(?:원문|판본)?\s*[?!.]*$/u.test(cutoff.text)) inferred.push("period");
  return {cutoff,codes:[...new Set(requested.length ? requested : inferred)],otherMarket:/코스닥|코넥스/u.test(cutoff.text)};
}

const bestPracticeTopics = [
  ["use",/참고\s*(?:용|자료)|의무|조정|(?:작성|기재)\s*범위|시행\s*일/u],
  ["license",/기술\s*이전|라이[선센]스\s*아웃|조건부|투자\s*유의/u],
  ["refund",/반환\s*의무|수취\s*금액/u],
  ["history",/이력\s*관리|총괄\s*표|3\s*(?:개\s*사업\s*연도|년)/u],
  ["identity",/파이프라인\s*(?:ID|식별)|적응증\s*확장|(?:삭제|변경|재사용)\s*(?:가능|금지)/iu],
  ["delay",/지연|기존\s*계획\s*대비/u],
  ["market",/목표\s*시장|전체\s*시장|시장\s*규모|경쟁\s*제품/u],
  ["expense",/연구\s*개발비|정부\s*보조금|비용.{0,10}단위/u],
];

export function fssBioBestPracticeQuery(question) {
  const text = question.normalize("NFKC").trim();
  if (!/제약(?:\s*[·ㆍ/]\s*)?\s*바이오/u.test(text) || !/모범\s*사례/u.test(text) ||
      /포괄\s*공시|초안|실제\s*거래|(?<!\d)\d{14}(?!\d)/u.test(text)) return;
  const cutoff = disclosureCutoff(text);
  const codes = bestPracticeTopics.filter(([,pattern])=>pattern.test(cutoff.text)).map(([code])=>code);
  if (!codes.length && /모범\s*사례\s*(?:원문|판본)?\s*[?!.]*$/u.test(cutoff.text)) codes.push("use");
  return {cutoff,codes};
}
