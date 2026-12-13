import treasuryGuide from './treasury-procedure-sources.json' with {type:'json'};

const stock = /자기\s*주식|자사주/u;
const plan = /보유\s*[·ㆍ/]?\s*처분\s*계획/u;
const guideTitle = /(?:개정\s*상법\s*길라잡이|법무부.{0,48}(?:길라잡이|실무\s*문답))/u;
const numberedQuestion = /문답\s*(\d{1,2})(?:\s*번)?(?!\d)/gu;
const topics = {
  annualApproval:text => plan.test(text) && /매년|다음\s*해|다음\s*사업연도|내년|연간|수년|다년|변동.{0,5}없|내용이\s*같/u.test(text),
  priorDisposal:text => /시행\s*전/u.test(text) && /처분\s*결정/u.test(text) && /시행\s*후|미처분|처분\s*(?:하지|못)/u.test(text),
  directHoldingGrace:text => /시행\s*전/u.test(text) && /직접\s*취득|소집\s*공고/u.test(text) && /계속\s*보유|다음\s*주총|차기|유예/u.test(text) &&
    !/신탁|간접\s*취득|질권|교환\s*사채/u.test(text),
  boardResubmission:text => plan.test(text) && /부결|미승인|승인.{0,8}(?:못|거부)/u.test(text) && /정정|다시|재결의/u.test(text),
  boardCancellation:text => /소각\s*(?:하는|하려|할|만|계획|결의)/u.test(text) && /이사회|주주총회|주총/u.test(text),
  newExchangeBond:text => /교환\s*사채|상환\s*사채|\beb\b/iu.test(text) && /신규.{0,12}발행|발행.{0,12}(?:가능|할\s*수|금지)/u.test(text),
  trustAfterEffective:text => /신탁/u.test(text) && /시행\s*전/u.test(text) && /시행\s*후.{0,14}취득/u.test(text) && /간접\s*취득|경과\s*조치/u.test(text),
};

export function treasuryProcedureQuestion(text) {
  if (guideTitle.test(text)) {
    const numbers = [...text.matchAll(numberedQuestion)].map(([,number]) => Number(number));
    if (numbers.length) return Object.entries(treasuryGuide.questions)
      .filter(([,entry]) => numbers.includes(entry.number)).map(([key]) => key);
  }
  return stock.test(text) ? Object.entries(topics).filter(([,match]) => match(text)).map(([key]) => key) : [];
}

export function asksForActualTreasuryApproval(text) {
  return /실제.{0,36}(?:승인|가결|부결)|승인\s*여부|승인(?:됐|했|되었|받았)|가결\s*여부|부결됐/u.test(text) &&
    !/가정|경우라면|했을\s*경우/u.test(text);
}
