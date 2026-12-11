import raw from "./agm-vote-evidence.json";
import type {ChatCompany, ChatDetail, ChatSource} from "./disclosure-library";

type Original = {receipt: string; url: string; excerpt: string; xpath: string};
type RatioRow = Original & {title: string; state: string; method: string;
  forOfEligible: string; forOfExercised: string; otherOfExercised: string};
type CountRow = Original & {title: string; state: string; publishedOn: string; anchor: string | null;
  kind: string; eligible: string; exercised: string; approved: string; approvedDisplay: string; other: string;
  forOfExercised: string; otherOfExercised: string; ratesReconciled: boolean;
  computedForOfEligible: string; computedForOfExercised: string; computedOtherOfExercised: string; sharesReconciled: boolean};
type Meeting = {receipt: string; fiscalYear: string; cycle: string; meetingDate: string; publishedOn: string;
  rows: Record<string, RatioRow>; counts: Record<string, CountRow>; quarterCounts: Record<string, CountRow>; legacy?: Original};
const evidence: {checkedThrough: string; companies: Record<ChatCompany, Record<string, Meeting>>} = raw;

export const agmVoteCheckedThrough = evidence.checkedThrough;
export const agmVoteAnnounced = "2025-11-17";
export const agmVoteDecided = "2026-01-28";
export const agmVoteEffective = "2026-03-01";
export const agmVoteProposal: ChatSource = {
  label: "금융위원회 기업공시 개선방안 · 주총 표결 상세 공개",
  url: "https://www.fsc.go.kr/no010101/85650#:~:text=%EC%A3%BC%EC%A3%BC%EC%B4%9D%ED%9A%8C%20%ED%88%AC%EB%AA%85%EC%84%B1%EA%B3%BC%20%EA%B8%80%EB%A1%9C%EB%B2%8C",
};
export const agmVoteAdoption: ChatSource = {
  label: "금융위원회 개정 의결 · 주주총회 표결결과 공시 강화",
  url: "https://www.fsc.go.kr/no010101/86150#:~:text=%EC%A3%BC%EC%A3%BC%EC%B4%9D%ED%9A%8C%20%ED%91%9C%EA%B2%B0%EA%B2%B0%EA%B3%BC%20%EA%B3%B5%EC%8B%9C%20%EA%B0%95%ED%99%94",
  excerpt: "주총 당일에는 의안별 비율을 공시하고 정기보고서에는 구체적인 찬반 주식수를 기재합니다.",
};
export const agmVoteRule: ChatSource = {
  label: "증권의 발행 및 공시 등에 관한 규정 · 제4-3조와 부칙 제2조",
  url: "https://www.law.go.kr/LSW/admRulLsInfoP.do?admRulSeq=2100000274042",
  excerpt: "금융위원회고시 제2026-6호 · 2026.03.01 이후 개최 주주총회부터 표결 수 적용",
};

export function asksForAgmVotes(question: string) {
  return /주총|주주총회|의안|안건/u.test(question) &&
    /표결|찬반|찬성\s*(?:률|주식|표)|반대|기권|의결권.{0,14}(?:행사\s*주식|발행\s*주식)|분모/u.test(question);
}

const rowLink = (row: Original, label: string): ChatSource => ({label, url: row.url, excerpt: row.excerpt});
export const originalVoteResult = (row: Original) => rowLink(row, `DART 주총 결과 원문 · ${row.receipt}`);
export function originalVoteCount(row: CountRow): ChatSource {
  if (row.kind === "quarter") return rowLink(row, `DART 1분기보고서 표결 원문 · ${row.receipt}`);
  const url = row.anchor ? row.url + ":~:text=" + encodeURIComponent(row.anchor).replaceAll("-", "%2D") : row.url;
  return rowLink({...row, url}, `KIND 지배구조보고서 표결 ${row.anchor ? "행" : "절"} · DART ${row.receipt}`);
}

export function agmVoteMeeting(company: ChatCompany, fiscalYear: string, asOf: string) {
  const meeting = evidence.companies[company][fiscalYear];
  if (!meeting || meeting.publishedOn > asOf) return;
  return {...meeting, counts: visibleCounts(meeting.counts, asOf), quarterCounts: visibleCounts(meeting.quarterCounts, asOf)};
}

function visibleCounts(counts: Record<string, CountRow>, asOf: string) {
  return Object.fromEntries(Object.entries(counts).filter(([, row]) => row.publishedOn <= asOf));
}

function fiscalYearFor(question: string, meetings: Record<string, Meeting>, receipt?: string) {
  const exact = Object.values(meetings).find(meeting => meeting.receipt === receipt);
  const fiscal = /\b(20\d{2})\s*년(?:도)?\s*(?:말\s*)?(?:결산|사업연도)/u.exec(question)?.[1];
  const meetingYear = /\b(20\d{2})\s*년\s*(?:[0-9]{1,2}\s*월\s*)?(?:정기\s*)?(?:주주총회|주총)/u.exec(question)?.[1];
  const cycle = /제\s*(\d{1,3})\s*기/u.exec(question)?.[1];
  const fromCycle = cycle && Object.values(meetings).find(value => value.cycle === cycle)?.fiscalYear;
  return fiscal ?? (meetingYear ? String(Number(meetingYear) - 1) : fromCycle || exact?.fiscalYear || "2025");
}

export function agmVoteConsistency(ratio: RatioRow | undefined, count: CountRow | undefined) {
  if (!ratio || !count) return "unknown";
  const matches = count.sharesReconciled && count.ratesReconciled && Number(ratio.forOfEligible) === Number(count.computedForOfEligible) &&
    Number(ratio.forOfExercised) === Number(count.computedForOfExercised) &&
    Number(ratio.otherOfExercised) === Number(count.computedOtherOfExercised);
  return matches ? "consistent" : "review";
}

