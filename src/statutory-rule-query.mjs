import {disclosureCutoff} from "./disclosure-cutoff-base.mjs";

const families = [
  ["fsc-insider",/단기매매차익\s*반환\s*및\s*불공정거래\s*조사\s*[·ㆍ]\s*신고|단차\s*규정|금융위(?:원회)?\s*고시\s*제?\s*2026\s*[-–]\s*44\s*호/u],
  ["ftc-cp",/공정거래\s*자율준수(?:제도|프로그램).{0,20}(?:고시|운영\s*[·ㆍ]?\s*평가)|\bCP\b.{0,18}(?:고시|조문)|공정거래위원회\s*고시\s*제?\s*(?:2025\s*[-–]\s*3|2024\s*[-–]\s*(?:9|25))\s*호/iu],
  ["fsc-notice",/증권의\s*발행\s*및\s*공시\s*등에\s*관한\s*규정|증발공\s*규정|금융위(?:원회)?\s*고시\s*제?\s*2026\s*[-–]\s*(?:48|50)\s*호/u],
  ["capital-decree",/(?:자본시장법|자본시장과\s*금융투자업에\s*관한\s*법률)\s*시행령/u],
  ["capital-act",/(?:자본시장법|자본시장과\s*금융투자업에\s*관한\s*법률)(?!\s*시행령)/u],
  ["commercial-decree",/상법\s*시행령/u],
  ["commercial-act",/상법(?!\s*시행령)/u],
];
const article = /제\s*(\d+(?:[-–]\d+)*)\s*조(?:\s*의\s*(\d+))?/gu;
const explicitNotice = /제?\s*(2026)\s*[-–]\s*(48|50)\s*호/u;
const amendmentNumber = /제\s*(\d{5})\s*호/u;
const subjectArticles = {
  "fsc-insider":[
    [/거래\s*계획.{0,10}(?:예외|면제)/u,"9의3"],
    [/거래\s*계획.{0,12}(?:기재|항목|서식)/u,"9의4"],
    [/거래\s*규모|총\s*수량|합산|분모/u,"9의5"],
  ],
  "ftc-cp":[
    [/평가\s*(?:기준|대상\s*기간)|직전\s*년도/u,"12"],
    [/결과.{0,8}통지/u,"16"],
    [/유효\s*기간/u,"17"],
    [/평가증|평가\s*증서/u,"22"],
    [/경과\s*조치|A\s*등급.{0,12}혜택/iu,"부칙2"],
  ],
  "fsc-notice":[
    [/(?:대량\s*보유|5\s*%).{0,15}(?:기재\s*사항|보고서\s*항목)/u,"3-10"],
    [/연명\s*보고|공동\s*보고\s*방법/u,"3-11"],
    [/(?:대량\s*보유|5\s*%).{0,15}첨부\s*서류/u,"3-12"],
  ],
  "capital-act":[
    [/이사회.{0,10}(?:성별|성\s*구성)|단일\s*성별/u,"165의20"],
    [/사업\s*보고서.{0,12}정정\s*명령/u,"164",2],
    [/대량\s*보유.{0,12}보고|5\s*%\s*보고/u,"147"],
    [/(?:임원|주요\s*주주).{0,22}(?:특정\s*증권.{0,9}소유|소유\s*상황\s*보고)/u,"173"],
    [/거래\s*계획\s*보고|내부자.{0,14}사전\s*공시/u,"173의3"],
  ],
  "capital-decree":[
    [/특별\s*관계자|공동\s*보유자/u,"141"],
    [/소유에\s*준하는\s*보유|인도\s*청구권/u,"142"],
    [/(?:대량\s*보유|5\s*%).{0,16}(?:보고\s*(?:항목|기한)|차입처|취득\s*자금|처분\s*가격)|대량\s*보유.{0,8}보고\s*사항/u,"153"],
    [/단순\s*투자\s*목적|일반\s*투자\s*목적|대량\s*보유.{0,14}보고.{0,6}특례/u,"154"],
    [/보유\s*목적\s*변경|중요한\s*사항의\s*변경\s*보고/u,"155"],
    [/(?:임원|주요\s*주주).{0,22}(?:특정\s*증권.{0,9}소유|소유\s*상황\s*보고)/u,"200"],
    [/거래\s*계획\s*보고|내부자.{0,14}사전\s*공시/u,"200의3"],
  ],
  "commercial-decree":[
    [/독립\s*이사.{0,16}(?:자산|2\s*조|대규모)|2\s*조.{0,16}독립\s*이사/u,"34",2],
    [/(?:주요\s*주주|이해\s*관계자).{0,12}거래/u,"35"],
    [/상근\s*감사/u,"36",1],
    [/감사\s*위원회.{0,16}(?:자산|2\s*조|설치)|2\s*조.{0,16}감사\s*위원회/u,"37",1],
    [/전자\s*(?:주총|주주총회).{0,14}(?:2\s*조|개최\s*의무)/u,"42의2"],
    [/전자\s*(?:주총|주주총회).{0,14}(?:개최\s*요건|위탁\s*요건)/u,"42의3"],
    [/전자\s*(?:주총|주주총회).{0,14}(?:소집\s*통지|소집\s*공고)/u,"42의5"],
    [/전자\s*(?:주총|주주총회).{0,14}관리\s*기관/u,"42의6"],
    [/전자\s*(?:주총|주주총회).{0,14}(?:사전\s*신청|질의|발언|의사록)/u,"42의7"],
    [/전자\s*(?:주총|주주총회).{0,14}(?:본인\s*확인|인증\s*방법)/u,"42의8"],
    [/전자\s*(?:주총|주주총회).{0,14}(?:기록|서류).{0,6}보존/u,"42의9"],
  ],
  "commercial-act":[
    [/이사.{0,4}자기\s*거래|이사\s*등과\s*회사\s*간의\s*거래/u,"398"],
    [/(?:주요\s*주주|이해\s*관계자).{0,12}거래/u,"542의9"],
  ],
};

