import {disclosureCompanyNames} from "./disclosure-query-base.mjs";
import {publicEventDartSource,publicEventKindSource,publicEventKindTime} from "./public-event-sources";
import {kyongboFacilityPlanFilings, kyongboFundingNoticeEvidence, kyongboFundingUnconfirmed} from "./kyongbo-facility-funding";
import manifest from "./public-disclosure-events.json";
import type {ChatCompany, ChatSource} from "./disclosure-library";

type Original = ChatSource & {xpath: string; sha256: string; excerpt: string};
export type EventFiling = (typeof manifest.filings)[number] | (typeof kyongboFacilityPlanFilings)[number];
const byReceipt = new Map<string,EventFiling>([...kyongboFacilityPlanFilings,...manifest.filings].map(filing => [filing.receipt,filing]));
const recordPrefix = "kdp.public-case-review.v1.";
const datePattern = /^\d{4}-\d{2}-\d{2}$/u;
const receiptPattern = /^\d{14}$/u;
const digestPattern = /^[a-f0-9]{64}$/u;
const idPattern = /^[a-f0-9-]{36}$/u;

export const caseReviewOutcomes = {confirmed:"원문 대조 완료", follow_up:"추가 확인 필요"};
export const caseQueueFilters = {all:"전체 상태", pending:"검토할 접수", follow_up:"추가 확인 필요", confirmed:"현재 조회일 확인 완료"};
type QueueFilter = keyof typeof caseQueueFilters;
type QueueLocation = {asOf: string; company: ChatCompany | "all"; filter: QueueFilter};
type Outcome = keyof typeof caseReviewOutcomes;
export type CaseReviewNote = {id:string;receipt:string;asOf:string;fingerprint:string;outcome:Outcome;memo:string;savedAt:string};
export type CaseReviewScope = Pick<CaseReviewNote,"receipt" | "asOf" | "fingerprint">;

function validTime(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
}

function validDate(value: string) {
  return datePattern.test(value) && validTime(value + "T00:00:00.000Z");
}

export function publicCaseReviewLocation(query: string | undefined) {
  const params = new URLSearchParams(query);
  const asOf = params.get("asOf") ?? manifest.checkedThrough;
  const receipt = params.get("receipt") ?? undefined;
  if ([...params.keys()].some(key => key !== "asOf" && key !== "receipt") || params.getAll("asOf").length > 1 ||
      params.getAll("receipt").length > 1 || !validDate(asOf) || asOf > manifest.checkedThrough ||
      receipt !== undefined && !receiptPattern.test(receipt)) return null;
  return {asOf,receipt};
}

export function publicCaseReviewHref(route: string, asOf: string, receipt?: string) {
  const params = new URLSearchParams({asOf});
  if (receipt) params.set("receipt",receipt);
  return `${route}?${params}`;
}

export function publicCaseQueueLocation(query?:string, initialIssuer?:ChatCompany): QueueLocation | null {
  const params = new URLSearchParams(query);
  const company = params.get("company") ?? initialIssuer ?? "all";
  const asOf = params.get("asOf") ?? manifest.checkedThrough;
  const filter = params.get("review") ?? "all";
  const keys = [...params.keys()];
  if (keys.some(key => !["company","asOf","review"].includes(key)) || new Set(keys).size !== keys.length ||
      company !== "all" && !Object.hasOwn(disclosureCompanyNames,company) || !Object.hasOwn(caseQueueFilters,filter) ||
      !validDate(asOf) || asOf > manifest.checkedThrough) return null;
  return {company:company as QueueLocation["company"],asOf,filter:filter as QueueFilter};
}

export function publicCaseQueueHref(location: Partial<QueueLocation> = {}) {
  const params = new URLSearchParams();
  if (location.company) params.set("company",location.company);
  if (location.asOf) params.set("asOf",location.asOf);
  if (location.filter && location.filter !== "all") params.set("review",location.filter);
  return `#changes-review-queue${params.size ? `?${params}` : ""}`;
}

export function publicCaseRecordFilings(receipts: string[], asOf: string) {
  if (!validDate(asOf) || asOf > manifest.checkedThrough) return [];
  return [...new Set(receipts)].flatMap(receipt => {
    const filing = byReceipt.get(receipt);
    return filing && filing.publishedOn <= asOf && filing.rows.length ? [filing] : [];
  }).sort((a,b) => b.publishedOn.localeCompare(a.publishedOn) ||
    (b.publishedAt ?? "").localeCompare(a.publishedAt ?? "") || b.receipt.localeCompare(a.receipt));
}

