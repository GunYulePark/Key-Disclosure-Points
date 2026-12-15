import type {chatQuery} from "./disclosure-library";
import type {DisclosureDecision} from "./disclosure-decisions";
import {revisionConflictEvidence} from "./correction-conflict";
import {kyongboCourtForRevision, kyongboCoverageForRevision, kyongboGazetteForRevision, kyongboInstitutionForRevision, latestKyongboSuspension} from "./kyongbo-suspension-status";
import {kyongboFundingForRevision} from "./kyongbo-facility-funding";
import {kyongboTradingForRevision} from "./kyongbo-trading-status";
import {acceptsInquiryFollowUpTopic, asksForLatestRevision, inquiryFollowUpIntent, inquiryFollowUpIssuer, matchesRevisionPublication, revisionFilingTopic, revisionPublicationScope} from "./revision-query-base.mjs";
import verifiedKindRows from "./revision-kind-rows.json";

export type RevisionSource = {url: string; sha256: string; xpath: string; excerpt: string};
export type InquiryFollowUpReport = {
  company: FilingRevision["company"]; receipt: string; title: string; publishedOn: string; amountWon: number;
  stage: RevisionSource; amount: RevisionSource; amountNote: RevisionSource; confirmation: RevisionSource; related: RevisionSource;
};
const kindRowKey = (receipt: string, digest: string, xpath: string) => [receipt, digest, xpath].join("\0");
const kindRows = new Map(verifiedKindRows.map(row => [kindRowKey(row.dartReceipt, row.dartSha256, row.dartXPath), row]));

export function matchingKindRevisionRow(source: RevisionSource) {
  try {
    const url = new URL(source.url);
    const [receipt, ...others] = url.searchParams.getAll("rcpNo");
    if (url.origin === "https://dart.fss.or.kr" && url.pathname === "/report/viewer.do" && receipt && !others.length) {
      return kindRows.get(kindRowKey(receipt, source.sha256, source.xpath));
    }
  } catch {
    return undefined;
  }
}

export function revisionKindPublishedAt(item: FilingRevision) {
  for (const {table} of item.evidence.changes) {
    const original = matchingKindRevisionRow(table);
    if (original?.dartReceipt === item.receipt && original.kindPublishedAt) return original.kindPublishedAt;
  }
}

export type NoteSource = RevisionSource & {hasBody: boolean; tableRows: number};
type DatedRevisionSource = {date: string; source: RevisionSource};
export type AttachmentProof = {
  initialMenu: RevisionSource; currentMenu: RevisionSource; initialCount: number; currentCount: number;
  postedOn?: string; sameDayAmbiguous?: boolean; viewer?: RevisionSource; assetUrl?: string; assetSha256?: string;
};
type RevisionSupportingRow = {
  field: string; label: string; correction?: RevisionSource; correctedBody: RevisionSource; initialBody?: RevisionSource;
};
export type RevisionChange = {
  field: string; order?: string; reason: string; before: string; after: string;
  scope?: "separate_financial_notes" | "business_suspension" | "facility_investment" | "treasury_attachment" | "treasury_body" |
    "executive_pay_total" | "business_purpose" | "agm_vote_hours" | "inquiry_reference" | "xbrl_metadata";
  displayBefore?: string; displayAfter?: string;
  state: "verified_addition" | "verified_update" | "verified_attachment" | "unconfirmed"; table: RevisionSource;
  initialBody?: NoteSource | null; correctedBody?: NoteSource | null;
  attachment?: AttachmentProof;
  supportingRows?: RevisionSupportingRow[];
  statementNote?: RevisionSource;
};
export type FilingRevision = {
  candidateId: string; company: "ckd" | "hold" | "kb"; receipt: string; title: string;
  publishedOn: string; periodEnd: string | null; fiscalCycle?: string;
  fingerprint: string; state: "ready" | "unconfirmed"; firstSeenAt: string;
  evidence: {initialReceipt: string; initial: {url: string}; updated: {url: string};
    prior?: {receipt: string; url: string}; subsidiary?: "kb"; changes: RevisionChange[];
    referenceDateMismatch?: DatedRevisionSource; investmentDeadline?: DatedRevisionSource;
    initialDateNotation?: {reported: string; source: RevisionSource};
    inquiryFollowUp?: {request: string; reports: InquiryFollowUpReport[]}};
};

export function availableInquiryReports(item: FilingRevision, asOf?: string, includeOtherIssuers = false) {
  return (item.evidence.inquiryFollowUp?.reports ?? []).filter(report =>
    (!asOf || report.publishedOn <= asOf) && (includeOtherIssuers || report.company === item.company));
}

export type InquiryReviewMode = "none" | "final" | "direct" | "amount" | "full";

