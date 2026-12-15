import assert from "node:assert/strict";
import test from "node:test";
import {build} from "esbuild";
import {disclosureCutoff} from "../src/disclosure-cutoff-base.mjs";
import {revisionPublicationScope} from "../src/revision-query-base.mjs";
import kindRows from "../src/revision-kind-rows.json" with {type: "json"};
import signedAttachment from "../src/treasury-kind-attachment.json" with {type: "json"};

const {outputFiles} = await build({
  stdin: {contents: 'export * from "./src/revision-review"; export * from "./src/revision-review-report";', resolveDir: process.cwd()},
  bundle: true, write: false, platform: "node", format: "esm",
});
const {findRevisionEvidence, parseRevisionSnapshot, revisionNotes, revisionReviewHref, revisionReviewLocation, revisionSelection,
  revisionWorkState, saveRevisionNote, revisionReviewReport, matchingKindRevisionRow, previousRevisionReviews,
  relatedRevisionVersions, revisionKindPublishedAt, availableInquiryReports, findInquiryFollowUpEvidence, inquiryReceiptReport,
  inquiryReviewMode} = await import(
  "data:text/javascript;base64," + Buffer.from(outputFiles[0].text).toString("base64"),
);

const first = "20261116000001";
const current = "20261116000002";
const main = receipt => "https://dart.fss.or.kr/dsaf001/main.do?rcpNo=" + receipt;
const proof = receipt => ({
  url: "https://dart.fss.or.kr/report/viewer.do?rcpNo=" + receipt,
  sha256: "a".repeat(64), xpath: "/html/body/p[1]", excerpt: "주석",
});

test("the alternative KIND link is pinned to the exact DART receipt, source bytes and position", () => {
  for (const row of kindRows) {
    const source = {...proof(row.dartReceipt), sha256:row.dartSha256, xpath:row.dartXPath};
    assert.equal(matchingKindRevisionRow(source)?.kindUrl, row.kindUrl);
    assert.equal(matchingKindRevisionRow({...source, sha256:"0".repeat(64)}), undefined);
    assert.equal(matchingKindRevisionRow({...source, xpath:"/html/body/p[999]"}), undefined);
    assert.equal(matchingKindRevisionRow({...source, url:proof(current).url}), undefined);
  }
});

function report() {
  const now = "2026-12-11T12:00:00Z";
  return {
    schemaVersion: 1, start: "2026-11-01", through: "2026-12-11", lastAttemptAt: now,
    lastCompleteAt: now, listedCorrections: 1, failures: [], items: [{
      candidateId: "filing-" + current + "-1234", company: "ckd", receipt: current,
      title: "분기보고서", publishedOn: "2026-11-16", periodEnd: "2026-09-30", firstSeenAt: now,
      fingerprint: "b".repeat(64), state: "ready", evidence: {
        initialReceipt: first, initial: {url: main(first)}, updated: {url: main(current)},
        changes: [{
          field: "5. 재무제표 주석", order: "부", reason: "내용 누락", before: "내용 미기재",
          after: "내용 기재", state: "verified_addition", table: proof(current),
          initialBody: {...proof(first), hasBody: false, tableRows: 0},
          correctedBody: {...proof(current), hasBody: true, tableRows: 3},
        }],
      },
    }],
  };
}

