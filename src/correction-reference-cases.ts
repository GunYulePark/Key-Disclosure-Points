import type {ChatSource} from "./disclosure-library";

const fields = {
  recordDate: {label: "배당기준일", pattern: /배당\s*기준일/u},
  perShare: {label: "주당 배당금", pattern: /(?:1\s*)?주당\s*(?:현금)?\s*배당(?:금|액)|기말\s*배당금/u},
  yield: {label: "시가배당률", pattern: /(?:시가\s*)?배당\s*[률율]/u},
  total: {label: "배당금 총액", pattern: /배당\s*(?:금\s*)?총액/u},
  boardDate: {label: "이사회 결의일", pattern: /이사회\s*(?:결의|결정)(?:일|\s*날짜)/u},
  remarks: {label: "기타 투자판단 중요사항", pattern: /기타\s*(?:투자\s*판단|중요\s*사항)/u},
  election: {label: "사외이사 선임 구분", pattern: /(?:사외|독립)\s*이사|신규\s*선임|재선임/u},
  meetingDate: {label: "주총 개최일", pattern: /(?:주총|주주총회)\s*(?:개최\s*)?(?:일자?|날짜)/u},
  payDate: {label: "배당금 지급일", pattern: /배당\s*(?:금\s*)?지급\s*(?:예정\s*)?일/u},
} as const;

type CorrectionField = keyof typeof fields;
type Equity = "보통주식" | "종류주식" | "1우선주" | "2우선주" | "6우선주";
type TextAnchor = readonly [string] | readonly [string, string];
type OriginalRow = {
  field: CorrectionField;
  equity?: Equity;
  label: string;
  anchor?: TextAnchor;
} & ({before: string; after: string; unit?: "원" | "%"} | {summary: string; anchor: TextAnchor});
export type CorrectionChange = Pick<OriginalRow, "field" | "equity" | "label"> & {text: string; source: ChatSource};

const jw = {company: "JW중외제약", title: "현금·현물배당결정", titles: /현금(?:(?:및)?현물)?배당결정/u, original: "20260205801177", fiscalYear: "2025"} as const;
const gc = {company: "녹십자", title: "정기주주총회결과", titles: /정기(?:주주총회|주총)결과/u, original: "20260326802285", fiscalYear: "2025"} as const;
const families = [
  jw, gc,
  {...jw, original: "20250211801397", fiscalYear: "2024"},
  {...gc, original: "20250326802148", fiscalYear: "2024"},
] as const;
type CorrectionFamily = typeof families[number];
export const correctionReferenceCompanies = [...new Set(families.map(family => family.company))];

