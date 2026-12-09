import assert from "node:assert/strict";
import test from "node:test";
import { build } from "esbuild";

const {outputFiles} = await build({
  entryPoints: ["src/disclosure-library.ts"], bundle: true, write: false, platform: "node", format: "esm",
});
const {searchDisclosureLibrary: search, chatQuery} = await import(
  "data:text/javascript;base64," + Buffer.from(outputFiles[0].text).toString("base64")
);

test("connects a company's requested reporting period to the reviewed attachment", () => {
  const matches = search("종근당 3분기 자기주식보고서 첨부해야 돼?");
  assert.equal(matches[0].id, "ckd-2026-09-30");
  assert.match(matches[0].text, /첨부 예외.*626,712주/);
  assert.ok(matches.some(item => item.kind === "rule" && item.links.some(source => source.url.includes("fsc.go.kr"))));
  assert.ok(matches.filter(item => item.kind === "fact").every(item => item.company === "종근당"));
  assert.ok(matches.every(item => !item.reportPeriod || item.reportPeriod === "3분기"));
});

test("keeps a prior half-year correction out of single-quarter evidence", () => {
  const half = search("종근당홀딩스 2026년 반기 자기주식보고서는 다시 정정해야 해?");
  const quarter = search("종근당홀딩스 2026년 3분기 자기주식보고서는 정정해야 해?");
  assert.equal(half[0]?.id, "hold-2026-06-30");
  assert.match(half[0].text, /정정본에 자기주식보고서 첨부 확인/);
  assert.equal(quarter[0]?.id, "hold-2026-09-30");
  assert.ok(quarter.every(item => item.reportPeriod !== "반기"));
  assert.ok(quarter.every(item => !item.text.includes("ckd_legacy_exemption")));
  const comparison = search("종근당홀딩스 2026년 반기와 3분기 자기주식보고서 첨부 비교");
  assert.ok(comparison.some(item => item.id === "hold-2026-06-30"));
  assert.ok(comparison.some(item => item.id === "hold-2026-09-30"));
});

test("preserves exact receipt lookup while filtering another report year", () => {
  const future = search("종근당홀딩스 2027년 3분기 자기주식보고서 있어?");
  assert.ok(future.every(item => item.reportYear !== "2026"));
  assert.ok(future.every(item => item.id !== "treasury-hold"));
  const exact = search("종근당홀딩스 2027년 3분기 원문 20261116002123");
  assert.deepEqual(exact.map(item => item.id), ["20261116002123"]);
});

test("distinguishes company names, actual governance indicators and asset preparation", () => {
  assert.deepEqual(chatQuery("종근당홀딩스 배당기준일", "all").companies, ["hold"]);
  assert.match(search("종근당홀딩스 배당기준일은?")[0].text, /배당 예측가능성 지표/);
  assert.match(search("경보제약 지배구조 핵심지표 O/X는?")[0].text, /O 7개 · X 8개/);
  assert.match(search("자산 2조 넘기면 뭐 준비해?", "ckd")[0].text, /2025년 말.*2026년 3분기/);
  assert.match(search("경보제약 자산 2조 적용 판단")[0].text, /자산은 별도/);
});

test("distinguishes a listing lookup, explicit older date and a missing source", () => {
  assert.deepEqual(search("20261116002243 원문").map(row => [row.kind, row.id]), [["listing", "20261116002243"]]);
  assert.ok(search("종근당 3분기보고서 접수번호").every(row => row.kind === "listing" && row.company === "종근당"));
  assert.deepEqual(search("종근당홀딩스 2024년 당시 배당기준일"), []);
  assert.deepEqual(search("목성 탐사선 엔진 점화 시점"), []);
  assert.deepEqual(search("비트코인 개인 소득세 신고"), []);
});

test("finds the optional charter clause and source pages for an electronic meeting outage", () => {
  const matches = search("전자주주총회 통신장애로 연기 속행하려면 정관에 뭘 추가해야 해?");
  const charter = matches.find(item => item.kind === "rule" && /정관 통신장애/.test(item.title));
  assert.match(charter?.text ?? "", /총회 자체가 연기·속행을 결의할 수 없는 경우/);
  assert.match(charter?.action ?? "", /표준정관 제20조 주석.*56–57쪽/);
  assert.ok(charter.links.some(source => source.url === "#rules-electronic-meeting"));
});

test("finds both the meeting notice rule and company-specific preparation", () => {
  const matches = search("경보제약 전자주주총회 소집공고에 뭘 넣어야 하나요?");
  const notice = matches.find(item => item.kind === "rule" && /소집공고 수정/.test(item.title));
  assert.match(notice?.text ?? "", /전자출석 신청 절차.*대리권 증명 방법/);
  assert.ok(matches.some(item => item.company === "경보제약" && /제39기.*전자위임장/.test(item.text)));
  assert.ok(matches.filter(item => item.kind === "fact").every(item => item.company === "경보제약"));
});

test("finds the merger effective date and distinguishes the older filing", () => {
  const matches = search("합병가액 개정은 12월 9일 이사회 결의부터 적용돼?");
  const timing = matches.find(item => item.kind === "rule" && /거래 유형과 적용일/.test(item.title));
  assert.match(timing?.text ?? "", /12월 9일 당일을 포함해.*이사회가 결의/);
  assert.match(timing?.action ?? "", /제21908호 부칙 제2–3조/);
  assert.ok(matches.some(item => item.kind === "example" && /엔피/.test(item.company) && /자발적 외부평가/.test(item.text)));
});

test("retrieves the affiliated merger appraiser and company preparation", () => {
  const matches = search("종근당홀딩스 계열회사 합병 때 외부평가기관을 누가 선정해?");
  const selection = matches.find(item => item.kind === "rule" && /평가기관 선정/.test(item.title));
  assert.match(selection?.text ?? "", /감사 또는 감사위원회가 평가기관을 선정/);
  assert.ok(matches.some(item => item.company === "종근당홀딩스" && item.links.some(source => source.url === "#cases-merger-fair-value")));
  assert.ok(matches.filter(item => item.kind === "fact").every(item => item.company === "종근당홀딩스"));
});

test("returns the December merger form and its exact location for an exemption question", () => {
  const matches = search("회사합병 결정 제38-44호에서 완전자회사 무증자 외부평가 면제 사유를 어디에 적어?");
  const exemption = matches.find(item => /외부평가와 면제 검토/.test(item.title));
  assert.match(exemption?.text ?? "", /6번의 근거 및 사유/);
  assert.ok(exemption?.links.some(source => source.url.includes("fileSn=5#page=562")));
});
