import assert from "node:assert/strict";
import test from "node:test";
import {build} from "esbuild";

const {outputFiles} = await build({
  stdin:{contents:'export * from "./src/public-case-record"; export * from "./src/public-event-sources"; export * from "./src/public-case-catalog"; export {facilityFundingComparison} from "./src/disclosure-changes";',resolveDir:process.cwd()},
  bundle:true,write:false,platform:"node",format:"esm",
});
const {caseReviewCounterpart, earlierPublicCaseRecords, facilityFundingComparison, publicCaseQueueHref, publicCaseQueueLocation, publicCaseQueueMatches, publicCaseQueueStatus,
  publicCaseRecordFilings, publicCaseRecordScope, publicCaseReviewHref, publicCaseReviewLocation,
  readPublicCaseRecords, savePublicCaseRecord, publicCaseRecordReport, publicCaseReviewChoices,
  publicEventCandidateSource, publicEventKindCandidateSource, publicCaseLinksForSources} =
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

test("a prior review reopens its original receipt and cutoff", () => {
  const route = "#changes-kb-supply-contract";
  const href = publicCaseReviewHref(route,published,direct);
  assert.equal(href,`${route}?asOf=${published}&receipt=${direct}`);
  assert.deepEqual(publicCaseReviewLocation(href.split("?")[1]),{asOf:published,receipt:direct});
  assert.equal(publicCaseReviewLocation(`asOf=${published}&receipt=${direct}&receipt=${subsidiary}`),null);
  assert.equal(publicCaseReviewLocation(`asOf=2026-02-30&receipt=${direct}`),null);
  assert.equal(publicCaseReviewLocation(`asOf=${published}&receipt=invalid`),null);
});

test("a minute-specific director review shows only KIND filings already public", async () => {
  const route = "#changes-director-review";
  const asOf = "2026-03-26";
  const agenda = "20260326003185";
  const notice = "20260326003382";
  const receipts = ["20260326803185","20260326001463"];
  const [filing] = publicCaseReviewChoices(receipts,asOf,"17:49");
  assert.deepEqual(publicCaseReviewChoices(receipts,asOf,"17:48"),[]);
  assert.deepEqual(publicCaseReviewChoices(receipts,asOf,"17:49").map(row => row.receipt),[agenda]);
  assert.deepEqual(publicCaseReviewChoices(receipts,asOf,"17:50").map(row => row.receipt),[notice,agenda]);
  const href = publicCaseReviewHref(route,asOf,agenda,"17:49");
  assert.equal(href,`${route}?asOf=${asOf}&receipt=${agenda}&at=17%3A49`);
  const query = href.split("?")[1];
  assert.equal(publicCaseReviewLocation(query),null);
  assert.deepEqual(publicCaseReviewLocation(query,undefined,true),{asOf,receipt:agenda,at:"17:49"});
  assert.equal(publicCaseReviewLocation(query + "&at=17%3A50",undefined,true),null);
  assert.deepEqual(publicCaseLinksForSources([filing.rows[0].source],asOf,"17:48"),[]);
  assert.deepEqual(publicCaseLinksForSources([filing.rows[0].source],asOf,"17:49").map(link => link.href),[href]);
  const scope = await publicCaseRecordScope(filing,asOf);
  const report = publicCaseRecordReport(filing,scope,false,undefined,"17:49");
  assert.match(report,/KIND 조회 시각 · 17:49/u);
  assert.match(report,/총 재직기간은 이 접수에서 미확인/u);
  assert.throws(() => publicCaseRecordReport(filing,scope,false,undefined,"17:48"),/invalid_public_case_report_scope/u);
});

