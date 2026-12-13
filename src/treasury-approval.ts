import meetings from "./treasury-approval-meetings.json";
import {calendarDate,dateToken} from "./disclosure-cutoff-base.mjs";
import {disclosureCompanyNames} from "./disclosure-query-base.mjs";
import {asksForActualTreasuryApproval} from "./treasury-procedure";
import type {ChatCompany,ChatDetail,ChatSource} from "./disclosure-library";

const meetingYear = Number(meetings.meetingDate.slice(0,4));
const plannedHolding = /보유\s*(?:[·ㆍ/]\s*|및\s*)?처분\s*계획/u;
const meeting = /(?:주총|주주총회)/u;

export function treasuryApprovalQuestion(text: string) {
  if (!/자기\s*주식|자사주/u.test(text) || !plannedHolding.test(text) || !meeting.test(text) ||
      /가정|경우라면|(?:했|됐|되었|받았)을\s*(?:경우|때)/u.test(text)) return false;
  return asksForActualTreasuryApproval(text) || /가결\s*(?:됐|되었)|(?:승인|가결|부결|표결)\s*결과|(?:의안|안건).{0,12}(?:있었|상정)/u.test(text);
}

function withinRegisteredMeeting(text: string, asOf: string) {
  if (asOf < meetings.meetingDate || /임시\s*(?:주총|주주총회)/u.test(text)) return false;
  const nearMeeting = (match: RegExpMatchArray) => {
    const index = match.index ?? 0;
    return meeting.test(text.slice(Math.max(0,index - 12),index + match[0].length + 16));
  };
  const dates = [...text.matchAll(dateToken)];
  const days = dates.filter(nearMeeting);
  if (days.some(day => calendarDate(day) !== meetings.meetingDate)) return false;
  const monthDays = [...text.matchAll(/(?<!\d)(\d{1,2})\s*월\s*(\d{1,2})\s*일/gu)].filter(match =>
    nearMeeting(match) && !dates.some(date => (date.index ?? 0) <= (match.index ?? 0) &&
      (date.index ?? 0) + date[0].length >= (match.index ?? 0) + match[0].length));
  if (monthDays.some(([,month,day]) => `${month.padStart(2,"0")}-${day.padStart(2,"0")}` !== meetings.meetingDate.slice(5))) return false;
  const fiscalYears = [...text.matchAll(/(20\d{2})\s*년(?:도)?\s*(?:사업\s*연도\s*)?결산/gu)];
  if (fiscalYears.some(([,year]) => year !== meetings.fiscalYear)) return false;
  const namedMeetingYears = [...text.matchAll(/(20\d{2})\s*년\s*(?:정기\s*)?(?:주총|주주총회)/gu)];
  if (namedMeetingYears.some(([,year]) => Number(year) !== meetingYear)) return false;
  const relativeYear = Number(asOf.slice(0,4));
  const relativeMeetings = [[/(?:올해|금년)\s*(?:정기\s*)?(?:주총|주주총회)/u,0],
    [/(?:작년|전년|지난해)\s*(?:정기\s*)?(?:주총|주주총회)/u,-1],
    [/(?:내년|다음\s*해)\s*(?:정기\s*)?(?:주총|주주총회)/u,1]] as const;
  return !relativeMeetings.some(([relative,offset]) => relative.test(text) && relativeYear + offset !== meetingYear);
}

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
  const meetingMatches = receipts.length <= 1 && withinRegisteredMeeting(text,asOf);
  const cycles = [...text.matchAll(/제\s*(\d+)\s*기/gu)].map(([,cycle]) => cycle);
  const holders = companies.flatMap((company): ChatDetail[] => {
    const record = meetings.companies[company];
    const name = disclosureCompanyNames[company];
    const exact = receipts[0];
    const authority: Authority = exact === record.KIND.receipt ? "KIND" : "DART";
    const edition = record[authority];
    if (!meetingMatches || cycles.some(cycle => cycle !== record.cycle) || exact && exact !== edition.receipt) {
      return [{label:name,text:"지정 회의·접수의 안건표는 미확인입니다."}];
    }
    const pair = (field: Field) => ({source:original(authority,edition,field),
      ...(exact ? {} : {alternative:original("KIND",record.KIND,field)})});
    return [{label:`${name} · 정기주총 안건표`,
      text:`${meetings.meetingDate} 제${record.cycle}기 정기주총 결과표의 ${edition.count}개 안건에서 자기주식 보유·처분계획의 별도 승인 안건은 확인되지 않습니다.`, ...pair("agenda")},
      {label:`${name} · 정관 변경`,text:`제${record.charterAgenda}호 ${edition.charter.title} · ${edition.charter.state}`, ...pair("charter")}];
  });
  return [...holders,pending];
}

export function treasuryApprovalIssuers(receipts: string[]): ChatCompany[] {
  if (receipts.length !== 1) return [];
  return (Object.keys(meetings.companies) as ChatCompany[]).filter(company => {
    const {DART,KIND} = meetings.companies[company];
    return receipts[0] === DART.receipt || receipts[0] === KIND.receipt;
  });
}