// Curated summaries of the changed cells in each receipt's own correction table.
const filings = new Map<string, {family: CorrectionFamily; document: string; rows: OriginalRow[]}>([
  ["20260205801275", {family: jw, document: "11001671", rows: [
    {field: "recordDate", label: "6. 배당기준일", before: "2025-04-01", after: "2026-04-01"},
  ]}],
  ["20260311802453", {family: jw, document: "11111171", rows: [
    {field: "perShare", equity: "보통주식", label: "3. 1주당 배당금(원) - 보통주식", before: "500", after: "650", unit: "원"},
    {field: "perShare", equity: "종류주식", label: "3. 1주당 배당금(원) - 종류주식", before: "525", after: "675", unit: "원"},
    {field: "yield", equity: "보통주식", label: "4. 시가배당율(%) - 보통주식", before: "1.5", after: "2.1", unit: "%"},
    {field: "yield", equity: "종류주식", label: "4. 시가배당율(%) - 종류주식", before: "1.9", after: "2.5", unit: "%"},
    {field: "total", label: "5. 배당금총액(원)", before: "12,087,046,950", after: "15,710,630,400", unit: "원"},
    {field: "boardDate", label: "10. 이사회결의일(결정일)", before: "2026-02-05", after: "2026-03-11"},
    {
      field: "remarks", label: "11. 기타 투자판단과 관련된 중요사항",
      summary: "우선주 주당 배당금과 시가배당률을 수정하고 시가배당률 산정에 사용한 결의일을 2월 5일에서 3월 11일로 변경했습니다.",
      anchor: ["이사회 결의일(3월 11일)의 직전 매매거래일로부터"],
    },
    {field: "perShare", equity: "1우선주", label: "[종류주식에 대한 배당관련 사항] - 1우선주 1주당 배당금(원)", before: "525", after: "675", unit: "원"},
    {field: "yield", equity: "1우선주", label: "[종류주식에 대한 배당관련 사항] - 1우선주 시가배당율(%)", before: "1.9", after: "2.5", unit: "%"},
    {field: "total", equity: "1우선주", label: "[종류주식에 대한 배당관련 사항] - 1우선주 배당금총액(원)", before: "177,144,450", after: "227,757,150", unit: "원"},
    {field: "perShare", equity: "2우선주", label: "[종류주식에 대한 배당관련 사항] - 2우선주 1주당 배당금(원)", before: "500", after: "650", unit: "원"},
    {field: "yield", equity: "2우선주", label: "[종류주식에 대한 배당관련 사항] - 2우선주 시가배당율(%)", before: "0.8", after: "1.1", unit: "%"},
    {field: "total", equity: "2우선주", label: "[종류주식에 대한 배당관련 사항] - 2우선주 배당금총액(원)", before: "103,376,000", after: "134,388,800", unit: "원"},
    {field: "perShare", equity: "6우선주", label: "[종류주식에 대한 배당관련 사항] - 6우선주 1주당 배당금(원)", before: "500", after: "650", unit: "원"},
    {field: "total", equity: "6우선주", label: "[종류주식에 대한 배당관련 사항] - 6우선주 배당금총액(원)", before: "531,767,500", after: "691,297,750", unit: "원"},
  ]}],
  ["20260331804256", {family: gc, document: "11215581", rows: [
    {field: "election", label: "사외이사선임 세부내역 - 심성훈 사외이사 신규선임 여부", before: "신규선임", after: "재선임", anchor: ["신규선임", "재선임"]},
  ]}],
]);

export function isCorrectionCaseReceipt(receipt: string) {
  return filings.has(receipt) || families.some(family => family.original === receipt);
}

function receiptDate(receipt: string) {
  return `${receipt.slice(0, 4)}-${receipt.slice(4, 6)}-${receipt.slice(6, 8)}`;
}

export function correctionFiscalYears(question: string) {
  const patterns = [
    /(?:결산기|사업\s*연도|회계\s*연도|\bfy)\s*[:=]?\s*(20\d{2})(?!\d)/giu,
    /\b(20\d{2})\s*(?:년(?:도)?\s*(?:12\s*월(?:\s*31\s*일)?\s*)?|[.-]12\s*)?(?:말\s*)?(?:결산|사업\s*연도|회계\s*연도)/gu,
    /\b(20\d{2})\s*년(?:도)?\s*(?:과|와|및|또는|[·/,-])\s*(?=20\d{2}\s*년(?:도)?\s*(?:말\s*)?결산)/gu,
  ];
  return [...new Set(patterns.flatMap(pattern => [...question.matchAll(pattern)].map(match => match[1])))];
}

export function correctionHistoryQuestion(company: string, question: string, fiscalYears: string[], cutoff?: string, compareDividend = false) {
  const compact = question.normalize("NFKC").replace(/[\s\p{P}\p{S}\u119e]/gu, "");
  const matchingTitles = families.filter(family => family.company === company &&
    (family.titles.test(compact) || (compareDividend && family.company === jw.company && /결산배당|배당공시/u.test(compact))));
  if (!matchingTitles.length) return;
  const namedYears = [...new Set([...question.matchAll(/\b(20\d{2})\s*년(?:도)?(?!\s*\d{1,2}\s*월)/gu)].map(match => match[1]))];
  if (fiscalYears.length > 1 || (!fiscalYears.length && namedYears.length > 1)) return {state: "conflict"} as const;
  if (fiscalYears.length) {
    const family = matchingTitles.find(item => item.fiscalYear === fiscalYears[0]);
    return family ? {state: "selected", family} as const : {state: "unregistered", fiscalYear: fiscalYears[0]} as const;
  }
  const [namedYear] = namedYears;
  // A bare year can refer to the fiscal year or the year of the original filing.
  // Resolve that ambiguity before applying the as-of cutoff.
  const candidates = namedYear ? matchingTitles.filter(item => item.fiscalYear === namedYear || item.original.startsWith(namedYear))
    : matchingTitles.filter(item => !cutoff || receiptDate(item.original) <= cutoff);
  if (candidates.length === 1) return {state: "selected", family: candidates[0]} as const;
  if (!candidates.length) return {state: "unavailable"} as const;
  return {state: "choose", fiscalYears: candidates.map(item => item.fiscalYear).sort()} as const;
}

