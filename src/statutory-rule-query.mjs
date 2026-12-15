import {disclosureCutoff} from "./disclosure-cutoff-base.mjs";

const families = [
  ["fsc-notice",/증권의\s*발행\s*및\s*공시\s*등에\s*관한\s*규정|증발공\s*규정|금융위(?:원회)?\s*고시\s*제?\s*2026\s*[-–]\s*(?:48|50)\s*호/u],
  ["capital-decree",/(?:자본시장법|자본시장과\s*금융투자업에\s*관한\s*법률)\s*시행령/u],
  ["capital-act",/(?:자본시장법|자본시장과\s*금융투자업에\s*관한\s*법률)(?!\s*시행령)/u],
  ["commercial-decree",/상법\s*시행령/u],
];
const article = /제\s*(\d+(?:[-–]\d+)*)\s*조(?:\s*의\s*(\d+))?/gu;
const explicitNotice = /제?\s*(2026)\s*[-–]\s*(48|50)\s*호/u;

export function statutoryRuleQuery(question) {
  const text = question.normalize("NFKC").trim();
  if (/초안|실제\s*(?:거래|최초|첨부)|(?<!\d)\d{14}(?!\d)/u.test(text)) return;
  const mentioned = families.filter(([,pattern]) => pattern.test(text));
  const family = mentioned[0]?.[0];
  if (!family) return;
  const cutoff = disclosureCutoff(text);
  const matches = [...cutoff.text.matchAll(article)];
  const requested = matches.map((match,index) => {
    const tail = cutoff.text.slice(match.index + match[0].length,matches[index+1]?.index);
    const paragraph = /제\s*(\d+)\s*항/u.exec(tail)?.[1];
    const item = /제\s*(\d+)\s*호/u.exec(tail)?.[1];
    return {article:match[1].replaceAll("–","-") + (match[2] ? "의"+match[2] : ""),
      paragraph:paragraph ? Number(paragraph) : undefined,item:item ? Number(item) : undefined};
  });
  const number = family === "fsc-notice" ? explicitNotice.exec(cutoff.text)?.slice(1).join("-") : undefined;
  return {family,cutoff,requested,number,multipleFamilies:mentioned.length > 1,
    compare:/신\s*구|개정\s*전\s*(?:과|[·/→-])?\s*후|판본\s*비교/u.test(cutoff.text)};
}