test("a subsidiary note export keeps original absence and amended amounts in their own receipts", async () => {
  const asOf = "2026-11-16";
  const original = "20261116001990";
  const corrected = "20261116002243";
  const [initial,amended] = publicCaseRecordFilings([original,corrected],asOf).sort((a,b) => a.receipt.localeCompare(b.receipt));
  const early = publicCaseRecordReport(initial,await publicCaseRecordScope(initial,asOf),false);
  const revised = publicCaseRecordReport(amended,await publicCaseRecordScope(amended,asOf),false);
  assert.match(early,/제목만 있어 해당 주석의 지분율·취득원가·장부금액은 미확인/u);
  assert.doesNotMatch(early,/8,603,663|20261116002243/u);
  assert.match(revised,/당분기말 · 지분율 100.0% · 취득원가 10,500,000천원 · 장부금액 8,603,663천원/u);
  assert.doesNotMatch(revised,/rcpNo=20261116001990/u);
  const [position] = publicCaseLinksForSources([amended.rows.find(row => row.key === "subsidiaryPosition:4").source],asOf);
  assert.equal(position.href,`#changes-ckd-subsidiary-note?asOf=${asOf}&receipt=${corrected}`);
  const beforePublication = publicCaseReviewChoices([original,corrected],asOf,"17:57");
  assert.deepEqual(beforePublication.map(filing => filing.receipt),["20261116002285"]);
  const [kindCorrection] = publicCaseReviewChoices([original,corrected],asOf,"17:58");
  const proof = kindCorrection.rows.find(row => row.key === "subsidiaryPosition:4").source;
  assert.deepEqual(publicCaseLinksForSources([proof],asOf,"17:57"),[]);
  assert.equal(publicCaseLinksForSources([proof],asOf,"17:58")[0].href,
    "#changes-ckd-subsidiary-note?asOf=2026-11-16&receipt=20261116002562&at=17%3A58");
});

test("the counterpart link preserves the cutoff and matches the exact filing period", () => {
  const route = "#changes-kb-facility-funding";
  const half = "20260814003323";
  const quarter = "20261116001891";
  const august = "2026-08-28";
  const november = "2026-11-16";
  const choicesInAugust = publicCaseReviewChoices([half,quarter],august);
  const [quarterDart,quarterKind,halfDart,halfKind] = publicCaseReviewChoices([half,quarter],november);
  assert.deepEqual(choicesInAugust,[halfDart,halfKind]);
  assert.equal(caseReviewCounterpart(quarterDart,choicesInAugust),undefined);
  assert.equal(caseReviewCounterpart(quarterDart,[quarterDart,quarterKind,halfDart,halfKind]),quarterKind);
  assert.equal(caseReviewCounterpart(halfKind,[quarterDart,quarterKind,halfDart,halfKind]),halfDart);
  const counterpart = caseReviewCounterpart(halfDart,choicesInAugust);
  assert.equal(counterpart.receipt,"20260814002750");
  assert.equal(publicCaseReviewHref(route,august,counterpart.receipt),
    `${route}?asOf=2026-08-28&receipt=20260814002750`);
});

test("the CP draft review keeps the selected receipt and its saved memo together", async () => {
  const dart = "20260722800459";
  const kind = "20260722000459";
  const asOf = "2026-12-14";
  const storage = memoryStorage();
  const [filing,mirror] = publicCaseReviewChoices([dart],asOf);
  assert.deepEqual([filing.receipt,mirror.receipt],[dart,kind]);
  assert.equal(caseReviewCounterpart(filing,[filing,mirror]),mirror);
  assert.deepEqual(publicCaseReviewChoices([dart],"2026-07-21"),[]);
  assert.deepEqual(publicCaseReviewChoices([dart],"2026-12-16").map(item => item.receipt),[dart,kind]);
  assert.deepEqual(publicCaseReviewChoices([dart],"2026-12-17"),[]);

  const scope = await publicCaseRecordScope(filing,asOf);
  const other = await publicCaseRecordScope(mirror,asOf);
  const note = await savePublicCaseRecord(storage,scope,"follow_up",exampleMemo,"2026-12-14T04:00:00.000Z");
  assert.deepEqual(readPublicCaseRecords(storage,scope),[note]);
  assert.deepEqual(readPublicCaseRecords(storage,other),[]);
  const report = publicCaseRecordReport(filing,scope,true,note);
  assert.match(report,/rcpNo=20260722800459/u);
  assert.match(report,/차기 CP 안내공시의 대외 인증 및 활동/u);
  assert.match(report,/지정 시작일 및 종료일은 미확인/u);
  assert.ok(report.includes(exampleMemo));
  assert.doesNotMatch(publicCaseRecordReport(mirror,other,true,note),/테스트 기록|rcpNo=20260722800459/u);
  for (const edition of [filing,mirror]) {
    const {source} = edition.rows[0];
    assert.deepEqual(publicCaseLinksForSources([source],asOf).map(link => link.href),
      [`#changes-ckd-cp-record?asOf=${asOf}&receipt=${edition.receipt}`]);
    assert.deepEqual(publicCaseLinksForSources([source],"2026-07-21"),[]);
    assert.deepEqual(publicCaseLinksForSources([{...source,sha256:"0".repeat(64)}],asOf),[]);
  }
});

