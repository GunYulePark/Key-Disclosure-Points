import snapshot from "./treasury-exercise-rows.json";
import type {ChatCompany, ChatDetail, ChatEvidence} from "./disclosure-library";

const companies = {ckd: "종근당", hold: "종근당홀딩스", kb: "경보제약"};
const labels = {eb_holding_end: "자기주식 보유현황 주석의 종료일", eb_plan_end: "단기 계획 주석의 종료일"} as const;
export const exerciseCheckedThrough = snapshot.checkedThrough;

export function asksForExerciseDates(text: string) {
  return /자기\s*주식|자사주/u.test(text) && /교환\s*(?:사채|권)|권리\s*행사/u.test(text) &&
    /종료일|가능\s*기간/u.test(text) && /보유\s*현황/u.test(text) && /단기\s*계획/u.test(text);
}

export function treasuryExerciseEvidence(
  company: ChatCompany, receipts: string[], periods: string[], year: string, through: string, original: boolean,
): ChatEvidence[] {
  if (receipts.length > 1 || periods.length > 1) return [];
  const month = periods[0] === "반기" ? "-06-30" : periods[0] === "3분기" ? "-09-30" : "";
  if (periods.length && !month) return [];
  const visible = snapshot.filings.filter(filing => filing.company === companies[company] && filing.publishedOn <= through &&
    (!receipts.length || filing.receipt === receipts[0]) && (!year || filing.periodEnd.startsWith(year + "-")) &&
    (!month || filing.periodEnd.endsWith(month)) && (!original || filing.version === "initial"));
  if (!receipts.length && new Set(visible.map(filing => filing.periodEnd)).size > 1) return [];
  const filing = visible.sort((a,b) => b.receipt.localeCompare(a.receipt))[0];
  if (!filing) return [];
  const period = filing.periodEnd.endsWith("06-30") ? "반기" : "3분기";
  return (Object.keys(labels) as (keyof typeof labels)[]).flatMap(field => {
    const row = filing.rows[field];
    if (!row) return [];
    return [{id: filing.receipt + ":" + field, title: labels[field], reportPeriod: period, reportYear: filing.periodEnd.slice(0, 4),
      company: filing.company, date: filing.publishedOn, availableOn: filing.publishedOn,
      kind: "fact", topic: "treasury-exercise", text: row.date,
      links: [{label: "DART " + labels[field] + " · " + filing.receipt, url: row.url, excerpt: row.excerpt}]}];
  });
}

export function treasuryExerciseDetails(sources: ChatEvidence[]) {
  const details: ChatDetail[] = Object.values(labels).map(label => {
    const row = sources.find(item => item.title === label);
    return {label, text: row?.text ?? "미확인 · 해당 판본의 원문 행을 확인하지 못했습니다.", source: row?.links[0]};
  });
  if (sources.length === 2) {
    details.push({label: "두 주석 대조", text: sources[0].text === sources[1].text
      ? "동일한 종료일을 기재했습니다."
      : "두 종료일 표기가 다릅니다. 이 두 원문 행에서 확정값은 미확인입니다."});
  }
  return details;
}
