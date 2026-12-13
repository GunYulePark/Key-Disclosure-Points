import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import test from "node:test";
import {checkReviewReportFiles} from "../scripts/check-review-report-files.mjs";

const receipt = "20261022000477";
const asOf = "2026-12-12";
const source = `https://dart.fss.or.kr/report/viewer.do?rcpNo=${receipt}&dcmNo=11624610#:~:text=%EC%A0%95%EC%A0%95`;
const exactRow = "/html/body/table[1]/tbody/tr[2]";
const evidence = `- 조회 기준일 · ${asOf}

## 원문 근거

- [판본의 정정표](<${source}>)
  - 위치 · ${exactRow}
`;
const note = "검증 메모\n~~~\n원문 위치 확인";
const revision = `# 종근당 반기보고서 정정 검토

- 정정 접수 · ${receipt} (2026-10-22)
${evidence.replace(exactRow,"/html/body/table\\[1\\]/tbody/tr\\[2\\]")}
## 이 근거의 검토 기록

- 저장 시각 · 2026-12-13T04:00:00.000Z
- 기록 상태 · 추가 확인
`;
const revisedWithNote = revision + "\n~~~~\n" + note + "\n~~~~\n";
const encode = value => Buffer.from(value,"utf-8");
const scope = {receipt,asOf};

test("checks two UTF-8 revision files and ignores Markdown syntax inside the opted-in memo", () => {
  const result = checkReviewReportFiles(encode(revision),encode(revisedWithNote),{
    ...scope,expectedMemoSha256:createHash("sha256").update(note).digest("hex"),
  });
  assert.equal(result.exactOriginalLocations,1);
  assert.equal(result.memoBlocks,1);
  assert.equal(result.receipt,receipt);
  assert.throws(() => checkReviewReportFiles(encode(revision),encode(revisedWithNote),{
    ...scope,expectedMemoSha256:"0".repeat(64),
  }),/review_report_expected_memo_missing/u);
});

test("keeps a case report's public evidence separate from its trailing memo section", () => {
  const plain = `# 2026-10-22 · 종근당 · ${receipt} · 반기보고서\n\n` + evidence;
  const other = plain + "\n## 저장한 검토 메모\n\n~~~~\n" + note + "\n~~~~\n";
  assert.equal(checkReviewReportFiles(encode(plain),encode(other),scope).memoBlocks,1);
  assert.throws(() => checkReviewReportFiles(encode(plain),encode(other + "\n- 원문 이후 추가"),scope),/unexpected_case_memo_tail/u);
});

test("rejects corrupted input, leaked or missing memos, and a changed original", () => {
  assert.throws(() => checkReviewReportFiles(Buffer.from([0xff]),encode(revisedWithNote),scope),/invalid_utf8/u);
  assert.throws(() => checkReviewReportFiles(encode(revisedWithNote),encode(revisedWithNote),scope),/memo_scope_mismatch/u);
  assert.throws(() => checkReviewReportFiles(encode(revision),encode(revision),scope),/memo_scope_mismatch/u);
  assert.throws(() => checkReviewReportFiles(encode(revision),encode(revisedWithNote.replace("/html/body/table","/html/body/div")),scope),/public_content_changed/u);
  assert.throws(() => checkReviewReportFiles(encode(revision),encode(revisedWithNote),{...scope,asOf:"2026-10-22"}),/scope_mismatch/u);
  assert.throws(() => checkReviewReportFiles(encode(revision.replace(source,"https://dart.fss.or.kr/")),
    encode(revisedWithNote.replace(source,"https://dart.fss.or.kr/")),scope),/exact_original_location_missing/u);
});