test("the facility comparison uses the selected period and authority", () => {
  const half = "20260814003323";
  const quarter = "20261116001891";
  const quarterKind = "20261116002174";
  const august = facilityFundingComparison("2026-08-28",half);
  const november = facilityFundingComparison("2026-11-16",quarterKind);
  assert.equal(facilityFundingComparison("2026-08-27",half),undefined);
  assert.match(august.editions[0],/DART 반기보고서 · 20260814003323/u);
  assert.match(august.rows[0].before.evidence[0].url,/rcpNo=20260814003323/u);
  assert.match(november.editions[0],/KIND.*20261116002174/u);
  assert.match(november.rows[0].before.evidence[0].url,/kind\.krx\.co\.kr.*002174.*11013\.htm/u);
  assert.deepEqual(november.rows[0].after,august.rows[0].after);
  assert.equal(facilityFundingComparison("2026-11-16").editions[0],facilityFundingComparison("2026-11-16",quarter).editions[0]);
  const unavailable = facilityFundingComparison("2026-11-15",quarter);
  assert.match(unavailable.editions[0],/20261116001891/u);
  assert.match(unavailable.rows[0].before.text,/미확인/u);
  assert.deepEqual(unavailable.rows[0].before.evidence,[]);
});

test("a historical director review exports the selected exchange receipt and its unresolved item", async () => {
  const original = "20240326001027";
  const historicalKind = "20240326001648";
  const later = "20260326001153";
  const asOf = "2024-03-26";
  const [dart,kind] = publicCaseReviewChoices([original,later],asOf);
  assert.deepEqual([dart.receipt,kind.receipt],[original,historicalKind]);
  const report = publicCaseRecordReport(kind,await publicCaseRecordScope(kind,asOf),false);
  assert.match(report,/KIND 17:49.+20240326001648/u);
  assert.match(report,/이사회 전체 여성 이사 수는 미확인/u);
  assert.doesNotMatch(report,/20260326001153|dart\.fss\.or\.kr/u);
  const source = kind.rows.find(row => row.key === "directorCurrentRole").source;
  assert.deepEqual(publicCaseLinksForSources([source],asOf).map(link => link.href),[
    `#changes-kb-director-appointments?asOf=${asOf}&receipt=${historicalKind}`,
  ]);
  const [laterQuery] = publicCaseLinksForSources([source],"2026-12-15");
  assert.match(laterQuery.label,/2026-12-12 확인 범위/u);
  assert.equal(laterQuery.href,`#changes-kb-director-appointments?asOf=2026-12-12&receipt=${historicalKind}`);
  assert.deepEqual(publicCaseLinksForSources([source],"2026-12-99"),[]);
});