function memoryStorage() {
  const values = new Map();
  return {
    get length() { return values.size; },
    key: index => [...values.keys()][index] ?? null,
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
}

test("a confirmed KIND public time distinguishes an earlier note from a later same-day revision", () => {
  const base = report().items[0];
  const receipts = ["20261022000303", "20261022000477", "20261022000500"];
  const versions = receipts.map((receipt, index) => {
    const original = kindRows.find(row => row.dartReceipt === receipt);
    return {...base, receipt, publishedOn: "2026-10-22", periodEnd: "2026-06-30", fingerprint: String(index).repeat(64), evidence: {
      ...base.evidence, initialReceipt: "20260814003547", changes: [{...base.evidence.changes[0],
        table: {...proof(receipt), sha256: original.dartSha256, xpath: original.dartXPath}}],
    }};
  });
  const [first, middle, last] = versions;
  assert.deepEqual(versions.map(revisionKindPublishedAt), ["15:41", "17:26", "17:46"]);
  const saved = new Map(versions.map(item => [item.receipt, [{receipt:item.receipt, fingerprint:item.fingerprint}]]));
  const priorNotes = (item, family = versions) => previousRevisionReviews(item, relatedRevisionVersions(item, family), saved)
    .map(({item: prior}) => prior.receipt);
  assert.deepEqual(priorNotes(middle), [first.receipt]);
  assert.deepEqual(priorNotes(last), [middle.receipt, first.receipt]);
  assert.deepEqual(priorNotes(first), []);
  const unverified = structuredClone(middle);
  unverified.evidence.changes[0].table.sha256 = "f".repeat(64);
  assert.deepEqual(priorNotes(unverified, [first, unverified, last]), []);
  assert.deepEqual(priorNotes(last, [first, unverified, last]), [first.receipt]);
});

test("rejects a correction marked verified when the original is borrowed from another receipt", () => {
  const good = report();
  assert.equal(parseRevisionSnapshot(good).items[0].state, "ready");
  const wrong = report();
  wrong.items[0].evidence.changes[0].initialBody.url = proof(current).url;
  assert.throws(() => parseRevisionSnapshot(wrong), /invalid_revision_snapshot/);
});

test("an exact review link preserves its issuer and cutoff and never substitutes another receipt", () => {
  const snapshot = parseRevisionSnapshot(report());
  const request = {receipt:current, company:"ckd", asOf:"2026-11-16"};
  const route = revisionReviewLocation(revisionReviewHref(request));
  assert.deepEqual(route, request);
  const allowed = revisionSelection(snapshot, route);
  assert.equal(allowed.selected.receipt, current);
  assert.equal(allowed.historical, true);
  assert.equal(revisionSelection(snapshot, {...route, asOf:"2026-11-15"}).selected, undefined);
  assert.equal(revisionSelection(snapshot, {...route, company:"hold"}).selected, undefined);
  assert.equal(revisionSelection(snapshot, {...route, receipt:first}).selected, undefined);
  assert.equal(revisionSelection(snapshot, {}).selected.receipt, current);
  assert.equal(revisionReviewLocation(revisionReviewHref({...request, asOf:"2026-02-30"})), "invalid");
  assert.equal(revisionReviewLocation(revisionReviewHref(request) + "&company=kb"), "invalid");
});

test("a portable review keeps its cutoff, exact original links, fingerprint and optional saved memo", () => {
  const snapshot = parseRevisionSnapshot(report());
  const item = snapshot.items[0];
  const memo = "~~~\n![example](https://example.invalid)";
  const note = saveRevisionNote(memoryStorage(), item, snapshot, "confirmed", memo, "2026-12-11T12:00:00Z");
  const standard = revisionReviewReport(item, snapshot, {stale: false, note});
  assert.match(standard, /원문 대조 완료/);
  assert.ok(standard.includes(item.fingerprint));
  assert.ok(standard.includes(item.evidence.changes[0].initialBody.url));
  assert.ok(standard.includes(item.evidence.changes[0].correctedBody.url));
  assert.doesNotMatch(standard, /example\.invalid/);
  const withMemo = revisionReviewReport(item, snapshot, {stale: false, note, includeMemo: true});
  assert.ok(withMemo.includes("~~~~\n" + memo + "\n~~~~"));
  assert.doesNotMatch(revisionReviewReport(item, snapshot, {stale: false, note, includeMemo: true, asOf: "2026-11-16"}), /example\.invalid|저장 시각/);
  assert.doesNotMatch(revisionReviewReport(item, snapshot, {stale: false, note: {...note, fingerprint: "c".repeat(64)}, includeMemo: true}), /example\.invalid/);
  assert.throws(() => revisionReviewReport(item, snapshot, {stale: false, asOf: "2026-11-15"}), /scope_invalid/);
});

test("historical notes stay with the selected receipt and day and can be included in its review", () => {
  const snapshot = parseRevisionSnapshot(report());
  const [item] = snapshot.items;
  const memory = memoryStorage();
  const asOf = item.publishedOn;
  const now = "2026-12-15T06:30:00Z";
  const latest = saveRevisionNote(memory,item,snapshot,"follow_up","현재 조회 메모",now);
  const historical = saveRevisionNote(memory,item,snapshot,"follow_up","당일 조회 메모",now,asOf);
  assert.deepEqual(revisionNotes(memory,item.receipt,asOf),[historical]);
  assert.deepEqual(revisionNotes(memory,item.receipt),[latest]);
  assert.deepEqual(revisionNotes(memory,item.receipt,"2026-11-17"),[]);
  assert.deepEqual(revisionNotes(memory,item.evidence.initialReceipt,asOf),[]);
  assert.throws(() => saveRevisionNote(memory,item,snapshot,"confirmed","완료",now,asOf),/review_not_ready/);
  assert.throws(() => saveRevisionNote(memory,item,snapshot,"follow_up","발표 전",now,"2026-11-15"),/review_not_ready/);
  const same = revisionReviewReport(item,snapshot,{asOf,stale:false,note:historical,includeMemo:true});
  assert.match(same,/선택한 조회일의 검토 메모[\s\S]+당일 조회 메모/u);
  assert.doesNotMatch(revisionReviewReport(item,snapshot,{asOf,stale:false,note:historical}),/당일 조회 메모/u);
  assert.doesNotMatch(revisionReviewReport(item,snapshot,{asOf,stale:false,note:latest,includeMemo:true}),/현재 조회 메모/u);
  assert.doesNotMatch(revisionReviewReport(item,snapshot,{stale:false,note:historical,includeMemo:true}),/당일 조회 메모/u);
});

test("the treasury review export links only the selected KIND body and its cumulative menu", () => {
  const snapshot = report();
  const [item] = snapshot.items;
  const receipt = "20261022000500";
  const table = kindRows.find(row => row.dartReceipt === receipt);
  const [body] = item.evidence.changes;
  Object.assign(item,{receipt,publishedOn:"2026-10-22"});
  const attachment = {initialMenu:{...proof(first),url:main(first)},currentMenu:{...proof(receipt),url:main(receipt)},
    postedOn:signedAttachment.postedOn,sameDayAmbiguous:true,viewer:proof(signedAttachment.dartReceipt),assetSha256:signedAttachment.imageSha256};
  item.evidence.changes = [
    {...body,scope:"treasury_attachment",table:{...proof(receipt),sha256:table.dartSha256,xpath:table.dartXPath},attachment},
    {...body,scope:"treasury_body",correctedBody:proof(receipt)},
  ];
  const current = revisionReviewReport(item,snapshot,{stale:false});
  assert.match(current,/11012\.htm#toc_8/u);
  assert.match(current,/disclsviewer\.do\?method=search&acptno=20261022000721/u);
  assert.ok(current.includes(signedAttachment.kindBodyUrl));
  assert.match(current,/동일일 정정 중 최초 첨부 접수 · 미확인/u);
  assert.doesNotMatch(current,/20261022000682/u);
  attachment.assetSha256 = "f".repeat(64);
  assert.ok(!revisionReviewReport(item,snapshot,{stale:false}).includes(signedAttachment.kindBodyUrl));
  item.evidence.changes[0].table.sha256 = "c".repeat(64);
  assert.doesNotMatch(revisionReviewReport(item,snapshot,{stale:false}),/20261022000721|11012\.htm#toc_8/u);
});

test("a separately filed inquiry reply reopens the follow-up check without replacing the correction note", () => {
  const old = report();
  const [item] = old.items;
  item.company = "kb";
  item.periodEnd = null;
  Object.assign(item.evidence.changes[0], {scope:"inquiry_reference", state:"verified_update",
    initialBody:{...proof(first),hasBody:true,tableRows:1}});
  const storage = memoryStorage();
  const existing = saveRevisionNote(storage, item, old, "confirmed", "정정표 원문 확인", "2026-12-11T12:00:00Z");
  const newer = structuredClone(old);
  const receipt = "20261117000001";
  const parentReceipt = "20261117000002";
  const followup = (company, number) => ({company,receipt:number,publishedOn:"2026-11-17",title:"별도 공시",amountWon:1000,
    stage:proof(number),amount:proof(number),amountNote:proof(number),confirmation:proof(number),related:proof(number)});
  newer.items[0].evidence.inquiryFollowUp = {request:"20261115000001",reports:[followup("kb",receipt),followup("hold",parentReceipt)]};
  const parsed = parseRevisionSnapshot(newer);
  const [review] = parsed.items;
  const prior = revisionWorkState(review, parsed, revisionNotes(storage,current), false);
  assert.equal(prior.current.id, existing.id);
  assert.equal(prior.status, "confirmed");
  assert.equal(prior.followUpPending, true);
  assert.deepEqual(availableInquiryReports(review,"2026-11-16",true), []);
  assert.deepEqual(availableInquiryReports(review,"2026-11-17").map(value => value.receipt), [receipt]);
  const portable = revisionReviewReport(review,parsed,{asOf:"2026-11-17",stale:false,inquiryMode:"direct"});
  assert.match(portable,new RegExp(receipt));
  assert.doesNotMatch(portable,new RegExp(parentReceipt));
  assert.match(portable,/확정 손실액 · 미확인/u);
  const checked = saveRevisionNote(storage,review,parsed,"confirmed","후속 원문 확인","2026-12-11T12:01:00Z");
  assert.ok(checked.followUpKey);
  assert.equal(revisionWorkState(review,parsed,revisionNotes(storage,current),false).followUpPending,false);
  const {followUpKey,...legacy} = checked;
  const legacyKey = Array.from({length:storage.length}, (_, index) => storage.key(index)).find(key => key.endsWith(checked.id));
  storage.setItem(legacyKey,JSON.stringify({...legacy,inquiryKey:followUpKey}));
  assert.equal(revisionWorkState(review,parsed,revisionNotes(storage,current),false).followUpPending,false);
  assert.equal(revisionNotes(storage,current).length,2);
  review.evidence.inquiryFollowUp.reports[0].stage.sha256 = "f".repeat(64);
  assert.equal(revisionWorkState(review,parsed,revisionNotes(storage,current),false).followUpPending,true);
});

test("the sanction follow-up reopens a completed note after the later filing is available", () => {
  const snapshot = report();
  const item = snapshot.items[0];
  Object.assign(item,{company:"kb",receipt:"20260930000336",publishedOn:"2026-09-30",periodEnd:null});
  const prior = {...snapshot,through:"2026-11-15"};
  const storage = memoryStorage();
  const note = saveRevisionNote(storage,item,prior,"confirmed","기존 메모","2026-11-15T00:00:00Z");
  assert.match(revisionWorkState(item,prior,[note],false).followUpKey,/notice:kpa-2026-10-12:/u);
  assert.equal(revisionWorkState(item,prior,[note],false).followUpPending,false);
  assert.equal(revisionWorkState(item,snapshot,[note],false).followUpPending,true);
  const updated = saveRevisionNote(storage,item,snapshot,"confirmed","후속 확인","2026-11-16T06:00:00Z");
  assert.match(updated.followUpKey,/^periodic:20261116001891:/u);
  assert.match(updated.followUpKey,/20261116002123:/u);
  const beforeCrossCheck = {...updated,followUpKey:updated.followUpKey.split("|")[0]};
  assert.equal(revisionWorkState(item,snapshot,[beforeCrossCheck],false).followUpPending,true);
  const exported = revisionReviewReport(item,snapshot,{stale:false});
  assert.match(exported,/경보제약 · 20261116001891 · 집행정지 결정 및 2심 진행중/u);
  assert.match(exported,/종근당홀딩스 · 20261116002123 · 집행정지 결정 및 1심 진행중/u);
  assert.match(exported,/6월 말 기준 반기보고서 세 판본은 모두 1심 진행중으로 기재/u);
  for (const receipt of ["20260814003323","20260814003989","20261012000414"]) assert.ok(exported.includes("rcpNo=" + receipt));
  assert.doesNotMatch(revisionReviewReport(item,snapshot,{asOf:"2026-11-15",stale:false}), /소송의 3분기보고서 표기 비교/u);
  const notes = revisionNotes(storage,item.receipt);
  assert.equal(notes.length,2);
  assert.equal(notes[1].memo,"기존 메모");
  assert.equal(revisionWorkState(item,snapshot,notes,false).followUpPending,false);
});

test("each institution notice reopens an earlier review of the same correction", () => {
  const snapshot = report();
  const item = snapshot.items[0];
  Object.assign(item,{company:"hold",receipt:"20260930800443",publishedOn:"2026-09-30",periodEnd:null});
  const storage = memoryStorage();
  const initial = {...snapshot,through:"2026-10-05"};
  const courtNotice = {...snapshot,through:"2026-10-06"};
  const docketNotice = {...snapshot,through:"2026-10-12"};
  const first = saveRevisionNote(storage,item,initial,"confirmed","송달일 확인","2026-10-05T01:00:00Z");
  assert.equal(first.followUpKey,undefined);
  assert.equal(revisionWorkState(item,courtNotice,[first],false).followUpPending,true);
  const checked = saveRevisionNote(storage,item,courtNotice,"confirmed","결정일 확인","2026-10-06T03:00:00Z");
  assert.match(checked.followUpKey,/notice:kha-2026-10-06:/u);
  assert.doesNotMatch(checked.followUpKey,/kpa/u);
  assert.match(checked.followUpKey,/attachment:kha:422011:[a-f0-9]{64}\|attachment:kha:426884:[a-f0-9]{64}/u);
  assert.match(checked.followUpKey,/gazette:[a-f0-9]{64}:[a-f0-9]{64}/u);
  const legacyNotice = {...checked,followUpKey:checked.followUpKey.split("|attachment:")[0]};
  assert.equal(revisionWorkState(item,courtNotice,[legacyNotice],false).followUpPending,true);
  assert.equal(revisionWorkState(item,courtNotice,revisionNotes(storage,item.receipt),false).followUpPending,false);
  assert.equal(revisionWorkState(item,docketNotice,[checked,first],false).followUpPending,true);
  const attachmentReport = revisionReviewReport(item,courtNotice,{stale:false});
  assert.match(attachmentReport,/급여중지 해제 연장 목록의 비교/u);
  assert.match(attachmentReport,/급여중지 해제\\!E9:G9/u);
  assert.match(attachmentReport,/attachNo=426884/u);
  const earlierReport = revisionReviewReport(item,initial,{stale:false});
  assert.match(earlierReport,/attachNo=422513/u);
  assert.match(earlierReport,/665001940/u);
  assert.match(earlierReport,/B42:D42/u);
  assert.doesNotMatch(earlierReport,/attachNo=426884/u);
  assert.doesNotMatch(revisionReviewReport(item,courtNotice,{stale:false,inquiryMode:"direct"}),/attachNo=426884/u);
  assert.doesNotMatch(revisionReviewReport(item,courtNotice,{stale:false}),/2026누331/u);
  assert.match(revisionReviewReport(item,docketNotice,{stale:false}),/2026누331/u);
});

test("a facility review exports later funding evidence only within the checked period", () => {
  const snapshot = report();
  const item = snapshot.items[0];
  Object.assign(item,{company:"kb",receipt:"20260202800827",publishedOn:"2026-02-02",periodEnd:null});
  const before = {...snapshot,through:"2026-08-27"};
  const after = {...snapshot,through:"2026-08-28"};
  const storage = memoryStorage();
  const first = saveRevisionNote(storage,item,before,"confirmed","반기 투자계획 확인","2026-08-27T00:00:00Z");
  assert.match(first.followUpKey,/20260814003323/u);
  assert.equal(revisionWorkState(item,before,[first],false).followUpPending,false);
  assert.equal(revisionWorkState(item,after,[first],false).followUpPending,true);
  assert.doesNotMatch(revisionReviewReport(item,before,{stale:false}),/406억원/u);
  const current = revisionReviewReport(item,after,{stale:false});
  assert.match(current,/406억원/u);
  assert.match(current,/실제 대출 실행액은 미확인/u);
  assert.doesNotMatch(current,/20261116001891/u);
});

test("partial Holdings evidence can close its follow-up without confirming the correction", () => {
  const snapshot = report();
  const item = snapshot.items[0];
  Object.assign(item,{company:"hold",receipt:"20261012000414",publishedOn:"2026-10-12",periodEnd:"2026-06-30",state:"unconfirmed"});
  const prior = {...snapshot,through:"2026-11-15"};
  const storage = memoryStorage();
  assert.throws(() => saveRevisionNote(storage,item,prior,"follow_up_confirmed","원문 없음","2026-11-15T00:00:00Z"), /review_not_ready/);
  assert.throws(() => saveRevisionNote(storage,item,snapshot,"confirmed","전체 완료","2026-11-16T06:00:00Z"), /review_not_ready/);
  const note = saveRevisionNote(storage,item,snapshot,"follow_up_confirmed","후속 검토만 완료","2026-11-16T06:00:00Z");
  const state = revisionWorkState(item,snapshot,revisionNotes(storage,item.receipt),false);
  assert.equal(state.status,"needs_source");
  assert.equal(state.current,undefined);
  assert.equal(state.followUpNote.id,note.id);
  assert.equal(state.followUpPending,false);
  const portable = revisionReviewReport(item,snapshot,{stale:false,followUpNote:note,includeMemo:true});
  assert.match(portable,/원문 대조 상태 · 원문 확인 필요/u);
  assert.match(portable,/후속 원문 검토 · 원문 대조 완료/u);
  assert.match(portable,/후속 검토만 완료/u);
});

test("an exact inquiry reply cites only its issuer's dated filing and withholds a merits outcome", () => {
  const snapshot = report();
  const item = snapshot.items[0];
  Object.assign(item,{company:"kb",receipt:"20240729800789",publishedOn:"2024-07-29",periodEnd:null});
  const kb = "20241227800787", hold = "20241227800836";
  const reply = (company, receipt) => ({company,receipt,publishedOn:"2024-12-27",title:"후속 공시",amountWon:1000,
    stage:proof(receipt),amount:proof(receipt),amountNote:proof(receipt),confirmation:proof(receipt),related:proof(receipt)});
  item.evidence.inquiryFollowUp = {request:"20240327801542",reports:[reply("kb",kb),reply("hold",hold)]};
  const query = {inquiryReceipt:true,receipt:hold,company:"hold",asOf:"2024-12-27",publicationDates:["--12-27"]};
  const matched = findInquiryFollowUpEvidence(snapshot, query);
  assert.equal(matched.report.receipt, hold);
  assert.equal(findInquiryFollowUpEvidence(snapshot,{...query,company:"kb"}), undefined);
  assert.equal(findInquiryFollowUpEvidence(snapshot,{...query,asOf:"2024-12-26"}), undefined);
  assert.equal(findInquiryFollowUpEvidence(snapshot,{...query,publicationDates:["2024-07-29"]}), undefined);
  const answer = inquiryReceiptReport(matched.item,matched.report,"amount");
  assert.match(answer,/자회사 주요경영사항/u);
  assert.match(answer,/1,000원/u);
  assert.ok(answer.includes(proof(hold).url));
  assert.ok(!answer.includes(proof(kb).url));
  assert.ok(!answer.includes(item.receipt));
  const final = inquiryReceiptReport(matched.item,matched.report,"final");
  assert.match(final,/법원 최종 판결·확정 손실액 · 미확인/u);
  assert.doesNotMatch(final,/1,000원|https:\/\//u);
  const mode = inquiryReviewMode("검찰 단계와 법원 최종 판결을 각각 확인",true);
  const combined = inquiryReceiptReport(matched.item,matched.report,mode);
  assert.match(combined,/공소 제기 확인 원문/u);
  assert.match(combined,/법원 최종 판결·확정 손실액 · 미확인/u);
  assert.ok(!combined.includes(proof(kb).url));
});

test("a correction answer scopes the original evidence to the report period and visible receipt", () => {
  const snapshot = parseRevisionSnapshot(report());
  const {items: [known]} = snapshot;
  const query = {company:"ckd", reportPeriod:"09-30", reportYear:"2026", asOf:"2026-11-16"};
  assert.deepEqual(findRevisionEvidence(snapshot, query), [known]);
  assert.deepEqual(findRevisionEvidence(snapshot, {...query, company:"hold"}), []);
  assert.deepEqual(findRevisionEvidence(snapshot, {...query, reportYear:"2025"}), []);
  assert.deepEqual(findRevisionEvidence(snapshot, {...query, reportPeriod:"06-30"}), []);
  assert.deepEqual(findRevisionEvidence(snapshot, {...query, asOf:"2026-11-15", receipt:current}), []);
  assert.deepEqual(findRevisionEvidence(snapshot, {...query, suspension:true}), []);
});

test("publication dates narrow candidates independently of the knowledge date and reported period", () => {
  const snapshot = report();
  const earlier = snapshot.items[0];
  const later = {...earlier, receipt:"20261116000003"};
  const unrelatedMonth = {...earlier, receipt:"20261201000004", publishedOn:"2026-12-01"};
  snapshot.items = [unrelatedMonth, earlier, later];
  const frame = disclosureCutoff("2026-12-04 기준 종근당 3분기보고서 11월 16일 정정본을 보여줘");
  assert.equal(frame.date, "2026-12-04");
  const query = {asOf:frame.date, reportPeriod:"09-30", publicationDates:revisionPublicationScope(frame.text)};
  assert.deepEqual(findRevisionEvidence(snapshot, query).map(item => item.receipt), [earlier.receipt, later.receipt]);
  assert.deepEqual(findRevisionEvidence(snapshot, {...query, preferLatest:true}), [later]);
  assert.deepEqual(findRevisionEvidence(snapshot, {...query, receipt:unrelatedMonth.receipt}), []);
  assert.deepEqual(findRevisionEvidence(snapshot, {...query, asOf:"2026-11-15"}), []);
  assert.deepEqual(revisionPublicationScope("2026년 9월 30일 영업정지 향후대책 정정 전후 본문"), ["2026-09-30"]);
  assert.deepEqual(revisionPublicationScope("2026년 9월 30일 영업정지 시작일"), []);
  assert.equal(revisionPublicationScope("2026년 2월 30일 정정본"), null);
});

test("confirmation records survive rereads and bind to the evidence fingerprint", () => {
  const snapshot = parseRevisionSnapshot(report());
  const item = snapshot.items[0];
  const storage = memoryStorage();
  const checked = saveRevisionNote(storage, item, snapshot, "confirmed", "두 원문 확인", "2026-12-11T12:00:00.001Z");
  const followUp = saveRevisionNote(storage, item, snapshot, "follow_up", "추가 확인", "2026-12-11T12:00:00.002Z");
  assert.deepEqual(revisionNotes(storage, current), [followUp, checked]);
  const changed = report();
  changed.items[0].fingerprint = "c".repeat(64);
  assert.equal(revisionNotes(storage, current).some(note => note.fingerprint === changed.items[0].fingerprint), false);
  const earlier = revisionWorkState(changed.items[0], changed, revisionNotes(storage, current), false);
  assert.equal(earlier.status, "pending");
  assert.equal(earlier.earlier, true);
  assert.equal(revisionWorkState(item, snapshot, revisionNotes(storage, current), false).status, "follow_up");
  assert.equal(revisionReviewLocation(revisionReviewHref({company:"ckd", review:"earlier"})).review, "earlier");
  assert.equal(revisionReviewLocation("#changes-revision-review?review=complete"), "invalid");
  assert.throws(() => saveRevisionNote(storage, item, changed, "confirmed", "", "2026-12-11T12:00:00Z"), /review_not_ready/);
});

test("a failed source refresh keeps records readable while preventing completed confirmation", () => {
  const snapshot = report();
  snapshot.failures.push({company: "ckd", receipt: current, stage: "evidence", code: "timeout"});
  const item = parseRevisionSnapshot(snapshot).items[0];
  const storage = memoryStorage();
  assert.throws(() => saveRevisionNote(storage, item, snapshot, "confirmed", "", snapshot.lastAttemptAt), /review_not_ready/);
  assert.equal(saveRevisionNote(storage, item, snapshot, "follow_up", "조회 재시도", snapshot.lastAttemptAt).outcome, "follow_up");
});

test("a failed publication preserves the verified cutoff and search binding for review", () => {
  const value = report();
  value.searchFingerprint = "1".repeat(64);
  value.collectionAttempt = {state: "failed", through: "2026-12-12", startedAt: "2026-12-11T16:59:00Z", sourceFailures: 3};
  const snapshot = parseRevisionSnapshot(value);
  const item = snapshot.items[0];
  const storage = memoryStorage();
  assert.equal(snapshot.through, "2026-12-11");
  assert.equal(snapshot.searchFingerprint, value.searchFingerprint);
  assert.equal(revisionWorkState(item, snapshot, [], false).mayConfirm, false);
  assert.throws(() => saveRevisionNote(storage, item, snapshot, "confirmed", "", "2026-12-11T17:00:00Z"), /review_not_ready/);
  assert.equal(saveRevisionNote(storage, item, snapshot, "follow_up", "최신 확인 대기", "2026-12-11T17:00:00Z").outcome, "follow_up");
});

test("an attachment published on a day with multiple corrections cannot confirm the exact receipt", () => {
  const snapshot = report();
  const original = "20260814000002";
  snapshot.items[0].evidence.initialReceipt = original;
  snapshot.items[0].evidence.initial.url = main(original);
  const row = snapshot.items[0].evidence.changes[0];
  delete row.initialBody;
  delete row.correctedBody;
  row.scope = "treasury_attachment";
  row.state = "verified_attachment";
  row.attachment = {
    initialMenu: {...proof(original), url: main(original)},
    currentMenu: {...proof(current), url: main(current)},
    initialCount: 0, currentCount: 1, postedOn: "2026-11-16", sameDayAmbiguous: false,
    viewer: {...proof(original), url: proof(original).url + "&dcmNo=1003"},
    assetUrl: "https://dart.fss.or.kr/report/download.do?dcmNo=1003&flNm=attachment.jpeg",
    assetSha256: "a".repeat(64),
  };
  assert.equal(parseRevisionSnapshot(snapshot).items[0].state, "ready");
  row.attachment.sameDayAmbiguous = true;
  assert.throws(() => parseRevisionSnapshot(snapshot), /invalid_revision_snapshot/);
  row.state = "unconfirmed";
  snapshot.items[0].state = "unconfirmed";
  const parsed = parseRevisionSnapshot(snapshot);
  assert.equal(parsed.items[0].evidence.changes[0].attachment.postedOn,"2026-11-16");
  const exported = revisionReviewReport(parsed.items[0],parsed,{stale:false});
  assert.ok(exported.includes(`[최초 첨부 목록](<${main(original)}#att>)`));
  assert.ok(exported.includes(`[정정 접수의 첨부 목록](<${main(current)}#att>)`));
  assert.match(exported,/동일일 정정 중 최초 첨부 접수 · 미확인/u);
});

test("a preceding event amendment has its own exact body receipt without a reporting period", () => {
  const snapshot = report();
  const item = snapshot.items[0];
  item.company = "kb";
  item.periodEnd = null;
  const row = item.evidence.changes[0];
  const preceding = "20261112000004";
  item.evidence.initialReceipt = "20261031000002";
  item.evidence.initial.url = main(item.evidence.initialReceipt);
  item.evidence.prior = {receipt: preceding, url: main(preceding)};
  row.scope = "business_suspension";
  row.state = "verified_update";
  row.initialBody = {...proof(preceding), hasBody: true, tableRows: 1};
  assert.equal(parseRevisionSnapshot(snapshot).items[0].evidence.prior.receipt, preceding);
  row.initialBody = {...proof(item.evidence.initialReceipt), hasBody: true, tableRows: 1};
  assert.throws(() => parseRevisionSnapshot(snapshot), /invalid_revision_snapshot/);
});

test("a facility investment reference date discrepancy blocks a completed review", () => {
  const snapshot = report();
  const item = snapshot.items[0];
  item.company = "kb";
  item.periodEnd = null;
  item.state = "unconfirmed";
  const first = "20240814803549";
  item.evidence.initialReceipt = first;
  item.evidence.initial.url = main(first);
  item.evidence.prior = {receipt: first, url: main(first)};
  const change = item.evidence.changes[0];
  change.scope = "facility_investment";
  change.state = "verified_update";
  change.initialBody = {...proof(first), hasBody: true, tableRows: 1};
  item.evidence.referenceDateMismatch = {date: item.publishedOn, source: proof(current)};
  item.evidence.investmentDeadline = {date: "2026-12-31", source: proof(current)};
  const parsed = parseRevisionSnapshot(snapshot);
  assert.equal(findRevisionEvidence(parsed, {company:"kb", investment:true, asOf:item.publishedOn}).length, 1);
  assert.deepEqual(findRevisionEvidence(parsed, {company:"hold", investment:true}), []);
  assert.throws(() => saveRevisionNote(memoryStorage(), item, parsed, "confirmed", "", snapshot.lastAttemptAt), /review_not_ready/);
  item.state = "ready";
  assert.throws(() => parseRevisionSnapshot(snapshot), /invalid_revision_snapshot/);
});
