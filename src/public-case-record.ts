import {disclosureCompanyNames} from "./disclosure-query-base.mjs";
import {publicEventAlternateReceipt, publicEventKindReceipt, publicEventRowForReceipt, resolvePublicEventReceipts,subsidiaryInvestmentText} from "./public-event-query.mjs";
import {directorReviewUnconfirmed,publicEventDartSource,publicEventKindSource} from "./public-event-sources";
import {kyongboFacilityFunding,kyongboFacilityPlanFilings,kyongboFundingIndustryEvidence,kyongboFundingNoticeEvidence,kyongboFundingUnconfirmed} from "./kyongbo-facility-funding";
import {kyongboFundingMirrorReceipt} from "./kyongbo-facility-query.mjs";
import {annualDividendReviewEdition,annualDividendReviewMirror} from "./dividend-review";
import manifest from "./public-disclosure-events.json";
import type {ChatCompany, ChatSource} from "./disclosure-library";
import {ckdCpCheckedThrough, ckdCpFilings} from "./ckd-cp-query.mjs";
import {ckdCpDraft, ckdCpSources, ckdCpUnconfirmed} from "./ckd-cp-review";

type Original = ChatSource & {xpath: string; sha256: string; excerpt: string};
type CatalogFiling = (typeof manifest.filings)[number];
type Investment = Parameters<typeof subsidiaryInvestmentText>[0];
type AlternateFiling = Pick<CatalogFiling,"receipt" | "issuer" | "subject" | "topic" | "title" | "periodEnd" | "publishedOn"> & {
  publishedAt?:string;
  rows:{key:string;label:string;value:string;source:Original;director?:{name:string;status:string};investment?:Investment}[];
  selectedAuthority:"DART" | "KIND";
  missingOriginals:string[];
};
export type EventFiling = CatalogFiling | AlternateFiling | (typeof kyongboFacilityPlanFilings)[number];
const eventReceipts = new Map(manifest.filings.map(filing => [filing.receipt,filing]));
const fundingReceipts = new Map(kyongboFacilityPlanFilings.map(filing => [filing.receipt,filing]));
const alternateFilings = new Map<string,AlternateFiling>();
const cpNotice = ckdCpFilings.summerNotice;
const cpFilingEditions = new Map<string,AlternateFiling>((["dart","kind"] as const).map(authority => {
  const {receipt,source} = cpNotice[authority];
  return [receipt,{receipt,issuer:"ckd",subject:"ckd",topic:"cp_notice",title:cpNotice.filingTitle,
    publishedOn:cpNotice.publishedOn,selectedAuthority:authority === "dart" ? "DART" : "KIND",
    ...(authority === "kind" && {publishedAt:cpNotice.kind.publishedAt}),missingOriginals:[],
    rows:[{key:cpNotice.field,label:cpNotice.label,value:"CP 등급평가 신청",source}]}];
}));
export const ckdCpRecordRoute = "#changes-ckd-cp-record";
const recordPrefix = "kdp.public-case-review.v1.";
const datePattern = /^\d{4}-\d{2}-\d{2}$/u;
const clockPattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/u;
const timedReviewTopics = new Set(["director_change","separate_investment_note"]);
const receiptPattern = /^\d{14}$/u;
const digestPattern = /^[a-f0-9]{64}$/u;
const idPattern = /^[a-f0-9-]{36}$/u;

export const caseReviewOutcomes = {confirmed:"원문 대조 완료", follow_up:"추가 확인 필요"};
export const caseQueueFilters = {all:"전체 상태", pending:"검토할 접수", follow_up:"추가 확인 필요",
  evidence_updated:"원문 근거 재대조", confirmed:"현재 조회일 확인 완료"};
type QueueFilter = keyof typeof caseQueueFilters;
type QueueLocation = {asOf: string; company: ChatCompany | "all"; filter: QueueFilter};
type Outcome = keyof typeof caseReviewOutcomes;
type QueueState = Outcome | "waiting" | "earlier_review" | "earlier_follow_up" | "evidence_updated";
export type CaseReviewNote = {id:string;receipt:string;asOf:string;fingerprint:string;outcome:Outcome;memo:string;savedAt:string};
export type CaseReviewScope = Pick<CaseReviewNote,"receipt" | "asOf" | "fingerprint">;

function validTime(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
}

function validDate(value: string) {
  return datePattern.test(value) && validTime(value + "T00:00:00.000Z");
}

export function publicCaseReviewLocation(query: string | undefined, checkedThrough = manifest.checkedThrough, minuteSupported = false) {
  const params = new URLSearchParams(query);
  const asOf = params.get("asOf") ?? checkedThrough;
  const receipt = params.get("receipt") ?? undefined;
  const at = params.get("at");
  const keys = [...params.keys()];
  if (keys.some(key => key !== "asOf" && key !== "receipt" && key !== "at") || new Set(keys).size !== keys.length ||
      !validDate(asOf) || asOf > checkedThrough || at !== null && (!minuteSupported || !params.has("asOf") || !clockPattern.test(at)) ||
      receipt !== undefined && !receiptPattern.test(receipt)) return null;
  return {asOf,receipt,...at && {at}};
}

