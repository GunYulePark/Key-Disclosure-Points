import type {ChatCompany,ChatDetail} from "./disclosure-library";
import {groupAssetCompanies} from "./group-assets";
import {englishAgmScope} from "./kind-english-agm.mjs";

export function englishAgmReview(text:string,companies:ChatCompany[],receipts:string[],asOf:string): ChatDetail[] {
  const {state,selections,missing,unsupportedAgenda} = englishAgmScope(text,companies,receipts,asOf);
  if (state !== "scoped") return [{label:"영문 공시 조회 범위",text:state === "period"
    ? "지정 결산기·주총일의 영문 정기주총결과 원문은 미확인입니다."
    : state === "receipt"
    ? "지정 회사·접수의 영문 정기주총결과 원문은 미확인입니다."
    : "종근당·종근당홀딩스·경보제약의 지정된 회사 범위에서 영문 정기주총결과를 확인합니다. 요청한 제출회사는 미확인입니다."}];
  const details: ChatDetail[] = [];
  for (const {edition,english,korean,showVote} of selections) {
    const company = groupAssetCompanies[edition.company];
    const [issued,yes,other] = edition.votes;
    if (korean) details.push({label:`${company} 국문 제1호 안건`,
      text:`${edition.meetingOn} ${edition.koreanAt} 공개 · KIND ${edition.koreanReceipt}. 재무제표 승인. 발행 의결권 기준 찬성 ${issued}%, 행사 의결권 기준 찬성 ${yes}%·반대·기권 등 ${other}%.`,
      source:edition.koreanAgenda});
    if (!english) {
      details.push({label:`${company} 영문 주총결과`,text:"조회일까지 영문 정기주총결과 원문은 미확인입니다."});
      continue;
    }
    details.push({label:`${company} 영문 주총결과의 공개`,text:`${edition.publishedOn} ${edition.publishedAt} · KIND ${edition.englishReceipt}. 원문에 적힌 주총일은 ${edition.meetingOn}입니다.`,
      source:edition.meetingSource});
    if (showVote) details.push({label:`${company} 영문 제1호 안건`,
      text:`재무제표 승인. 발행 의결권 기준 찬성 ${issued}%, 행사 의결권 기준 찬성 ${yes}%·반대·기권 등 ${other}%.${korean ? " 해당 수치는 두 원문에 동일하게 기재됐습니다." : ""}`,
      source:edition.agendaSource});
  }
  if (unsupportedAgenda) details.push({label:"지정한 안건의 표결",text:"지정한 안건의 검증된 표결 수치는 미확인입니다."});
  for (const company of missing) details.push({label:`${company} 영문 주총결과`,text:"등록된 영문 정기주총결과 원문은 미확인입니다."});
  return details;
}
