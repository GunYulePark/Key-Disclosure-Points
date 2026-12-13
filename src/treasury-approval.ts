import meetings from "./treasury-approval-meetings.json";
import {disclosureCompanyNames} from "./disclosure-query-base.mjs";
import {treasuryApprovalScope} from "./treasury-approval-query.mjs";
import type {ChatCompany,ChatDetail,ChatSource} from "./disclosure-library";

type Authority = "DART" | "KIND";
type Meeting = typeof meetings.companies[ChatCompany];
type Edition = Meeting[Authority];
type Field = "agenda" | "charter";

function original(authority: Authority, edition: Edition, field: Field): ChatSource {
  return {...edition[field],label:`${authority} ${field === "agenda" ? "전체 안건 표" : "정관 변경 가결 행"} · ${edition.receipt}`};
}

export function treasuryApprovalDetails(text: string, companies: ChatCompany[], asOf: string, receipts: string[]): ChatDetail[] {
  const pending: ChatDetail = {label:"실제 승인 여부",text:"등록한 공개 원문에서 회사별 실제 승인 여부는 미확인입니다."};
  if (!companies.length) return [{label:"대상 회사",text:"회사명 또는 주총 결과의 접수번호를 지정해 주세요."},pending];
  const holders = treasuryApprovalScope(text,companies,asOf,receipts).flatMap(({company,authority,edition,record,visible}): ChatDetail[] => {
    const name = disclosureCompanyNames[company];
    if (!visible) return [{label:name,text:"지정 회의·접수의 안건표는 미확인입니다."}];
    const pair = (field: Field) => ({source:original(authority,edition,field),
      ...(receipts.length ? {} : {alternative:original("KIND",record.KIND,field)})});
    return [{label:`${name} · 정기주총 안건표`,
      text:`${meetings.meetingDate} 제${record.cycle}기 정기주총 결과표의 ${edition.count}개 안건에서 자기주식 보유·처분계획의 별도 승인 안건은 확인되지 않습니다.`, ...pair("agenda")},
      {label:`${name} · 정관 변경`,text:`제${record.charterAgenda}호 ${edition.charter.title} · ${edition.charter.state}`, ...pair("charter")}];
  });
  return [...holders,pending];
}
