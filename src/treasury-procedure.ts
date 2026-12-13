import registry from "./treasury-procedure-sources.json";
import type {ChatDetail,ChatSource} from "./disclosure-library";

type Procedure = keyof typeof registry.questions;
const procedures = Object.keys(registry.questions) as Procedure[];
const stock = /자기\s*주식|자사주/u;
const plan = /보유\s*[·ㆍ/]?\s*처분\s*계획/u;
const topics: Record<Procedure,(text:string)=>boolean> = {
  annualApproval:text => plan.test(text) && /매년|다음\s*해|다음\s*사업연도|내년|연간|수년|다년|변동.{0,5}없|내용이\s*같/u.test(text),
  priorDisposal:text => /시행\s*전/u.test(text) && /처분\s*결정/u.test(text) && /시행\s*후|미처분|처분\s*(?:하지|못)/u.test(text),
  directHoldingGrace:text => /시행\s*전/u.test(text) && /직접\s*취득|소집\s*공고/u.test(text) && /계속\s*보유|다음\s*주총|차기|유예/u.test(text) &&
    !/신탁|간접\s*취득|질권|교환\s*사채/u.test(text),
  boardResubmission:text => plan.test(text) && /부결|미승인|승인.{0,8}(?:못|거부)/u.test(text) && /정정|다시|재결의/u.test(text),
  boardCancellation:text => /소각\s*(?:하는|하려|할|만|계획|결의)/u.test(text) && /이사회|주주총회|주총/u.test(text),
  newExchangeBond:text => /교환\s*사채|상환\s*사채|\beb\b/iu.test(text) && /신규.{0,12}발행|발행.{0,12}(?:가능|할\s*수|금지)/u.test(text),
  trustAfterEffective:text => /신탁/u.test(text) && /시행\s*전/u.test(text) && /시행\s*후.{0,14}취득/u.test(text) && /간접\s*취득|경과\s*조치/u.test(text),
};

export function treasuryProcedureQuestion(text: string) {
  return stock.test(text) ? procedures.filter(key => topics[key](text)) : [];
}

function guidanceSource(key: Procedure): ChatSource {
  const {number,page,printedPage,quote} = registry.questions[key];
  return {label:`법무부 문답 ${number} · PDF ${page}쪽(인쇄 ${printedPage}쪽)`,url:`${registry.guide.url}#page=${page}`,
    excerpt:quote,sha256:registry.guide.sha256};
}

function statutorySource(key: Procedure): ChatSource {
  const {statute,statuteAnchor} = registry.questions[key];
  return {label:statute,url:`${registry.statuteUrl}#:~:text=${encodeURIComponent(statuteAnchor)}`};
}

export function treasuryProcedureDetails(asOf: string, requested = procedures, asksActual = false): ChatDetail[] {
  if (asOf < registry.effectiveOn) return [{label:"개정 상법 시행",text:"2026년 3월 6일 개정 상법 시행 전입니다."}];
  if (asOf < registry.announcedOn) return [{label:"법무부 길라잡이",text:"해당 날짜까지 법무부 길라잡이 게시는 미확인입니다."},
    ...requested.map(key => ({label:"시행 중인 조문",text:registry.questions[key].statute,source:statutorySource(key)}))];
  const rows = requested.map((key): ChatDetail => ({label:registry.questions[key].label,text:registry.questions[key].text,
    source:guidanceSource(key),alternative:statutorySource(key)}));
  return [{label:"기관 공지",text:`${registry.announcedOn} 법무부가 주주총회를 앞두고 자기주식 소각·보유·처분 관련 실무 문답을 게시했습니다.`,
    source:{label:"법무부 공지 원문",url:registry.announcement.url}},
    ...rows,...(asksActual ? [{label:"회사 공시 확인",text:"등록한 공개 원문에서 회사별 실제 승인 여부는 미확인입니다."}] : [])];
}

export function asksForActualTreasuryApproval(text: string) {
  return /실제.{0,36}(?:승인|가결|부결)|승인\s*여부|승인(?:됐|했|되었|받았)|가결\s*여부|부결됐/u.test(text) &&
    !/가정|경우라면|했을\s*경우/u.test(text);
}
