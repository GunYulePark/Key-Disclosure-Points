import snapshot from "./agm-charter-rows.json";
import type {ChatCompany, ChatEvidence, ChatSource} from "./disclosure-library";

type FilingRow = {receipt: string; url: string; excerpt: string; xpath: string; sha256: string};
type Agenda = FilingRow & {title: string};
type Vote = Agenda & {method: string; state: string};
type CharterCompany = {
  cycle: string; charterAgenda: string; proposals: Record<string, Agenda>; results: Record<string, Vote>;
  charter: FilingRow & {before: string; after: string}; history: FilingRow[]; mixedAgendaRows: string[];
};
export const charterEvidence = snapshot as typeof snapshot & {companies: Record<ChatCompany, CharterCompany>};
const companyNames = {ckd: "종근당", hold: "종근당홀딩스", kb: "경보제약"};
const releaseDay = (row: FilingRow) => row.receipt.slice(0, 8).replace(/^(.{4})(..)(..)$/u, "$1-$2-$3");

export function charterSource(title: string, row: FilingRow): ChatSource {
  return {label: "DART " + title + " · " + row.receipt, url: row.url, excerpt: row.excerpt};
}

export function agmCharterLookup(text: string) {
  const charter = /제\s*28\s*조|이사(?:의)?\s*임기/u.test(text);
  const mixed = /의안/u.test(text) && /섞|불일치|잘못|표기|오기/u.test(text);
  if ((!charter && !mixed) || !/주총|주주총회|제\s*\d+\s*호\s*의안|정관.{0,14}공시|정관.{0,12}이력/u.test(text)) return;
  const fiscalYears = [...new Set([...text.matchAll(/(?<!\d)(20\d{2})\s*년(?:도)?\s*(?:사업\s*연도\s*)?결산/gu)].map(item => item[1]))];
  const meetingYears = [...new Set([...text.matchAll(/(?<!\d)(20\d{2})\s*년\s*(?:\d{1,2}\s*월\s*\d{1,2}\s*일\s*)?(?:정기\s*)?(?:주총|주주총회)/gu)].map(item => item[1]))];
  return {fiscalYears, meetingYears, cycle: /제\s*(\d+)\s*기/u.exec(text)?.[1], mixed,
    directors: /이사\s*(?:후보|선임|중임)/u.test(text), outcome: /가결|부결|결과|확정|승인/u.test(text),
    history: /정관.{0,12}이력|분기\s*보고서/u.test(text)};
}

type CharterLookup = NonNullable<ReturnType<typeof agmCharterLookup>>;
const roles = {term: "정관 제28조 변경안", vote: "정관 변경 의안 결과", history: "분기보고서 정관 변경 이력",
  marked: "표기 확인이 필요한 결과 행"} as const;

export function agmCharterEvidence(
  lookup: CharterLookup, companies: ChatCompany[], through: string, receipts: string[],
): ChatEvidence[] {
  if (receipts.length > 1 || lookup.fiscalYears.some(year => year !== charterEvidence.fiscalYear) ||
      lookup.meetingYears.some(year => year !== charterEvidence.meetingDate.slice(0, 4))) return [];
  return companies.flatMap(company => {
    const record: CharterCompany = charterEvidence.companies[company];
    if (lookup.cycle && lookup.cycle !== record.cycle) return [];
    const visible = (row: FilingRow) => releaseDay(row) <= through && (!receipts.length || receipts[0] === row.receipt);
    const evidence: ChatEvidence[] = [];
    const add = (id: string, title: string, row: FilingRow, text: string) => {
      if (!visible(row)) return;
      const date = releaseDay(row);
      evidence.push({id: row.receipt + ":agm:" + id, title, text, company: companyNames[company], date,
        availableOn: date, reportYear: charterEvidence.fiscalYear, kind: "fact", topic: "agm-charter",
        links: [charterSource(title, row)]});
    };
    add("term", roles.term, record.charter, record.charter.before + " → " + record.charter.after);
    const vote = record.results[record.charterAgenda];
    add("vote", roles.vote, vote, `제${record.charterAgenda}호 의안 · ${vote.method} · ${vote.state}`);
    const latest = record.history.filter(visible).sort((a, b) => b.receipt.localeCompare(a.receipt))[0];
    if (latest) add("history", roles.history, latest, "해당 주총의 이사 임기 변경 이력을 기재했습니다.");
    if (lookup.mixed) {
      for (const number of record.mixedAgendaRows) {
        add("proposal-" + number, `제${number}호 소집공고`, record.proposals[number], record.proposals[number].title);
        add("marked-" + number, roles.marked, record.results[number], record.results[number].title);
      }
      if (record.mixedAgendaRows.length && record.results["2-1"]) {
        const topic = record.results["2-1"];
        add("vote-2-1", "사업목적 변경 의안", topic, topic.title + " · " + topic.state);
      }
    }
    if (lookup.directors) {
      for (const [number, item] of Object.entries(record.results)) {
        if (/^3(?:-\d+)?$/u.test(number) && /이사/.test(item.title)) {
          add("director-" + number, `제${number}호 이사 선임·중임 결과`, item, item.title + " · " + item.state);
        }
      }
      for (const [number, item] of Object.entries(record.proposals)) {
        if (/^3-\d+$/u.test(number) && /이사/.test(item.title)) {
          add("candidate-" + number, `제${number}호 이사 후보`, item, item.title);
        }
      }
    }
    return evidence;
  });
}

export function agmCharterDetails(lookup: CharterLookup, companies: ChatCompany[], sources: ChatEvidence[], exact: boolean) {
  return companies.flatMap(company => {
    const facts = sources.filter(item => item.topic === "agm-charter" && item.company === companyNames[company]);
    const label = (text: string) => companies.length > 1 ? companyNames[company] + " · " + text : text;
    if (!facts.length) return [{label: label("조회 범위"), text: "미확인 · 회사, 결산기, 기준일과 접수에 해당하는 등록 원문이 없습니다."}];
    return [
      ...facts.map(item => ({label: label(item.title), text: item.text, source: item.links[0]})),
      ...(lookup.outcome && !facts.some(item => item.title === roles.vote)
        ? [{label: label("가결 결과"), text: "미확인 · 해당 조회 범위에서 주총의 별도 결의 행을 확인하지 못했습니다."}] : []),
      ...(lookup.history && !facts.some(item => item.title === roles.history)
        ? [{label: label("정관 변경 이력"), text: "미확인 · 조회 기준일까지 확인한 분기보고서 이력이 없습니다."}] : []),
      ...(lookup.mixed && facts.some(item => item.title === roles.marked) ? [{label: label("담당자 확인"),
        text: exact
          ? "제1호 의안 제목에 다른 안건 번호가 들어 있습니다. 정정 필요 여부는 미확인입니다."
          : "제1호 결과 제목의 표기는 소집공고와 다릅니다. 제2-1호와 제2-2호의 별도 가결 행을 확인했습니다. 의사록과 대조한 정정 필요 여부는 미확인입니다."}]
        : []),
    ];
  });
}