export function inquiryReviewMode(question: string, exactReceipt = false): InquiryReviewMode {
  const intent = inquiryFollowUpIntent(question, exactReceipt);
  return intent?.amount ? "amount" : intent?.report ? "direct" : intent?.final ? "final" : exactReceipt ? "direct" : "none";
}

function followUpReviewKey(item: FilingRevision, through: string) {
  const followup = item.evidence.inquiryFollowUp;
  if (followup) {
    const market = item.company === "kb" ? kyongboTradingForRevision(item.receipt,through).filter(row => row.publishedOn > item.publishedOn) : [];
    return [followup.request, ...followup.reports.map(report => `${report.company}:${report.receipt}:${report.stage.sha256}`).sort(),
      ...new Set(market.map(row => `exchange:${row.receipt}:${row.source.sha256}`))].join("|");
  }
  const suspension = item.company === "kb" && latestKyongboSuspension(item.receipt, through);
  const court = kyongboCourtForRevision(item.receipt, through);
  const notices = kyongboInstitutionForRevision(item.receipt,through);
  const coverage = kyongboCoverageForRevision(item.receipt,through);
  const gazette = kyongboGazetteForRevision(item.receipt,through);
  const funding = kyongboFundingForRevision(item.receipt,through);
  if (suspension || court.length || notices.length || coverage.length || funding.length) return "periodic:" + [
    ...(suspension ? [`${suspension.receipt}:${suspension.sha256}`] : []),
    ...court.map(row => `${row.receipt}:${row.source.sha256}`),
    ...notices.map(notice => `notice:${notice.id}:${notice.contentSha256}`),
    ...coverage.map(attachment => `attachment:${attachment.documentId}:${attachment.sha256}`),
    ...(gazette ? [`gazette:${gazette.rule.source.sha256}:${gazette.product.source.sha256}`] : []),
    ...funding.map(entry => entry.key),
  ].join("|");
  const conflicts = revisionConflictEvidence(item, through);
  const periodSources = new Set(conflicts?.correctionComparisons?.flatMap(entry => entry.corroboration.flatMap(source =>
    source.scope === "later-period" && source.proof ? [`${new URL(source.proof.url).searchParams.get("rcpNo")}:${source.proof.sha256}`] : [])));
  if (periodSources.size) return "periodic:" + [...periodSources].sort().join("|");
}
export type RevisionSnapshot = {
  schemaVersion: 1; start: string; through: string; lastAttemptAt: string; lastCompleteAt: string | null;
  listedCorrections: number; failures: {company: string; receipt?: string; stage: string; code: string}[];
  items: FilingRevision[];
  searchFingerprint?: string;
  collectionAttempt?: {state: "refreshing" | "failed"; through: string; startedAt: string; sourceFailures?: number};
};
export type ReviewNote = {id: string; receipt: string; fingerprint: string; outcome: "confirmed" | "follow_up" | "follow_up_confirmed"; memo: string; savedAt: string;
  asOf?: string; inquiryKey?: string; followUpKey?: string};
export const reviewFilterNames = {
  pending: "검토 대기", needs_source: "원문 확인 필요", follow_up: "추가 확인 기록",
  confirmed: "원문 대조 완료", earlier: "이전 근거의 기록", related: "이전 검토의 후속 정정",
  inquiry: "별도 후속 공시 검토 필요",
};
export const reviewNoteLabels = {
  confirmed:reviewFilterNames.confirmed, follow_up:reviewFilterNames.follow_up, follow_up_confirmed:"후속 원문 대조 완료",
};
type ReviewFilter = keyof typeof reviewFilterNames;
export type RevisionReviewLocation = {receipt?: string; asOf?: string; company?: FilingRevision["company"]; review?: ReviewFilter};
export type RevisionEvidenceQuery = RevisionReviewLocation & {
  reportPeriod?: string; reportYear?: string; suspension?: boolean; investment?: boolean; payTotal?: boolean; businessPurpose?: boolean;
  agmVoteHours?: boolean; inquiryReference?: boolean; xbrlMetadata?: boolean; fiscalCycle?: string; companies?: FilingRevision["company"][];
  titlePeriodEnds?: string[]; invalidReportTitlePeriod?: boolean;
  publicationDates?: string[] | null; preferLatest?: boolean;
  inquiryReceipt?: boolean; unrelatedInquiryTopic?: boolean;
};

const reportPeriods: Record<string, string> = {"사업": "12-31", "반기": "06-30", "1분기": "03-31", "3분기": "09-30"};

