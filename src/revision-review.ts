export type RevisionSource = {url: string; sha256: string; xpath: string; excerpt: string};
export type NoteSource = RevisionSource & {hasBody: boolean; tableRows: number};
export type RevisionChange = {
  field: string; order: string; reason: string; before: string; after: string;
  state: "verified_addition" | "unconfirmed"; table: RevisionSource;
  initialBody?: NoteSource | null; correctedBody?: NoteSource | null;
};
export type FilingRevision = {
  candidateId: string; company: "ckd" | "hold" | "kb"; receipt: string; title: string;
  publishedOn: string; periodEnd: string; fingerprint: string; state: "ready" | "unconfirmed"; firstSeenAt: string;
  evidence: {initialReceipt: string; initial: {url: string}; updated: {url: string}; changes: RevisionChange[]};
};
export type RevisionSnapshot = {
  schemaVersion: 1; start: string; through: string; lastAttemptAt: string; lastCompleteAt: string | null;
  listedCorrections: number; failures: {company: string; receipt?: string; stage: string; code: string}[];
  items: FilingRevision[];
};
export type ReviewNote = {id: string; receipt: string; fingerprint: string; outcome: "confirmed" | "follow_up"; memo: string; savedAt: string};

const receiptPattern = /^\d{14}$/;
const digestPattern = /^[a-f\d]{64}$/;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const reviewIdPattern = /^[a-f\d-]{36}$/;
const recordPrefix = "kdp.revision-review.v1.";
export const revisionCompanyNames = {ckd: "종근당", hold: "종근당홀딩스", kb: "경보제약"};
const object = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === "object" && !Array.isArray(value));
const string = (value: unknown): value is string => typeof value === "string";
const date = (value: unknown): value is string => string(value) && datePattern.test(value);
const datetime = (value: unknown): value is string => string(value) && Number.isFinite(Date.parse(value));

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

function source(value: unknown, receipt: string) {
  return object(value) && officialUrl(value.url, receipt, "/report/viewer.do") &&
    string(value.sha256) && digestPattern.test(value.sha256) && string(value.xpath) &&
    value.xpath.startsWith("/html/body/") && string(value.excerpt) && value.excerpt.length > 0;
}

function note(value: unknown, receipt: string) {
  return object(value) && source(value, receipt) && typeof value.hasBody === "boolean" &&
    typeof value.tableRows === "number" && Number.isInteger(value.tableRows) && value.tableRows >= 0;
}

function change(value: unknown, receipt: string, first: string) {
  if (!object(value) || !["verified_addition", "unconfirmed"].includes(String(value.state)) ||
      !["field", "order", "reason", "before", "after"].every(key => string(value[key]) && value[key]) ||
      !source(value.table, receipt) ||
      (value.initialBody != null && !note(value.initialBody, first)) ||
      (value.correctedBody != null && !note(value.correctedBody, receipt))) return false;
  if (value.state === "verified_addition") {
    return object(value.initialBody) && object(value.correctedBody) &&
      value.initialBody.hasBody === false && value.correctedBody.hasBody === true;
  }
  return true;
}

function filing(value: unknown, through: string): value is FilingRevision {
  if (!object(value) || !string(value.company) || !Object.hasOwn(revisionCompanyNames, value.company) ||
      !string(value.receipt) || !receiptPattern.test(value.receipt) || !string(value.candidateId) ||
      !value.candidateId.startsWith("filing-" + value.receipt + "-") || !string(value.title) ||
      !date(value.publishedOn) || !date(value.periodEnd) || value.periodEnd > value.publishedOn ||
      value.publishedOn > through || value.receipt.slice(0, 8) !== value.publishedOn.replaceAll("-", "") ||
      !datetime(value.firstSeenAt) || !string(value.fingerprint) || !digestPattern.test(value.fingerprint) ||
      !["ready", "unconfirmed"].includes(String(value.state)) || !object(value.evidence)) return false;
  const {initialReceipt, initial, updated, changes} = value.evidence;
  if (!string(initialReceipt) || !receiptPattern.test(initialReceipt) || initialReceipt === value.receipt ||
      initialReceipt.slice(0, 8) > value.receipt.slice(0, 8) ||
      !object(initial) || !object(updated) || !officialUrl(initial.url, initialReceipt, "/dsaf001/main.do") ||
      !officialUrl(updated.url, value.receipt, "/dsaf001/main.do") || !Array.isArray(changes) || !changes.length) return false;
  const receipt = value.receipt;
  return changes.every(item => change(item, receipt, initialReceipt)) &&
    (value.state !== "ready" || changes.every(item => item.state === "verified_addition"));
}

export function parseRevisionSnapshot(value: unknown): RevisionSnapshot {
  if (!object(value) || value.schemaVersion !== 1 || !date(value.start) || !date(value.through) ||
      value.start > value.through || !datetime(value.lastAttemptAt) ||
      (value.lastCompleteAt !== null && !datetime(value.lastCompleteAt)) ||
      typeof value.listedCorrections !== "number" || !Number.isInteger(value.listedCorrections) || value.listedCorrections < 0 ||
      !Array.isArray(value.items) || !Array.isArray(value.failures)) throw new Error("invalid_revision_snapshot");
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

export function revisionNotes(storage: Pick<Storage, "length" | "getItem" | "key">, receipt: string): ReviewNote[] {
  const notes: ReviewNote[] = [];
  for (let index = 0; index < storage.length; index++) {
    const key = storage.key(index);
    if (!key?.startsWith(recordPrefix + receipt + ".")) continue;
    try {
      const value: unknown = JSON.parse(storage.getItem(key) ?? "null");
      if (object(value) && value.receipt === receipt && string(value.fingerprint) && digestPattern.test(value.fingerprint) &&
          string(value.id) && reviewIdPattern.test(value.id) && key === recordPrefix + receipt + "." + value.fingerprint + "." + value.id &&
          (value.outcome === "confirmed" || value.outcome === "follow_up") &&
          string(value.memo) && datetime(value.savedAt)) notes.push(value as ReviewNote);
    } catch {
      continue;
    }
  }
  return notes.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

export function saveRevisionNote(storage: Pick<Storage, "setItem">, item: FilingRevision, snapshot: RevisionSnapshot,
  outcome: ReviewNote["outcome"], memo: string, now: string): ReviewNote {
  const current = snapshot.items.find(candidate => candidate.receipt === item.receipt);
  if (current !== item || !datetime(now) || !["confirmed", "follow_up"].includes(outcome) || memo.trim().length > 1000 ||
      (outcome === "confirmed" && (item.state !== "ready" ||
        snapshot.failures.some(p => p.company === item.company && (!p.receipt || p.receipt === item.receipt))))) {
    throw new Error("review_not_ready");
  }
  const note = {id: crypto.randomUUID(), receipt: item.receipt, fingerprint: item.fingerprint, outcome, memo: memo.trim(), savedAt: now};
  storage.setItem(recordPrefix + item.receipt + "." + item.fingerprint + "." + note.id, JSON.stringify(note));
  return note;
}
