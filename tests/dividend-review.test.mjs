import assert from "node:assert/strict";
import test from "node:test";
import {build} from "esbuild";

const {outputFiles} = await build({
  stdin: {contents: `
    export {chatQuery, searchDisclosureLibrary} from "./src/disclosure-library";
    export {reviewDisclosureDecision} from "./src/disclosure-decisions";
  `, resolveDir: process.cwd()},
  bundle: true, write: false, platform: "node", format: "esm",
});
const {chatQuery, searchDisclosureLibrary, reviewDisclosureDecision} = await import(
  "data:text/javascript;base64," + Buffer.from(outputFiles[0].text).toString("base64"),
);

function review(question, omit = () => false) {
  const query = chatQuery(question, "all");
  const sources = searchDisclosureLibrary(question).filter(item => !omit(item));
  const decision = reviewDisclosureDecision(query, sources);
  return {sources, decision, row: label => decision?.details.find(item => item.label === label)};
}

test("the filing cutoff and dividend fiscal year are independent", () => {
  const first = review("경보제약 2025년 결산 현금배당 총액과 주총 승인, 2026-02-24 조회 기준");
  assert.ok(first.sources.every(item => item.date <= "2026-02-24"));
  assert.match(first.row("주총 승인").text, /승인 전/u);
  assert.match(first.row("배당금 총액 이사회안").source.excerpt, /배당금총액\(원\)/u);
  const wrongPeriod = review("2026-03-26 기준 경보제약 2026년 결산배당 총액과 주총 결과");
  assert.deepEqual(wrongPeriod.sources, []);
  assert.match(wrongPeriod.decision.title, /미확인/u);
});

test("approval before the meeting opens the original filing's condition", () => {
  const result = review("종근당 2025년 결산 현금배당 주주총회 승인, 2026-03-11 조회 기준");
  const approval = result.row("주총 승인");
  assert.match(approval.text, /승인 전/u);
  const url = new URL(approval.source.url);
  assert.equal(url.searchParams.get("rcpNo"), "20260311800880");
  assert.match(decodeURIComponent(url.hash), /주주총회 승인과정에서 변경될 수 있습니다/u);
});

test("the dividend record date and voting record date have separate provenances", () => {
  const result = review("종근당홀딩스 제71기 결산배당의 기준일과 의결권 행사 기준일");
  assert.notEqual(result.row("배당기준일").text, result.row("의결권 행사 기준일").text);
  for (const label of ["배당기준일", "의결권 행사 기준일"]) {
    assert.match(result.row(label).source.url, /^https:\/\/dart\.fss\.or\.kr\/report\/viewer\.do\?/u);
    assert.match(result.row(label).source.excerpt, /기준일/u);
  }
});

test("the published dividend notice links the holding condition and timing separately", () => {
  const question = "2026-12-11 기준 종근당 2026년 결산배당은 연말 보유하면 배당받을 권리가 생기고 기준일을 언제 공시하나요?";
  const result = review(question);
  const rights = result.row("연말 보유와 배당 권리");
  const timing = result.row("기준일 공시 예정");
  assert.match(rights.source.excerpt, /당사 주식을 보유하지 않는 경우 배당이 지급되지/u);
  assert.match(timing.source.excerpt, /배당기준일 2주 전까지 공시/u);
  for (const detail of [rights, timing]) {
    assert.match(decodeURIComponent(new URL(detail.source.url).hash), /보유하지 않는 경우|2주 전까지/u);
    assert.match(decodeURIComponent(new URL(detail.alternative.url).hash), /보유하지 않는 경우|2주 전까지/u);
  }
  const earlier = review(question.replace("2026-12-11", "2026-12-10"));
  assert.equal(earlier.row("연말 보유와 배당 권리"), undefined);
  assert.equal(earlier.row("기준일 공시 예정"), undefined);
  assert.deepEqual(earlier.sources, []);
});

test("a planned meeting date cannot confirm the result if that filing is absent", () => {
  const question = "2026-03-26 기준 종근당 2025년 결산배당 주당 금액과 주총 승인 확인";
  const actual = review(question);
  assert.ok(actual.row("보통주 1주당 배당금 확정")?.source);
  const missing = review(question, item => item.dividendFiling?.role === "result");
  assert.equal(missing.row("보통주 1주당 배당금 확정"), undefined);
  assert.match(missing.row("주총 승인").text, /^미확인/u);
  assert.equal(missing.row("실제 주총일"), undefined);
  assert.ok(missing.row("주총 예정일")?.source);
});