export function agmVoteCountsMatch(left: CountRow, right: CountRow) {
  return left.eligible === right.eligible && left.exercised === right.exercised &&
    left.approved === right.approved && left.other === right.other;
}

export function agmVoteCountFormatting(row: CountRow) {
  if (row.approvedDisplay !== row.approved) {
    return ` 찬성 주식수 원문에는 “${row.approvedDisplay}”로 끝에 쉼표가 있습니다. 표기 정정 필요 여부는 미확인입니다.`;
  }
  return "";
}

function countText(count: CountRow) {
  return `의결권 있는 발행주식 ${count.eligible}주, 행사 ${count.exercised}주, 찬성 ${count.approved}주, 반대·기권 등 ${count.other}주. 행사 기준 찬성 ${count.forOfExercised}%·반대·기권 등 ${count.otherOfExercised}%.`;
}

export function agmVoteDetails(question: string, company: ChatCompany, cutoff: string, receipts: string[]): ChatDetail[] {
  const receipt = receipts[0];
  const year = fiscalYearFor(question, evidence.companies[company], receipt);
  const meeting = agmVoteMeeting(company, year, cutoff);
  const unknown = [{label: "조회 범위", text: `${year}년 결산의 지정 접수·조회일에 확인한 표결 원문은 미확인입니다.`}];
  if (!meeting || receipts.length > 1 || receipt && receipt !== meeting.receipt &&
      ![...Object.values(meeting.quarterCounts), ...Object.values(meeting.counts)].some(row => row.receipt === receipt)) return unknown;
  const dailyVisible = !receipt || receipt === meeting.receipt;
  const counts = Object.fromEntries(Object.entries(meeting.counts).filter(([, row]) => !receipt || row.receipt === receipt));
  const quarterly = Object.fromEntries(Object.entries(meeting.quarterCounts).filter(([, row]) => !receipt || row.receipt === receipt));
  const explicitAgenda = /(?:제\s*)?(\d{1,2}(?:-\d{1,2})?)\s*(?:번\s*)?호(?:\s*의안)?|(?<!\d)(\d{1,2}(?:-\d{1,2})?)\s*번\s*안건/u.exec(question);
  const selected = explicitAgenda?.[1] ?? explicitAgenda?.[2];
  const agendaIds = new Set([
    ...(dailyVisible ? Object.keys(meeting.rows) : []), ...Object.keys(quarterly), ...Object.keys(counts),
    ...(dailyVisible ? [...(meeting.legacy?.excerpt.matchAll(/제\s*(\d+(?:-\d+)?)\s*호\s*의안/gu) ?? [])].map(m => m[1]) : []),
  ]);
  const ids = selected ? agendaIds.has(selected) ? [selected] : [...agendaIds].filter(id => id.startsWith(selected + "-"))
    : /재무제표/u.test(question) ? ["1"] : [...agendaIds].slice(0, 8);
  if (!ids.length) return unknown;
  const details: ChatDetail[] = [{label: "회의", text: `${year}년 결산 제${meeting.cycle}기 정기주주총회 · ${meeting.meetingDate}`}];
  if (dailyVisible && meeting.legacy) details.push({label: "당일 결의 공시",
    text: "의안별 승인 결과를 기재했습니다. 당일 공시의 찬반 비율과 주식수는 미확인입니다.", source: originalVoteResult(meeting.legacy)});
  for (const id of ids) {
    const ratio = dailyVisible ? meeting.rows[id] : undefined;
    const quarter = quarterly[id];
    const governance = counts[id];
    const count = quarter ?? governance;
    if (ratio) {
      details.push({label: `제${id}호 · ${ratio.title}`, text: `${ratio.state}. 의결권 있는 발행주식 총수 기준 찬성 ${ratio.forOfEligible}%. 행사 주식수 기준 찬성 ${ratio.forOfExercised}%·반대·기권 등 ${ratio.otherOfExercised}%.`, source: originalVoteResult(ratio)});
    }
    if (count) {
      const consistency = agmVoteConsistency(ratio, count);
      details.push({label: `제${id}호 · 표결 주식수`, source: originalVoteCount(count),
        text: `${count.publishedOn} ${quarter ? "1분기보고서" : "기업지배구조보고서"}. ${countText(count)}` +
          agmVoteCountFormatting(count) + (consistency === "review" ? " 공개된 비율과 주식수의 대조 결과가 달라 확정값은 미확인입니다." : "")});
      if (quarter && governance) {
        const matches = agmVoteCountsMatch(quarter, governance);
        details.push({label: `제${id}호 · ${governance.publishedOn} 기업지배구조보고서`, source: originalVoteCount(governance),
          text: matches ? `주식수는 분기보고서와 일치합니다. 행사 기준 찬성 ${governance.forOfExercised}%·반대·기권 등 ${governance.otherOfExercised}%.`
            : `${countText(governance)} 분기보고서와 주식수가 달라 확정값은 미확인입니다.`});
      }
    } else if (ratio) details.push({label: `제${id}호 · 표결 주식수`, text: "이 조회 범위의 찬성·반대·기권별 주식수 미확인."});
  }
  if (/주주.{0,10}(?:몇\s*명|인원)|몇\s*명의\s*주주/u.test(question)) {
    details.push({label: "주주 인원", text: "반대·기권 등의 주주 인원 미확인. 표의 단위는 주입니다."});
  }
  return details;
}