export function statutoryRuleQuery(question) {
  const text = question.normalize("NFKC").trim();
  if (/초안|실제\s*(?:거래|최초|첨부)|(?<!\d)\d{14}(?!\d)/u.test(text)) return;
  const mentioned = families.filter(([,pattern]) => pattern.test(text));
  const instrument = mentioned[0]?.[0];
  const family = instrument === "commercial-act" && /부칙/u.test(text) ? "commercial-addendum" : instrument;
  if (!family) return;
  const cutoff = disclosureCutoff(text);
  const matches = [...cutoff.text.matchAll(article)];
  const requested = matches.map((match,index) => {
    const lead = cutoff.text.slice(0,match.index);
    const tail = cutoff.text.slice(match.index + match[0].length,matches[index+1]?.index);
    const paragraph = /제\s*(\d+)\s*항/u.exec(tail)?.[1];
    const item = /제\s*(\d+(?:의\d+)?)\s*호/u.exec(tail)?.[1];
    const subitem = /(?:^|[\s호항])([가나다라마바사아자차카타파하])\s*목(?!적|록)/u.exec(tail)?.[1];
    const prefix = family === "ftc-cp" && /부칙\s*$/u.test(lead) ? "부칙" : "";
    return {article:prefix + match[1].replaceAll("–","-") + (match[2] ? "의"+match[2] : ""),
      paragraph:paragraph ? Number(paragraph) : undefined,item,subitem};
  });
  if (!requested.length && !/\d{4}\s*년\s*\d{1,2}\s*월.{0,10}(?:예정|매도|매수)|실제\s*(?:준수|이행|적용)\s*여부/u.test(cutoff.text)) {
    for (const [pattern,article,paragraph] of subjectArticles[family] ?? []) {
      if (pattern.test(cutoff.text)) requested.push({article,paragraph,item:undefined,subitem:undefined});
    }
  }
  const number = family === "ftc-cp" ? /제?\s*(2024|2025)\s*[-–]\s*(3|9|25)\s*호/u.exec(cutoff.text)?.slice(1).join("-") :
    family === "fsc-insider" && /제?\s*2026\s*[-–]\s*44\s*호/u.test(cutoff.text) ? "2026-44" :
      family === "fsc-notice" ? explicitNotice.exec(cutoff.text)?.slice(1).join("-") :
    family === "commercial-addendum" ? amendmentNumber.exec(cutoff.text)?.[1] : undefined;
  return {family,cutoff,requested,number,multipleFamilies:mentioned.length > 1,
    upcoming:/시행\s*예정|예정\s*조문|전자\s*주주\s*총회/u.test(cutoff.text),
    compare:/신\s*구|개정\s*전\s*(?:과|[·/→-])?\s*후|판본\s*비교/u.test(cutoff.text)};
}
