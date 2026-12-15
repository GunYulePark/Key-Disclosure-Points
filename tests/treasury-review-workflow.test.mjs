import assert from "node:assert/strict";
import test from "node:test";
import {build} from "esbuild";
import {fileURLToPath} from "node:url";

const {outputFiles} = await build({
  stdin:{
    contents:'export {chatQuery, searchDisclosureLibrary} from "../src/disclosure-library"; export {reviewDisclosureDecision} from "../src/disclosure-decisions"; export * from "../src/treasury-review-workflow"; export * from "../src/treasury-workflow-local";',
    resolveDir:fileURLToPath(new URL(".",import.meta.url)),
  },
  bundle:true,write:false,platform:"node",format:"esm",
});
const {chatQuery,searchDisclosureLibrary,reviewDisclosureDecision,treasuryWorkflowQuestion,
  treasuryWorkflowSearchTargets,runTreasuryWorkflow,collectTreasuryWorkflowEvidence} =
  await import("data:text/javascript;base64," + Buffer.from(outputFiles[0].text).toString("base64"));

const ask = (question,company = "all") => chatQuery(question,company).treasuryWorkflow;
const prompt = "종근당 2026년 반기 자기주식보고서 기관 공지와 조문, 최초본과 정정본의 원문 행, 수정 위치와 문구 초안 및 실제 최초 첨부를 알려줘.";
const answer = (date, text = prompt, observed) => runTreasuryWorkflow(ask(`${date} 기준 ${text}`),observed);
const attachments = result => result.sections.find(section => section.id === "attachment").details;
const rows = result => result.sections.find(section => section.id === "rows").details;
const sources = details => details.flatMap(row => [row.source,row.alternative]).filter(Boolean);
const initial = "20260814003547";
const latest = "20261022000500";
const middle = "20261022000477";
const firstKind = "20261022000386";
const middleKind = "20261022000682";
const base = new URL("http://127.0.0.1:4174/Key-Disclosure-Points/");