export function collectedRevisionQuery(scope: ReturnType<typeof chatQuery>, decision?: DisclosureDecision): RevisionEvidenceQuery | undefined {
  const {cutoff} = scope;
  if (scope.correctionHistoryLookup || scope.externalCompanies.length || scope.receipts.length > 1 ||
      (cutoff.state !== "dated" && cutoff.state !== "none")) return;
  const filingTopic = revisionFilingTopic(cutoff.text);
  const company = scope.correctionIssuer ?? (scope.companies.length === 1 ? scope.companies[0] : undefined);
  const asOf = cutoff.state === "dated" ? cutoff.date : undefined;
  if (inquiryFollowUpIssuer(scope.receipts[0])) {
    return {receipt: scope.receipts[0], company, companies: company ? undefined : scope.companies,
      publicationDates: revisionPublicationScope(cutoff.text), asOf, inquiryReceipt: true,
      unrelatedInquiryTopic: Boolean(scope.titlePeriods.length || scope.periods.length || !acceptsInquiryFollowUpTopic(cutoff.text))};
  }
  const payTotal = filingTopic === "pay_total";
  const businessPurpose = filingTopic === "business_purpose";
  const agmVoteHours = filingTopic === "agm_vote_hours";
  const inquiryReference = filingTopic === "inquiry_reference";
  const inquiryIntent = inquiryFollowUpIntent(cutoff.text);
  const inquiryFollowUp = Boolean(inquiryIntent?.report || inquiryIntent?.final);
  const xbrlMetadata = filingTopic === "xbrl_metadata";
  const verifiedRevisionTopic = payTotal || businessPurpose || agmVoteHours || inquiryReference || xbrlMetadata;
  const needsCollectedRevision = inquiryFollowUp || !decision || (scope.correctionConflictLookup && !decision.evidenceIds.length) ||
    (verifiedRevisionTopic && !decision.details.some(detail => detail.source));
  if (!needsCollectedRevision || !(inquiryFollowUp || /정정표|정정본|정정\s*(?:공시|내역|이력|항목)|내용.{0,8}정정/u.test(cutoff.text) ||
      verifiedRevisionTopic && /정정/u.test(cutoff.text))) return;

  const reportPeriod = !scope.titlePeriods.length && scope.periods.length === 1 ? reportPeriods[scope.periods[0]] : undefined;
  const titlePeriodEnds = scope.titlePeriods.flatMap(period => period.periodEnd ? [period.periodEnd] : []);
  const invalidReportTitlePeriod = scope.titlePeriods.some(period => !period.periodEnd);
  const suspension = filingTopic === "suspension";
  const investment = filingTopic === "investment";
  const reportYear = reportPeriod ? /(?<!\d)(20\d{2})\s*년\s*(?:[1-4]\s*분기|반기|사업보고서|연간)/u.exec(cutoff.text)?.[1]
    : agmVoteHours ? /(?<!\d)(20\d{2})\s*년\s*결산/u.exec(cutoff.text)?.[1] : undefined;
  const fiscalCycle = agmVoteHours ? /제\s*(\d+)\s*기/u.exec(cutoff.text)?.[1] : undefined;
  if (scope.receipts.length === 1 && (scope.companies.length <= 1 || company) ||
      company && (reportPeriod || scope.titlePeriods.length || suspension || investment || verifiedRevisionTopic) ||
      agmVoteHours && scope.companies.length > 1 && !scope.receipts.length) {
    return {receipt: scope.receipts[0], company, reportPeriod, reportYear, titlePeriodEnds, invalidReportTitlePeriod, suspension, investment,
      payTotal, businessPurpose, agmVoteHours, inquiryReference, xbrlMetadata, fiscalCycle,
      ...(agmVoteHours && !company && {companies: scope.companies}),
      publicationDates: revisionPublicationScope(cutoff.text), preferLatest: asksForLatestRevision(cutoff.text),
      asOf};
  }
}

const receiptPattern = /^\d{14}$/;
const digestPattern = /^[a-f\d]{64}$/;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const reviewIdPattern = /^[a-f\d-]{36}$/;
const recordPrefix = "kdp.revision-review.v1.";
const reviewPath = "#changes-revision-review";
export const revisionCompanyNames = {ckd: "종근당", hold: "종근당홀딩스", kb: "경보제약"};
const object = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === "object" && !Array.isArray(value));
const string = (value: unknown): value is string => typeof value === "string";
const date = (value: unknown): value is string => string(value) && datePattern.test(value) && Number.isFinite(Date.parse(value)) &&
  new Date(value).toISOString().slice(0, 10) === value;
const datetime = (value: unknown): value is string => string(value) && Number.isFinite(Date.parse(value));

