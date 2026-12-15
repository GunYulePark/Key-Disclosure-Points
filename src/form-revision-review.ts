import audit from "./form-revision-audit.json";

type FormFile = {url: string; sha256: string};
type FormClause = {title: string; page: number; endPage: number; textSha256: string; change: string};
type FormNotice = {id: string; title: string; publishedOn: string; effectiveOn: string; url: string};
type FormVersion = FormNotice & {topic: string; files: Record<"summary" | "redline" | "text", FormFile>; sections: Partial<Record<string, FormClause>>};
type FormReviewFailure = {requestedThrough:string;attemptedAt:string;reason:"source_unavailable"|"verification_failed"};
export type FormReview = {checkedThrough: string; versions: FormVersion[]; pending: FormNotice[];lastFailure?:FormReviewFailure};
export const bundledFormReview: FormReview = audit;

const date = /^(20\d{2})-\d{2}-\d{2}$/u;
const hex = /^[a-f\d]{64}$/u;
const noticeUrl = /^https:\/\/dart\.fss\.or\.kr\/info\/selectGuide\.do\?seqno=\d+$/u;
const attachmentUrl = /^https:\/\/www\.fss\.or\.kr\/fss\/cmmn\/file\/fileDown\.do\?atchFileId=[a-z\d]+&fileSn=[134]$/u;

function validNotice(item: FormNotice) {
  return item && typeof item.id === "string" && typeof item.title === "string" &&
    date.test(item.publishedOn) && date.test(item.effectiveOn) && noticeUrl.test(item.url);
}

export function validFormReview(input: unknown): input is FormReview {
  const review = input as FormReview | undefined;
  return !!review && date.test(review.checkedThrough) && Array.isArray(review.versions) && Array.isArray(review.pending) &&
    (review.lastFailure === undefined || !!review.lastFailure && date.test(review.lastFailure.requestedThrough) &&
      /^20\d{2}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+09:00$/u.test(review.lastFailure.attemptedAt) &&
      ["source_unavailable","verification_failed"].includes(review.lastFailure.reason)) &&
    review.pending.every(validNotice) && review.versions.every(version => validNotice(version) &&
      typeof version.topic === "string" && ["summary", "redline", "text"].every(key => {
        const file = version.files?.[key as keyof FormVersion["files"]];
        return file && attachmentUrl.test(file.url) && hex.test(file.sha256);
      }) && !!version.sections && Object.values(version.sections).every(item =>
      item && typeof item.title === "string" && Number.isInteger(item.page) && item.page >= 1 &&
      Number.isInteger(item.endPage) && item.endPage >= item.page && hex.test(item.textSha256) &&
      ["changed", "same", "baseline", "introduced"].includes(item.change)));
}

export const formReviewTopics = [
  {code: "3-4-2", label: "자기주식", href: "#changes-treasury-three"},
  {code: "7-3-6", label: "주주총회 의사록·표결", href: "#changes-agm-vote"},
  {code: "9-2-1", label: "임원 보수", href: "#changes-compensation"},
  {code: "12-2-1", label: "합병 등 가액", href: "#rules-merger-fair-value"},
  {code: "2-1-3", label: "공모가격 결정"},
];

export function formReviewAt(snapshot: FormReview, asOf: string, chosen?: string) {
  const cutoff = asOf < snapshot.checkedThrough ? asOf : snapshot.checkedThrough;
  const visible = snapshot.versions.filter(version => version.publishedOn <= cutoff)
    .sort((left, right) => left.effectiveOn.localeCompare(right.effectiveOn));
  const active = visible.filter(version => version.effectiveOn <= cutoff).at(-1);
  const selected = visible.find(version => version.id === chosen) ?? active ?? visible.at(-1);
  const prior = selected && visible.filter(version => version.effectiveOn < selected.effectiveOn).at(-1);
  const pending = snapshot.pending.filter(version => version.publishedOn <= cutoff);
  return {visible, active, selected, prior, pending};
}

export function formRuleImpact(code: string, version: FormVersion, prior?: FormVersion) {
  const clause = version.sections[code];
  const older = prior?.sections[code];
  if (!clause) return;
  return {clause, older,
    state: !older ? "비교 기준판" : clause.textSha256 === older.textSha256 ? "조문 일치" : "조문 변경",
    source: `${version.files.text.url}#page=${clause.page}`,
    priorSource: older && `${prior.files.text.url}#page=${older.page}`};
}