test("a multi-appointee report preserves printed names and links to the precise receipt", async () => {
  const receipt = "20260326003382";
  const asOf = "2026-03-26";
  const [filing] = publicCaseRecordFilings([receipt],asOf);
  const row = filing.rows.find(item => item.key === "directorCurrentRole:2");
  assert.deepEqual(publicCaseLinksForSources([row.source],asOf).map(link => link.href),[
    `#changes-director-review?asOf=${asOf}&receipt=${receipt}`,
  ]);
  const report = publicCaseRecordReport(filing,await publicCaseRecordScope(filing,asOf),false);
  assert.match(report,/조정희 · 공시 기재 현직/u);
  assert.match(report,/나승용의 현직은 이 접수에서 미확인/u);
  assert.doesNotMatch(report,/나승용 · 공시 기재 현직/u);
});

test("a queue link preserves the selected issuer, date and review filter", () => {
  const selected = {company:"kb",asOf:"2026-04-11",filter:"follow_up"};
  const hash = publicCaseQueueHref(selected);
  assert.equal(hash,"#changes-review-queue?company=kb&asOf=2026-04-11&review=follow_up");
  assert.deepEqual(publicCaseQueueLocation(hash.split("?")[1]),selected);
  assert.equal(publicCaseQueueLocation("company=all","kb").company,"all");
  assert.equal(publicCaseQueueLocation("asOf=2027-01-01"),null);
  assert.equal(publicCaseQueueLocation("company=kb&company=hold"),null);
  assert.equal(publicCaseQueueLocation("review=invalid"),null);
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
  assert.match(plain,/  - 발췌 · [^\n]+\n  - 위치 · `\/html\/body/u);
  assert.match(plain,/`\/html\/body\/div\/div\/table\/tbody\/tr\[3\]`/u);
  assert.match(plain,/\[KIND [^\n]+ · 15:49 · \d{14}\]/u);
  assert.ok(!plain.includes(subsidiary) && !plain.includes(exampleMemo));
  assert.ok(included.startsWith(plain) && included.includes("\n~~~~\n" + exampleMemo + "\n~~~~\n"));
  assert.ok(!publicCaseRecordReport(company,current,true,parentNote).includes("다른 회사의 메모"));
  assert.throws(() => publicCaseRecordReport(parent,current,true,note),/invalid_public_case_report_scope/u);
});

test("older cutoff notes are readable without carrying their state or text into the current review", async () => {
  const [parent,company] = publicCaseRecordFilings([direct,subsidiary],published);
  const previous = await publicCaseRecordScope(company,published);
  const current = await publicCaseRecordScope(company,"2026-04-11");
  const future = await publicCaseRecordScope(company,"2026-04-12");
  const other = await publicCaseRecordScope(parent,published);
  const storage = memoryStorage();
  await savePublicCaseRecord(storage,previous,"confirmed","지난 상태",now);
  const note = await savePublicCaseRecord(storage,previous,"follow_up",exampleMemo,"2026-12-13T04:01:00.000Z");
  await savePublicCaseRecord(storage,future,"confirmed","이후 조회일",now);
  await savePublicCaseRecord(storage,other,"confirmed","다른 제출회사",now);
  assert.deepEqual(earlierPublicCaseRecords(storage,current),[note]);
  assert.deepEqual(earlierPublicCaseRecords(storage,previous),[]);
  assert.deepEqual(readPublicCaseRecords(storage,current),[]);
  const review = publicCaseRecordReport(company,current,true,note);
  assert.ok(review.includes("검토 대기"));
  assert.ok(!review.includes(exampleMemo));
});

test("the queue shows only the dated status and distinguishes altered evidence", async () => {
  const [parent,company] = publicCaseRecordFilings([direct,subsidiary],published);
  const later = "2026-04-11";
  const storage = memoryStorage();
  const scope = await publicCaseRecordScope(company,published);
  const fresh = await savePublicCaseRecord(storage,scope,"follow_up",exampleMemo,now);
  assert.deepEqual(await publicCaseQueueStatus(storage,company,published),{state:"follow_up",recordedAsOf:published});
  assert.deepEqual(await publicCaseQueueStatus(storage,company,later),{state:"earlier_follow_up",recordedAsOf:published});
  assert.deepEqual(await publicCaseQueueStatus(storage,parent,later),{state:"waiting"});
  await savePublicCaseRecord(storage,await publicCaseRecordScope(company,"2026-04-12"),"confirmed",exampleMemo,now);
  const changed = {...fresh,fingerprint:"0".repeat(64),savedAt:"2026-12-13T04:01:00.000Z"};
  storage.setItem(`kdp.public-case-review.v1.${direct}.${published}.${changed.fingerprint}.${changed.id}`,JSON.stringify(changed));
  assert.deepEqual(await publicCaseQueueStatus(storage,company,later),{state:"evidence_updated",recordedAsOf:published});
  assert.deepEqual(await publicCaseQueueStatus(storage,company,published),{state:"follow_up",recordedAsOf:published});
});

test("the policy funding review distinguishes DART receipts from the dated agency notice", async () => {
  const halfYear = "20260814003323";
  const thirdQuarter = "20261116001891";
  const choices = [halfYear, thirdQuarter];
  const [filing] = publicCaseRecordFilings(choices,"2026-08-28");
  const before = await publicCaseRecordScope(filing,"2026-08-27");
  const current = await publicCaseRecordScope(filing,"2026-08-28");
  assert.equal(filing.receipt,halfYear);
  assert.deepEqual(publicCaseRecordFilings(choices,"2026-11-15").map(row => row.receipt),[halfYear]);
  assert.deepEqual(publicCaseRecordFilings(choices,"2026-11-16").map(row => row.receipt),[thirdQuarter,halfYear]);
  assert.deepEqual(publicCaseReviewChoices(choices,"2026-11-16").map(row => row.receipt),
    [thirdQuarter,"20261116002174",halfYear,"20260814002750"]);
  assert.notEqual(before.fingerprint,current.fingerprint);
  const old = publicCaseRecordReport(filing,before,false);
  assert.match(old,/금융위 홈페이지 게시는 미확인/u);
  assert.match(old,/산업통상부 참고자료/u);
  assert.match(old,/406억원/u);
  assert.doesNotMatch(old,/www\.fsc\.go\.kr/u);
  const priorIndustryPublication = publicCaseRecordReport(filing,await publicCaseRecordScope(filing,"2026-08-26"),false);
  assert.doesNotMatch(priorIndustryPublication,/406억원|www\.motir\.go\.kr|www\.fsc\.go\.kr/u);
  const report = publicCaseRecordReport(filing,current,false);
  assert.match(report,/960억원/u);
  assert.match(report,new RegExp(`viewer\\.do\\?rcpNo=${halfYear}`,"u"));
  assert.doesNotMatch(report,new RegExp(thirdQuarter,"u"));
  assert.match(report,/## 금융위원회 별도 공지/u);
  assert.match(report,/406억원/u);
  assert.match(report,/200억원/u);
  assert.match(report,/정규화한 원문 문단 SHA-256 · [a-f0-9]{64}/u);
  assert.match(report,/#page=12>\)\n  - PDF SHA-256 · f53e3f8394f34cd3/u);
  assert.match(report,/실제 대출 실행과 투자 집행·준공은 미확인/u);

  const storage = memoryStorage();
  const note = await savePublicCaseRecord(storage,before,"confirmed",exampleMemo,now);
  assert.deepEqual(await publicCaseQueueStatus(storage,filing,"2026-08-28"),{state:"evidence_updated",recordedAsOf:"2026-08-27"});
  assert.deepEqual(earlierPublicCaseRecords(storage,current),[note]);
  assert.doesNotMatch(publicCaseRecordReport(filing,current,true,note),/테스트 기록/u);

  const [,kind] = publicCaseReviewChoices([halfYear],"2026-08-28");
  const kindScope = await publicCaseRecordScope(kind,"2026-08-28");
  assert.deepEqual(earlierPublicCaseRecords(storage,kindScope),[]);
  const kindReport = publicCaseRecordReport(kind,kindScope,false);
  assert.match(kindReport,/KIND 16:30 · 경보제약 · 20260814002750/u);
  assert.match(kindReport,/\/002750\/20260814009631\/11012\.htm#:~:text=/u);
  assert.match(kindReport,/`\/html\/body\/p\[110\]`/u);
  assert.match(kindReport,/발췌 · [^\n]*960억원/u);
  assert.doesNotMatch(kindReport,/dart\.fss\.or\.kr|20260814003323/u);
});

test("a newer save for an older cutoff does not replace a more recent evidence review", async () => {
  const [filing] = publicCaseRecordFilings(["20260814003323"],"2026-08-29");
  const oldScope = await publicCaseRecordScope(filing,"2026-08-27");
  const newScope = await publicCaseRecordScope(filing,"2026-08-28");
  const storage = memoryStorage();
  await savePublicCaseRecord(storage,newScope,"confirmed","8월 28일 금융위 근거 대조",now);
  await savePublicCaseRecord(storage,oldScope,"follow_up","공지 전의 조회 기록","2026-12-13T04:01:00.000Z");
  const later = await publicCaseQueueStatus(storage,filing,"2026-08-29");
  assert.deepEqual(later,{state:"earlier_review",recordedAsOf:"2026-08-28"});
  assert.equal(publicCaseQueueMatches("pending",later.state),false);
  assert.equal(publicCaseQueueMatches("follow_up","earlier_follow_up"),true);
  assert.equal(publicCaseQueueMatches("pending","earlier_follow_up"),true);
  assert.equal(publicCaseQueueMatches("evidence_updated","evidence_updated"),true);
  assert.deepEqual(await publicCaseQueueStatus(storage,filing,"2026-08-27"),{state:"follow_up",recordedAsOf:"2026-08-27"});
});

test("selecting a KIND mirror keeps the exact official receipt, source positions and note", async () => {
  const dartReceipt = "20261116002123";
  const kindReceipt = "20261116002430";
  const asOf = "2026-11-16";
  assert.deepEqual(publicCaseReviewChoices([dartReceipt],"2026-11-15"),[]);
  assert.ok(!publicCaseReviewChoices([direct],asOf).some(filing => filing.receipt === kindReceipt));
  const [dart,kind] = publicCaseReviewChoices([dartReceipt,dartReceipt],asOf);
  assert.deepEqual([dart.receipt,kind.receipt],[dartReceipt,kindReceipt]);
  assert.equal(publicCaseReviewChoices([dartReceipt,kindReceipt],asOf).length,2);
  assert.equal(kind.rows.length,11);
  const kindScope = await publicCaseRecordScope(kind,asOf);
  const dartScope = await publicCaseRecordScope(dart,asOf);
  const storage = memoryStorage();
  const note = await savePublicCaseRecord(storage,kindScope,"follow_up",exampleMemo,now);
  const report = publicCaseRecordReport(kind,kindScope,true,note);
  assert.match(report,/KIND 17:27 · 종근당홀딩스 · 20261116002430/u);
  assert.match(report,/\/002430\/20261116005774\/11013\.htm#:~:text=/u);
  assert.match(report,/`\/html\/body\/table\[537\]\/tbody\/tr\[3\]`/u);
  assert.match(report,/발췌 · [^\n]*타법인증권 취득[^\n]*30,000[^\n]*0/u);
  assert.match(report,/단위 : 백만원\)\n  - 위치 · `\/html\/body\/table\[536\]\/tbody\/tr`/u);
  assert.match(report,/비교 열 · 조달금액, 사용금액/u);
  assert.doesNotMatch(report,/dart\.fss\.or\.kr|20261116002123/u);
  assert.deepEqual(readPublicCaseRecords(storage,dartScope),[]);
  assert.doesNotMatch(publicCaseRecordReport(dart,dartScope,true,note),/테스트 기록/u);
  assert.deepEqual(await publicCaseQueueStatus(storage,kind,asOf),{state:"follow_up",recordedAsOf:asOf});
  const candidate = publicEventKindCandidateSource(kindReceipt,"hold",asOf,"17:27");
  assert.equal(candidate.caseReceipt,kindReceipt);
  assert.equal(publicEventKindCandidateSource(kindReceipt,"kb",asOf,"17:27"),undefined);
});

test("a paired DART receipt exposes only its official source instead of the KIND rows", async () => {
  const dartReceipt = "20221025800193";
  const asOf = "2022-10-25";
  const [kind,dart] = publicCaseReviewChoices([prior],asOf);
  assert.deepEqual([kind.receipt,dart.receipt],[prior,dartReceipt]);
  const report = publicCaseRecordReport(dart,await publicCaseRecordScope(dart,asOf),false);
  assert.match(report,/DART · 경보제약 · 20221025800193/u);
  assert.match(report,/dart\.fss\.or\.kr\/report\/viewer\.do\?rcpNo=20221025800193/u);
  assert.doesNotMatch(report,/kind\.krx\.co\.kr|20221025000193/u);
  assert.equal(publicEventCandidateSource(dartReceipt,"kb",asOf).caseReceipt,dartReceipt);
});

test("answer citations enter the review for the exact authority and cutoff", () => {
  const receipt = "20261116002174";
  const asOf = "2026-11-16";
  const [kind] = publicCaseRecordFilings([receipt],asOf);
  const source = kind.rows[0].source;
  assert.deepEqual(publicCaseLinksForSources([source,source],asOf),[{
    id:receipt,label:`경보제약 · KIND 16:58 · ${receipt} 검토 열기`,
    href:`#changes-kb-facility-funding?asOf=${asOf}&receipt=${receipt}`,
  }]);
  assert.deepEqual(publicCaseLinksForSources([source],"2026-11-15"),[]);
  assert.deepEqual(publicCaseLinksForSources([{...source,xpath:"/html/body/p[98]"}],asOf),[]);
  assert.deepEqual(publicCaseLinksForSources([{...source,sha256:"0".repeat(64)}],asOf),[]);
});