export function revisionReviewHref({receipt, asOf, company, review}: RevisionReviewLocation = {}) {
  const parameters = new URLSearchParams();
  if (asOf) parameters.set("asOf", asOf);
  if (company) parameters.set("company", company);
  if (review) parameters.set("review", review);
  const query = parameters.toString();
  return reviewPath + (receipt ? "/" + receipt : "") + (query ? "?" + query : "");
}

export function revisionReviewLocation(hash: string): RevisionReviewLocation | "invalid" | undefined {
  if (hash !== reviewPath && !hash.startsWith(reviewPath + "/") && !hash.startsWith(reviewPath + "?")) return;
  const [path, query, ...rest] = hash.split("?");
  const receipt = path.slice(reviewPath.length + 1) || undefined;
  const parameters = new URLSearchParams(query);
  const asOf = parameters.get("asOf") ?? undefined;
  const company = parameters.get("company") ?? undefined;
  const review = parameters.get("review") as ReviewFilter | null;
  if (rest.length || (path !== reviewPath && (!receipt || !receiptPattern.test(receipt))) ||
      [...parameters].some(([key]) => !["asOf", "company", "review"].includes(key) || parameters.getAll(key).length !== 1) ||
      (asOf !== undefined && !date(asOf)) || (company !== undefined && !Object.hasOwn(revisionCompanyNames, company)) ||
      (review !== null && !Object.hasOwn(reviewFilterNames, review))) return "invalid";
  return {receipt, asOf, company: company as FilingRevision["company"] | undefined, ...(review && {review})};
}

export function revisionSelection(snapshot: RevisionSnapshot, {receipt, asOf, company}: RevisionReviewLocation) {
  const items = snapshot.items.filter(item => (!asOf || item.publishedOn <= asOf) && (!company || item.company === company));
  const selected = receipt ? items.find(item => item.receipt === receipt) : items[0];
  return {items, selected, historical: Boolean(asOf && asOf < snapshot.through)};
}

export function revisionWorkState(item: FilingRevision, snapshot: RevisionSnapshot, notes: ReviewNote[], stale: boolean) {
  const sameEvidence = notes.filter(note => note.fingerprint === item.fingerprint);
  const current = sameEvidence.find(note => note.outcome !== "follow_up_confirmed");
  const followUpNote = sameEvidence[0]?.outcome === "follow_up_confirmed" ? sameEvidence[0] : undefined;
  const earlier = notes.some(note => note.fingerprint !== item.fingerprint);
  const needsSource = snapshot.failures.some(problem => problem.company === item.company &&
    (!problem.receipt || problem.receipt === item.receipt));
  const upToDate = !needsSource && !stale && !snapshot.collectionAttempt;
  const mayConfirm = item.state === "ready" && upToDate;
  const followUpKey = followUpReviewKey(item, snapshot.through);
  const checkedKey = followUpNote?.followUpKey ?? (current?.outcome === "confirmed" ? current.followUpKey ?? current.inquiryKey : undefined);
  const followUpPending = Boolean(followUpKey && checkedKey !== followUpKey);
  const status: Exclude<ReviewFilter, "earlier" | "related" | "inquiry"> =
    current?.outcome === "confirmed" || current?.outcome === "follow_up" ? current.outcome : mayConfirm ? "pending" : "needs_source";
  return {current, followUpNote, earlier, mayConfirm, status, followUpPending, followUpKey, mayConfirmFollowUp: Boolean(followUpKey) && upToDate};
}

export function relatedRevisionVersions(item: FilingRevision, visible: FilingRevision[]) {
  return visible.filter(candidate => candidate.receipt !== item.receipt && candidate.company === item.company &&
    candidate.periodEnd === item.periodEnd && candidate.evidence.initialReceipt === item.evidence.initialReceipt &&
    candidate.evidence.subsidiary === item.evidence.subsidiary)
    .sort((left, right) => right.publishedOn.localeCompare(left.publishedOn) || right.receipt.localeCompare(left.receipt));
}

export function previousRevisionReviews(item: FilingRevision, family: FilingRevision[], notes: ReadonlyMap<string, ReviewNote[]>) {
  const time = revisionKindPublishedAt(item);
  return family.flatMap(prior => {
    if (prior.publishedOn > item.publishedOn) return [];
    if (prior.publishedOn === item.publishedOn) {
      const priorTime = revisionKindPublishedAt(prior);
      if (!time || !priorTime || priorTime >= time) return [];
    }
    const note = notes.get(prior.receipt)?.find(record => record.receipt === prior.receipt &&
      record.fingerprint === prior.fingerprint && record.outcome !== "follow_up_confirmed");
    return note ? [{item: prior, note}] : [];
  });
}