test("one question reaches the full decision route with source-specific facts and unverified attachment", () => {
  assert.deepEqual(searchDisclosureLibrary(treasuryWorkflowQuestion),[]);
  const decision = reviewDisclosureDecision(chatQuery(treasuryWorkflowQuestion,"all"),[]);
  assert.deepEqual(decision.treasuryWorkflow.trace.map(step => [step.tool,step.state]),[
    ["rule","confirmed"],["editions","confirmed"],["originals","confirmed"],["attachment","partial"],["draft","confirmed"],
  ]);
  const full = runTreasuryWorkflow(ask(treasuryWorkflowQuestion));
  const applicable = full.details.find(row => row.label === "조회일 적용 조문").source;
  assert.equal(new URL(applicable.url).searchParams.get("lsiSeq"),"291081");
  assert.match(applicable.excerpt,/사업연도 개시일부터 6개월.*이사회의 승인/u);
  const omission = rows(full).find(row => row.label === "최초본 · 생략 근거");
  assert.match(omission.text,/종전 1%.*내부에서 누락이 발생한 경위는 미확인/u);
  assert.ok(rows(full).some(row => row.text === "4.54%" && row.source.url.includes(initial)));
  assert.ok(rows(full).some(row => row.text.includes("0%") && row.source.xpath === "/html/body/p[5]"));
  const drafted = full.details.find(row => row.label === "수정 위치와 문구 초안");
  assert.match(drafted.text,/626,712주\(4\.54%\).*2025년 11월 14일.*2030년 9월 14일/u);
  assert.match(drafted.source.url,/rcpNo=20261022000500.+#:~:text=/u);
  assert.equal(attachments(full).at(-1).text,"미확인");
  assert.ok(sources(attachments(full)).some(source => source.url.includes(`rcpNo=${initial}&dcmNo=11623928`)));
  assert.ok(attachments(full).some(row => row.text.includes("KIND 20261022000445")));
});

test("the exact edition stays isolated and does not inherit cumulative attachment links", () => {
  const withExact = `${prompt} KIND 접수번호 ${middleKind}`;
  const result = answer("2026-10-22 17:46",withExact);
  assert.ok(sources(rows(result)).some(source => source.url.includes("/000682/")));
  assert.ok(!sources(result.details).some(source => /000386|000721|20261022000500|20261022000445/u.test(source.url)));
  assert.ok(attachments(result).every(row => !row.source));
  assert.deepEqual(treasuryWorkflowSearchTargets(ask(`2026-10-22 17:46 기준 KIND 접수번호 ${middleKind} 반기 자기주식보고서 수정 문구 초안`))
    .map(row => row.receipt),[middle]);
  const table = rows(answer("2026-10-22",`${prompt} DART 접수 ${latest}`))
    .find(row => row.label.includes("본문 변경 항목"));
  assert.equal(table.source.xpath,"/html/body/table[5]/tbody/tr[2]");
  assert.match(table.source.url,/\/report\/viewer\.do\?rcpNo=20261022000500.*#:~:text=/u);
});

test("the latest live rule extends the checked date, while uncertain or mismatched sources withhold the draft", () => {
  const asOf = "2026-12-16";
  const successfulLaw = {state:"matched",asOf,checkedThrough:asOf,editionId:"cd-36924",effectiveOn:"2026-12-09",
    articleDigest:"262d51e2e5089b5bf984b4df4c979ba6a100ed1bb8f2df96d96a15aaedd88b3c",
    source:{label:"국가법령정보센터 · 제176조의2 제6항",url:"https://www.law.go.kr/LSW/lsInfoR.do?lsiSeq=292487&chrClsCd=010202&efYd=20261209&ancYnChk=0&urlMode=lsInfoP#:~:text=%E2%91%A5",
      excerpt:"⑥ 주권상장법인은 사업연도 개시일부터 6개월이 되는 날",xpath:"/html/body/div/div/div[2]/div[265]/div/p[25]"}};
  assert.equal(answer(asOf).trace[0].state,"withheld");
  const confirmed = answer(asOf,prompt,{searches:[],revisions:[],law:successfulLaw});
  assert.equal(confirmed.trace[0].state,"confirmed");
  assert.equal(confirmed.trace[0].sources.at(-2).url,successfulLaw.source.url);
  for (const law of [{state:"unverified"},{...successfulLaw,articleDigest:"0".repeat(64)},
    {...successfulLaw,source:{...successfulLaw.source,url:successfulLaw.source.url.replace("292487","291081")}}]) {
    const held = answer(asOf,prompt,{searches:[],revisions:[],law});
    assert.equal(held.trace[0].state,"withheld");
    assert.equal(held.trace.at(-1).state,"withheld");
  }
});

test("the official publication clocks gate regulation, original and same-day amendments", () => {
  assert.equal(answer("2026-06-22").trace[0].state,"withheld");
  assert.ok(!sources(answer("2026-06-22").details).some(source => source.url.includes("87169")));
  assert.equal(answer("2026-06-29").trace[4].state,"withheld");
  assert.equal(answer("2026-06-30").trace[0].state,"confirmed");
  assert.equal(answer("2026-08-14 16:42",`${prompt} KIND`).trace[2].state,"withheld");
  const first = answer("2026-08-14 16:43",`${prompt} KIND`);
  assert.equal(first.trace[2].state,"confirmed");
  assert.equal(first.trace[4].state,"confirmed");
  assert.ok(sources(rows(first)).some(source => source.url.includes("/002962/")));
  assert.equal(answer("2026-10-22 15:40",`${prompt} KIND`).trace[1].state,"partial");
  const early = answer("2026-10-22 15:41",`${prompt} KIND`);
  assert.ok(early.details.some(row => row.text.includes(firstKind)));
  assert.ok(!early.details.some(row => row.text.includes(middleKind)));
  const middleTime = answer("2026-10-22 17:26",`${prompt} KIND`);
  assert.ok(middleTime.details.some(row => row.text.includes(middleKind)));
  assert.ok(!middleTime.details.some(row => row.text.includes("17:46")));
  assert.ok(attachments(middleTime).every(row => !row.source));
  assert.equal(answer("2026-10-22 17:25",`${prompt} KIND ${middleKind}`).trace.at(-1).state,"withheld");
  assert.equal(answer("2026-10-22 17:26",`${prompt} DART`).trace.length,0);
});

test("incompatible issuer, period, explicit receipt or new variant never borrow a draft", () => {
  for (const company of ["종근당홀딩스","경보제약","툴젠","종근당바이오"])
    assert.equal(ask(prompt.replace("종근당",company)),undefined);
  assert.equal(ask("2026-10-22 기준 종근당 2026년 반기 자기주식 정정 이력을 확인해줘."),undefined);
  assert.equal(answer("2026-10-22",prompt.replace("2026년 반기","2025년 반기")).trace.length,0);
  assert.equal(answer("2026-10-22",`${prompt} DART 접수 20261012000414`).trace[4].state,"withheld");
  const next = answer("2026-11-30",prompt,{searches:[],revisions:[],newer:{receipt:"20261130000001",publishedOn:"2026-11-30"}});
  assert.equal(next.trace[4].state,"withheld");
  assert.ok(next.details.some(row => row.label === "후속 정정 후보" && row.text.includes("미확인")));
  assert.ok(!sources(rows(next)).some(source => source.url.includes(latest)));
});

test("an unavailable search has an explicit pinned-source fallback, while wrong hashes suppress the edition", async () => {
  const query = ask(treasuryWorkflowQuestion);
  const signal = new AbortController().signal;
  const unavailable = await collectTreasuryWorkflowEvidence(query,signal,base,async () => new Response("",{status:503}));
  assert.deepEqual(unavailable.searches.map(row => row.state),["unavailable","unavailable"]);
  assert.equal(runTreasuryWorkflow(query,unavailable).trace[4].state,"confirmed");
  const result = await collectTreasuryWorkflowEvidence(query,signal,base,async (url,request) => {
    assert.equal(url.origin,base.origin);
    if (request.method !== "POST") return new Response("",{status:404});
    const {question,asOf} = JSON.parse(request.body);
    const receipt = /\d{14}/u.exec(question)[0];
    return Response.json({asOf,passages:[{id:"0".repeat(24),company:"종근당",receipt,publishedOn:"2026-08-14",periodEnd:"2026-06-30",
      sha256:"a".repeat(64),verifiedRows:[],selected:true}]});
  });
  assert.deepEqual(result.searches.map(row => row.state),["conflict","conflict"]);
  const conflicted = runTreasuryWorkflow(query,result);
  assert.deepEqual(conflicted.trace.slice(2).map(row => row.state),["withheld","withheld","withheld"]);
  assert.equal(sources(rows(conflicted)).length,0);
});
