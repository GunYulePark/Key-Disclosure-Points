import snapshot from "./agm-meeting-notice.json";
import {electronicMeetingRule} from "./disclosure-versions";
import {groupAssetCompanies} from "./group-assets";
import {matchesRevisionPublication, revisionPublicationScope} from "./revision-query-base.mjs";
import {electronicAgmConveningDecree as decree, electronicAgmGuideAnnouncement, electronicAgmGuideSource} from "./electronic-agm-query.mjs";
import electronicGuide from "./electronic-agm-guide.json";
import type {ChatCompany, ChatDetail, ChatSource} from "./disclosure-library";

const guideOn = electronicGuide.announcedOn;
const legislation: ChatSource = {label: "상법 제542조의14 제5항",
  url: "https://www.law.go.kr/법령/상법/제542조의14", excerpt: "전자주주총회 개최 사실, 출석 방법, 시행령에서 정한 사항을 소집통지에 포함"};

const requirements: ChatDetail[] = [
  {label: "개최 사실과 출석 방법", text: "현장과 전자 방식으로 병행 개최한다는 점과 당일 전자출석 방법을 기재합니다.", source: legislation},
  {label: "1. 의사 참여", text: "당일 접속 경로, 질의와 표결 등 실시간 참여 방법을 안내합니다.", source: decree},
  {label: "2. 출석 신청", text: "사전신청을 받는 경우 전자출석 신청 방법과 절차를 안내합니다.", source: decree},
  {label: "3. 중복 출석 제한", text: "현장에 출석하면 전자출석이 제한된다고 안내합니다.", source: decree},
  {label: "4. 전자 대리인의 자격", text: "당일 전자출석하거나 의사에 참여하는 대리인의 대리권 증명 방법을 안내합니다.", source: decree},
  {label: "5. 질의·발언 기준", text: "질의·발언을 제한하는 방식이면 횟수와 시간의 구체적인 기준을 기재합니다.", source: decree},
  {label: "6. 기술 안내", text: "전자출석과 참여에 필요한 기술 요건을 알립니다.", source: decree},
];

export const electronicMeetingDraft = "이번 주주총회는 현장 출석과 전자출석을 병행합니다. 전자출석을 원하는 주주는 총회 당일 [접속 주소]에서 [본인확인 방법]으로 로그인한 뒤 [질의·발언 및 실시간 표결 방법]에 따라 참여할 수 있습니다. 소집 장소에 직접 출석한 주주는 전자출석이 제한됩니다. 대리인의 전자출석은 [대리권 증명 방법]에 따릅니다. [지원 환경과 장애 문의처]를 확인해 주시기 바랍니다.";
export const electronicMeetingDraftUnknown = "실제 개최 방식, 접속 주소, 본인확인·대리권 증명 방법과 지원 환경은 미확인입니다. 사전신청이나 질의·발언 제한을 두는 경우 그 절차와 기준을 확정해 추가합니다.";

type Notice = (typeof snapshot.companies)[ChatCompany];

function formatTime(iso: string) {
  const [year,month,day,hour,minute] = iso.split(/[-T:]/u).map(Number);
  return `${year}년 ${month}월 ${day}일 ${hour < 12 ? "오전" : "오후"} ${hour % 12 || 12}시${minute ? ` ${minute}분` : ""}`;
}

export function priorMeetingNotice(company: ChatCompany, asOf: string) {
  const notice = snapshot.companies[company];
  return asOf && notice.publishedOn <= asOf ? notice : undefined;
}

export function meetingNoticePriorDetails(notice: Notice): ChatDetail[] {
  return [
    {label: `제${notice.cycle}기 사전 전자투표·전자위임장`, text: `${notice.publishedOn} 공개. 주총에 출석하지 않고 사전 전자투표로 의결권을 행사하거나 전자위임장을 줄 수 있도록 안내했습니다.`,
      source:{label:`DART 사전 전자투표 안내 · ${notice.receipt}`, ...notice.purpose}},
    {label: "사전 행사기간", text: `${formatTime(notice.window.start)}부터 ${formatTime(notice.window.end)}까지`,
      source:{label:`DART 행사기간 · ${notice.receipt}`, ...notice.window}},
  ];
}

export function meetingNoticeRequirements(asOf: string) {
  return {
    guidance: asOf >= guideOn ? {label:"기관 공지", text:`${guideOn} 법무부가 공고 작성 예시를 담은 가이드를 배포했습니다.`, source:electronicAgmGuideAnnouncement} : undefined,
    requirements: asOf >= electronicMeetingRule.availableOn ? requirements : [],
    examples: asOf >= guideOn ? {label:"법무부 실무 예시", text:"지원 환경, 인증 방법, 접속 대기, 장애 연락처 등 실제 주주가 접속할 수 있는 정보를 준비합니다.",
      source:electronicAgmGuideSource("conveningNotice"),alternative:{label:"법무부 가이드 게시문 첨부 PDF 23쪽",
        url:new URL(electronicGuide.announcement.attachmentPath,electronicGuide.announcement.url).href + "#page=23"}} : undefined,
  };
}