export function findRevisionEvidence(snapshot: RevisionSnapshot, query: RevisionEvidenceQuery) {
  if (query.inquiryReceipt || query.invalidReportTitlePeriod) return [];
  const matches = snapshot.items.filter(item => (!query.asOf || item.publishedOn <= query.asOf) &&
    (!query.company || item.company === query.company) && (!query.receipt || item.receipt === query.receipt) &&
    (!query.companies?.length || query.companies.includes(item.company)) &&
    (!query.fiscalCycle || item.fiscalCycle === query.fiscalCycle) &&
    (query.publicationDates === undefined || matchesRevisionPublication(item.publishedOn, query.publicationDates)) &&
    (!query.reportYear || (item.periodEnd?.startsWith(query.reportYear + "-") ?? false)) &&
    (!query.reportPeriod || (item.periodEnd?.endsWith("-" + query.reportPeriod) ?? false)) &&
    (!query.titlePeriodEnds?.length || item.periodEnd !== null && query.titlePeriodEnds.includes(item.periodEnd)) &&
    (!query.suspension || item.evidence.changes.some(change => change.scope === "business_suspension") ||
      item.title.replaceAll(" ", "").includes("주요사항보고서(영업정지)")) &&
    (!query.investment || item.evidence.changes.some(change => change.scope === "facility_investment")) &&
    (!query.payTotal || item.evidence.changes.some(change => change.scope === "executive_pay_total")) &&
    (!query.businessPurpose || item.evidence.changes.some(change => change.scope === "business_purpose")) &&
    (!query.agmVoteHours || item.evidence.changes.some(change => change.scope === "agm_vote_hours")) &&
    (!query.inquiryReference || item.evidence.changes.some(change => change.scope === "inquiry_reference")) &&
    (!query.xbrlMetadata || item.evidence.changes.some(change => change.scope === "xbrl_metadata")));
  if (query.preferLatest && matches.length > 1 && new Set(matches.map(item => item.evidence.initialReceipt)).size === 1) {
    return matches.sort((a, b) => b.receipt.localeCompare(a.receipt)).slice(0, 1);
  }
  return matches;
}

export function findInquiryFollowUpEvidence(snapshot: RevisionSnapshot, query: RevisionEvidenceQuery) {
  if (!query.inquiryReceipt || !query.receipt || query.unrelatedInquiryTopic) return;
  const issuer = inquiryFollowUpIssuer(query.receipt);
  if (!issuer) return;
  const matches = snapshot.items.flatMap(item => availableInquiryReports(item, query.asOf ?? snapshot.through, true)
    .filter(report => report.receipt === query.receipt && report.company === issuer && (!query.company || report.company === query.company) &&
      (!query.companies?.length || query.companies.includes(report.company)) &&
      (query.publicationDates === undefined || matchesRevisionPublication(report.publishedOn, query.publicationDates)))
    .map(report => ({item, report})));
  if (matches.length === 1) return matches[0];
}

export async function loadRevisionSnapshot(signal: AbortSignal) {
  const url = new URL("./data/disclosure-revisions.json", document.baseURI);
  const response = await fetch(url, {signal, cache: "no-store"});
  if (!response.ok) throw new Error("revision_snapshot_unavailable");
  return parseRevisionSnapshot(await response.json());
}

export function revisionAttemptMessage(snapshot: RevisionSnapshot) {
  const attempt = snapshot.collectionAttempt;
  if (!attempt) return;
  return attempt.state === "refreshing" ? `${attempt.through}까지의 공시를 확인 중입니다. 기존에 검증한 근거를 표시합니다.`
    : `${attempt.through}까지의 조회를 완료하지 못했습니다. ${snapshot.through}까지 검증한 근거를 표시합니다.`;
}

function officialUrl(value: unknown, receipt: string, pathname: string) {
  if (!string(value)) return false;
  try {
    const url = new URL(value);
    const ids = url.searchParams.getAll("rcpNo");
    return url.origin === "https://dart.fss.or.kr" && !url.username && !url.password && url.pathname === pathname &&
      ids.length === 1 && ids[0] === receipt;
  } catch {
    return false;
  }
}

function source(value: unknown, receipt: string, pathname = "/report/viewer.do") {
  return object(value) && officialUrl(value.url, receipt, pathname) &&
    string(value.sha256) && digestPattern.test(value.sha256) && string(value.xpath) &&
    value.xpath.startsWith("/html/body/") && string(value.excerpt) && value.excerpt.length > 0;
}

export function revisionAttachmentMenuSource(original: RevisionSource): RevisionSource {
  const url = new URL(original.url);
  url.hash = "att";
  return {...original,url:url.href};
}

