import {disclosureCutoff} from "./disclosure-cutoff-base.mjs";

export function krxRuleQuery(question) {
  const text = question.normalize("NFKC").trim();
  if (!/(?:유가증권\s*시장|한국\s*거래소|거래소|\bkrx\b|코스피|코스닥|코넥스)\s*(?:유가증권\s*시장\s*)?(?:공시|상장)\s*규정/iu.test(text) ||
      /상장\s*규정\s*시행\s*세칙|초안|실제\s*(?:최초|첨부|거래)|(?<!\d)\d{14}(?!\d)/u.test(text)) return;
  const cutoff = disclosureCutoff(text);
  const matches = [...cutoff.text.matchAll(/제\s*(\d+)\s*조(?:\s*의\s*(\d+))?/gu)];
  const titles = [...cutoff.text.matchAll(/(?:공시|상장)\s*규정(?:\s*시행\s*세칙)?|시행\s*세칙/gu)];
  const requested = matches.map((match,index)=>{
    const tail = cutoff.text.slice(match.index+match[0].length,matches[index+1]?.index);
    const title = titles.findLast(row=>row.index+row[0].length<=match.index) ?? titles[0];
    const edition = /상장/u.test(title?.[0] ?? "") ? "listing" : /세칙/u.test(title?.[0] ?? "") ? "bylaw" : "rule";
    const subitem = /(?:^|[\s호항])([가나다라마바사아자차카타파하])\s*목(?!적|록)/u.exec(tail)?.[1];
    return {edition,article:match[1]+(match[2]?"의"+match[2]:""), paragraph:/제\s*(\d+)\s*항/u.exec(tail)?.[1],
      item:/제\s*(\d+(?:의\d+)?)\s*호/u.exec(tail)?.[1],subitem,
      section:subitem ? /\((\d+(?:의\d+)?)\)/u.exec(tail)?.[1] : undefined};
  });
  return {cutoff,requested,otherMarket:/코스닥|코넥스/u.test(cutoff.text), compare:/신구|판본\s*비교|개정\s*전\s*후/u.test(cutoff.text)};
}
