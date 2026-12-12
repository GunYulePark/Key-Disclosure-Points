import assert from "node:assert/strict";
import test from "node:test";
import {build} from "esbuild";

const {outputFiles} = await build({
  stdin:{contents:'export * from "./src/public-case-record";',resolveDir:process.cwd()},
  bundle:true,write:false,platform:"node",format:"esm",
});
const {publicCaseRecordFilings, publicCaseRecordScope, readPublicCaseRecords, savePublicCaseRecord, publicCaseRecordReport} =
  await import("data:text/javascript;base64," + Buffer.from(outputFiles[0].text).toString("base64"));

const direct = "20260410800707";
const subsidiary = "20260410800731";
const prior = "20221025000193";
const published = "2026-04-10";
const now = "2026-12-13T04:00:00.000Z";
const exampleMemo = "테스트 기록\n~~~\n공개 원문 대조";

function memoryStorage() {
  const entries = new Map();
  return {
    get length() { return entries.size; },
    key(index) { return [...entries.keys()][index]; },
    getItem(key) { return entries.get(key); },
    setItem(key,value) { entries.set(key,value); },
  };
}

test("review choices include only registered receipts published by the chosen date", async () => {
  const receipts = [direct,subsidiary,prior,prior,"20990101000000"];
  assert.deepEqual(publicCaseRecordFilings(receipts,"2026-04-09").map(filing => filing.receipt),[prior]);
  assert.deepEqual(publicCaseRecordFilings(receipts,published).map(filing => filing.receipt),[subsidiary,direct,prior]);
  assert.deepEqual(publicCaseRecordFilings(receipts,"2026-02-30"),[]);
  await assert.rejects(publicCaseRecordScope(publicCaseRecordFilings(receipts,published)[0],"2026-04-09"),/invalid_public_case_scope/u);
});

test("a memo belongs to the selected receipt, cutoff and evidence", async () => {
  const [parent,company] = publicCaseRecordFilings([direct,subsidiary],published);
  const selected = await publicCaseRecordScope(company,published);
  const another = await publicCaseRecordScope(parent,published);
  const differentDay = await publicCaseRecordScope(company,"2026-04-11");
  const storage = memoryStorage();
  const first = await savePublicCaseRecord(storage,selected,"follow_up",exampleMemo,now);
  const second = await savePublicCaseRecord(storage,selected,"confirmed","다른 기록","2026-12-13T04:01:00.000Z");
  assert.deepEqual(readPublicCaseRecords(storage,selected),[second,first]);
  assert.deepEqual(readPublicCaseRecords(storage,another),[]);
  assert.deepEqual(readPublicCaseRecords(storage,differentDay),[]);
  await assert.rejects(savePublicCaseRecord(storage,{...selected,fingerprint:"0".repeat(64)},"confirmed","",now),/public_case_evidence_changed/u);
  assert.equal(storage.length,2);
});

test("a review export includes only the selected receipt and adds its memo only on request", async () => {
  const [parent,company] = publicCaseRecordFilings([direct,subsidiary],published);
  const current = await publicCaseRecordScope(company,published);
  const other = await publicCaseRecordScope(parent,published);
  const storage = memoryStorage();
  const note = await savePublicCaseRecord(storage,current,"confirmed",exampleMemo,now);
  const parentNote = await savePublicCaseRecord(storage,other,"follow_up","다른 회사의 메모",now);
  const plain = publicCaseRecordReport(company,current,false,note);
  const included = publicCaseRecordReport(company,current,true,note);
  assert.ok(plain.includes(direct) && plain.includes("조회 기준일 · 2026-04-10"));
  assert.ok(plain.includes("https://dart.fss.or.kr/report/viewer.do?rcpNo=" + direct) && plain.includes("SHA-256"));
  assert.ok(plain.includes("`/html/body/div/div/table/tbody/tr[3]`") && plain.includes("KIND 15:49"));
  assert.ok(!plain.includes(subsidiary) && !plain.includes(exampleMemo));
  assert.ok(included.startsWith(plain) && included.includes("\n~~~~\n" + exampleMemo + "\n~~~~\n"));
  assert.ok(!publicCaseRecordReport(company,current,true,parentNote).includes("다른 회사의 메모"));
  assert.throws(() => publicCaseRecordReport(parent,current,true,note),/invalid_public_case_report_scope/u);
});