function inquiryFollowUp(value: unknown, company: string, correction: string, through: string) {
  if (!object(value) || !string(value.request) || !receiptPattern.test(value.request) ||
      value.request.slice(0, 8) >= correction.replaceAll("-", "") || !Array.isArray(value.reports) || !value.reports.length ||
      value.reports.length > Object.keys(revisionCompanyNames).length) return false;
  const reports = value.reports;
  return reports.every(report => {
    if (!object(report) || !string(report.company) || !Object.hasOwn(revisionCompanyNames, report.company) ||
        !string(report.receipt) || !receiptPattern.test(report.receipt) || !string(report.title) || !report.title.trim() ||
        !date(report.publishedOn) || report.publishedOn <= correction || report.publishedOn > through ||
        report.receipt.slice(0, 8) !== report.publishedOn.replaceAll("-", "") || typeof report.amountWon !== "number" ||
        !Number.isSafeInteger(report.amountWon) || report.amountWon <= 0) return false;
    const receipt = report.receipt;
    return [report.stage, report.amount, report.amountNote, report.confirmation, report.related]
      .every(original => source(original, receipt));
  }) &&
    reports.filter(report => report.company === company).length === 1 &&
    new Set(reports.map(report => report.company)).size === reports.length &&
    new Set(reports.map(report => report.receipt)).size === reports.length;
}

function note(value: unknown, receipt: string) {
  return object(value) && source(value, receipt) && typeof value.hasBody === "boolean" &&
    typeof value.tableRows === "number" && Number.isInteger(value.tableRows) && value.tableRows >= 0;
}

function attachment(value: unknown, receipt: string, first: string) {
  if (!object(value) || !source(value.initialMenu, first, "/dsaf001/main.do") ||
      !source(value.currentMenu, receipt, "/dsaf001/main.do") ||
      ![value.initialCount, value.currentCount].every(x => typeof x === "number" && Number.isInteger(x) && x >= 0) ||
      (value.postedOn !== undefined && (!date(value.postedOn) || value.postedOn.replaceAll("-", "") > receipt.slice(0, 8))) ||
      (value.sameDayAmbiguous !== undefined && typeof value.sameDayAmbiguous !== "boolean")) return false;
  if (value.viewer === undefined) return value.assetUrl === undefined && value.assetSha256 === undefined;
  if (!object(value.viewer) || !source(value.viewer, first) || !string(value.viewer.url) || !string(value.assetUrl) ||
      !string(value.assetSha256) || !digestPattern.test(value.assetSha256)) return false;
  try {
    const doc = new URL(value.viewer.url).searchParams.getAll("dcmNo");
    const url = new URL(value.assetUrl);
    const ids = url.searchParams.getAll("dcmNo");
    return url.origin === "https://dart.fss.or.kr" && url.pathname === "/report/download.do" &&
      !url.username && !url.password && ids.length === 1 && doc.length === 1 && ids[0] === doc[0];
  } catch {
    return false;
  }
}

function change(value: unknown, receipt: string, previous: string, first: string) {
  if (!object(value) || !["verified_addition", "verified_update", "verified_attachment", "unconfirmed"].includes(String(value.state)) ||
      !["field", "reason", "before", "after"].every(key => string(value[key]) && value[key]) ||
      (value.order !== undefined && !string(value.order)) ||
      (value.scope !== undefined &&
        !["separate_financial_notes", "business_suspension", "facility_investment", "treasury_attachment", "treasury_body",
          "executive_pay_total", "business_purpose", "agm_vote_hours", "inquiry_reference", "xbrl_metadata"].includes(String(value.scope))) ||
      (value.displayBefore !== undefined && !string(value.displayBefore)) ||
      (value.displayAfter !== undefined && !string(value.displayAfter)) ||
      !source(value.table, receipt) ||
      (value.statementNote !== undefined && (value.scope !== "xbrl_metadata" || !source(value.statementNote, receipt))) ||
      (value.scope === "xbrl_metadata" && (!value.statementNote || value.state !== "unconfirmed")) ||
      (value.initialBody != null && !note(value.initialBody, previous)) ||
      (value.correctedBody != null && !note(value.correctedBody, receipt)) ||
      (value.attachment !== undefined && (value.scope !== "treasury_attachment" || !attachment(value.attachment, receipt, first)))) return false;
  if (value.supportingRows !== undefined && (!["business_purpose", "agm_vote_hours", "inquiry_reference"].includes(String(value.scope)) ||
      !Array.isArray(value.supportingRows) ||
      !value.supportingRows.every(row => object(row) && string(row.field) && string(row.label) &&
        (row.correction === undefined || source(row.correction, receipt)) && source(row.correctedBody, receipt) &&
        (row.initialBody === undefined || source(row.initialBody, previous))) ||
      new Set(value.supportingRows.map(row => row.field)).size !== value.supportingRows.length)) return false;
  if (value.state === "verified_addition") {
    return object(value.initialBody) && object(value.correctedBody) &&
      value.initialBody.hasBody === false && value.correctedBody.hasBody === true;
  }
  if (value.state === "verified_update") {
    return (value.scope === "business_suspension" || value.scope === "facility_investment" || value.scope === "executive_pay_total" ||
      value.scope === "business_purpose" || value.scope === "agm_vote_hours" || value.scope === "inquiry_reference") &&
      object(value.initialBody) && object(value.correctedBody) &&
      value.initialBody.hasBody === true && value.correctedBody.hasBody === true;
  }
  if (value.state === "verified_attachment") {
    return object(value.attachment) && value.attachment.initialCount === 0 && value.attachment.currentCount === 1 &&
      value.attachment.postedOn === `${receipt.slice(0, 4)}-${receipt.slice(4, 6)}-${receipt.slice(6, 8)}` &&
      first.slice(0, 8) < receipt.slice(0, 8) &&
      value.attachment.sameDayAmbiguous === false && object(value.attachment.viewer);
  }
  return true;
}

