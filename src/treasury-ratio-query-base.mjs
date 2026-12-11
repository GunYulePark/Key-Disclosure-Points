export function asksForDeemedRatio(question) {
  return /자기\s*주식|자사주/u.test(question) && /처분\s*(?:간주|의제|한\s*것으로|으로\s*본)/u.test(question) && /비율|비중|0\s*%|주석/u.test(question);
}

export function asksForStockRatio(question) {
  return /보유\s*(?:비율|비중)|발행\s*주식\s*(?:대비|총수\s*대비)|(?:표에\s*나온|표에\s*적힌)\s*\d+(?:\.\d+)?\s*%/u.test(question);
}

export function treasuryRatioEdition(question) {
  const initial = /최초\s*(?:본|제출|공개|보고서)/u.test(question);
  const correction = /정정\s*(?:본|판본)|기재\s*정정/u.test(question);
  const latest = /(?:최종|최신|마지막)\s*정정/u.test(question);
  return {initial, correction, latest};
}
