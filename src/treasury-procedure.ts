import registry from "./treasury-procedure-sources.json";
import type {ChatDetail,ChatSource} from "./disclosure-library";

type Procedure = keyof typeof registry.questions;
const procedures = Object.keys(registry.questions) as Procedure[];
export {treasuryProcedureQuestion} from "./treasury-procedure-query.mjs";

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