function filing(value: unknown, through: string): value is FilingRevision {
  if (!object(value) || !string(value.company) || !Object.hasOwn(revisionCompanyNames, value.company) ||
      !string(value.receipt) || !receiptPattern.test(value.receipt) || !string(value.candidateId) ||
      !value.candidateId.startsWith("filing-" + value.receipt + "-") || !string(value.title) ||
      !date(value.publishedOn) || (value.periodEnd !== null && (!date(value.periodEnd) || value.periodEnd > value.publishedOn)) ||
      (value.fiscalCycle !== undefined && (!string(value.fiscalCycle) || !/^\d{1,4}$/.test(value.fiscalCycle))) ||
      value.publishedOn > through || value.receipt.slice(0, 8) !== value.publishedOn.replaceAll("-", "") ||
      !datetime(value.firstSeenAt) || !string(value.fingerprint) || !digestPattern.test(value.fingerprint) ||
      !["ready", "unconfirmed"].includes(String(value.state)) || !object(value.evidence)) return false;
  const {initialReceipt, initial, prior, subsidiary, updated, changes, referenceDateMismatch, investmentDeadline} = value.evidence;
  if (!string(initialReceipt) || !receiptPattern.test(initialReceipt) || initialReceipt === value.receipt ||
      initialReceipt.slice(0, 8) > value.receipt.slice(0, 8) ||
      !object(initial) || !object(updated) || !officialUrl(initial.url, initialReceipt, "/dsaf001/main.do") ||
      !officialUrl(updated.url, value.receipt, "/dsaf001/main.do") || !Array.isArray(changes) || !changes.length) return false;
  const receipt = value.receipt;
  const notation = value.evidence.initialDateNotation;
  const followUp = value.evidence.inquiryFollowUp;
  if (followUp !== undefined && (!changes.some(item => object(item) && item.scope === "inquiry_reference") ||
      !inquiryFollowUp(followUp, value.company, value.publishedOn, through))) return false;
  if (notation !== undefined && (!value.periodEnd || !object(notation) || !string(notation.reported) ||
      !notation.reported.trim() || !source(notation.source, receipt))) return false;
  if (prior !== undefined && (!object(prior) || !string(prior.receipt) || !receiptPattern.test(prior.receipt) ||
      prior.receipt.slice(0, 8) >= receipt.slice(0, 8) || !officialUrl(prior.url, prior.receipt, "/dsaf001/main.do"))) return false;
  if (subsidiary !== undefined && (value.company !== "hold" || subsidiary !== "kb" || value.periodEnd !== null)) return false;
  if (referenceDateMismatch !== undefined || investmentDeadline !== undefined) {
    if (value.periodEnd !== null || !changes.every(item => object(item) && item.scope === "facility_investment")) return false;
    if (referenceDateMismatch !== undefined && (value.state !== "unconfirmed" || !object(referenceDateMismatch) ||
        !date(referenceDateMismatch.date) || !source(referenceDateMismatch.source, receipt))) return false;
    if (investmentDeadline !== undefined && (!object(investmentDeadline) ||
        !date(investmentDeadline.date) || !source(investmentDeadline.source, receipt))) return false;
  }
  const previous = object(prior) && string(prior.receipt) ? prior.receipt : initialReceipt;
  return changes.every(item => change(item, receipt, previous, initialReceipt)) &&
    (Boolean(prior) || changes.every(item => item.state !== "verified_update" ||
      item.scope === "executive_pay_total" || item.scope === "business_purpose" || item.scope === "agm_vote_hours" ||
      item.scope === "inquiry_reference")) &&
    (value.state !== "ready" || changes.every(item => item.state !== "unconfirmed"));
}