export function caseRecordLabel(filing: EventFiling) {
  const company = disclosureCompanyNames[filing.issuer as ChatCompany];
  const subject = filing.issuer === filing.subject ? company : `${company} · 자회사 ${disclosureCompanyNames[filing.subject as ChatCompany]}`;
  const time = caseRecordKindTime(filing);
  return [filing.publishedOn,time && "KIND " + time,subject,filing.receipt,filing.title].filter(Boolean).join(" · ");
}

export function caseRecordKindTime(filing: EventFiling) {
  if (filing.topic !== "kyongbo_facility_plan") return publicEventKindTime(filing);
}

export function caseRecordSources(filing: EventFiling, row: EventFiling["rows"][number]): Original[] {
  if (filing.topic === "kyongbo_facility_plan") return [row.source];
  const alternate = publicEventDartSource(row) ?? publicEventKindSource(filing,row);
  return [row.source,...(alternate?.xpath && alternate.sha256 && alternate.excerpt ? [{
    ...alternate,xpath:alternate.xpath,sha256:alternate.sha256,excerpt:alternate.excerpt,
  }] : [])];
}

export function caseRecordFundingNotice(filing: EventFiling, asOf: string) {
  if (filing.topic === "kyongbo_facility_plan") return kyongboFundingNoticeEvidence(asOf);
}

function evidenceIdentity(original: Original) {
  return [original.url,original.xpath,original.navigationXPath ?? "",original.sha256,original.excerpt];
}

export async function publicCaseRecordScope(filing: EventFiling, asOf: string): Promise<CaseReviewScope> {
  if (!publicCaseRecordFilings([filing.receipt],asOf).includes(filing)) throw new Error("invalid_public_case_scope");
  const notice = caseRecordFundingNotice(filing,asOf);
  const identity = JSON.stringify([filing.issuer,filing.subject,filing.receipt,filing.publishedOn,filing.periodEnd ?? null,
    filing.rows.map(row => [row.key,row.value,caseRecordSources(filing,row).map(evidenceIdentity)]),
    ...(notice ? [notice] : [])]);
  const digest = await crypto.subtle.digest("SHA-256",new TextEncoder().encode(identity));
  const fingerprint = Array.from(new Uint8Array(digest),byte => byte.toString(16).padStart(2,"0")).join("");
  return {receipt:filing.receipt,asOf,fingerprint};
}

function scopePrefix(scope: CaseReviewScope) {
  return recordPrefix + scope.receipt + "." + scope.asOf + ".";
}

type RecordReader = Pick<Storage,"length" | "key" | "getItem">;
function readFilingRecords(storage: RecordReader, receipt: string) {
  const prefix = recordPrefix + receipt + ".";
  const notes: CaseReviewNote[] = [];
  for (let index = 0; index < storage.length; index++) {
    const key = storage.key(index);
    if (!key?.startsWith(prefix)) continue;
    try {
      const note = JSON.parse(storage.getItem(key) ?? "null") as Partial<CaseReviewNote> | null;
      if (note?.receipt !== receipt || typeof note.asOf !== "string" || !publicCaseRecordFilings([receipt],note.asOf).length ||
          typeof note.id !== "string" || !idPattern.test(note.id) || typeof note.fingerprint !== "string" ||
          !digestPattern.test(note.fingerprint) || key !== prefix + note.asOf + "." + note.fingerprint + "." + note.id ||
          typeof note.outcome !== "string" || !Object.hasOwn(caseReviewOutcomes,note.outcome) ||
          typeof note.memo !== "string" || note.memo.length > 1000 || !validTime(note.savedAt)) continue;
      notes.push(note as CaseReviewNote);
    } catch {
      continue;
    }
  }
  return notes.sort((a,b) => b.savedAt.localeCompare(a.savedAt));
}

export function readPublicCaseRecords(storage: RecordReader, scope: CaseReviewScope) {
  return readFilingRecords(storage,scope.receipt).filter(note => note.asOf === scope.asOf);
}

export function earlierPublicCaseRecords(storage: RecordReader, scope: CaseReviewScope) {
  const prior = readFilingRecords(storage,scope.receipt).filter(note => note.asOf < scope.asOf);
  return [...new Map(prior.reverse().map(note => [note.asOf,note])).values()].sort((a,b) => b.asOf.localeCompare(a.asOf));
}

