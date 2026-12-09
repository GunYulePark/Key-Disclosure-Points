import assert from "node:assert/strict";
import test from "node:test";
import {fileURLToPath} from "node:url";
import {build} from "esbuild";

const {outputFiles} = await build({
  entryPoints: [fileURLToPath(new URL("../src/disclosure-library.ts", import.meta.url))],
  bundle: true, write: false, platform: "node", format: "esm",
});
const {chatQuery, searchDisclosureLibrary} = await import(
  "data:text/javascript;base64," + Buffer.from(outputFiles[0].text).toString("base64")
);

const question = "종근당홀딩스 2026년 반기보고서의 자기주식보고서 첨부 의무와 필요한 조치는?";
const on = date => searchDisclosureLibrary("판단 기준일은 " + date + "입니다. " + question);
const correctionReceipt = "20261012000414";
const links = findings => findings.flatMap(item => item.links.map(link => link.url));

test("the cutoff is independent of the fiscal period and supports common date formats", () => {
  for (const date of ["2027년 1월 8일", "2027-01-08", "2027.1.8", "2027/1/8"]) {
    const query = chatQuery(date + " 기준으로 " + question, "all");
    assert.equal(query.cutoff.date, "2027-01-08");
    assert.equal(query.year, "2026");
    assert.deepEqual(query.periods, ["반기"]);
  }
  assert.equal(chatQuery("2026년 8월 14일 제출한 " + question, "all").cutoff.state, "none");
  assert.equal(chatQuery("보고서 기준일은 2026년 6월 30일이고, " + question, "all").cutoff.state, "none");
  assert.equal(chatQuery("배당 기준일은 2026-03-31인데 핵심지표는?", "all").cutoff.state, "none");
});

test("invalid dates and questions with competing cutoffs have no fallback to current evidence", () => {
  assert.deepEqual(on("2026-02-30"), []);
  assert.deepEqual(on("2026-08"), []);
  const combined = "2026년 8월 14일과 2026년 10월 12일 기준 " + question;
  assert.equal(chatQuery(combined, "all").cutoff.state, "ambiguous");
  assert.deepEqual(searchDisclosureLibrary(combined), []);
});

test("initial filing uses the original stock section and excludes the subsequent correction", () => {
  const findings = on("2026년 8월 14일");
  const first = findings[0];
  assert.equal(first.date, "2026-08-14");
  assert.match(first.decision.title, /미첨부/);
  assert.match(first.action, /우선 조치/);
  assert.ok(links([first]).some(url => url.includes("rcpNo=20260814003989&dcmNo=11539320")));
  assert.ok(!links(findings).some(url => /20261012000414|11610445|^#/.test(url)));
  assert.ok(!findings.some(item => /우선주|교환사채 권리행사 종료일/.test(item.action ?? "")));
  assert.ok(on("2026-10-11").some(item => item.decision?.title.includes("미첨부")));
});

test("correction and attachment are visible on their filing day, with remaining body checks", () => {
  const first = on("2026.10.12")[0];
  assert.equal(first.date, "2026-10-12");
  assert.match(first.decision.title, /첨부 확인/);
  assert.match(first.action, /본문 우선 확인.*주식 종류/);
  assert.ok(links([first]).some(url => url.includes(correctionReceipt) && url.includes("eleId=1&")));
  assert.ok(links([first]).some(url => url.includes("rcpNo=20260814003989&dcmNo=11610445")));
});

test("a cutoff before the filing shows only verified rules once they take effect", () => {
  assert.deepEqual(on("2026-06-29"), []);
  assert.deepEqual(on("2026-06-30").map(item => item.kind), ["rule"]);
  assert.deepEqual(on("2026-08-13").map(item => item.kind), ["rule"]);
});

test("a later receipt cannot appear in an earlier lookup or fall back to another receipt", () => {
  const exact = "종근당홀딩스 반기보고서 접수번호 " + correctionReceipt;
  assert.deepEqual(searchDisclosureLibrary("2026-08-14 기준 " + exact), []);
  assert.deepEqual(searchDisclosureLibrary("2026-10-12 기준 " + exact).map(item => item.id), [correctionReceipt]);
  assert.deepEqual(searchDisclosureLibrary(exact).map(item => item.id), [correctionReceipt]);
});

test("questions without a cutoff still use the latest reviewed filing", () => {
  assert.match(searchDisclosureLibrary(question)[0].decision.title, /첨부 확인/);
  const dated = on("2026-12-09")[0];
  assert.match(dated.decision.title, /마지막 확인/);
  assert.match(dated.action, /기준일까지 후속 공시를 확인/);
});