export function publicCaseReviewHref(route: string, asOf: string, receipt?: string, at?:string) {
  const params = new URLSearchParams({asOf});
  if (receipt) params.set("receipt",receipt);
  if (at) params.set("at",at);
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

function resolveReviewFiling(receipt: string): EventFiling | undefined {
  const existing = eventReceipts.get(receipt) ?? fundingReceipts.get(receipt) ?? cpFilingEditions.get(receipt) ?? alternateFilings.get(receipt);
  if (existing) return existing;
  const dividend = annualDividendReviewEdition(receipt);
  if (dividend) {
    alternateFilings.set(receipt,dividend);
    return dividend;
  }
  const [canonical] = resolvePublicEventReceipts([receipt]);
  const filing = eventReceipts.get(canonical);
  if (!filing || publicEventAlternateReceipt(filing) !== receipt) return;
  const mirror = publicEventKindReceipt(receipt);
  const missingOriginals: string[] = [];
  const rows = filing.rows.flatMap(row => {
    const source = publicEventRowForReceipt(filing,row,[receipt]);
    if (!source?.xpath || !source.sha256 || !source.excerpt) {
      missingOriginals.push(row.label);
      return [];
    }
    return [{key:row.key,label:row.label,value:row.value,...("director" in row && row.director && {director:row.director}),
      ...("investment" in row && row.investment && {investment:row.investment}),
      source:{...source,xpath:source.xpath,sha256:source.sha256,excerpt:source.excerpt}}];
  });
  const alternate: AlternateFiling = {...filing,receipt,rows,missingOriginals,selectedAuthority:mirror ? "KIND" : "DART",
    title:mirror?.kindTitle ?? filing.title,publishedAt:mirror?.kindPublishedAt};
  alternateFilings.set(receipt,alternate);
  return alternate;
}

export function publicCaseRecordFilings(receipts: string[], asOf: string, at?:string) {
  if (!validDate(asOf) || at !== undefined && !clockPattern.test(at)) return [];
  return [...new Set(receipts)].flatMap(receipt => {
    const filing = resolveReviewFiling(receipt);
    const checkedThrough = cpFilingEditions.has(receipt) ? ckdCpCheckedThrough : manifest.checkedThrough;
    if (!filing || filing.publishedOn > asOf || asOf > checkedThrough || !filing.rows.length) return [];
    if (at && (!timedReviewTopics.has(filing.topic) || !caseRecordAuthority(filing).startsWith("KIND ") ||
        !filing.publishedAt || filing.publishedOn === asOf && filing.publishedAt > at)) return [];
    return [filing];
  }).sort((a,b) => b.publishedOn.localeCompare(a.publishedOn) ||
    (b.publishedAt ?? "").localeCompare(a.publishedAt ?? "") || b.receipt.localeCompare(a.receipt));
}

function pairedReceipt(receipt: string) {
  if (cpFilingEditions.has(receipt)) return receipt === cpNotice.dart.receipt ? cpNotice.kind.receipt : cpNotice.dart.receipt;
  const event = eventReceipts.get(receipt);
  return event ? publicEventAlternateReceipt(event) : kyongboFundingMirrorReceipt(receipt) ?? annualDividendReviewMirror(receipt);
}

export function publicCaseReviewChoices(receipts: string[], asOf: string, at?:string) {
  if (at !== undefined) {
    const candidates = publicCaseRecordFilings(receipts,asOf).flatMap(filing => [filing.receipt,pairedReceipt(filing.receipt) ?? filing.receipt]);
    return publicCaseRecordFilings(candidates,asOf,at);
  }
  const choices = publicCaseRecordFilings(receipts,asOf).flatMap(filing => {
    const alternate = pairedReceipt(filing.receipt);
    return alternate ? [filing,...publicCaseRecordFilings([alternate],asOf)] : [filing];
  });
  return [...new Set(choices)];
}

export function caseReviewCounterpart(filing: EventFiling, choices: EventFiling[]) {
  const alternate = pairedReceipt(filing.receipt);
  return choices.find(choice => choice.receipt !== filing.receipt &&
    (choice.receipt === alternate || pairedReceipt(choice.receipt) === filing.receipt));
}

export function caseRecordLabel(filing: EventFiling) {
  const company = disclosureCompanyNames[filing.issuer as ChatCompany];
  const subject = filing.issuer === filing.subject ? company : `${company} · 자회사 ${disclosureCompanyNames[filing.subject as ChatCompany]}`;
  return [filing.publishedOn,caseRecordAuthority(filing),subject,filing.receipt,filing.title].filter(Boolean).join(" · ");
}

export function caseRecordAuthority(filing: EventFiling) {
  const authority = "selectedAuthority" in filing ? filing.selectedAuthority :
    "primaryAuthority" in filing && filing.primaryAuthority === "KIND" ? "KIND" : "DART";
  if (authority === "KIND" && filing.publishedAt) return `KIND ${filing.publishedAt}`;
  return authority;
}

export function caseRecordSources(filing: EventFiling, row: EventFiling["rows"][number]): Original[] {
  const event = eventReceipts.get(filing.receipt);
  if (!event) return [row.source];
  const alternate = publicEventDartSource(row) ?? publicEventKindSource(event,row);
  return [row.source,...(alternate?.xpath && alternate.sha256 && alternate.excerpt ? [{
    ...alternate,xpath:alternate.xpath,sha256:alternate.sha256,excerpt:alternate.excerpt,
  }] : [])];
}

export function caseRecordRowLabel(row: EventFiling["rows"][number]) {
  const company = "investment" in row ? row.investment?.name : undefined;
  return "director" in row && row.director ? `${row.director.name} · ${row.label}` : company ? `${company} · ${row.label}` : row.label;
}

export function caseRecordRowText(row: EventFiling["rows"][number]) {
  return "investment" in row && row.investment ? subsidiaryInvestmentText(row.investment,"당분기말 전기말") : row.value;
}

export function caseRecordUnconfirmed(filing: EventFiling) {
  if (filing.topic === "separate_investment_note" && filing.rows.some(row => row.key === "initialNoteHeading"))
    return ["최초 별도 주석 11에는 제목만 있어 해당 주석의 지분율·취득원가·장부금액은 미확인입니다."];
  if (filing.topic !== "director_change") return [];
  if ("role" in filing && filing.role === "director_agm_result") return ["총 재직기간은 이 접수에서 미확인입니다. 별도 독립이사 선임 신고의 해당 열을 확인합니다."];
  const missing = filing.rows.flatMap(row => {
    if (!row.key.startsWith("directorAppointment:") || !("director" in row) || !row.director) return [];
    const role = row.key.replace("directorAppointment:", "directorCurrentRole:");
    return filing.rows.some(field => field.key === role) ? [] : [`${row.director.name}의 현직은 이 접수에서 미확인입니다.`];
  });
  return [directorReviewUnconfirmed,...missing];
}

export function caseRecordFundingNotice(filing: EventFiling, asOf: string) {
  if (filing.topic === "kyongbo_facility_plan") return kyongboFundingNoticeEvidence(asOf);
}

export function caseRecordFundingReference(filing: EventFiling, asOf: string) {
  if (filing.topic === "kyongbo_facility_plan") return kyongboFundingIndustryEvidence(asOf);
}

function evidenceIdentity(original: Original) {
  return [original.url,original.xpath,original.navigationXPath ?? "",original.sha256,original.excerpt];
}

function cpRecordDraft(filing: EventFiling) {
  if (filing.topic !== "cp_notice") return;
  const authority = filing.receipt === cpNotice.kind.receipt ? "kind" : "dart";
  return {draft:ckdCpDraft,missing:ckdCpUnconfirmed,
    application:ckdCpFilings.firstQuarter[authority].source,rule:ckdCpSources.assessmentRule};
}

export async function publicCaseRecordScope(filing: EventFiling, asOf: string): Promise<CaseReviewScope> {
  if (!publicCaseRecordFilings([filing.receipt],asOf).includes(filing)) throw new Error("invalid_public_case_scope");
  const notice = caseRecordFundingNotice(filing,asOf);
  const reference = !notice && caseRecordFundingReference(filing,asOf);
  const cp = cpRecordDraft(filing);
  const identity = JSON.stringify([filing.issuer,filing.subject,filing.receipt,filing.publishedOn,filing.periodEnd ?? null,
    // The table heading describes the same pinned original represented by the existing usage rows.
    filing.rows.filter(row => row.key !== "useBasis").map(row => [row.key,row.value,caseRecordSources(filing,row).map(evidenceIdentity)]),
    ...("selectedAuthority" in filing ? [[filing.selectedAuthority,filing.missingOriginals]] : []),
    ...caseRecordUnconfirmed(filing),
    ...(notice ? [notice] : reference ? [reference] : cp ? [cp] : [])]);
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
  return notes.sort((a,b) => b.asOf.localeCompare(a.asOf) || b.savedAt.localeCompare(a.savedAt));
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
  const state = previous.fingerprint !== scope.fingerprint ? "evidence_updated" :
    previous.outcome === "follow_up" ? "earlier_follow_up" : "earlier_review";
  return {state,recordedAsOf:previous.asOf} as const;
}

export function publicCaseQueueMatches(filter: QueueFilter, state: QueueState) {
  if (filter === "all") return true;
  if (filter === "pending") return state !== "confirmed" && state !== "earlier_review";
  if (filter === "follow_up") return state === "follow_up" || state === "earlier_follow_up";
  return state === filter;
}

export async function savePublicCaseRecord(storage: Pick<Storage,"setItem">, scope: CaseReviewScope, outcome: Outcome, memo: string, savedAt: string) {
  const filing = resolveReviewFiling(scope.receipt);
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

export function publicCaseRecordReport(filing: EventFiling, scope: CaseReviewScope, includeMemo: boolean, note?: CaseReviewNote, at?:string) {
  if (filing.receipt !== scope.receipt || !digestPattern.test(scope.fingerprint) ||
      !publicCaseRecordFilings([scope.receipt],scope.asOf,at).includes(filing)) {
    throw new Error("invalid_public_case_report_scope");
  }
  const current = note?.receipt === scope.receipt && note.asOf === scope.asOf && note.fingerprint === scope.fingerprint ? note : undefined;
  const lines = [`# ${inline(caseRecordLabel(filing))}`, "", `- 조회 기준일 · ${scope.asOf}`,
    ...(at ? [`- KIND 조회 시각 · ${at} (한국시간)`] : []),
    ...(filing.periodEnd ? [`- 보고기간 말 · ${filing.periodEnd}`] : []),
    `- 검토 상태 · ${current ? caseReviewOutcomes[current.outcome] : "검토 대기"}`,
    `- 검토 근거 식별값 · ${scope.fingerprint}`, "", "## 원문 근거", ""];
  for (const row of filing.rows) {
    lines.push(`- ${inline(caseRecordRowLabel(row))} · ${inline(caseRecordRowText(row))}`);
    for (const proof of caseRecordSources(filing,row)) {
      lines.push(`  - [${inline(proof.label)}](<${proof.url}>)`,
        `  - 발췌 · ${inline(proof.excerpt)}`, `  - 위치 · \`${proof.xpath}\``, `  - SHA-256 · ${proof.sha256}`);
      if (proof.navigationXPath && proof.navigationXPath !== proof.xpath) lines.push(`  - 링크 시작 위치 · \`${proof.navigationXPath}\``);
    }
    if (row.key === "useBasis") lines.push("  - 공모자금 사용내역의 비교 열 · 조달금액, 사용금액", "");
  }
  if ("selectedAuthority" in filing) for (const label of filing.missingOriginals) {
    lines.push(`- ${inline(label)} · 이 접수의 원문 위치 미확인`);
  }
  const unconfirmed = caseRecordUnconfirmed(filing);
  if (unconfirmed.length) lines.push("", "## 미확인 항목", "", ...unconfirmed.map(check => `- ${check}`));
  const cp = cpRecordDraft(filing);
  if (cp) {
    lines.push("", "## 차기 CP 안내공시의 대외 인증 및 활동", "", `> ${cp.draft}`, "",
      `- ${cp.missing}`, `- [${inline(cp.application.label)}](<${cp.application.url}>)`,
      `- [공정거래위원회 고시 제12조](<${cp.rule}>)`);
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
        `  - PDF SHA-256 · ${notice.pdf.sha256}`,
        `- [정책브리핑에 게시된 같은 PDF ${notice.pdf.companyPage}쪽](<${kyongboFacilityFunding.agency.fscRepublication.pdfUrl}#page=${notice.pdf.companyPage}>)`);
    } else lines.push("- 조회 기준일까지 금융위 홈페이지 게시는 미확인입니다.");
    const reference = caseRecordFundingReference(filing,scope.asOf);
    if (reference) {
      lines.push("", "## 산업통상부 참고자료", "", `- 공개일 · ${reference.publishedOn}`);
      for (const proof of reference.proofs) {
        lines.push(`- [${inline(proof.label)}](<${proof.url}>)`, `  - 발췌 · ${inline(proof.excerpt)}`,
          `  - 위치 · \`${proof.xpath}\``, `  - 정규화한 원문 문단 SHA-256 · ${proof.paragraphSha256}`);
      }
      lines.push(`- [산업통상부 참고자료 PDF ${reference.pdf.companyPage}쪽](<${reference.pdf.url}>)`, `  - PDF SHA-256 · ${reference.pdf.sha256}`);
    }
    lines.push(`- ${kyongboFundingUnconfirmed}`);
  }
  if (includeMemo && current?.memo) {
    const fence = "~".repeat(Math.max(3,...(current.memo.match(/~+/gu) ?? []).map(run => run.length + 1)));
    lines.push("", "## 저장한 검토 메모", "", fence, current.memo, fence);
  }
  return lines.join("\n") + "\n";
}