test("a direct receipt lookup cannot borrow additional filing roles", () => {
  const receipt = searchDisclosureLibrary("경보제약 2025년 결산배당 주당 금액")
    .find(item => item.dividendFiling?.role === "decision").dividendFiling.receipt;
  const question = `경보제약 2025년 결산배당 ${receipt} 기준 주당 배당금과 실제 승인 확인`;
  const exact = review(question);
  assert.deepEqual(exact.sources.map(item => item.dividendFiling?.receipt), [receipt]);
  assert.ok(exact.row("보통주 1주당 배당금 이사회안")?.source);
  assert.equal(exact.row("보통주 1주당 배당금 확정"), undefined);
  const otherIssuer = review(question.replace("경보제약", "종근당홀딩스"));
  assert.deepEqual(otherIssuer.sources, []);
});

test("a comparison preserves each requested fiscal year under one lookup date", () => {
  const result = review("2026년 3월 27일 기준 경보제약 2024년 결산과 2025년 결산의 최종 주당 배당금 비교");
  const older = result.row("2024년 결산 · 보통주 1주당 배당금 확정");
  const newer = result.row("2025년 결산 · 보통주 1주당 배당금 확정");
  assert.equal(older.text, newer.text);
  assert.notEqual(older.source.url, newer.source.url);
  const oldFiling = result.sources.find(item => item.reportYear === "2024" && item.dividendFiling.role === "result");
  assert.match(oldFiling.dividendFiling.fields.approval.text, /원안대로 승인/u);
});

test("dividend comparisons only use the closing years named for each company", () => {
  const {sources, decision} = review("2026-12-11 기준 종근당 2025·2026년 결산과 종근당홀딩스 2025년 결산의 배당기준일");
  const periods = new Set(sources.map(item => `${item.company} ${item.reportYear}`));
  assert.deepEqual(periods, new Set(["종근당 2025", "종근당 2026", "종근당홀딩스 2025"]));
  assert.equal(decision.details.length, 3);
});

test("closing cycles are assigned to their named issuers", () => {
  const result = review("2025-12-12 기준 종근당 제13기와 경보제약 제39기 결산배당 기준일");
  assert.equal(new URL(result.row("종근당 · 제13기 결산 · 배당기준일").source.url).searchParams.get("rcpNo"), "20251211800218");
  assert.equal(new URL(result.row("경보제약 · 제39기 결산 · 배당기준일").source.url).searchParams.get("rcpNo"), "20251212800679");
});

test("an inconsistency between the record date notice and the board report is visible", () => {
  const question = "종근당 2025년 결산 배당의 배당기준일과 이사회안은?";
  const sources = searchDisclosureLibrary(question).map(item => {
    if (item.dividendFiling?.role !== "decision") return item;
    const cloned = structuredClone(item);
    cloned.dividendFiling.fields.recordDate.value = "2026-01-01";
    return cloned;
  });
  const {details} = reviewDisclosureDecision(chatQuery(question, "all"), sources);
  assert.match(details.find(item => item.label === "배당기준일").text, /^미확인/u);
  assert.ok(details.find(item => item.label === "기준일 결정 원문").source);
  assert.ok(details.find(item => item.label === "배당 이사회안 원문").source);
});

test("the older meeting result preserves the yearless voting date and cites the separate dividend date", () => {
  const result = review("종근당 2023년 결산 2024-04-01 기준 의결권 기준일과 배당기준일");
  const vote = result.row("의결권 행사 기준일");
  assert.match(vote.text, /12-31.*연도는 미확인/u);
  assert.match(vote.source.url, /rcpNo=20240328801670.*#:/u);
  const dividend = result.row("배당기준일");
  assert.equal(dividend.text, "2023-12-31");
  assert.match(dividend.source.url, /rcpNo=20240228800366/u);
});

test("a joint question can show both the board proposal and final approval in its own period", () => {
  const result = review("경보제약 2023년 결산 배당 이사회안과 주당 배당금, 주총 승인 2024-04-01 기준");
  assert.match(result.row("보통주 1주당 배당금 이사회안").source.url, /rcpNo=20240226800699/u);
  assert.match(result.row("보통주 1주당 배당금 확정").source.url, /rcpNo=20240326801574/u);
  assert.match(result.row("주총 의안 결과").source.excerpt, /제37\(2023\..*원안대로 승인/u);
});