export function meetingNoticeLookup(text: string) {
  const asksDraft = /초안|문구|수정\s*위치|어디에.{0,8}(?:추가|기재)/u.test(text);
  if (!/전자\s*(?:주주총회|주총)/u.test(text) || !/소집\s*(?:공고|통지)/u.test(text) ||
      !asksDraft && !/전자\s*(?:투표|위임장)|기존|비교|바뀌|신설/u.test(text) || /정정\s*(?:본|표|이력)/u.test(text)) return;
  const years = [...text.matchAll(/(?<!\d)(20\d{2})\s*년\s*(?:도\s*)?(?:정기\s*)?(?:주주총회|주총)\s*소집/gu)].map(([,year]) => year);
  const fiscalYears = [...text.matchAll(/(?<!\d)(20\d{2})\s*년\s*결산\s*(?:정기\s*)?(?:주주총회|주총)\s*소집/gu)].map(([,year]) => year);
  const cycles = [...text.matchAll(/제\s*(\d{1,3})\s*기/gu)].map(([,cycle]) => cycle);
  return {meetingMatches: years.every(year => year === snapshot.meetingOn.slice(0,4)) &&
    fiscalYears.every(year => year === snapshot.fiscalYear), asksDraft, cycles, publication: revisionPublicationScope(text)};
}

type Request = NonNullable<ReturnType<typeof meetingNoticeLookup>>;

export function meetingNoticeDetails(request: Request, companies: ChatCompany[], asOf: string, receipts: string[]) {
  const missing: ChatDetail = {label:"회사 소집공고",text:"지정한 회사·공개일·회차·접수의 소집공고 원문은 조회일까지 미확인입니다."};
  const notices = companies.flatMap(company => {
    const notice = priorMeetingNotice(company,asOf);
    return notice && request.meetingMatches && request.cycles.every(cycle => cycle === notice.cycle) &&
      matchesRevisionPublication(notice.publishedOn,request.publication) && (!receipts.length || receipts.length === 1 && receipts[0] === notice.receipt)
      ? [{company,notice}] : [];
  });
  if (!notices.length) return {title:"미확인 · 지정 범위의 소집공고",details:[missing]};
  const rules = meetingNoticeRequirements(asOf);
  const previous = companies.flatMap(company => {
    const entry = notices.find(item => item.company === company);
    const rows = entry ? meetingNoticePriorDetails(entry.notice) : [missing];
    return rows.map(row => companies.length > 1 ? {...row,label: `${groupAssetCompanies[company]} · ${row.label}`} : row);
  });
  const details: ChatDetail[] = [...(rules.guidance ? [rules.guidance] : []), ...previous];
  if (!rules.requirements.length) {
    details.push({label:"개정 소집통지",text:"조회 기준일까지 해당 항목의 최종 시행령 원문은 미확인입니다."});
    return {title:"소집공고의 사전 전자투표 안내",details};
  }
  details.push({label:"개정 규정 적용",text:`개정 규정은 ${electronicMeetingRule.effectiveOn}부터 시행됩니다. 전자주총 개최 시 소집통지에 개최 사실과 출석 방법을 기재합니다.`,source:legislation});
  if (request.asksDraft && rules.examples) details.push(...notices.map(({company,notice}) => ({
    label:`${groupAssetCompanies[company]} · 소집공고 반영 위치`,
    text:`기존 ‘${notice.heading.excerpt}’ 다음에 ‘다. 전자주주총회 당일 출석 및 참여’를 별도 항목으로 추가하는 안입니다.`,
    source:{...notice.heading,label:`DART 기존 의결권 행사 안내 · ${notice.receipt}`},
  })), {label:"전자주총 개최 시 문구 초안",text:electronicMeetingDraft,source:rules.examples.source},
    {label:"작성 전 확인",text:electronicMeetingDraftUnknown});
  details.push(...rules.requirements, ...(rules.examples ? [rules.examples] : []),
    {label:"회사 확인",text:"회사가 보유한 정관, 확정 결산과 해당 주총의 실제 소집공고를 확인합니다. 다음 회의의 개최 방식은 미확인입니다."});
  return {title:"사전 전자투표 공고와 전자주총을 열 때 추가할 안내",details};
}