export async function publicCaseQueueStatus(storage: RecordReader, filing: EventFiling, asOf: string) {
  const scope = await publicCaseRecordScope(filing,asOf);
  const visible = readFilingRecords(storage,filing.receipt).filter(note => note.asOf <= asOf);
  const current = visible.find(note => note.asOf === asOf && note.fingerprint === scope.fingerprint);
  if (current) return {state:current.outcome,recordedAsOf:current.asOf} as const;
  const [previous] = visible;
  if (!previous) return {state:"waiting"} as const;
  return {state:previous.fingerprint === scope.fingerprint ? "earlier_review" : "evidence_updated",recordedAsOf:previous.asOf} as const;
}

export async function savePublicCaseRecord(storage: Pick<Storage,"setItem">, scope: CaseReviewScope, outcome: Outcome, memo: string, savedAt: string) {
  const filing = byReceipt.get(scope.receipt);
  if (!filing || !publicCaseRecordFilings([scope.receipt],scope.asOf).includes(filing) || !digestPattern.test(scope.fingerprint) ||
      !Object.hasOwn(caseReviewOutcomes,outcome) || memo.length > 1000 || !validTime(savedAt)) throw new Error("invalid_public_case_record");
  if ((await publicCaseRecordScope(filing,scope.asOf)).fingerprint !== scope.fingerprint) throw new Error("public_case_evidence_changed");
  const note = {...scope,id:crypto.randomUUID(),outcome,memo:memo.trim(),savedAt};
  storage.setItem(scopePrefix(scope) + scope.fingerprint + "." + note.id,JSON.stringify(note));
  return note;
}

function inline(value: string) {
  return value.replace(/\s+/gu," ").replace(/[\\`*_{}[\]<>!~|&]/gu,match => "\\" + match).trim();
}

export function publicCaseRecordReport(filing: EventFiling, scope: CaseReviewScope, includeMemo: boolean, note?: CaseReviewNote) {
  if (filing.receipt !== scope.receipt || !digestPattern.test(scope.fingerprint) ||
      !publicCaseRecordFilings([scope.receipt],scope.asOf).includes(filing)) {
    throw new Error("invalid_public_case_report_scope");
  }
  const current = note?.receipt === scope.receipt && note.asOf === scope.asOf && note.fingerprint === scope.fingerprint ? note : undefined;
  const lines = [`# ${inline(caseRecordLabel(filing))}`, "", `- 조회 기준일 · ${scope.asOf}`,
    ...(filing.periodEnd ? [`- 보고기간 말 · ${filing.periodEnd}`] : []),
    `- 검토 상태 · ${current ? caseReviewOutcomes[current.outcome] : "검토 대기"}`,
    `- 검토 근거 식별값 · ${scope.fingerprint}`, "", "## 원문 근거", ""];
  for (const row of filing.rows) {
    lines.push(`- ${inline(row.label)} · ${inline(row.value)}`);
    for (const proof of caseRecordSources(filing,row)) {
      lines.push(`  - [${inline(proof.label)}](<${proof.url}>)`,
        `  - 위치 · \`${proof.xpath}\``, `  - SHA-256 · ${proof.sha256}`);
    }
  }
  if (filing.topic === "kyongbo_facility_plan") {
    const notice = caseRecordFundingNotice(filing,scope.asOf);
    lines.push("", "## 금융위원회 별도 공지", "");
    if (notice) {
      lines.push(`- 공개일 · ${notice.publishedOn}`);
      for (const proof of notice.proofs) {
        lines.push(`- [${inline(proof.label)}](<${proof.url}>)`, `  - 발췌 · ${inline(proof.excerpt)}`,
          `  - 위치 · \`${proof.xpath}\``, `  - 정규화한 원문 문단 SHA-256 · ${proof.paragraphSha256}`);
      }
      lines.push(`- [금융위원회 보도자료 PDF ${notice.pdf.companyPage}쪽](<${notice.pdf.url}>)`,
        `  - PDF SHA-256 · ${notice.pdf.sha256}`);
    } else lines.push("- 조회 기준일까지 금융위 홈페이지 게시는 미확인입니다.");
    lines.push(`- ${kyongboFundingUnconfirmed}`);
  }
  if (includeMemo && current?.memo) {
    const fence = "~".repeat(Math.max(3,...(current.memo.match(/~+/gu) ?? []).map(run => run.length + 1)));
    lines.push("", "## 저장한 검토 메모", "", fence, current.memo, fence);
  }
  return lines.join("\n") + "\n";
}