export function correctionHistoryVersions(family: CorrectionFamily, cutoff: string) {
  const corrections = [...filings].filter(([, filing]) => filing.family === family).map(([receipt]) => receipt).sort().reverse();
  return [...corrections, family.original].flatMap(receipt => {
    const date = receiptDate(receipt);
    return date <= cutoff ? [{receipt, date, original: receipt === family.original}] : [];
  });
}

export function correctionFieldsRequested(question: string) {
  const requests = (Object.keys(fields) as CorrectionField[]).flatMap(field => {
    const {label, pattern} = fields[field];
    return [...question.matchAll(new RegExp(pattern, "gu"))].map(match => {
      const prefix = question.slice(0, match.index);
      const shareClass = (field === "perShare" || field === "yield" || field === "total")
        ? /((?<!\d)[126]\s*우선주|보통\s*주(?:식)?|종류\s*주식)(?:의)?\s*$/u.exec(prefix)?.[1] : undefined;
      const equity = shareClass?.replace(/\s+/g, "").replace(/^보통주$/u, "보통주식");
      return {field, equity, label: equity ? `${equity} ${label}` : label};
    });
  });
  return [...new Map(requests.map(request => [request.label, request])).values()];
}

export function matchesCorrectionField(change: Pick<CorrectionChange, "field" | "equity">, requested: {field: CorrectionField; equity?: string}) {
  return change.field === requested.field && (!requested.equity || change.equity === requested.equity);
}

export function dartViewer(receipt: string, document: string) {
  return `https://dart.fss.or.kr/report/viewer.do?rcpNo=${receipt}&dcmNo=${document}&eleId=0&offset=0&length=0&dtd=HTML`;
}

export function encodeDartText(part: string) {
  return encodeURIComponent(part).replace(/[()'-]/g, char => "%" + char.charCodeAt(0).toString(16).toUpperCase());
}

export function dartRowBelongsTo(receipt: string, source: ChatSource) {
  return source.url.startsWith(`https://dart.fss.or.kr/report/viewer.do?rcpNo=${receipt}&`) && source.url.includes(":~:text=");
}

function originalRowSource(viewer: string, row: OriginalRow): ChatSource {
  const prefix = row.equity?.endsWith("우선주") ? "[종류주식에 대한 배당관련 사항] - " + row.equity : "";
  const anchor = "after" in row ? row.anchor ?? [row.label.slice(prefix ? prefix.length + 1 : 0), row.after] : row.anchor;
  // A line break separates the share class and measure in the preferred-share rows.
  const directive = (prefix ? encodeDartText(prefix) + "-," : "") + anchor.map(encodeDartText).join(",");
  return {label: `${row.label} DART 원문 행`, url: viewer + "#XFormD8_Form0_RepeatTable0:~:text=" + directive};
}

export function correctionAfterValue(receipt: string, field: CorrectionField, equity?: Equity) {
  const filing = filings.get(receipt);
  const row = filing?.rows.find(item => item.field === field && item.equity === equity);
  if (!filing || !row || !("after" in row)) return;
  return {value: row.after + (row.unit ?? ""), source: originalRowSource(dartViewer(receipt, filing.document), row)};
}

export function correctionReference(receipt: string, family?: CorrectionFamily, fiscalYears: string[] = []) {
  const filing = filings.get(receipt);
  if (!filing || (family && filing.family !== family) ||
      (fiscalYears.length && (fiscalYears.length !== 1 || fiscalYears[0] !== filing.family.fiscalYear))) return;
  const date = receiptDate(receipt);
  const viewer = dartViewer(receipt, filing.document);
  const changes: CorrectionChange[] = filing.rows.map(row => {
    const {field, equity, label} = row;
    const unit = "unit" in row ? row.unit ?? "" : "";
    return {field, equity, label,
      text: "summary" in row ? row.summary : `${row.before}${unit} → ${row.after}${unit}`,
      source: originalRowSource(viewer, row)};
  });
  return {company: filing.family.company, title: `${filing.family.company} ${filing.family.title} 기재정정`, date, changes};
}
