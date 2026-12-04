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