test("the two December dividend notices keep their own receipt and only their verified rows", async () => {
  const dartNotice = "20261211801260";
  const dartVote = "20261211800885";
  const kindNotice = "20261211001260";
  const kindVote = "20261211000885";
  const date = "2026-12-11";
  assert.deepEqual(publicCaseReviewChoices([dartNotice,dartVote],"2026-12-10"),[]);
  const choices = publicCaseReviewChoices([dartNotice,dartVote],date);
  assert.deepEqual(choices.map(filing => filing.receipt),[dartNotice,kindNotice,dartVote,kindVote]);
  const [notice] = publicCaseRecordFilings([kindNotice],date);
  const [vote] = publicCaseRecordFilings([kindVote],date);
  const noticeScope = await publicCaseRecordScope(notice,date);
  const voteScope = await publicCaseRecordScope(vote,date);
  const storage = memoryStorage();
  const note = await savePublicCaseRecord(storage,noticeScope,"follow_up",exampleMemo,now);
  assert.deepEqual(readPublicCaseRecords(storage,voteScope),[]);
  const report = publicCaseRecordReport(notice,noticeScope,false,note);
  assert.match(report,/KIND 17:24 · 종근당 · 20261211001260/u);
  assert.match(report,/2026-12-10/u);
  assert.match(report,/주총 의결권 기준일 · 이 접수의 원문 위치 미확인/u);
  assert.doesNotMatch(report,/dart\.fss\.or\.kr|20261211801260|20261211000885|500원|테스트 기록/u);
  assert.match(publicCaseRecordReport(vote,voteScope,false),/2026-12-31/u);
  assert.deepEqual(publicCaseLinksForSources([notice.rows[0].source],date).map(link => link.href),
    [`#changes-ckd-dividend?asOf=${date}&receipt=${kindNotice}`]);
});