export function parseRevisionSnapshot(value: unknown): RevisionSnapshot {
  if (!object(value) || value.schemaVersion !== 1 || !date(value.start) || !date(value.through) ||
      value.start > value.through || !datetime(value.lastAttemptAt) ||
      (value.lastCompleteAt !== null && !datetime(value.lastCompleteAt)) ||
      typeof value.listedCorrections !== "number" || !Number.isInteger(value.listedCorrections) || value.listedCorrections < 0 ||
      (value.searchFingerprint !== undefined && (!string(value.searchFingerprint) || !digestPattern.test(value.searchFingerprint))) ||
      !Array.isArray(value.items) || !Array.isArray(value.failures)) throw new Error("invalid_revision_snapshot");
  const attempt = value.collectionAttempt;
  if (attempt !== undefined && (!object(attempt) || !["refreshing", "failed"].includes(String(attempt.state)) ||
      !date(attempt.through) || !datetime(attempt.startedAt) ||
      (attempt.sourceFailures !== undefined && (typeof attempt.sourceFailures !== "number" ||
        !Number.isInteger(attempt.sourceFailures) || attempt.sourceFailures < 0)))) throw new Error("invalid_revision_snapshot");
  const through = value.through;
  if (value.items.some(item => !filing(item, through)) ||
      new Set(value.items.map(item => item.receipt)).size !== value.items.length ||
      value.failures.some(problem => !object(problem) || !string(problem.company) ||
        !Object.hasOwn(revisionCompanyNames, problem.company) || !string(problem.stage) || !string(problem.code) ||
        (problem.receipt !== undefined && (!string(problem.receipt) || !receiptPattern.test(problem.receipt))))) {
    throw new Error("invalid_revision_snapshot");
  }
  return value as unknown as RevisionSnapshot;
}

export function revisionNotes(storage: Pick<Storage, "length" | "getItem" | "key">, receipt: string, asOf?: string): ReviewNote[] {
  const notes: ReviewNote[] = [];
  for (let index = 0; index < storage.length; index++) {
    const key = storage.key(index);
    if (!key?.startsWith(recordPrefix + receipt + ".")) continue;
    try {
      const value: unknown = JSON.parse(storage.getItem(key) ?? "null");
      if (object(value) && value.receipt === receipt && string(value.fingerprint) && digestPattern.test(value.fingerprint) &&
          string(value.id) && reviewIdPattern.test(value.id) && key === recordPrefix + receipt + "." + value.fingerprint + "." + value.id &&
          string(value.outcome) && Object.hasOwn(reviewNoteLabels,value.outcome) && value.asOf === asOf &&
          (asOf === undefined || date(asOf) && value.outcome === "follow_up") &&
          (value.inquiryKey === undefined || value.outcome === "confirmed" && string(value.inquiryKey) && value.inquiryKey.length <= 300) &&
          (value.followUpKey === undefined ? value.outcome !== "follow_up_confirmed" : value.outcome !== "follow_up" &&
            string(value.followUpKey) && value.followUpKey.length <= 768) &&
          string(value.memo) && datetime(value.savedAt)) notes.push(value as ReviewNote);
    } catch {
      continue;
    }
  }
  return notes.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

export function saveRevisionNote(storage: Pick<Storage, "setItem">, item: FilingRevision, snapshot: RevisionSnapshot,
  outcome: ReviewNote["outcome"], memo: string, now: string, asOf?: string): ReviewNote {
  const current = snapshot.items.find(candidate => candidate.receipt === item.receipt);
  const work = revisionWorkState(item,snapshot,[],false);
  if (current !== item || !datetime(now) || !Object.hasOwn(reviewNoteLabels,outcome) || memo.trim().length > 1000 ||
      asOf !== undefined && (!date(asOf) || asOf < item.publishedOn || asOf >= snapshot.through || outcome !== "follow_up") ||
      outcome === "confirmed" && !work.mayConfirm || outcome === "follow_up_confirmed" && !work.mayConfirmFollowUp) {
    throw new Error("review_not_ready");
  }
  const followUpKey = outcome === "follow_up" ? undefined : work.followUpKey;
  const note = {id: crypto.randomUUID(), receipt: item.receipt, fingerprint: item.fingerprint, outcome, memo: memo.trim(), savedAt: now,
    ...(asOf && {asOf}), ...(followUpKey && {followUpKey})};
  storage.setItem(recordPrefix + item.receipt + "." + item.fingerprint + "." + note.id, JSON.stringify(note));
  return note;
}
