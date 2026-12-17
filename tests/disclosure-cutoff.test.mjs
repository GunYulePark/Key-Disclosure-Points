import assert from "node:assert/strict";
import test from "node:test";
import {fileURLToPath} from "node:url";
import {build} from "esbuild";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import snapshot from "../src/snapshot.json" with {type: "json"};
import publicEvents from "../src/public-disclosure-events.json" with {type:"json"};
import {publicEventRowForReceipt} from "../src/public-event-query.mjs";

const {outputFiles} = await build({
  stdin: {
    contents: 'export * from "../src/disclosure-library"; export * from "../src/disclosure-decisions"; export {ownershipReviewReport} from "../src/ownership-review-report"; export {buildDividendVersionComparison} from "../src/dividend-version-comparison"; export {DividendVersionTable} from "../src/DividendVersionTable"; export {resolveCorrectionConflict} from "../src/correction-conflict"; export {compareRegisteredCorrectionBody} from "../src/correction-body-comparison"; export {assetReviewHref, assetReviewLocation, ckdAssetReview, ckdElectronicMeetingScenario} from "../src/ckd-asset-review"; export {krxThresholdScenario} from "../src/krx-market-threshold"; export {treasuryFilingAt} from "../src/treasury-filing-versions"; export {annualAuditCutoff, compareAnnualAmounts} from "../src/filing-financial-comparison"; export {default as KyongboAnnualAuditCase} from "../src/KyongboAnnualAuditCase"; export {default as attachmentRecords} from "../src/treasury-attachment-results.json"; export {centralFilingReviewPlan} from "../src/central-rag-route";',
    resolveDir: fileURLToPath(new URL(".", import.meta.url)),
  },
  bundle: true, write: false, platform: "node", format: "esm",
});
const {chatQuery, correctionReceiptEvidence, referenceCorrectionDecision, searchDisclosureLibrary, reviewDisclosureDecision,
  buildDividendVersionComparison, DividendVersionTable, resolveCorrectionConflict, compareRegisteredCorrectionBody,
  assetReviewHref, assetReviewLocation, ckdAssetReview, ckdElectronicMeetingScenario, krxThresholdScenario, treasuryFilingAt, annualAuditCutoff, compareAnnualAmounts,
  KyongboAnnualAuditCase, attachmentRecords, ownershipReviewReport, centralFilingReviewPlan} = await import(
  "data:text/javascript;base64," + Buffer.from(outputFiles[0].text).toString("base64")
);

const question = "종근당홀딩스 2026년 반기보고서의 자기주식보고서 첨부 의무와 필요한 조치는?";
const on = date => searchDisclosureLibrary("판단 기준일은 " + date + "입니다. " + question);
const correctionReceipt = "20261012000414";
const links = findings => findings.flatMap(item => item.links.map(link => link.url));

test("central first answers use the question's public filing date and requested portal", () => {
  const review = text => centralFilingReviewPlan(chatQuery(text, 'all'));
  const agm = review('경보제약이 2024년 2월 26일 KIND에 낸 주주총회소집결의에서 주총 장소와 배당안 가결 여부를 알려줘.');
  assert.equal(agm?.company, 'kb');
  assert.equal(agm?.family, 'agm_convocation');
  assert.equal(agm?.authority, 'KIND');
  assert.equal(agm?.published_on, '2024-02-26');
  assert.equal(agm?.receipt, undefined);
  const dividend = review('2023년 2월 15일 DART에 공시한 경보제약 현금ㆍ현물 배당 결정의 배당기준일과 주당 배당금은?');
  assert.equal(dividend?.published_on, '2023-02-15');
  assert.equal(dividend?.family, 'cash_dividend');
  assert.equal(dividend?.authority, 'DART');
  const sameDay = review('2025년 1월 23일 기준, 경보제약이 그날 KIND에 공개한 매출액 또는 손익구조 변경 공시의 영업이익은?');
  assert.equal(sameDay?.published_on, '2025-01-23');
  assert.equal(sameDay?.as_of, '2025-01-23');
  assert.equal(review('2024년 2월 26일 기준 경보제약 KIND 주주총회소집결의의 배당안은?'), undefined);
  assert.equal(review('툴젠의 2024년 2월 26일 KIND 주주총회소집결의 장소는?'), undefined);
});

test('central periodic review preserves the report period separately from its publication', () => {
  const review = text => centralFilingReviewPlan(chatQuery(text, 'all'));
  const plan = review('2026년 3월 18일 KIND에 제출한 종근당의 2025년 사업보고서에서 연결 자산총계와 부채총계는?');
  assert.equal(plan?.family, 'periodic_statement');
  assert.equal(plan?.published_on, '2026-03-18');
  assert.equal(plan?.period_end, '2025-12-31');
  assert.equal(plan?.variant, 'annual');
  const comparison = review('종근당 사업보고서 KIND 접수번호 20260318001977의 연결 자산총계가 2조원을 넘었나?');
  assert.equal(comparison?.receipt, '20260318001977');
  assert.equal(comparison?.period_end, '2025-12-31');
  assert.equal(review('종근당 사업보고서 KIND 접수번호 20260318001977의 연결 자산총계와 2조원 이상이면 생기는 공시 의무는?'), undefined);
});

test('a named product and disclosure date scope an approval to the matching filing', () => {
  const text = '2026년 1월 15일 기준 종근당 KIND의 테스트정 품목허가 공시의 신청일과 출시 계획은? 당일 공시를 기준으로 보여줘.';
  const plan = centralFilingReviewPlan(chatQuery(text, 'all'));
  assert.equal(plan?.family, 'marketing_approval');
  assert.equal(plan?.product, '테스트정');
  assert.equal(plan?.published_on, '2026-01-15');
  assert.equal(plan?.authority, 'KIND');
});

test('public day stays attached to a title that follows a product or annual reporting period', () => {
  const review = text => centralFilingReviewPlan(chatQuery(text, 'all'));
  const approval = review('2025년 4월 9일 DART에 제출한 종근당 엠파맥스에스정 품목허가 정정본의 정정 사유는?');
  assert.equal(approval?.published_on, '2025-04-09');
  assert.equal(approval?.authority, 'DART');
  assert.equal(approval?.edition, 'amended');
  assert.equal(approval?.product, '엠파맥스에스정');
  const earnings = review('2026년 2월 11일 KIND에 공개한 종근당홀딩스 자체 2025년 결산 손익구조 변경 공시의 연결 영업이익은?');
  assert.equal(earnings?.published_on, '2026-02-11');
  assert.equal(earnings?.period_end, '2025-12-31');
  assert.equal(earnings?.variant, 'own');
  const contract = review('2026년 4월 10일 DART에 낸 종근당홀딩스 자회사의 단일판매 공급계약 해지 공시의 해지금액은?');
  assert.equal(contract?.published_on, '2026-04-10');
  assert.equal(contract?.variant, 'subsidiary');
  const dividend = review('2023년 2월 16일 KIND에 낸 종근당홀딩스 자회사의 현금배당 결정에서 자회사명과 주당 배당금은?');
  assert.equal(dividend?.published_on, '2023-02-16');
  assert.equal(dividend?.variant, 'subsidiary');
});

test('a timed subsidiary filing keeps the holding issuer and operating company distinct', () => {
  const text = '2026년 2월 2일 오후 3시 6분 기준 종근당홀딩스가 종근당에 대해 KIND에 낸 2025년 결산 손익구조 변경 공시의 영업이익은?';
  const plan = centralFilingReviewPlan(chatQuery(text, 'all'));
  assert.equal(plan?.company, 'hold');
  assert.equal(plan?.subject, 'ckd');
  assert.equal(plan?.authority, 'KIND');
  assert.equal(plan?.kind_clock, '15:06');
  assert.equal(plan?.period_end, '2025-12-31');
  assert.equal(plan?.published_on, undefined);
});

test("KIND earnings questions keep the source authority, units and preliminary status", () => {
  const question = "2025년 1월 23일 기준, 경보제약이 그날 KIND에 공개한 매출액 또는 손익구조 변경 공시의 당해와 직전 영업이익, 재무제표 종류와 표 단위를 각각 알려줘. 이 접수에서 외부감사 후 확정 수치까지 알 수 있나요?";
  const review = input => {
    const query = chatQuery(input, "all");
    return reviewDisclosureDecision(query, searchDisclosureLibrary(input, "all"));
  };
  const details = review(question).details;
  assert.ok(details.some(row => row.text.includes("KIND 접수번호 20250123001015")));
  assert.ok(details.some(row => /10,453,728천원.*5,544,772천원/u.test(row.text) &&
    row.source?.url.includes("kind.krx.co.kr/external/2025/01/23/001015/")));
  assert.ok(details.some(row => /확정 수치는 이 공시에서 미확인/u.test(row.text)));
  assert.ok(!review(question.replace("1월 23일", "1월 22일")).details.some(row => /10,453,728|20250123001015/u.test(row.text)));
});

test("Holdings annual earnings cite the requested portal and respect its release minute", () => {
  const question = "2026년 2월 11일 기준, 종근당홀딩스가 당일 KIND에 공개한 2025년 결산 손익구조 변동 공시에서 당해·직전 영업이익 및 증감, 표 단위, 연결 여부, 감사 후 확정 실적을 알 수 있는지 알려줘.";
  const decide = input => reviewDisclosureDecision(chatQuery(input, "all"), searchDisclosureLibrary(input, "all")).details;
  const details = decide(question.replace("11일 기준", "11일 17시 05분 기준"));
  assert.ok(details.some(row => row.text.includes("KIND 접수번호 20260211001328")));
  const expectedRows = [
    [2, /연결/u], [6, /단위 천원/u], [8, /58,281,284천원.*35,486,435천원.*22,794,849천원.*\+64\.2%/u],
  ];
  for (const [position, value] of expectedRows) {
    assert.ok(details.some(row => value.test(row.text) &&
      row.source?.xpath === '/html/body/div/div/table/tbody/tr[' + position + ']' &&
      row.source.url.includes("/001328/20260128003320/91443.htm#:~:text=")));
  }
  assert.ok(details.some(row => /감사 후 확정 수치는 이 공시에서 미확인/u.test(row.text)));
  assert.ok(decide(question.replace("KIND", "DART")).some(row =>
    row.text.includes("58,281,284천원") && row.source?.url.includes("rcpNo=20260211801328")));
  for (const variant of [question.replace("11일 기준", "11일 17시 04분 기준"),
    question.replace("11일 기준", "12일 기준"), question.replace("종근당홀딩스가", "종근당이")]) {
    const withheld = decide(variant);
    assert.ok(withheld.some(row => /요청 항목은 미확인/u.test(row.text)));
    assert.ok(withheld.every(row => !row.source && !/58,281,284|20260211001328/u.test(row.text)));
  }
});

test("Korean AM and PM cutoffs preserve the holding company's subsidiary filing", () => {
  const question = "2025년 1월 23일 오후 6시 4분 기준, 종근당홀딩스가 경보제약에 대해 KIND에 낸 2024년 결산 매출액 또는 손익구조 변경 공시에서 영업이익과 표 단위, 감사 후 확정 수치를 알려줘.";
  const decide = input => reviewDisclosureDecision(chatQuery(input, "all"),searchDisclosureLibrary(input, "all"));
  const result = decide(question);
  assert.ok(result.details.some(row => /종근당홀딩스/u.test(row.label) && /KIND 접수번호 20250123001091.*경보제약/u.test(row.text)));
  assert.ok(result.details.some(row => row.text.includes("10,453,728천원") &&
    row.source?.url.includes("/001091/20250123002610/91443.htm#:~:text=")));
  assert.ok(result.details.some(row => /감사 후 확정 수치는 이 공시에서 미확인/u.test(row.text)));
  assert.ok(!result.details.some(row => row.label === "경보제약의 원문"));
  for (const time of ["오후 6시 3분","오전 6시 4분"]) {
    const withheld = decide(question.replace("오후 6시 4분",time)).details;
    assert.ok(withheld.some(row=>/미확인/u.test(row.text)));
    assert.ok(withheld.every(row => !row.source));
  }
  for (const time of ["오후 18시 4분","오전 0시 4분"]) {
    assert.equal(chatQuery(question.replace("오후 6시 4분",time), "all").cutoff.state,"invalid");
  }
});

test("convocation plans preserve the issuer, publication and unverified vote outcome", () => {
  const decide = input => reviewDisclosureDecision(chatQuery(input, "all"),searchDisclosureLibrary(input, "all"));
  const kb = "2025년 2월 25일 경보제약이 KIND에 낸 주주총회 소집결의의 예정 일시, 주당 현금배당안, 실제 가결 여부를 알려줘.";
  const details = decide(kb).details;
  assert.ok(details.some(row => row.text.includes("KIND 접수번호 20250225000756")));
  assert.ok(details.some(row => /2025-03-26.*09/u.test(row.text) && row.source?.url.includes("/000756/")));
  assert.ok(details.some(row => /50원/u.test(row.text) && row.source?.url.includes("/000756/")));
  assert.ok(details.some(row => /실제 가결 또는 승인 여부는 이 공시에서 미확인/u.test(row.text) && !row.source));
  assert.ok(!details.some(row => row.source?.url.includes("/001134/")));
  for (const input of [kb.replace("2월 25일","2월 24일"),"2025-02-25 16:07 기준 "+kb,kb+" 20250225001134"]) {
    const result=decide(input);
    assert.ok(result.details.some(row => /미확인/u.test(row.text)));
    assert.ok(result.details.every(row => !row.source));
  }

  const ckd = decide("2025년 2월 25일 종근당 KIND 주주총회소집결의의 주총 예정일과 이사 선임안은?").details;
  assert.ok(ckd.some(row => /이사 선임의 건/u.test(row.text) && row.source?.url.includes("/001134/")));
  const hold = decide("2024년 2월 28일 종근당홀딩스 DART 주주총회소집결의의 주당 배당안과 정관 변경 조문을 알려줘.").details;
  assert.ok(hold.some(row => /1,400원/u.test(row.text) && row.source?.url.includes("rcpNo=20240228800414")));
  assert.ok(hold.some(row => /정관 변경 대상 조문/u.test(row.label) && /미확인/u.test(row.text)));
});

test("a same-day convocation amendment preserves the actual agenda number in each filing", () => {
  const decide = input => reviewDisclosureDecision(chatQuery(input,"all"),searchDisclosureLibrary(input,"all"));
  const question = "종근당 주주총회소집결의에서 이사와 감사의 보수 한도 안건 번호와 실제 가결 여부를 알려줘";
  const original = "20240228000316";
  const amended = "20240228000868";
  const oldPath = "/000316/";
  const newPath = "/000868/";
  const choices = decide(`2024년 2월 28일 KIND ${question}`);
  assert.deepEqual(choices.receiptChoices.map(({receipt,publishedAt}) => [receipt,publishedAt]),[[original,"13:53"],[amended,"16:23"]]);
  const before = decide(`2024년 2월 28일 오후 4시 22분 기준 KIND ${question}`).details;
  assert.ok(before.some(row => row.text.includes("제6호 의안: 감사 보수") && row.source?.url.includes(oldPath)));
  assert.ok(before.every(row => !row.source?.url.includes(newPath)));
  const corrected = decide(`2024-02-28 기준 KIND 접수 ${amended} ${question}. 정정표도 확인해줘.`).details;
  assert.ok(corrected.some(row => row.text.includes("제4호 의안: 이사 보수") && row.source?.xpath.endsWith("table/tbody/tr[4]")));
  assert.ok(corrected.some(row => row.text.includes("제6호 의안: 감사 보수") && row.source?.xpath.endsWith("table[2]/tbody/tr[6]")));
  assert.ok(corrected.filter(row => row.source).every(row => row.source.url.includes(newPath)));
  assert.ok(corrected.some(row => row.label === "정기주총 실제 의결 결과" && /미확인/u.test(row.text) && !row.source));
  const compared = decide(`2024년 2월 28일 KIND ${question}. 정정 전후 비교`).details;
  assert.ok(compared.some(row => row.source?.url.includes(oldPath) && row.text.includes("제6호 의안")));
  assert.ok(compared.some(row => row.source?.url.includes(newPath) && row.text.includes("제4호 의안")));
  const dart = decide(`2024-02-28 기준 DART 접수 20240228800868 ${question}`).details;
  assert.ok(dart.some(row => row.source?.url.includes("rcpNo=20240228800868") && row.text.includes("제4호 의안")));
  const wrong = decide(`2024-02-28 기준 KIND 접수 ${amended} ${question.replace("종근당","종근당홀딩스")}`).details;
  assert.ok(wrong.every(row => !row.source));
  const kb = decide("2024년 2월 26일 경보제약이 KIND에 낸 주주총회 소집결의의 주당 현금배당안하고 실제 가결 여부").details;
  assert.ok(kb.some(row => row.text.includes("1주당 50원") && row.source?.url.includes("/000665/")));
  assert.ok(kb.some(row => row.label === "정기주총 실제 의결 결과" && /미확인/u.test(row.text)));
});

test("a registered disposition decision answers with plan rows and withholds actual exercise", () => {
  const question = "2025년 10월 15일 기준, 종근당홀딩스가 그날 KIND에 공개한 자기주식 처분결정에 적힌 보통주 수량, 주당 처분 가격, 처분예정금액은 얼마이며 그 공시에서 실제 교환권 행사도 확인되나요?";
  const decide = input => reviewDisclosureDecision(chatQuery(input, "all"),searchDisclosureLibrary(input, "all"));
  const details = decide(question).details;
  assert.ok(details.some(row => row.text.includes("KIND 접수번호 20251015000611")));
  for (const value of ["249,303", "56,500", "14,085,619,500"]) {
    assert.ok(details.some(row => row.text.includes(value) && row.source?.url.includes("/000611/20251015001603/11333.htm#:~:text=")));
  }
  assert.ok(details.some(row => row.source?.xpath === "/html/body/p[7]" && /행사시점/u.test(row.text)));
  assert.ok(details.some(row => /실제 교환권 행사는 미확인/u.test(row.text)));
  for (const variant of [question.replace("10월 15일", "10월 14일"), question.replace("10월 15일", "10월 16일"),
    question.replace("10월 15일 기준", "10월 15일 17시 08분 기준"),
    question.replace("종근당홀딩스", "종근당")]) {
    assert.ok(!decide(variant).details.some(row => /20251015000611|14,085,619,500/u.test(row.text)));
  }
  assert.ok(decide(question.replace("10월 15일 기준", "10월 15일 17시 09분 기준")).details.some(row => row.text.includes("20251015000611")));
});

test("a disposal result report cites its accounting assumption and withholds actual exercise", () => {
  const decide = input => reviewDisclosureDecision(chatQuery(input,"all"),searchDisclosureLibrary(input,"all")).details;
  const question = "2025년 10월 23일 종근당홀딩스가 KIND에 낸 자기주식처분결과보고서의 주식수와 단가, 처분가액 및 실제 교환청구 여부를 알려줘.";
  const kind = decide(question);
  assert.ok(kind.some(row => row.text.includes("KIND 접수번호 20251023000514")));
  assert.ok(kind.some(row => /249,303주.*56,500원.*14,085,619,500원/u.test(row.text) && row.source?.xpath === "/html/body/table[4]/tbody/tr[1]"));
  assert.ok(kind.some(row => row.text.includes("교환청구된 것으로 간주") && row.source?.xpath === "/html/body/table[5]/tbody/tr[1]"));
  assert.ok(kind.some(row => row.text.includes("교환청구 시점에 확정") && row.source?.xpath === "/html/body/table[5]/tbody/tr[2]"));
  assert.ok(kind.some(row => /실제 교환청구일·처분수량은 미확인/u.test(row.text)));
  assert.ok(kind.filter(row => row.source).every(row => row.source.url.includes("/000514/20251023001351/00683.htm")));
  const dart = decide("2025-10-23 기준 종근당홀딩스 DART 접수 20251023000406의 자기주식 처분 결과와 교환권 실제 행사를 알려줘.");
  assert.equal(dart.filter(row => row.source).length,3);
  assert.ok(dart.filter(row => row.source).every(row => row.source.url.includes("rcpNo=20251023000406")));
  for (const blocked of [question.replace("23일", "22일"), question.replace("종근당홀딩스", "종근당"),
    `2025년 10월 23일 오후 5시 39분 기준 ${question}`]) {
    const details = decide(blocked);
    assert.ok(details.every(row => !row.source && !row.text.includes("249,303")));
  }
  assert.ok(decide(`2025년 10월 23일 오후 5시 40분 기준 ${question}`).some(row => row.text.includes("249,303주")));
});

test("planned off-exchange sales show drafts and verified examples with the requested agency and scope", () => {
  const review = question => {
    const query = chatQuery(question, "all");
    assert.equal(query.ownershipTransfer, true);
    assert.deepEqual(searchDisclosureLibrary(question), []);
    return reviewDisclosureDecision(query, []).details;
  };
  const generic = "상장사 임원이 보통주를 장외매도할 때 매도인과 매수인 공시, 작성 예시를 알려줘.";
  const drafts = review(generic);
  assert.equal(drafts.filter(row => /^초안 [1-5] ·/u.test(row.label)).length, 5);
  assert.equal(drafts.filter(row => row.source?.xpath).length, 3);
  assert.ok(drafts.some(row => /미확인 · 제출 일정/u.test(row.label)));
  assert.ok(!drafts.some(row => row.text.includes("733,620")));
  const withReceipt = "종근당 이주원 임원의 주식 장외매도 공시 예시. 접수번호 DART 20261008000694";
  const cited = review(withReceipt).filter(row => row.source?.xpath);
  assert.equal(cited.length, 1);
  assert.match(cited[0].source.url, /rcpNo=20261008000694.+#:~:text=/u);
  assert.ok(!review("2026-10-01 기준 " + withReceipt).some(row => row.source?.xpath));
  assert.ok(!review(withReceipt.replace("종근당 ", "종근당바이오 ")).some(row => row.source?.xpath));
  assert.equal(chatQuery("종근당 자기주식 신탁계약 체결 공시의 배당과 취득한도 차이는?", "all").ownershipTransfer, false);
});

test("a planned personal transfer resolves the buyer shorthand and keeps unconfirmed terms out of the drafts", () => {
  const question = "종근당 이주원 상무가 29년 7월에 홀딩스에 지분을 매도한다고 가정하면 무슨 공시를 언제 내야 하나?";
  const decide = text => reviewDisclosureDecision(chatQuery(text, "all"), []);
  const review = decide(question);
  const {scope, missing, procedures, publicFacts, drafts} = review.ownershipCase;
  assert.match(review.title, /이주원 → 종근당홀딩스/u);
  assert.match(scope[0].text, /2029년 7월.*실제 거래와 확정 일정은 미확인/u);
  assert.match(missing.text, /수량·단가·총액.*계약일·최초 지급일·주식 인도일/u);
  assert.match(procedures[0].label, /30일 전/u);
  assert.match(procedures[0].text, /1% 이상 또는 50억원 이상/u);
  const largeHolding = procedures.find(row => row.label.includes("대량보유"));
  assert.match(largeHolding.text, /5일 이내.*계약체결일.*인도일 중 빠른 날/u);
  assert.ok(procedures.some(row => row.label.includes("취득 결정 당일") && row.source.url.includes("kind.krx.co.kr")));
  assert.ok(procedures.some(row => row.label.includes("결의 다음 날") && row.source.url.includes("1032985263")));
  const articles = procedures.flatMap(({source, alternative}) =>
    [source, alternative].flatMap(proof => proof?.centralArticles ?? []).map(({series, article}) => `${series}:${article}`));
  assert.deepEqual(new Set(articles), new Set([
    "capital-act:147", "capital-act:161", "capital-act:172", "capital-act:173", "capital-act:173의3", "capital-act:174",
    "capital-decree:153", "capital-decree:171", "capital-decree:200", "capital-decree:200의3",
    "commercial-act:398", "fsc-insider:9의5", "krx-rule:7", "krx-listing:83",
  ]));
  assert.match(procedures.find(row => row.source?.centralArticles?.some(article => article.series === "krx-listing")).text, /2일 이내.*미확인/u);
  assert.ok(publicFacts.some(row => row.source.url.includes("/000885/") && row.alternative.url.includes("20260828001906")));
  assert.ok(publicFacts.some(row => row.source.url.includes("/000868/") && row.alternative.url.includes("20261008000694")));
  assert.ok(publicFacts.some(row => row.source.url.includes("/001997/") && row.alternative.url.includes("20260323001384")));
  assert.ok(publicFacts.some(row => row.source.url.includes("/000901/")));
  assert.ok(drafts.some(row => row.source?.url.includes("/000916/") && row.source.xpath.endsWith("tr[5]")));
  const fields = drafts.filter(row => /^초안 [1-6] ·/u.test(row.label));
  assert.equal(fields.length, 6);
  assert.ok(fields.every(row => /미확인/u.test(row.text) && !/733,620|204,813|88,686|94,044|528,807/u.test(row.text)));
  assert.match(fields[1].text, /이주원 신고 행은 장외매도.*종근당홀딩스 신고 행은 장외매수/u);
  assert.ok(!decide(question.replace("홀딩스에", "샘플홀딩스에")).ownershipCase);
  assert.ok(!decide(question.replace("종근당 ", "종근당바이오 ")).ownershipCase);
  assert.ok(!decide("2026년 12월 8일 기준 " + question).ownershipCase);
  assert.ok(!decide(question + " DART 접수 20261008000694").ownershipCase);
  assert.match(decide(question.replace("29년 7월에 ", "")).ownershipCase.scope[0].text, /예정월은 미확인/u);
  const example = "\n가정: 수량 80,000주, 단가 62,500원, 계약일 2027-01-12, 결제일 2027-01-22";
  const withScenario = decide(question.replace("29년 7월에 ", "") + example).ownershipCase;
  assert.equal(withScenario.scenario.plan.amount, 5_000_000_000n);
  assert.equal(withScenario.scenario.disposition.largeHolding.buyer, "2027-01-19");
  assert.deepEqual(withScenario.drafts, drafts);
  assert.deepEqual(withScenario.missing, missing);
  assert.deepEqual(withScenario.publicFacts, publicFacts);
  assert.ok(!decide(question.replace("홀딩스에", "샘플홀딩스에") + example).ownershipCase);
  assert.ok(decide(question.replace("지분을 매도", "지분을 장외 매도") + example).ownershipCase?.scenario);
  const report = ownershipReviewReport(withScenario);
  assert.match(report, /미확인 · 제출 일정 확정에 필요한 항목/u);
  assert.match(report, /20260828001906.+\n.+원문 위치/u);
  assert.match(report, /ead3dda8f613cddbe38b53aa1a31f810cb2d9d18b8f4a80e7afd9c8017fb6acb/u);
  assert.doesNotMatch(report, /가정값 검산과 서식 초안|80,000주|62,500원|2027-01-12/u);
  const withAssumedTerms = ownershipReviewReport(withScenario, true);
  assert.ok(withAssumedTerms.startsWith(report));
  assert.match(withAssumedTerms.slice(report.length), /가정값 검산과 서식 초안.*2027-01-19.*\+80,000주/su);
  assert.doesNotMatch(withAssumedTerms.slice(report.length), /733,620|528,807/u);
});

test("a numbered ministry guide question retains the institution and is gated by publication date", () => {
  const question = "법무부 자기주식 제3차 개정 상법 길라잡이 문답 11에서 보유처분계획을 고치면 이사회 재결의를 해야 하나요?";
  const lookup = day => {
    const request = `${day} 기준 ${question}`;
    const query = chatQuery(request, "all");
    assert.deepEqual(query.externalCompanies, []);
    return reviewDisclosureDecision(query, searchDisclosureLibrary(request));
  };
  const published = lookup("2026-03-11");
  assert.match(published.title, /소각·보유·처분 절차/u);
  assert.ok(published.details.some(({source}) => source?.url.endsWith("491790/download.do#page=18")));
  assert.ok(lookup("2026-03-10").details.every(({source}) => !source?.url.includes("491790")));
  assert.deepEqual(chatQuery("대상 회사: 법무부. 자기주식 보고서", "all").externalCompanies, ["법무부"]);
});

test("a treasury approval question preserves the exact meeting receipt and withholds approval", () => {
  const decide = request => reviewDisclosureDecision(chatQuery(request,"all"),searchDisclosureLibrary(request));
  const prompt = "경보제약 자기주식보유처분계획이 정기주총에서 승인됐나요? 접수 20260326002440";
  const exact = decide(`2026-03-26 기준 ${prompt}`).details;
  assert.ok(exact.some(row => row.text.includes("5개 안건") && row.source?.xpath.endsWith("tr[1]")));
  assert.ok(exact.some(row => row.text.includes("정관 변경의 건 · 가결") && row.source?.xpath.endsWith("tr[4]")));
  assert.ok(exact.filter(row => row.source).every(row => row.source.url.includes("/002440/") && !row.alternative));
  assert.ok(exact.some(row => row.text.includes("실제 승인 여부는 미확인") && !row.source));
  for (const text of [`2026-03-25 기준 ${prompt}`,`2026-03-26 기준 ${prompt.replace("경보제약","종근당")}`,
    `2026-04-01 기준 ${prompt.replace("정기주총","3월 27일 정기주총")}`]) {
    assert.ok(decide(text).details.every(row => !row.source));
  }
  assert.match(decide("툴젠의 올해 주총에서 자기주식보유처분계획이 승인됐나요?").details[0].text,/툴젠의 주총 승인 여부는 미확인/u);
});

test("the named institution has its own publication cutoff and jurisdiction", () => {
  const decide = request => reviewDisclosureDecision(chatQuery(request,"all"),searchDisclosureLibrary(request));
  const prompt = "경보제약의 품목 허가취소에 대한 식약처 공식 공지 원문";
  assert.ok(decide(`2026-10-12 기준 ${prompt}`).details.every(row => !row.source));
  const request = "경보제약 대한약사회 2026누331 본안 사건번호";
  assert.ok(decide(`2026-10-11 기준 ${request}`).details.every(row => !row.source));
  const published = decide(`2026-10-12 기준 ${request}`).details;
  assert.ok(published.some(row => row.text.includes("2026누331") && row.source?.url.includes("boardSeq=227171")));
  assert.ok(published.some(row => row.text.includes("항소심 본안 결과는 미확인") && !row.source));
});

test("interim assets use the requested published edition and require a same-day amendment choice", () => {
  const decide = request => reviewDisclosureDecision(chatQuery(request,"all"),searchDisclosureLibrary(request));
  const prompt = "종근당 2026년 반기 별도·연결 자산총계 정정본";
  const receipts = ["20261022000303","20261022000477","20261022000500"];
  const choices = decide(`2026-10-22 기준 ${prompt}`);
  assert.deepEqual(choices.receiptChoices.map(({receipt}) => receipt),receipts);
  assert.ok(decide(`2026-10-21 기준 ${prompt}`).details.every(row => !row.source));
  const exact = decide(`2026-10-22 기준 ${prompt} 접수 ${receipts[1]}`).details;
  assert.deepEqual(exact.map(row => row.text.split("원")[0]),["1,852,707,803,304","1,866,182,332,736"]);
  assert.ok(exact.every(row => row.source?.url.includes(`rcpNo=${receipts[1]}`)));
  assert.deepEqual(decide(`2026-10-22 기준 접수 ${receipts[1]} 별도·연결 자산총계`).details,exact);
  const kind = decide("2026-10-22 기준 KIND 접수 20261022000682 별도·연결 자산총계").details;
  assert.deepEqual(kind.map(row => row.text.split("원")[0]),exact.map(row => row.text.split("원")[0]));
  assert.ok(kind.every(row => row.text.includes("17:26") && row.source?.url.includes("/000682/") && !row.alternative));
  const kindChoices = decide(`2026-10-22 기준 ${prompt} KIND`).receiptChoices;
  assert.deepEqual(kindChoices.map(({publishedAt}) => publishedAt),["15:41","17:26","17:46"]);
  const earlyQuarter = decide("2026-11-16 기준 종근당 2026년 3분기 최초 분기보고서 별도 자산총계 KIND").details[0];
  const laterQuarter = decide("2026-11-16 기준 종근당 2026년 3분기 정정본 별도 자산총계 KIND").details[0];
  assert.equal(earlyQuarter.text.split("원")[0],laterQuarter.text.split("원")[0]);
  assert.match(earlyQuarter.source.url,/\/002285\//u);
  assert.match(laterQuarter.source.url,/\/002562\//u);
  const approved = decide("2026-03-26 기준 종근당 2025년 결산 별도 자산총계와 주총 승인 여부 KIND 원문").details;
  assert.match(approved.find(row => row.label === "주주총회 승인").source.url,/\/001137\//u);
  const paired = decide("2026-08-14 기준 종근당 2026년 1분기와 종근당홀딩스 2026년 반기의 별도 자산총계를 각각 확인").details;
  assert.deepEqual(paired.map(row => new URL(row.source.url).searchParams.get("rcpNo")),["20260814003989","20260515002659"]);
  const transaction = decide("2025-06-12 기준 종근당 2025년 시흥 배곧 연구부지 유형자산 취득의 자산총액과 2024년 말 연결 재무 기준, 자산총액 대비 비율을 알려줘.");
  assert.ok(transaction.details.some(row => row.text.includes("1,458,764,796,383원") && row.source?.url.includes("20250612800223")));
});

test("a published statement keeps its own assets and leaves later threshold status unverified", () => {
  const decide = request => reviewDisclosureDecision(chatQuery(request,"all"),searchDisclosureLibrary(request));
  const request = "2026년 8월 14일 종근당이 KIND에 제출한 2026년 반기보고서의 연결 자산총계와 별도 자산총계, 연결 자본총계와 비지배지분을 알려줘. 반기말 연결자산이 2조 원 이상인지와 2026년 말 도달 여부도 확인해줘.";
  const details = decide(request).details;
  assert.ok(details.some(row => row.label === "보고기간 말 연결 자산과 2조원 대조" &&
    row.text === "2026-06-30 기준 2조원 미만입니다."));
  assert.ok(details.some(row => row.label === "이후 2조원 도달 여부" && /미확인/u.test(row.text) && !row.source));
  for (const amount of ["1,866,182,332,736", "1,852,707,803,304", "1,018,331,725,952", "2,847,510,268"]) {
    assert.ok(details.some(row => row.text.includes(amount) && row.source?.url.includes("/002962/20260814010446/11012.htm")));
  }
  assert.ok(!details.some(row => row.label === "별도 자본총계"));
  for (const prompt of [request.replace("8월 14일","8월 13일"), request.replace("8월 14일","8월 32일"),
    "2026-08-13 기준 " + request, request + " KIND 접수 20261022000682"]) {
    const result = decide(prompt);
    assert.ok(result.details.some(row => /미확인/u.test(row.text)));
    assert.ok(result.details.every(row => !row.source));
  }
  const later = decide(request.replace("8월 14일","10월 22일"));
  assert.deepEqual(later.receiptChoices.map(choice => choice.receipt),["20261022000386","20261022000682","20261022000721"]);
});

test("asset comparisons cite the prior fiscal column in the requested Korean filing", () => {
  const decide = request => reviewDisclosureDecision(chatQuery(request,"all"),searchDisclosureLibrary(request)).details;
  const half = "종근당 2026년 반기보고서에서 연결·별도 자산총계와 직전 사업연도 말 자산총계를 알려줘";
  for (const [authority,receipt] of [["KIND","/002962/20260814010446/11012.htm"],["DART","rcpNo=20260814003547"]]) {
    const details = decide(`${half} ${authority} 원문`);
    for (const [scope,current,prior] of [["연결","1,866,182,332,736","1,800,298,497,462"],
      ["별도","1,852,707,803,304","1,786,937,713,807"]]) {
      const direct = details.find(row => row.label === `${scope} 자산총계`);
      const comparison = details.find(row => row.label === `직전 ${scope} 자산총계`);
      assert.match(direct.text,new RegExp(current));
      assert.match(comparison.text,new RegExp(`${prior}원.*2025-12-31`));
      assert.ok(comparison.source.url.includes(receipt));
      assert.ok(decodeURIComponent(new URL(comparison.source.url).hash).includes(prior));
      assert.equal(comparison.source.xpath,direct.source.xpath);
    }
  }
  const annual = decide("종근당 2025년 사업보고서에서 연결 자산총계와 직전 사업연도 말 비교 열을 KIND 원문으로 알려줘");
  assert.ok(annual.some(row => row.text.includes("1,458,764,796,383원") && row.text.includes("2024-12-31") && row.source?.url.includes("/001977/")));
  const quarter = "종근당 2026년 3분기 최초 분기보고서에서 연결 자산총계를 KIND 원문으로 알려줘";
  const explicit = decide(`${quarter}. 같은 보고서의 2026년 6월 30일 비교 열도 확인해줘.`);
  assert.ok(explicit.some(row => row.text.includes("1,873,783,806,096원") && row.source?.url.includes("/002285/")));
  assert.ok(explicit.some(row => row.label.includes("2026-06-30") && /미확인/u.test(row.text) && !row.source));
  assert.ok(explicit.every(row => !row.text.includes("1,800,298,497,462원") && !row.source?.url.includes("/002962/")));
  const previousQuarter = decide(`${quarter}. 직전 분기 말 비교 열도 보여줘.`);
  assert.ok(previousQuarter.some(row => row.label.includes("직전 분기") && /미확인/u.test(row.text) && !row.source));
  const firstQuarter = decide("종근당 2026년 1분기 최초 분기보고서에서 연결 자산총계와 직전 분기 말 비교 열을 KIND 원문으로 보여줘.");
  assert.ok(firstQuarter.some(row => row.label.includes("직전 분기") && row.text.includes("2025-12-31") &&
    row.text.includes("1,800,298,497,462원") && row.source?.url.includes("/002893/")));
});

test("the electronic meeting notice comparison preserves the issuer and release sequence", () => {
  const answer = (date, text, company = "all") => {
    const request = `${date} 기준 ${text}`;
    return reviewDisclosureDecision(chatQuery(request,company), searchDisclosureLibrary(request,company));
  };
  const base = "종근당홀딩스 전자주총 소집공고와 기존 전자투표 공고를 비교해줘";
  const previous = answer("2026-07-20",base);
  assert.equal(previous.details[1].source.xpath,"/html/body/p[16]");
  assert.match(previous.details[1].source.url,/rcpNo=20260225003126/u);
  assert.match(previous.details[2].text,/시행령 원문은 미확인/u);
  const beforeGuide = answer("2026-11-24",base);
  assert.ok(beforeGuide.details.some(row => row.text.includes("실시간 참여")));
  assert.ok(beforeGuide.details.every(row => !row.source?.url.includes("moj.go.kr")));
  const current = answer("2026-11-25",base);
  assert.equal(current.details[0].source.url,"https://www.moj.go.kr/bbs/moj/495/612621/artclView.do");
  assert.ok(current.details.some(row => row.source?.url.endsWith("#page=23")));
  for (const [company,receipt,xpath] of [
    ["종근당","20260311003926","/html/body/p[18]"],
    ["종근당홀딩스","20260225003126","/html/body/p[12]"],
    ["경보제약","20260225004961","/html/body/p[26]"],
  ]) {
    const draftQuestion = `${company} 전자주총 소집공고 수정 위치와 문구 초안을 보여줘`;
    const draft = answer("2026-11-25",draftQuestion).details;
    const position = draft.find(row => row.label.endsWith("소집공고 반영 위치"));
    assert.match(position.text,/전자주주총회 당일 출석 및 참여/u);
    assert.equal(position.source.xpath,xpath);
    assert.equal(new URL(position.source.url).searchParams.get("rcpNo"),receipt);
    assert.match(draft.find(row => row.label.includes("문구 초안")).text,/\[접속 주소\]/u);
    assert.match(draft.find(row => row.label === "작성 전 확인").text,/미확인/u);
    assert.ok(answer("2026-11-24",draftQuestion).details.every(row => !row.label.includes("문구 초안")));
  }
  for (const text of ["종근당홀딩스 20260311003926 전자주총 소집공고와 사전 전자투표를 비교해줘",
    "툴젠의 전자주총 소집공고와 기존 전자투표를 비교해줘", "종근당홀딩스 2027년 정기주총 소집공고와 전자주총 사전 전자투표 내용은?",
    "종근당홀딩스 20260311003926 전자주총 소집공고 문구 초안을 보여줘"]) {
    const missing = answer("2026-12-13",text,"hold");
    assert.match(missing.title,/미확인/u);
    assert.ok(missing.details.every(row => !row.source));
  }
});

test("the depositary's listing record is distinct from the reported plan and visible on the listing date", () => {
  const answer = (date, text) => {
    const request = `${date} 기준 ${text}`;
    return reviewDisclosureDecision(chatQuery(request,"all"),searchDisclosureLibrary(request));
  };
  const base = "종근당홀딩스 제4-1회 회사채 보고서의 증권상장일과 실제 상장 확인을 구분해줘";
  const previous = answer("2026-07-01",base);
  assert.ok(previous.details.some(row => /2026년 07월 02일/u.test(row.text) && row.source?.url.includes("rcpNo=20260701000582")));
  assert.ok(previous.details.some(row => /실제 상장 확인은 미확인/u.test(row.text)));
  const current = answer("2026-07-02",base);
  assert.deepEqual(current.details.filter(row => row.source?.url.includes("seibro.or.kr")).map(row =>
    [row.source.xpath,new URL(row.source.url).searchParams.get("txt_code")]), [["/html/body/div[2]/section[3]/table/tbody/tr[12]","KR6001631G77"]]);
  for (const text of ["종근당홀딩스 DART 20260701000582 회사채의 증권상장일 원문만",
    "종근당홀딩스 제4-1회 KR6001632G76 실제 상장일", "종근당 제4-1회 회사채의 실제 상장일"]) {
    const result = answer("2026-07-02",text);
    assert.ok(result.details.every(row => !row.source?.url.includes("seibro.or.kr")));
  }
});

test("a requested KIND edition provides only the fields verified for that edition", () => {
  const answer = (authority, receipt) => {
    const request = `2025-03-18 기준 종근당홀딩스 2024년 결산 감사보고서 제출 ${authority} ${receipt}의 별도 당기순이익을 알려줘.`;
    return reviewDisclosureDecision(chatQuery(request,"all"),searchDisclosureLibrary(request));
  };
  const filing = answer("DART","20250318800944");
  assert.ok(filing.details.some(row => /11,798,248,796원/u.test(row.text) && row.source?.url.includes("20250318800944")));
  const requested = answer("KIND","20250318000944");
  assert.ok(requested.details.some(row => /11,798,248,796원/u.test(row.text) && row.source?.url.includes("/000944/") &&
    row.source.xpath === "/html/body/div/div/table/tbody/tr[19]"));
  const audit = publicEvents.filings.find(row => row.receipt === "20250318800944");
  const amount = audit.rows.find(row => row.key === "separateNetIncome");
  const unverified = {...amount,source:{...amount.source,sha256:"0".repeat(64)}};
  assert.equal(publicEventRowForReceipt(audit,unverified,["20250318000944"]),undefined);
});

test("annual financial comparisons preserve sign and distinguish rounding from a difference in filed values", () => {
  assert.deepEqual(compareAnnualAmounts("(2)", "(1,500)"), {sameAtThousandWon:true, displayedDifferenceWon:500n});
  assert.deepEqual(compareAnnualAmounts("2", "1,499"), {sameAtThousandWon:false, displayedDifferenceWon:-501n});
  assert.equal(compareAnnualAmounts("미확인", "1,500"), undefined);
});

test("the shared audit date withholds amounts and source links until their filings are public", () => {
  const checkedThrough = "2026-12-12";
  const at = query => renderToStaticMarkup(createElement(KyongboAnnualAuditCase, {asOf:annualAuditCutoff(query, checkedThrough)}));
  assert.equal(annualAuditCutoff(undefined, checkedThrough), checkedThrough);
  const beforeAudit = at("asOf=2026-03-15");
  assert.match(beforeAudit, /108,045천원/u);
  assert.doesNotMatch(beforeAudit, /182,293,090|20260316800944|20260318001475/u);
  const audit = at("asOf=2026-03-16");
  assert.match(audit, /182,293,090원/u);
  assert.match(audit, /74,248,090원/u);
  assert.match(audit, /20260316800944/u);
  assert.doesNotMatch(audit, /20260318001475|DART 재무제표 승인 행/u);
  assert.match(audit, /341,447,000원.*267,199,128원/u);
  assert.doesNotMatch(audit, /DART 법인세비용 행/u);
  assert.match(at("asOf=2026-03-18"), /20260318001475.*DART 법인세비용 행/u);
  assert.doesNotMatch(at("asOf=2026-03-25"), /DART 재무제표 승인 행/u);
  assert.match(at("asOf=2026-03-26"), /DART 재무제표 승인 행/u);
  for (const query of ["asOf=", "asOf=2026-02-30", "asOf=2026-12-13", "asOf=2026-03-15&asOf=2026-03-26"]) {
    const invalid = at(query);
    assert.match(invalid, /조회 기준일을 입력하세요/u);
    assert.doesNotMatch(invalid, /108,045|182,293,090|dart\.fss/u);
  }
});

test("audit and business filings are compared separately for both financial statement scopes", () => {
  const subject = " 종근당홀딩스 2024년 결산 감사보고서 제출과 사업보고서의 연결 당기순이익과 별도 당기순이익을 대조해줘.";
  const current = decide("2025-03-18 기준" + subject);
  assert.equal(current.title,"감사보고서 제출과 사업보고서 대조");
  for (const [scope, amount] of [["연결","40,294,018,711원"],["별도","11,798,248,796원"]]) {
    const sourceRows = current.details.filter(row => row.source && row.label.includes(scope) && row.text.includes(amount));
    assert.deepEqual(sourceRows.map(row => new URL(row.source.url).searchParams.get("rcpNo")),
      ["20250318800944","20250318001235"]);
    assert.ok(current.details.some(row => row.label.includes(scope) && row.text.includes("원 단위 값이 일치")));
  }
  assert.ok(decide("2025-03-17 기준" + subject).details.every(row => !row.source));
});

test("the closing question naming all three filing stages keeps each source and excludes a later approval", () => {
  const check = decide("2026-03-25 기준 경보제약 2025년 결산 개별 당기순이익을 감사 전 손익구조 공시와 감사보고서 제출, 사업보고서에서 비교하고 주총 승인을 확인해줘.");
  assert.deepEqual(check.details.filter(row => row.source).map(row => new URL(row.source.url).searchParams.get("rcpNo")),
    ["20260202801559","20260316800944","20260318001475"]);
  assert.ok(check.details.some(row => row.text.includes("74,248,090원")));
  assert.ok(check.details.some(row => row.label.includes("주주총회 승인") && !row.source && row.text.includes("미확인")));
});

test("annual footnotes distinguish source edition, fiscal column and a blank amount", () => {
  const bare = "종근당 2024년 사업보고서 ";
  const changed = decide("2025-03-25 기준 " + bare +
    "별도 기타자본 주석의 지분법자본변동을 최초본과 정정본에서 비교해줘.");
  const rows = changed.details.filter(row => row.source);
  assert.deepEqual(rows.map(row => row.text), ["2024년 당기 · 원문 공란", "2024년 당기 · 77,718천원"]);
  assert.deepEqual(rows.map(row => new URL(row.source.url).searchParams.get("rcpNo")), ["20250318001450","20250325000403"]);
  assert.ok(rows.every(row => row.source.xpath === "/html/body/table[379]/tbody/tr[2]"));
  const wrongPeriod = decide("2025-03-25 기준 " + bare +
    "20250325000403 정정본 연결 법인세비용 주석의 당기 법인세부담액을 확인해줘.");
  assert.ok(wrongPeriod.details.every(row => !row.source));
  assert.ok(wrongPeriod.details.some(row => row.text.includes("주석 행은 미확인")));
  const partial = decide("2025-03-25 기준 " + bare +
    "20250325000403 정정본 별도 기타자본 주석의 지분법자본변동과 해외사업환산손익을 확인해줘.");
  assert.equal(partial.details.filter(row => row.source).length, 1);
  assert.ok(partial.details.some(row => !row.source && row.label === "해외사업환산손익" && row.text.includes("미확인")));
});

test("a September suspension correction separates the service date from the unknown court date", () => {
  const subject = " 경보제약 23개 품목 허가취소 9월 30일 영업정지 정정에서 결정문 송달일과 재판부 결정일 및 본안 판결 결과를 확인해줘.";
  const current = decide("2026-09-30 기준" + subject);
  const service = current.details.find(row => row.label === "결정문 송달·확인일");
  assert.match(service.text,/2026-09-30/u);
  assert.equal(service.source.xpath,"/html/body/table[1]/tbody/tr[9]");
  assert.ok(current.details.some(row => row.label === "제1심 본안 판결" && row.source && row.text.includes("청구 기각")));
  assert.ok(current.details.some(row => row.label === "재판부의 집행정지 결정일" && !row.source && row.text.includes("미확인")));
  assert.ok(decide("2026-09-29 기준" + subject).details.every(row => !row.source));
  const parent = decide("2026-09-30 기준 종근당홀딩스 20260930800443에서 결정문 송달일을 확인해줘.");
  assert.ok(parent.details.filter(row => row.source).every(row => new URL(row.source.url).searchParams.get("rcpNo")==="20260930800443"));
});

test("an ambiguous provisional quarter asks for the report period without citing a different quarter", () => {
  const query = chatQuery("2026-10-31 기준 경보제약 분기 잠정실적에서 순이익이 얼마야?", "all");
  const result = reviewDisclosureDecision(query, []);
  assert.match(result.title, /보고기간 확인/u);
  assert.ok(result.details.some(row => row.text.includes("접수번호 20261030800523")));
  assert.ok(result.details.every(row => row.source === undefined));
});

test("a provisional comparison binds each requested company to its own report period", () => {
  const query = chatQuery("2026-10-31 기준 종근당 2025년 3분기와 경보제약 2026년 3분기의 영업 잠정실적 매출", "all");
  const result = reviewDisclosureDecision(query, []);
  const sales = result.details.filter(row => row.source && /당해 매출액/u.test(row.source.label));
  assert.deepEqual(sales.map(row => new URL(row.source.url).searchParams.get("rcpNo")), ["20261030800523", "20251103800227"]);
  assert.ok(sales.every(row => row.source.xpath.startsWith("/html/body/")));
});

test("an earnings alias in a fair disclosure question still requires the specified quarter", () => {
  const topic = "경보제약 2026년 3분기 공정공시의 분기 순익";
  const before = reviewDisclosureDecision(chatQuery(`2026-10-29 기준 ${topic}`, "all"), []);
  assert.ok(before.details.every(row => !row.source));
  const current = reviewDisclosureDecision(chatQuery(`2026-10-31 기준 ${topic}`, "all"), []);
  assert.ok(current.details.some(row => row.source?.label.includes("당해 당기순이익")));
});

test("registered KIND provisional reports separate prior-quarter, cumulative and audited results", () => {
  const ckd = " 종근당 2026년 2분기 KIND 영업 잠정실적의 영업 이익과 반기 누계 영업 이익, 표 단위와 확정 여부를 알려줘.";
  assert.ok(decide("2026-07-31 15시 20분 기준" + ckd).details.every(row => !row.source));
  const ckdRows = decide("2026-07-31 15시 21분 기준" + ckd).details;
  assert.ok(ckdRows.some(row => row.text.includes("접수번호 20260731000724")));
  assert.ok(ckdRows.some(row => row.text.includes("19,919백만원") && row.source?.xpath.endsWith("tr[7]")));
  assert.ok(ckdRows.some(row => row.text.includes("37,492백만원") && row.source?.xpath.endsWith("tr[8]")));
  assert.ok(ckdRows.filter(row => row.source).every(row => row.source.url.includes("/000724/")));

  const kb = "2026-07-31 15시 54분 기준 경보제약의 2분기 KIND 영업 잠정실적은 당기 순이익이 전기와 비교해 흑자전환했나요? 금액 단위와 확정 여부도 알려줘.";
  const kbRows = decide(kb).details;
  assert.ok(kbRows.some(row => row.text.includes("접수번호 20260731000820")));
  assert.ok(kbRows.some(row => row.text.includes("2,974백만원 · 전기 -530백만원 · 전기 대비 흑자전환") &&
    row.source?.url.includes("/000820/")));
  assert.ok(kbRows.some(row => row.label === "확정 실적" && row.text.includes("미확인")));
  const differentDay = "2026-08-01 기준 경보제약이 그날 KIND에 공개한 2026년 2분기 영업 잠정실적 순이익은?";
  assert.ok(decide(differentDay).details.every(row => !row.source));
});

test("an incomplete lookup date cannot use the newest available dividend notice", () => {
  const subject = "종근당 2026년 결산배당 기준일";
  for (const date of ["12월 10일", "2026.12", "26.12.10", "2026-12.10"]) {
    const question = date + " 기준 " + subject;
    assert.equal(chatQuery(question, "all").cutoff.state, "invalid");
    assert.deepEqual(searchDisclosureLibrary(question), []);
  }
  assert.equal(chatQuery("2026.12.11과 12월 10일 기준 " + subject, "all").cutoff.state, "ambiguous");
  assert.equal(chatQuery("2026-12-11 기준 " + subject + "은 12월 31일인가?", "all").cutoff.state, "dated");
});

test("an intraday lookup cannot use a later filing from the same day", () => {
  const subject = "종근당 2026년 반기보고서 자기주식보고서 20261022000500 정정표";
  for (const date of ["2026-10-22 17:30 기준", "2026년 10월 22일 오후 5시 반 기준",
    "2026-10-22T17:30:00+09:00 기준", "조회 기준일: 2026-10-22 17:30", "2026-10-22 17:30까지 공개된"]) {
    const question = `${date} ${subject}`;
    const scope = chatQuery(question, "all");
    assert.equal(scope.cutoff.state, "invalid");
    assert.equal(scope.cutoff.reason, "intraday");
    assert.deepEqual(searchDisclosureLibrary(question), []);
    assert.equal(correctionReceiptEvidence(scope, "20261022000500"), undefined);
  }
  const askForReceipt = "2026-10-22 기준 종근당 17:26 접수 20261022000477 정정표";
  assert.equal(chatQuery(askForReceipt, "all").cutoff.state, "dated");
  assert.equal(chatQuery(`공시 접수 시각 2026-10-22 17:46의 ${subject}`, "all").cutoff.state, "none");
});

test("a timestamped dividend disclosure stays within the verified KIND company, minute and receipt", () => {
  const lateReceipt = "20261211001260";
  const subject = "종근당 2026년 결산배당과 의결권 기준일 공시";
  const look = time => searchDisclosureLibrary(`2026-12-11 ${time} 기준 ${subject}`);
  assert.deepEqual(look("16:24"), []);
  assert.ok(links(look("16:25")).some(url => /\/000885\//u.test(url)));
  assert.ok(links(look("17:23")).every(url => !/\/001260\//u.test(url)));
  assert.ok(links(look("17:24 KST")).some(url => /\/001260\//u.test(url)));
  assert.equal(chatQuery(`2026-12-11T17:24+09:00 기준 KIND 접수 ${lateReceipt}의 결산배당 안내`,"all").annualDividendMinute,"17:24");
  for (const invalid of ["17:24:00", "17:24 UTC", "17:24+08:00", "17:24 이전", "24:00"]) {
    assert.equal(chatQuery(`조회 기준일은 2026-12-11 ${invalid}. ${subject}`,"all").cutoff.state,"invalid");
  }
  const dart = `2026-12-11 17:24 기준 DART의 ${subject}`;
  assert.equal(chatQuery(dart,"all").cutoff.state,"invalid");
  assert.deepEqual(searchDisclosureLibrary(dart),[]);
});

test("a verified KIND correction preserves its exact edition and the actual I.4 section", () => {
  const decide = question => reviewDisclosureDecision(chatQuery(question,"all"),searchDisclosureLibrary(question));
  const subject = "종근당 2026년 반기보고서 KIND 자기주식보고서 정정";
  assert.match(decide(`2026-10-22 15:40 기준 ${subject}`).details[0].text,/미확인/u);
  const beforeSecond = decide(`2026-10-22 17:25 기준 ${subject} 최신본`);
  assert.match(beforeSecond.title,/20261022000386/u);
  const choices = decide(`2026-10-22 17:26 기준 ${subject} 이력`).receiptChoices;
  assert.deepEqual(choices.map(({receipt,publishedAt}) => [receipt,publishedAt]),[["20261022000386","15:41"],["20261022000682","17:26"]]);
  const exact = decide(`2026-10-22 17:46 기준 ${subject} KIND 20261022000682 본문만`);
  const evidence = exact.details.flatMap(row => row.source ? [row.source] : []);
  assert.deepEqual(evidence.map(row => row.xpath),["/html/body/table[48]/tbody/tr[7]","/html/body/p[106]"]);
  assert.ok(evidence.every(row => row.url.includes("/000682/") && row.url.endsWith("#toc_8")));
  assert.match(exact.details.at(-1).text,/미확인/u);
  assert.match(decide(`2026-10-22 17:25 기준 ${subject} KIND 20261022000682`).details[0].text,/미확인/u);
  assert.match(decide("2026-10-22 17:46 기준 경보제약 KIND 20261022000682 자기주식 정정").details[0].text,/미확인/u);
});

test("a natural Korean as-of time chooses the latest verified treasury edition without a portal name", () => {
  const question = "2026년 10월 22일 17시 30분(한국시간) 기준으로 종근당의 2026년 반기보고서 정정 공시에서 가장 최근에 공개된 자기주식 보유 수량과 교환사채 권리행사 가능기간을 알려줘.";
  const scope = chatQuery(question,"all");
  const decision = reviewDisclosureDecision(scope,searchDisclosureLibrary(question));
  assert.equal(scope.kindTreasury.minute,"17:30");
  assert.match(decision.title,/20261022000682/u);
  assert.match(decision.details[0].text,/17:26.*20261022000477/u);
  assert.ok(decision.details.some(row => row.text.includes("626,712주") && row.source?.xpath.endsWith("tr[7]")));
  assert.ok(decision.details.some(row => row.text === "2025-11-14~2030-09-14" && row.source?.xpath.endsWith("p[106]")));
  for (const zone of ["(미국시간)","(UTC)"]) {
    assert.equal(chatQuery(question.replace("(한국시간)",zone),"all").cutoff.state,"invalid");
  }
  assert.equal(chatQuery(question.replace("가장 최근에 공개된","DART에서 가장 최근에 공개된"),"all").cutoff.state,"invalid");
});

test("disclosure answers separate table dates, derived totals and an absent dispatch date", () => {
  const decide = question => reviewDisclosureDecision(chatQuery(question,"all"),searchDisclosureLibrary(question)).details;
  const debt = decide("종근당홀딩스 2026년 3분기보고서 제4-1회 회사채 채무상환 계획과 사용액, 제2회 사채와 신한은행 대출의 차입일·만기일, 합계를 확인해 줘.");
  assert.ok(debt.some(row => /차입일 2024\.07\.01 · 만기일 2026\.07\.01/u.test(row.text) && row.source?.xpath.endsWith("table[32]/tbody/tr[1]")));
  assert.ok(debt.some(row => /차입일 2025\.08\.24 · 만기일 2026\.08\.24/u.test(row.text) && row.source?.xpath.endsWith("table[32]/tbody/tr[2]")));
  assert.ok(debt.some(row => /합계 35,000백만원.*차이 3,000백만원/u.test(row.text) && !row.source));
  const termination = decide("경보제약 2026년 4월 광동 Landu 단일판매·공급계약 해지 공시의 회사 공문 접수일과 상대방의 발송일은?");
  assert.ok(termination.some(row => row.label === "공시상 해지일" && row.text === "2026-04-10" && row.source?.url.includes("20260410800707")));
  assert.ok(termination.some(row => row.label === "상대방의 공문 발송일" && row.text.includes("미확인") && !row.source));
});

test("a dividend notice confirmation and a question about the board date produce separate answers", () => {
  const question = "2026년 12월 11일 기준 185750의 2026년 결산배당 안내 공시 결정(확인)일이 배당을 결의한 이사회 날짜와 같은지 확인해줘.";
  const decision = reviewDisclosureDecision(chatQuery(question, "all"), searchDisclosureLibrary(question));
  const notice = decision.details.find(row => row.label === "안내 공시 확인일");
  const board = decision.details.find(row => row.label === "배당 이사회 결의일");
  assert.equal(notice.text, "2026-12-10");
  assert.match(notice.source.url, /20261211801260/);
  assert.match(board.text, /미확인/);
  assert.equal(board.source, undefined);
});

test("excluded affiliate names cannot inherit an issuer selected in the review workspace", () => {
  const questions = [
    ["CKD Bio 2025년 결산 배당기준일", "종근당바이오"],
    ["대상 회사: CKD Bio. 2025년 결산 배당기준일", "종근당바이오"],
    ["종근당산업 2026년 반기와 종근당홀딩스 2026년 반기 자기주식 수량", "종근당산업"],
    ["CKD Health 2026년 반기보고서 자기주식수", "종근당건강"],
  ];
  for (const [text, company] of questions) {
    const question = "2026-12-11 기준 " + text;
    const query = chatQuery(question, "ckd");
    const sources = searchDisclosureLibrary(question, "ckd");
    assert.ok(query.externalCompanies.includes(company));
    assert.ok(!sources.some(item => item.kind === "fact"));
    assert.match(reviewDisclosureDecision(query, sources).title, /미확인/);
  }
});

test("an explicit issuer correction rejects sources belonging to the company that was replaced", () => {
  const day = "2026-12-12 기준 ";
  const compare = "2025년 결산배당 확정 주당 배당금과 배당기준일을 확인해줘";
  const holdings = chatQuery(day + "종근당 말고 종근당홀딩스의 " + compare,"all");
  assert.deepEqual(holdings.companies,["hold"]);
  assert.equal(holdings.cutoff.date,"2026-12-12");
  const affiliate = chatQuery(day + "종근당바이오가 아니라 종근당의 " + compare,"all");
  assert.deepEqual(affiliate.companies,["ckd"]);
  assert.deepEqual(affiliate.externalCompanies,[]);
  const separateDate = chatQuery("조회 기준일은 2026-12-12입니다. 종근당이 아니라 종근당홀딩스의 " + compare,"all");
  assert.deepEqual(separateDate.companies,["hold"]);
  const both = chatQuery(day + "종근당 말고 종근당홀딩스도 함께 " + compare,"all");
  assert.deepEqual(new Set(both.companies),new Set(["ckd","hold"]));
  const request = day + "종근당홀딩스가 아니라 종근당의 접수 20260402000110 정기주총결과 영문 원문 보여줘";
  const answer = reviewDisclosureDecision(chatQuery(request,"all"),searchDisclosureLibrary(request));
  assert.match(answer.title,/미확인/u);
  assert.ok(answer.details.every(detail => !detail.source));
});

test("KOSPI domestic December issuers change facility and English disclosure balance sheets in different months", () => {
  const lookup = question => {
    const scope = chatQuery(question, "all");
    return reviewDisclosureDecision(scope, searchDisclosureLibrary(question));
  };
  const april = "2026-04-01 기준 종근당홀딩스 ";
  const english = lookup(april + "영문공시 적용 자산총액은?");
  const facilities = lookup(april + "대규모법인 신규시설투자 공시기준은?");
  assert.match(english.details[0].text, /2024-12-31 1,495,801,604,857원/);
  assert.match(english.details[0].source.url, /20250318007798\/11011\.htm#toc_19:~:text=/);
  assert.match(facilities.details[0].text, /2025-12-31 1,628,780,738,713원/);
  assert.match(facilities.details[0].source.url, /rcpNo=20260318001530/);
  const outside = lookup("2026-06-01 기준 툴젠 영문공시 적용 여부와 자산 2조원은?");
  assert.match(outside.title, /미확인/);
  assert.equal(outside.ruleSources.length, 0);
});

test("KOSPI asset and facility thresholds include the exact won boundary", () => {
  assert.deepEqual(krxThresholdScenario("2,000,000,000,000", "100,000,000,000", "5,000,000,000"),
    {englishEligible: true, threshold: 5, facilityState: "file"});
  assert.equal(krxThresholdScenario("1999999999999", "100000000000", "5000000000").facilityState, "below");
  assert.equal(krxThresholdScenario("2000000000000", "100000000000", "4999999999").facilityState, "below");
});

test("English-disclosure rule pages appear after the KRX notice and preserve issuer scope", () => {
  const lookup = question => reviewDisclosureDecision(chatQuery(question, "all"), searchDisclosureLibrary(question));
  const original = lookup("2026-01-29 기준 영문공시 2단계의 거래소 통보를 열어줘");
  assert.match(original.details.find(item => item.label === "거래소 개정 통보").text, /미확인/);
  assert.ok(original.ruleSources.every(source => !source.url.includes("11649")));
  const transition = lookup("2026-03-01 기준 영문공시 3~4월 경과규정의 적용 대상과 기한을 알려줘");
  const rule = transition.details.find(item => item.label === "3~4월 경과규정");
  assert.match(rule.text, /종전 1단계.*3매매거래일/);
  assert.match(rule.source.url, /\/11649\/.+#page=4$/);
  assert.match(rule.alternative.url, /\/11649\/.+#page=5$/);
  assert.match(transition.ruleSources[1].url, /contnId=11649$/);
  assert.match(lookup("2026-06-01 기준 툴젠 영문공시 의무 기준이야?").title, /미확인/);
  assert.match(lookup("2026-06-01 기준. 대상회사: 가상의회사. 영문공시 의무 기준이야?").title, /미확인/);
});

test("Kyongbo deletion cites the promulgated grace period and the separately dated product row", () => {
  const ask = day => {
    const question = `${day} 기준 경보제약 가스칸정 665001940의 급여삭제 관련 고시 원문을 찾아줘`;
    return reviewDisclosureDecision(chatQuery(question,"all"),searchDisclosureLibrary(question));
  };
  const pre = ask("2025-08-26");
  assert.equal(pre.details.length,1);
  assert.match(pre.details[0].text,/고시 원문은 미확인/);
  assert.equal(pre.details[0].source,undefined);
  const decree = ask("2025-08-27");
  assert.match(decree.details[0].source.url,/SEQ_HISTORY=49311#10882:~:text=/);
  assert.match(decree.details[1].text,/별지 5 제품 행은 미확인/);
  const joined = ask("2025-08-28");
  assert.match(joined.details[0].text,/2026-02-28까지/);
  assert.match(joined.details[1].text,/665001940.*2026-03-01/);
  assert.equal(joined.details[1].source.range,"B42:D42");
  assert.match(joined.details[1].source.url,/attachNo=422513/);
});

test("a broad asset-threshold question compares each obligation's fiscal basis and exact sources", () => {
  const lookup = question => reviewDisclosureDecision(chatQuery(question,"all"),searchDisclosureLibrary(question));
  const april = lookup("2026-04-30 기준 종근당홀딩스 자산 2조되면 뭐가 달라져?");
  const english = april.details.find(row => row.label === "영문공시 · 적용 결산과 준비");
  const facility = april.details.find(row => row.label === "신규시설투자 · 적용 결산과 준비");
  assert.match(english.text,/2024-12-31 연결 자산 1,495,801,604,857원.*5월 1일/);
  assert.match(english.source.url,/20250318007798/);
  assert.match(english.alternative.url,/\/11649\/.+#page=3$/);
  assert.match(facility.text,/2025-12-31 연결 자산 1,628,780,738,713원.*4월 1일/);
  assert.match(facility.source.url,/20260318001530/);
  const current = lookup("2026-12-11 기준 경보제약 자산 2조원이 되면 뭘 준비해야 해?");
  assert.match(current.details.find(row => row.label === "영문공시 · 적용 결산과 준비").text,/개별 자산 319,537,836,305원/);
  assert.match(current.details.find(row => row.label === "전자주총의 승인 결산").text,/2026-03-26 승인/);
});

test("governance lookup binds the DART row to the selected issuer, authority, period and publication date", () => {
  const decide = text => reviewDisclosureDecision(chatQuery(text,"all"),searchDisclosureLibrary(text));
  const exact = decide("2026-11-16 기준 DART 20261116002123 2026년 3분기 이사회 성별은?").details.find(row => row.label === "이사회 성별");
  assert.match(exact.text,/남 4명·여 0명/u);
  assert.equal(exact.source.xpath,"/html/body/table[2]");
  assert.match(exact.source.excerpt,/남 \| 기타비상무이사/u);
  const kind = decide("2026-12-14 기준 종근당홀딩스 2026년 3분기 KIND 이사회 성별").details.find(row => row.label === "이사회 성별");
  assert.match(kind.source.url,/\/002430\//u);
  for (const question of [
    "2026-11-15 기준 종근당홀딩스 2026년 3분기 이사회 성별",
    "2026-12-14 기준 종근당홀딩스 2025년 3분기 이사회 성별과 2조원 도달 시 준비",
    "2026-12-14 기준 종근당홀딩스 분기보고서 (2026.06)의 이사회 성별",
    "2026-12-14 기준 경보제약 DART 20261116002123 이사회 성별",
  ]) {
    const response = decide(question);
    assert.match(response.details[0].text,/미확인/u,question);
    assert.ok(!response.details.some(row => row.source?.url.includes("rcpNo=20261116")),question);
  }
});

test("a governance comparison cites both verified editions only after the KIND amendment is public", () => {
  const ask = minute => `2026-11-16 ${minute} 기준 종근당 2026년 3분기 KIND 최초·정정본의 이사회 구성, 성별, 감사위원회 설치와 집중투표를 비교해줘.`;
  const answer = time => reviewDisclosureDecision(chatQuery(ask(time),"all"),searchDisclosureLibrary(ask(time)));
  const partial = answer("17:57").details;
  assert.match(partial.at(-1).text,/미확인/u);
  assert.ok(partial.filter(row => row.source).every(row => row.source.url.includes("/002285/")));
  const verified = answer("17:58").details;
  assert.equal(verified.length,5);
  assert.ok(verified.every(row => row.text.includes("기재가 같습니다") && row.source.url.includes("/002285/") && row.alternative.url.includes("/002562/")));
  assert.equal(chatQuery(ask("17:58").replace("KIND","DART"),"all").cutoff.state,"invalid");
});

test("a vote inquiry keeps the two denominators distinct and honors the selected receipt", () => {
  const question = "2026-06-01 기준 종근당 2025년 결산 주총 제4호 감사 선임 표결 분모와 찬성은?";
  const evaluate = (text, company = "all") => {
    const result = reviewDisclosureDecision(chatQuery(text, company), searchDisclosureLibrary(text, company));
    return {text: result.details.map(detail => detail.text).join(" "), sources: result.details.map(detail => detail.source?.url ?? "")};
  };
  const all = evaluate(question);
  assert.match(all.text, /발행주식 총수 기준 찬성 50\.0%.*행사 주식수 기준 찬성 97\.8%/);
  assert.match(all.text, /7,017,007주.*3,582,144주.*3,505,112주/);
  assert.doesNotMatch(all.text, /13,176,068주/);
  const exact = evaluate(question + " 접수번호 20260326801137");
  assert.match(exact.text, /주식수 미확인/);
  assert.equal(exact.sources.some(source => source.includes("99667.htm")), false);
  const outside = evaluate(question.replace("종근당", "삼성전자"), "ckd");
  assert.equal(outside.sources.every(source => !source), true);
});

test("a quarterly vote count follows its publication date and preserves unusual original typography", () => {
  const lookup = (date, receipt = "") => {
    const prompt = `${date} 기준 종근당홀딩스 2025년 결산 주총 제2호 찬반 주식수는? ${receipt}`;
    return reviewDisclosureDecision(chatQuery(prompt, "all"), searchDisclosureLibrary(prompt)).details;
  };
  const before = lookup("2026-05-14");
  assert.ok(before.some(detail => detail.text.includes("주식수 미확인")));
  const quarter = lookup("2026-05-15").find(detail => detail.label === "제2호 · 표결 주식수");
  assert.match(quarter.text, /찬성 2,747,232주.*“2,747,232,”.*정정 필요 여부는 미확인/);
  assert.match(quarter.source.url, /rcpNo=20260515002752.*eleId=125.*#:~:text=/);
  const compared = lookup("2026-06-01");
  assert.ok(compared.some(detail => detail.text.includes("주식수는 분기보고서와 일치")));
  const pinned = lookup("2026-06-01", "접수번호 20260515002752");
  assert.deepEqual(pinned.flatMap(detail => detail.source ? [detail.source.url] : []), [quarter.source.url]);
});

test("board preparation withholds a late filing or another issuer and uses its fixed-seat comparison", () => {
  const lookup = prompt => reviewDisclosureDecision(chatQuery(prompt, "all"), searchDisclosureLibrary(prompt));
  const actual = "  기준 종근당홀딩스 2026년 3분기 이사회 구성과 성별은?";
  const before = lookup("2026-11-15" + actual);
  assert.match(before.title, /미확인/);
  assert.equal(before.details.some(detail => detail.source), false);
  const published = lookup("2026-11-16" + actual);
  assert.ok(published.details.some(detail => detail.text.includes("독립이사 2명")));
  assert.ok(published.details.some(detail => detail.text.includes("남 4명·여 0명") && detail.source.url.includes("eleId=127")));
  assert.equal(lookup("2026-11-16" + actual + " 접수번호 20261116002243").details.some(detail => detail.source), false);
  const plan = lookup("종근당홀딩스 자산 2조원이 되면 이사회 준비는?");
  assert.ok(plan.details.some(detail => /4석.*최소 3명.*1명 차이/.test(detail.text)));
});

test("the same-day treasury ratio correction requires selection and never borrows the initial footnote", () => {
  const lookup = prompt => reviewDisclosureDecision(chatQuery(prompt, "all"), searchDisclosureLibrary(prompt));
  const question = "2026-12-11 기준 종근당 반기 자기주식 정정본의 보유비율과 처분간주 주석은?";
  const choices = lookup(question).receiptChoices;
  assert.deepEqual(choices.map(item => item.receipt), ["20261022000303", "20261022000477", "20261022000500"]);
  const exact = lookup(question + " 접수번호 20261022000477");
  assert.match(exact.details[0].text, /4\.54%/);
  assert.match(exact.details[0].source.url, /rcpNo=20261022000477.*#:~:text=/);
  assert.match(exact.details[1].text, /미확인/);
  assert.equal(exact.details[1].source, undefined);
  const initial = lookup(question.replace("정정본", "최초본"));
  assert.match(initial.details[0].source.url, /:~:text=.+,4\.54$/);
  assert.match(initial.details[1].text, /0%/);
  assert.notEqual(initial.details[0].source.url, initial.details[1].source.url);
});

test("the CKD rules panel pins opening receipt, source URL and hash to the same quarterly filing", () => {
  const snapshotProof = snapshot.treasuryReview.filing_evidence;
  const filing = attachmentRecords.cases.find(item => item.company === "종근당" && item.periodEnd === "2026-09-30");
  assert.equal(snapshotProof.receipt_no, filing.latest.receipt);
  assert.equal(new URL(snapshotProof.url).searchParams.get("rcpNo"), filing.latest.receipt);
  assert.equal(snapshotProof.url, filing.holdings.stockSource.url);
  assert.equal(snapshotProof.sha256, filing.holdings.stockSource.sha256);
});

test("CKD electronic meeting preparation preserves the exact won threshold and requires an approval date after fiscal year end", () => {
  assert.equal(ckdAssetReview.annual.valueWon, 1786937713807n);
  assert.equal(ckdAssetReview.quarter.valueWon, 1861633663043n);
  assert.equal(ckdAssetReview.approval.date, "2026-03-26");
  assert.equal(ckdElectronicMeetingScenario("", "").state, "missing-amount");
  assert.equal(ckdElectronicMeetingScenario("1,999,999,999,999", "2027-03-26").state, "below");
  assert.equal(ckdElectronicMeetingScenario("2,000,000,000,000", "").state, "missing-approval");
  for (const invalid of ["2026-12-31", "2027-02-30", "2027-00-01"]) {
    assert.equal(ckdElectronicMeetingScenario("2,000,000,000,000", invalid).state, "invalid-approval");
  }
  assert.equal(ckdElectronicMeetingScenario("2,000,000,000,000", "2027-03-26").state, "after-approval");
  assert.equal(ckdElectronicMeetingScenario("2조원", "2027-03-26").state, "invalid-amount");
});

test("three-company half-year treasury review distinguishes the reporting date and each public attachment date", () => {
  const compare = date => searchDisclosureLibrary(`${date} 기준 세 회사의 2026년 반기 자기주식보고서 첨부를 비교해줘`);
  const names = ["종근당", "종근당홀딩스", "경보제약"];
  const before = compare("2026-08-13");
  assert.deepEqual(before.map(item => item.company), names);
  assert.ok(before.every(item => !item.date && !item.links.length && item.text.endsWith("미확인")));

  const first = compare("2026-08-14");
  assert.deepEqual(first.map(item => item.id), ["20260814003547", "20260814003989", "20260814003323"]);
  assert.ok(first.slice(0, 2).every(item => item.text.includes("첨부 여부 미확인")));
  assert.match(first[2].text, /자기주식 0주.*미보유/u);
  assert.ok(first[2].links.some(source => source.excerpt?.includes("해당사항 없습니다")));
  assert.ok(!links(first).some(url => url.includes("/90287.htm")));

  const october12 = compare("2026-10-12");
  assert.match(october12[0].text, /626,712주.*첨부 여부 미확인/u);
  assert.match(october12[1].text, /249,303주.*첨부 확인.*2026-10-12/u);
  assert.ok(links(october12).some(url => url.includes("20261012001537/90287.htm")));
  assert.ok(!links(october12).some(url => url.includes("20261022001095/90287.htm")));

  const october22 = compare("2026-10-22");
  assert.equal(october22[0].id, "20261022000500");
  assert.match(october22[0].text, /626,712주.*첨부 확인.*2026-10-22/u);
  assert.ok(links(october22).some(url => url.includes("20261022001095/90287.htm")));
});

test("three-company treasury comparison keeps quarterly reporting distinct and does not add an unrequested company", () => {
  const question = "2026-11-16 기준 종근당홀딩스와 경보제약의 2026년 3분기 자기주식보고서를 비교해줘";
  const scope = chatQuery(question, "all");
  assert.equal(scope.treasuryGroupPeriod, "2026-09-30");
  const results = searchDisclosureLibrary(question);
  assert.deepEqual(results.map(item => item.id), ["20261116002123", "20261116001891"]);
  assert.ok(results.every(item => item.text.includes("분기 첨부 예외") && !item.text.includes("첨부 확인")));
  assert.ok(!links(results).some(url => url.includes("/90287.htm")));
  assert.equal(reviewDisclosureDecision(scope, results).details.length, 2);
  assert.deepEqual(searchDisclosureLibrary("세 회사의 2025년 반기 자기주식보고서 첨부 비교"), []);
});

test("missing pinned treasury evidence withholds actual attachment status and unsupported zero holdings", () => {
  const complete = attachmentRecords.cases.find(item => item.id === "hold-2026-06-30");
  assert.equal(treasuryFilingAt(complete, "2026-10-12").state, "reflected");
  for (const missing of [{attachment: null}, {listingSha256: ""}]) {
    const removed = treasuryFilingAt({...complete, latest: {...complete.latest, ...missing}}, "2026-10-12");
    assert.equal(removed.state, "needs_evidence");
    assert.equal(removed.visibleAttachment, null);
    assert.equal(removed.kindAttachmentSource, undefined);
    assert.equal(removed.shares, 249303);
  }
  const kb = attachmentRecords.cases.find(item => item.id === "kb-2026-06-30");
  const unsupported = treasuryFilingAt({...kb, holdings: {...kb.holdings, stockSource: null}}, "2026-08-14");
  assert.equal(unsupported.state, "needs_evidence");
  assert.equal(unsupported.shares, undefined);
  assert.equal(unsupported.kindNoHoldingSource, undefined);
});

test("Kyongbo filing history keeps four exact corrections and respects the public cutoff", () => {
  const title = "경보제약 주요사항보고서(영업정지) 정정 이력";
  const [original, june, july, august, september] = ["20250612000379", "20250618000387", "20250709000454", "20260831001253", "20260930000336"];
  for (const [date, expected] of [["2025-06-11", []], ["2025-06-12", [original]],
    ["2026-09-29", [august, july, june, original]], ["2026-09-30", [september, august, july, june, original]]]) {
    const question = `${date} 기준 ${title}`;
    const query = chatQuery(question, "all");
    assert.equal(query.correctionHistoryLookup, true);
    const versions = searchDisclosureLibrary(question);
    assert.deepEqual(versions.map(item => item.id), expected);
    assert.ok(versions.every(item => item.company === "경보제약" && item.links[0].url.startsWith("https://kind.krx.co.kr/external/")));
    assert.match(reviewDisclosureDecision(query, versions).title, /경보제약 주요사항보고서\(영업정지\) 정정 이력/u);
  }
  const dated = chatQuery(`2026-09-29 기준 ${title}`, "all");
  assert.equal(correctionReceiptEvidence(dated, september), undefined);
  assert.match(correctionReceiptEvidence(dated, august).correctionChanges[0].text, /항소심 집행정지 신청 예정/u);
});

test("Kyongbo answers identify only the selected suspension correction and withhold an unreported merits outcome or end date", () => {
  const receipt = "20260930000336";
  const question = `경보제약 ${receipt} 향후대책과 항소심 본안 결과, 집행정지 종료일을 알려줘`;
  const query = chatQuery(question, "all");
  const results = searchDisclosureLibrary(question);
  assert.deepEqual(results.map(item => item.id), [receipt]);
  const decision = reviewDisclosureDecision(query, results);
  assert.match(decision.details[0].text, /인용 결정문.*30일이 되는 날까지/u);
  const officialCorrection = new URL(decision.details[0].alternative.url);
  assert.equal(officialCorrection.searchParams.get("rcpNo"), receipt);
  assert.equal(officialCorrection.searchParams.get("eleId"), "1");
  assert.ok(officialCorrection.hash.startsWith("#:~:text="));
  for (const label of ["항소심 본안 결과·선고일", "집행정지 종료일"]) {
    const detail = decision.details.find(item => item.label === label);
    assert.match(detail.text, /^미확인/u);
    assert.equal(detail.source, undefined);
  }
  assert.ok(links(results).every(url => url.includes("/20260930001094/11303.htm#")));
  assert.deepEqual(searchDisclosureLibrary(`2026-09-29 기준 ${question}`), []);
  assert.deepEqual(searchDisclosureLibrary(`종근당홀딩스 ${receipt} 향후대책`), []);
});

test("Kyongbo investment compares the verified correction and body rows without treating the body end date as a change", () => {
  const receipt = "20260202800827";
  const question = `경보제약 ${receipt} 정정표와 본문 투자금액, 자기자본 대비 비율, 투자 종료일을 대조해줘`;
  const [filing] = searchDisclosureLibrary(question);
  const comparisons = filing.correctionComparisons;
  assert.deepEqual(comparisons.map(item => item.state), ["match", "match", "unconfirmed"]);
  assert.equal(comparisons[0].correction.value, "96,000,000,000원");
  assert.equal(comparisons[1].body.value, "66.49%");
  assert.equal(comparisons[2].body.value, "2026-12-31");
  assert.equal(comparisons[2].correction, undefined);
  assert.ok(links([filing]).every(url => url.includes("/20260202002418/61361.htm#") && url.includes(":~:text=")));
  assert.match(decodeURIComponent(new URL(comparisons[0].body.source.url).hash), /2\. 투자내역-,투자금액/u);
  assert.deepEqual(searchDisclosureLibrary(`2026-02-01 기준 ${question}`), []);
  const history = "2026-02-02 기준 경보제약 신규시설투자등 정정표와 본문을 비교해줘";
  const versions = searchDisclosureLibrary(history);
  assert.deepEqual(versions.map(item => item.id), [receipt, "20240814803549"]);
  assert.equal(compareRegisteredCorrectionBody(chatQuery(history, "all"), receipt).id, receipt);
  assert.equal(compareRegisteredCorrectionBody(chatQuery(history, "all"), "20240814803549"), undefined);
});

test("a Kyongbo event comparison preserves the reporting issuer and both exact receipts", () => {
  const investment = "종근당홀딩스와 경보제약의 ADC 공장 신규시설투자 정정 공시를 나란히 비교해줘";
  assert.deepEqual(searchDisclosureLibrary("2026-02-01 기준 " + investment).map(item => item.id), ["20240814803549", "20240814803572"]);
  const comparison = searchDisclosureLibrary("2026-02-02 기준 " + investment);
  assert.deepEqual(comparison.map(item => item.id), ["20240814803549", "20240814803572", "20260202800827", "20260202800837"]);
  assert.deepEqual(comparison.map(item => item.company), ["경보제약", "종근당홀딩스", "경보제약", "종근당홀딩스"]);
  assert.ok(comparison[2].links[0].url.includes("20260202002418"));
  assert.ok(comparison[3].links[0].url.includes("20260202002743"));

  const published = "경보제약 영업정지 관련 종근당홀딩스와 경보제약이 낸 9월 30일 정정을 각각의 제출 접수번호로 구분해줘.";
  assert.deepEqual(searchDisclosureLibrary("2026-09-30 기준 " + published).map(item => item.id), ["20260930000336", "20260930800443"]);
  assert.deepEqual(searchDisclosureLibrary("2026-09-29 기준 " + published), []);

  const holdHistory = searchDisclosureLibrary("2026-09-30 기준 종근당홀딩스가 자회사 경보제약에 대해 낸 영업정지 정정 이력");
  assert.deepEqual(holdHistory.map(item => item.id), ["20260930800443", "20260831800474", "20250709800571", "20250618800633", "20250612800448"]);
  const [parent] = searchDisclosureLibrary("종근당홀딩스가 자회사 경보제약에 대해 낸 20260930800443의 향후대책");
  assert.equal(parent.id, "20260930800443");
  assert.equal(parent.company, "종근당홀딩스");
  assert.ok(links([parent]).every(url => url.includes("20260930001131")));
  assert.equal(new URL(parent.correctionChanges[0].alternative.url).searchParams.get("rcpNo"), "20260930800443");
  assert.deepEqual(searchDisclosureLibrary("경보제약 20260930800443의 향후대책"), []);
  assert.deepEqual(searchDisclosureLibrary("종근당홀딩스가 자회사 경보제약에 대해 낸 20260930000336의 향후대책"), []);
});

test("the registered conflict keeps both filing values and confirms the share class from dated official evidence", () => {
  for (const question of [
    "기존 공시 사례에서 본문과 정정표 값이 다른 주식 종류를 찾아줘",
    "2026-10-12 기준 종근당홀딩스 2026년 반기보고서 20261012000414 정정표와 본문의 주식 종류를 대조해줘",
  ]) {
    const [filing, ...others] = searchDisclosureLibrary(question);
    assert.equal(others.length, 0);
    assert.equal(filing.id, correctionReceipt);
    const [conflict] = filing.correctionComparisons;
    assert.equal(filing.correctionComparisons.length, 1);
    const {body, correction, corroboration, confirmedValue} = conflict;
    assert.equal(correction.value, "우선주 249,303주");
    assert.equal(body.value, "보통주 249,303주");
    for (const [row, section] of [[correction, "1"], [body, "9"]]) {
      const url = new URL(row.source.url);
      assert.equal(url.origin, "https://dart.fss.or.kr");
      assert.equal(url.searchParams.get("rcpNo"), correctionReceipt);
      assert.equal(url.searchParams.get("eleId"), section);
      assert.match(decodeURIComponent(url.hash), /:~:text=(?:우선주|보통주)-,249,303/u);
    }
    const decision = reviewDisclosureDecision(chatQuery(question, "all"), [filing]);
    assert.equal(confirmedValue, "보통주 249,303주");
    assert.ok(corroboration.some(item => item.publishedOn === "2026-10-12" && item.source.url.includes("20261012001537")));
    assert.ok(corroboration.some(item => item.publishedOn === "2026-08-14" && item.source.url.includes("20260814012110")));
    assert.equal(decision.details[0].text, "공식 근거 확인값 보통주 249,303주");
    assert.deepEqual(decision.evidenceIds, [correctionReceipt]);
  }
});

test("the exchange exercise deadline uses its own rows and treats older transaction terms as related", () => {
  const question = "2026-10-12 기준 종근당홀딩스 20261012000414 정정사항과 본문의 교환청구 기간이 다른지 보여줘";
  const [filing] = searchDisclosureLibrary(question);
  assert.equal(filing.correctionComparisons.length, 1);
  const [deadline] = filing.correctionComparisons;
  assert.equal(deadline.correction.value, "2030-09-23");
  assert.equal(deadline.body.value, "2030-09-30");
  assert.equal(deadline.confirmedValue, "2030-09-23");
  const onlyRelated = resolveCorrectionConflict(deadline, "2026-08-13");
  assert.equal(onlyRelated.corroboration.length, 1);
  assert.equal(onlyRelated.corroboration[0].scope, "related");
  assert.equal(onlyRelated.confirmedValue, undefined);
  const earlierReport = resolveCorrectionConflict(deadline, "2026-08-14");
  assert.equal(earlierReport.corroboration.length, 2);
  assert.equal(earlierReport.confirmedValue, "2030-09-23");
  const competing = resolveCorrectionConflict({...deadline, corroboration: [...deadline.corroboration,
    {...deadline.corroboration[0], value: deadline.body.value}]});
  assert.equal(competing.confirmedValue, undefined);
  const withoutCorroboration = {...filing, correctionComparisons: [resolveCorrectionConflict({...deadline, corroboration: []})]};
  assert.match(reviewDisclosureDecision(chatQuery(question, "all"), [withoutCorroboration]).details[0].text, /^확정값 미확인/u);
});

test("Holdings later-period evidence respects publication cutoff and does not resolve the half-year itself", () => {
  const text = "종근당홀딩스 2026년 반기 정정 20261012000414 자기주식 주식 종류와 교환사채 권리행사 종료일의 표기를 3분기 원문과 비교해줘";
  const before = decide("2026-11-15 기준 " + text);
  assert.deepEqual(before.details.slice(-1), [{label:"후속 보고서 근거",text:"미확인"}]);
  const [filing] = searchDisclosureLibrary("2026-11-16 기준 " + text);
  const later = filing.correctionComparisons.flatMap(conflict => conflict.corroboration.filter(item => item.scope === "later-period"));
  assert.deepEqual(later.map(item => [item.value,item.proof.xpath]), [
    ["보통주 249,303주","/html/body/table[8]/tbody/tr[7]"], ["2030-09-23","/html/body/p[10]"], ["2030-09-23","/html/body/p[12]"],
  ]);
  assert.ok(later.every(item => item.source.url.includes("rcpNo=20261116002123")));
  for (const conflict of filing.correctionComparisons) {
    assert.equal(resolveCorrectionConflict({...conflict,corroboration:later}).confirmedValue, undefined);
  }
  const [exact] = searchDisclosureLibrary("2026-11-16 기준 종근당홀딩스 20261012000414 정정표와 본문의 주식 종류 값이 다른가요");
  assert.ok(exact.links.every(link => !link.url.includes("20261116002123")));
});

test("a natural question asking if Holdings correction and body values are the same opens the comparison", () => {
  const question = "2026-10-12 기준 종근당홀딩스 2026년 반기보고서 정정사항과 본문에서 자기주식의 주식 종류와 제3회 교환사채 교환청구기간 종료일이 같나요?";
  const [filing] = searchDisclosureLibrary(question);
  assert.equal(filing.id, "20261012000414");
  assert.deepEqual(filing.correctionComparisons.map(item => item.confirmedValue), ["보통주 249,303주", "2030-09-23"]);
});

test("correction conflicts with missing, unrelated or later evidence leave the answer unconfirmed", () => {
  for (const question of [
    "2026-10-11 기준 종근당홀딩스 반기보고서 정정표와 본문 불일치",
    "종근당홀딩스 20260814003989 정정표와 본문 불일치",
    "종근당홀딩스 20261012000414와 20260814003989의 정정표와 본문 불일치",
    "종근당 20261012000414 정정표와 본문 불일치",
    "툴젠 반기보고서 정정표와 본문 불일치",
    "종근당홀딩스 2025년 반기보고서 정정표와 본문 불일치",
    "종근당홀딩스 2026년 3분기 정정표와 본문 불일치",
    "종근당홀딩스 사채 만기일이 정정표와 본문에서 다른지 보여줘",
    "녹십자 20260331804256 박기준 사외이사 정정표와 본문 불일치",
  ]) {
    const query = chatQuery(question, "all");
    assert.ok(query.correctionConflictLookup, question);
    assert.deepEqual(searchDisclosureLibrary(question), [], question);
    assert.match(reviewDisclosureDecision(query, []).title, /^미확인/u);
  }
  const versions = chatQuery("종근당 자기주식보고서 최초본과 정정본을 비교해서 본문과 정정표를 함께 보여줘", "all");
  assert.ok(versions.treasuryComparison);
  assert.equal(versions.correctionConflictLookup, false);
  const attachments = chatQuery("종근당 반기보고서 최초 제출 때와 정정 제출 때 실제 첨부 상태가 어떻게 달라졌나요? 정정표의 기재, 실제 첨부 목록, 본문 변경을 구분해 주세요.", "all");
  assert.equal(attachments.correctionConflictLookup, false);
});

test("registered matching DART receipts compare only the requested body and correction rows", () => {
  for (const [question, receipt, values] of [
    ["JW중외제약 20260205801275 배당기준일 정정표와 본문 대조", "20260205801275", ["2026-04-01"]],
    ["JW중외제약 20260311802453 보통주 주당 배당금과 배당금 총액 정정표와 본문 대조", "20260311802453", ["650원", "15,710,630,400원"]],
    ["녹십자 20260331804256 심성훈 사외이사 선임 구분 정정표와 본문 불일치", "20260331804256", ["재선임"]],
  ]) {
    const [filing] = searchDisclosureLibrary(question);
    assert.equal(filing.id, receipt);
    assert.deepEqual(filing.correctionComparisons.map(item => item.body.value), values);
    for (const item of filing.correctionComparisons) {
      assert.equal(item.state, "match");
      assert.equal(item.correction.value, item.body.value);
      for (const row of [item.correction, item.body]) {
        assert.equal(new URL(row.source.url).searchParams.get("rcpNo"), receipt);
        assert.match(row.alternative.url, /^https:\/\/kind\.krx\.co\.kr\/external\//);
      }
    }
  }
});

test("a later body value does not create a missing correction row or cross fiscal years", () => {
  const subject = "JW중외제약 20260311802453 배당기준일 정정표와 본문 대조";
  const [filing] = searchDisclosureLibrary(subject);
  const [comparison] = filing.correctionComparisons;
  assert.equal(comparison.correction, undefined);
  assert.equal(comparison.body.value, "2026-04-01");
  assert.equal(comparison.state, "unconfirmed");
  assert.deepEqual(searchDisclosureLibrary("2026-03-10 기준 " + subject), []);
  assert.deepEqual(searchDisclosureLibrary("2024년 결산 " + subject), []);
  assert.deepEqual(searchDisclosureLibrary("녹십자 20260311802453 정정표와 본문 대조"), []);
});

test("a named dividend case can open each correction's body comparison without a receipt in the question", () => {
  const question = "JW중외제약 2025년 결산 현금·현물배당결정의 정정표와 본문 배당기준일을 대조해줘";
  const early = chatQuery("2026-02-05 조회 기준 " + question, "all");
  const laterQuestion = "2026-03-11 조회 기준 " + question;
  const later = chatQuery(laterQuestion, "all");
  const versions = searchDisclosureLibrary(laterQuestion);
  assert.deepEqual(versions.filter(item => item.correctionVersion === "correction").map(item => item.id),
    ["20260311802453", "20260205801275"]);
  assert.equal(compareRegisteredCorrectionBody(early, "20260311802453"), undefined);
  assert.equal(compareRegisteredCorrectionBody(later, "20260205801177"), undefined);
  assert.equal(compareRegisteredCorrectionBody(later, "20260331804256"), undefined);
  assert.equal(compareRegisteredCorrectionBody(later, "20260205801275").correctionComparisons[0].state, "match");
  assert.equal(compareRegisteredCorrectionBody(later, "20260311802453").correctionComparisons[0].state, "unconfirmed");
  assert.ok(reviewDisclosureDecision(later, versions).title.endsWith("정정 이력"));
});

test("the named GC meeting comparison preserves the public date and resolved fiscal year", () => {
  const question = "녹십자 2025년 결산 정기주주총회 결과의 정정표와 본문 사외이사 선임 구분을 대조해줘";
  const at = date => date + " 기준 " + question;
  const available = searchDisclosureLibrary(at("2026-03-31"));
  assert.deepEqual(available.map(item => item.id), ["20260331804256", "20260326802285"]);
  const comparison = compareRegisteredCorrectionBody(chatQuery(at("2026-03-31"), "all"), "20260331804256");
  assert.equal(comparison.correctionComparisons[0].body.value, "재선임");
  assert.deepEqual(searchDisclosureLibrary(at("2026-03-30")).map(item => item.id), ["20260326802285"]);
  assert.deepEqual(searchDisclosureLibrary(at("2026-03-31").replace("2025년 결산", "2024년 결산")).map(item => item.id), ["20250326802148"]);
});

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
  assert.match(first.decision.title, /첨부 여부 미확인/);
  assert.match(first.action, /미첨부가 확인되면 정정 제출을 검토/);
  assert.ok(links([first]).some(url => url.includes("rcpNo=20260814003989&dcmNo=11539320")));
  assert.ok(!links(findings).some(url => /20261012000414|11610445|^#/.test(url)));
  assert.ok(!findings.some(item => /우선주|교환사채 권리행사 종료일/.test(item.action ?? "")));
  assert.ok(on("2026-10-11").some(item => item.decision?.title.includes("첨부 여부 미확인")));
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

test("the filed governance O/X is shown from its filing date and the November rule switches on its effective date", () => {
  const scope = " 기준 종근당홀딩스 배당과 기업지배구조보고서 핵심지표 O/X, 6주 전 공시는?";
  const beforeFiling = searchDisclosureLibrary("2026-05-31" + scope);
  assert.ok(!beforeFiling.some(item => item.id.startsWith("governance-ox")));
  const prior = searchDisclosureLibrary("2026-11-05" + scope);
  assert.equal(prior[0].id, "governance-ox-hold");
  assert.match(prior[0].text, /현금배당 예측가능성 제공 O/);
  assert.ok(prior.some(item => item.id === "governance-prior-dividend"));
  assert.ok(!links(prior).some(url => url.includes("11906")));
  const current = searchDisclosureLibrary("2026-11-06" + scope);
  assert.ok(current.some(item => /세부원칙 1-4.*6주 전 공시/.test(item.text)));
  assert.ok(current.some(item => item.action?.includes("2027-02-12")));
  assert.ok(!current.some(item => item.id === "governance-prior-dividend"));
  assert.ok(links(current).some(url => url.includes("11906") && url.endsWith("#page=21")));
});

test("the annual asset fact uses the separate balance sheet and electronic-meeting guidance is published before it applies", () => {
  const scope = " 기준 종근당 별도 자산 2조원 전자주주총회 최초 적용 의무는?";
  const august = searchDisclosureLibrary("2026-08-01" + scope);
  assert.ok(links(august).some(url => url.includes("20260318001376") && url.includes("eleId=62")));
  assert.ok(!links(august).some(url => url.includes("20261116002243") || url.includes("612621")));
  assert.ok(august.some(item => item.id === "electronic-meeting-act" && item.upcoming));
  const december = searchDisclosureLibrary("2026-12-09" + scope);
  assert.ok(december.some(item => item.id === "electronic-meeting-first-agm" && item.upcoming));
  assert.ok(december.some(item => item.text.includes("분기 별도 자산") && item.text.includes("준비 수치")));
  assert.ok(!december.some(item => item.id.startsWith("merger-")));
  const effective = searchDisclosureLibrary("2027-01-01" + scope);
  assert.ok(effective.some(item => item.id === "electronic-meeting-act" && !item.upcoming));
});

test("the asset review URL can reopen a company and cutoff without silently substituting another scope", () => {
  const scope = {company:"hold",asOf:"2026-03-25"};
  const href = assetReviewHref(scope);
  assert.equal(href,"#changes-assets?company=hold&asOf=2026-03-25");
  assert.deepEqual(assetReviewLocation(href.split("?")[1]),scope);
  assert.deepEqual(assetReviewLocation("company=kb&asOf=2026-12-13"),{company:"kb",asOf:"2026-12-13"});
  assert.equal(assetReviewLocation("company=hold&company=kb&asOf=2026-03-25"),null);
  assert.equal(assetReviewLocation("company=hold&asOf=2026-02-29"),null);
  assert.equal(assetReviewLocation("company=toolgen&asOf=2026-03-25"),null);
});

test("merger law follows the resolution date and final forms must have been published by the knowledge cutoff", () => {
  const question = (cutoff, resolution) =>
    "판단 기준일 " + cutoff + ". 이사회 결의일 " + resolution + ". 합병 공정가액과 외부평가, 제38-44호 서식은?";
  const old = searchDisclosureLibrary(question("2026-12-09", "2026-12-08"));
  assert.ok(old.some(item => item.id.startsWith("merger-old-")));
  assert.ok(!links(old).some(url => url.includes("88327") || url.includes("1032985389")));
  const priorKnowledge = searchDisclosureLibrary(question("2026-12-08", "2026-12-09"));
  assert.ok(!priorKnowledge.some(item => item.kind === "rule"));
  const current = searchDisclosureLibrary(question("2026-12-09", "2026-12-09"));
  assert.ok(current.some(item => item.id === "merger-final-form"));
  assert.ok(!current.some(item => item.id.startsWith("merger-old-")));
  assert.ok(links(current).some(url => url.includes("88327")));
});

test("a named merger links its original or follow-up disclosure as of that date", () => {
  const scope = " 기준 메디포스트 합병가액, 이사회 의견서와 외부평가는?";
  const original = searchDisclosureLibrary("2026-12-07" + scope);
  assert.ok(links(original).some(url => url.includes("20261207000380")));
  assert.ok(!links(original).some(url => url.includes("20261208000352")));
  const later = searchDisclosureLibrary("2026-12-09" + scope);
  assert.ok(links(later).some(url => url.includes("20261208000352")));
  assert.ok(later.every(item => item.kind === "example" && item.company?.includes("메디포스트")));
  assert.equal(chatQuery(scope, "all").resolution, "2026-12-07");
});

const decide = (question, company = "all") =>
  reviewDisclosureDecision(chatQuery(question, company), searchDisclosureLibrary(question, company));

test("AGM charter proposals cannot establish votes before the result or in a different fiscal year", () => {
  const before = decide("종근당홀딩스 2025년 결산 주총 제28조 이사 임기 가결 2026-02-25 기준");
  assert.ok(before.details.some(item => item.source?.url.includes("20260225003126")));
  assert.ok(before.details.some(item => item.label === "가결 결과" && item.text.startsWith("미확인")));
  assert.ok(before.details.every(item => !item.source || !item.source.url.includes("20260326803185")));
  const later = "종근당 2026년 결산 정기주총 제28조 가결 2026-12-12 기준";
  assert.match(decide(later).title, /^미확인/u);
  assert.deepEqual(searchDisclosureLibrary(later), []);
});

test("a copied AGM agenda heading preserves the literal source and separates the charter votes", () => {
  const answer = decide("종근당 2025년 결산 정기주총 제1호 의안 표기 불일치와 정관 제28조, 2026-03-26 기준");
  const problematic = answer.details.find(item => item.label === "표기 확인이 필요한 결과 행");
  assert.match(problematic.source.excerpt, /재무제표\(제2호 의안/u);
  assert.match(problematic.source.url, /rcpNo=20260326801137.*#:~:text=/u);
  assert.ok(answer.details.some(item => item.text === "제2-2호 의안 · 특별결의 · 가결"));
  assert.ok(answer.details.some(item => item.label === "담당자 확인" && item.text.endsWith("미확인입니다.")));
  const wrongIssuer = "경보제약 20260326801137 정기주총 제28조 가결 2026-03-26 기준";
  assert.deepEqual(searchDisclosureLibrary(wrongIssuer), []);
});

test("exercise dates in two body notes stay with their specific treasury receipt", () => {
  const question = "종근당홀딩스 자기주식 보유현황과 단기 계획 주석의 교환사채 행사 종료일 비교";
  const issue = decide("2026-10-12 기준 반기 20261012000414 " + question);
  assert.deepEqual(issue.details.slice(0, 2).map(row => row.text), ["2030-09-23", "2030-09-30"]);
  assert.match(issue.details[2].text, /확정값은 미확인/u);
  assert.ok(issue.details.slice(0, 2).every(row => row.source.url.includes("20261012000414")));
  const quarter = decide("2026-11-16 기준 2026년 3분기 " + question);
  assert.deepEqual(quarter.details.slice(0, 2).map(row => row.text), ["2030-09-23", "2030-09-23"]);
  assert.ok(quarter.details.slice(0, 2).every(row => row.source.url.includes("20261116002123")));
  assert.deepEqual(searchDisclosureLibrary("2026-10-11 기준 20261012000414 " + question), []);
});

test("a requested CKD half-year comparison connects both receipts, body versions and the independently observed attachment", () => {
  const subject = "기준으로 종근당의 2026년 반기보고서에서 최초 제출 때와 정정 제출 때 자기주식보고서의 실제 첨부 상태가 어떻게 달라졌나요?";
  const initialReceipt = "20260814003547";
  const revisedReceipt = "20261022000500";
  const at = date => decide(date + " " + subject).treasuryComparison;
  const before = at("2026-10-21");
  assert.equal(before.initial.receipt, initialReceipt);
  assert.equal(before.initial.attachment, "첨부 여부 미확인");
  assert.match(before.initial.body, /626,712주.*상세 기재는 생략/);
  assert.equal(before.corrected, undefined);
  assert.equal(before.correctionTable, undefined);
  assert.equal(before.attachmentNote, undefined);
  assert.ok(!before.initial.sources.some(source => source.url.includes("11623928")));

  const reviewed = at("2026-10-22");
  assert.equal(reviewed.corrected.receipt, revisedReceipt);
  assert.match(reviewed.corrected.attachment, /첨부 확인.*2026-10-22/);
  assert.match(reviewed.attachmentNote, /누적 첨부 메뉴의 게시일은 2026-10-22.*처음 첨부한 접수와 시각은 미확인/);
  assert.match(reviewed.corrected.body, /상세 보유현황.*626,712주\(4.54%\).*2030-09-14/);
  assert.ok(reviewed.initial.sources.some(source => source.url.includes(`rcpNo=${initialReceipt}#att`)));
  assert.equal(reviewed.initial.sources.filter(source => source.excerpt && source.url.includes("#:~:text=")).length, 2);
  assert.ok(reviewed.corrected.sources.some(source => source.url.includes(`rcpNo=${revisedReceipt}#att`)));
  assert.equal(reviewed.corrected.sources.filter(source => source.excerpt && source.url.includes("#:~:text=")).length, 2);
  assert.ok(reviewed.corrected.sources.some(source => source.url.includes(`rcpNo=${initialReceipt}&dcmNo=11623928`)));
  assert.match(reviewed.correctionTable.text, /미첨부 → 첨부.*주식의 총수 등/);
  assert.match(reviewed.correctionTable.source.url, /rcpNo=20261022000500.*#:~:text=/);

  const firstOnly = "2026-08-14 기준 종근당 2026년 반기 최초본 자기주식보고서 첨부와 본문 보유현황은?";
  const initialEvidence = searchDisclosureLibrary(firstOnly);
  assert.match(initialEvidence[0].text, /상세 기재는 생략/);
  assert.ok(!links(initialEvidence).some(url => url.includes(revisedReceipt) || url.includes("11623928")));
  const specified = decide("2026-10-22 " + subject + " 접수번호 20261022000477");
  assert.equal(specified.treasuryComparison, undefined);
  assert.deepEqual(specified.evidenceIds, ["20261022000477"]);
});

test("a CKD original-only attachment question stays on the initial filing even after later corrections", () => {
  const question = "기준으로 종근당의 2026년 반기보고서 최초 제출 당시 자기주식보고서가 실제로 첨부됐나요? 본문의 자기주식 보유현황이 어느 수준까지 기재됐나요?";
  for (const date of ["2026-08-14", "2026-10-22", "2026-12-12"]) {
    const answer = decide(date + " " + question);
    assert.match(answer.title, /최초본/u);
    assert.match(answer.details[1].text, /당시 첨부 여부 미확인.*게시일.*누적 목록/u);
    assert.equal(answer.details[2].text, "626,712주");
    assert.match(answer.details[3].text, /상세 기재는 생략/u);
    assert.ok(answer.details.filter(detail => detail.source).every(detail => /rcpNo=20260814003547/u.test(detail.source.url)));
    assert.ok(answer.details.slice(2).every(detail => /#:~:text=/u.test(detail.source.url)));
  }
  assert.match(decide("2026-08-13 " + question).title, /미확인/);
  assert.match(decide("2026-12-12 기준 종근당홀딩스 20260814003547 자기주식보고서 실제 첨부 여부").title, /미확인/);
  assert.match(decide("2026-12-12 기준 20260814003547 자기주식보고서 실제 첨부 여부").title, /최초본/);
});

test("the first verified CKD correction-table statement leaves the actual first attachment unconfirmed", () => {
  const subject = "종근당 10월 22일 자기주식보고서 최초 첨부 표기의 정정표와 실제로 처음 첨부한 접수번호";
  const earliest = decide("2026-10-22 기준 " + subject);
  assert.match(earliest.details[0].text, /15:41 · 20261022000303 · 미첨부 → 첨부/u);
  assert.match(earliest.details[0].source.url, /rcpNo=20261022000303&dcmNo=11623761/u);
  assert.match(earliest.details[0].alternative.url, /kind\.krx\.co\.kr.*20261022000986/u);
  assert.deepEqual(earliest.details[1], {label:"실제 최초 첨부 접수와 시각",text:"미확인"});
  const earlier = decide("2026-10-21 기준 " + subject);
  assert.equal(earlier.details[0].text,"미확인");
  assert.ok(earlier.details.every(detail => !detail.source));
  const onlyActual = decide("2026-10-22 기준 종근당 2026년 반기 자기주식보고서 실제 첫 첨부 접수번호만");
  assert.deepEqual(onlyActual.details,[{label:"실제 최초 첨부 접수와 시각",text:"미확인"}]);
});

test("the separate KIND attachment receipt preserves the posting date and company scope", () => {
  const exact = "종근당 KIND 접수 20261022000445 원문과 공개 시각은?";
  const current = decide("2026-10-22 기준 " + exact);
  assert.match(current.details[0].text,/20261022000445.*20261022001095/u);
  assert.match(current.details[0].source.url,/kind\.krx\.co\.kr\/external\/2026\/10\/22\/000445\/20261022001095\//u);
  assert.deepEqual(current.details[1],{label:"공개 시각과 최초 첨부 판본",text:"미확인"});
  assert.ok(decide("2026-10-21 기준 " + exact).details.every(detail => detail.text === "미확인" && !detail.source));
  const wrongCompany = decide("2026-10-22 기준 " + exact.replace("종근당","종근당홀딩스"));
  assert.ok(!wrongCompany?.details.some(detail => detail.source?.url.includes("20261022001095")));
  assert.ok(!wrongCompany?.details.some(detail => detail.text.includes("문서번호 20261022001095")));
});

test("Kyongbo exchange notices separate the effective date from later confirmation of resumption", () => {
  const expected = "경보제약 2024년 12월 주권 매매거래 재개를 실제로 확인할 수 있나";
  const before = decide("2024-12-26 기준 " + expected);
  assert.ok(before.details.every(row => row.text === "미확인" && !row.source));
  const upon = decide("2024-12-27 기준 " + expected);
  assert.match(upon.details[0].text,/2024-12-30 09:00/u);
  assert.match(upon.details[0].source.url,/rcpNo=20241227800791/u);
  assert.equal(upon.details[1].text,"미확인");
  const afterward = decide("2025-03-18 기준 " + expected);
  assert.match(afterward.details[1].source.url,/rcpNo=20250318001404/u);
  const conflicting = decide("2025-03-18 기준 2024-12-26 접수 경보제약 20241227800791의 거래정지 해제 시간");
  assert.ok(conflicting.details.every(row => row.text === "미확인" && !row.source));
});

test("same-period holdings and Kyongbo reports show the opposing court stages without selecting a winner", () => {
  const prompt = "기준 종근당홀딩스와 경보제약의 2026년 3분기보고서에서 23개 품목 허가취소 소송의 진행상황을 비교해줘";
  const answer = decide("2026-11-16 " + prompt);
  assert.match(answer.details[0].text, /2심 진행중.*20261116001891/u);
  assert.match(answer.details[1].text, /1심 진행중.*20261116002123/u);
  assert.match(answer.details[1].source.url, /rcpNo=20261116002123.*eleId=133.*#:~:text=/u);
  assert.deepEqual(answer.details[2], {label:"실제 심급과 본안 결과",text:"두 공시의 표기가 다릅니다. 실제 심급과 본안 결과는 미확인입니다."});
  assert.ok(decide("2026-11-15 " + prompt).details.every(row => !row.source));
  const exact = decide("2026-11-16 기준 종근당홀딩스 20261116002123 경보제약 23개 품목 허가취소 소송 상태");
  assert.equal(exact.details.filter(row => row.source).length, 1);
  assert.match(exact.details[0].source.url, /rcpNo=20261116002123/u);
  const mismatch = decide("2026-11-16 기준 경보제약 20261116002123 23개 품목 허가취소 소송 상태");
  assert.equal(mismatch.details[0].text, "미확인");
});

test("the two issuers' litigation timeline is limited to visible half-year and quarter filings", () => {
  const topic = "기준 경보제약 23개 품목 허가취소 소송의 경보제약과 종근당홀딩스 2026년 반기와 3분기 보고서 심급을 비교해줘";
  const cited = answer => answer.details.flatMap(row => row.source ? [new URL(row.source.url).searchParams.get("rcpNo")] : []);
  assert.deepEqual(cited(decide("2026-08-13 " + topic)), []);
  assert.deepEqual(cited(decide("2026-08-14 " + topic)), ["20260814003323", "20260814003989"]);
  assert.deepEqual(cited(decide("2026-11-15 " + topic)), ["20260814003323", "20260814003989", "20261012000414"]);
  assert.deepEqual(cited(decide("2026-11-16 " + topic)), ["20260814003323", "20260814003989", "20261012000414", "20261116001891", "20261116002123"]);
  assert.deepEqual(cited(decide("2026-12-12 " + topic.replace("반기", "3분기와 2025년 반기"))), []);
});

test("standalone asset totals and annual approval use separate publication cutoffs", () => {
  const lookup = "기준 종근당홀딩스 2025년 말 별도 자산총계와 주주총회 승인 여부를 확인해줘";
  assert.match(decide("2026-03-17 " + lookup).title, /미확인/u);
  const pre = decide("2026-03-25 " + lookup);
  assert.match(pre.details[0].text, /444,745,023,793원/u);
  assert.match(pre.details[0].source.url, /rcpNo=20260318001530.*#:~:text=/u);
  assert.match(pre.details[1].text, /승인 여부는 미확인/u);
  assert.equal(pre.details[1].source, undefined);
  const post = decide("2026-03-26 " + lookup);
  assert.match(post.details[1].source.url, /rcpNo=20260326803185/u);
  assert.match(decide("2026-03-26 " + lookup.replace("2025년", "2024년")).title, /미확인/u);
});

test("the balance-sheet comparison uses dates and verified rows from both filings", () => {
  const subject = " 기준 종근당 2025년 말과 2026년 3분기 말 별도 자산총계를 비교하고 결산 주주총회 승인을 알려줘.";
  const published = decide("2026-11-16" + subject);
  const amounts = published.details.filter(row => row.label.includes("별도 자산총계") && row.source);
  assert.deepEqual(amounts.map(row => row.source.xpath), ["/html/body/table[2]/tbody/tr[27]", "/html/body/table[2]/tbody/tr[28]"]);
  assert.ok(published.details.some(row => row.label === "별도 자산총계 차이" && row.text.includes("74,695,949,236원 증가")));
  const preceding = decide("2026-11-15" + subject);
  assert.ok(preceding.details.some(row => row.label.startsWith("2026-09-30") && !row.source && row.text.includes("미확인")));
  assert.ok(preceding.details.every(row => !row.source?.url.includes("20261116002243") && !row.text.includes("증가")));
});

test("each of the three same-day CKD corrections uses only its own table, body and menu", () => {
  const versions = [
    ["20261022000303", "11623761", "132324", "000386", "20261022000986"],
    ["20261022000477", "11624610", "132305", "000682", "20261022001617"],
    ["20261022000500", "11624747", "132305", "000721", "20261022001693"],
  ];
  for (const [receipt, document, offset, kindSuffix, kindDocument] of versions) {
    const input = "종근당 2026년 반기 자기주식보고서 접수번호 " + receipt;
    const results = searchDisclosureLibrary(input);
    const answer = decide(input);
    assert.deepEqual(results.map(item => item.id), [receipt]);
    assert.equal(answer.title, "지정 정정본 · " + receipt);
    assert.equal(answer.treasuryComparison, undefined);
    const detailLinks = answer.details.flatMap(item => item.source?.url ?? []);
    assert.deepEqual(detailLinks, links(results));
    assert.equal(detailLinks.length, 4);
    assert.ok(detailLinks.every(url => new URL(url).searchParams.get("rcpNo") === receipt));
    assert.ok(detailLinks.slice(0, 2).every(url => new URL(url).searchParams.get("dcmNo") === document));
    assert.ok(detailLinks[1].includes("offset=" + offset + "&"));
    assert.ok(detailLinks[2].endsWith("#att"));
    assert.ok(detailLinks[3].includes("dcmNo=" + document + "&eleId=9&offset=" + offset + "&"));
    assert.match(answer.details.find(detail => detail.label === "상세 보유현황 합계 행").source.excerpt, /보통주.*626,712.*4\.54/);
    const alternativeLinks = answer.details.flatMap(item => item.alternative?.url ?? []);
    assert.equal(alternativeLinks.length, 3);
    assert.ok(alternativeLinks[0].includes(`/${kindSuffix}/${kindDocument}/11012.htm#:~:text=`));
    assert.ok(alternativeLinks[1].endsWith(`/${kindSuffix}/${kindDocument}/11012.htm#toc_8`));
    assert.equal(new URL(alternativeLinks[2]).searchParams.get("acptno"), "20261022" + kindSuffix);
    assert.match(answer.details[1].text, /미첨부 → 첨부/);
    assert.match(answer.details.find(detail => detail.label === "실제 첨부가 추가된 접수").text, /미확인/);
    assert.equal(answer.details.find(detail => detail.label === "실제 첨부가 추가된 접수").source, undefined);
    assert.deepEqual(searchDisclosureLibrary("2026-10-21 기준 " + input), []);
    assert.match(decide("2026-10-21 기준 " + input).title, /^미확인/);
    assert.deepEqual(searchDisclosureLibrary(receipt).map(item => item.id), [receipt]);
  }
  const missing = "종근당 자기주식보고서 접수번호 20261022999999";
  assert.deepEqual(searchDisclosureLibrary(missing), []);
  assert.match(decide(missing).title, /^미확인/);
  assert.deepEqual(searchDisclosureLibrary("종근당홀딩스 자기주식보고서 접수번호 20261022000303"), []);
  const multiple = "종근당 자기주식보고서 접수번호 20261022000303 및 20261022000477";
  assert.deepEqual(searchDisclosureLibrary(multiple), []);
  assert.match(decide(multiple).title, /한 건씩/);
});

test("an exact reference-case receipt returns only the changed rows in its own correction table", () => {
  const cases = [
    ["20260205801275", "11001671", 1, /배당기준일/u],
    ["20260311802453", "11111171", 15, /시가배당율/u],
    ["20260331804256", "11215581", 1, /사외이사.*신규선임/u],
  ];
  for (const [receipt, document, rowCount, changed] of cases) {
    const evidence = searchDisclosureLibrary(receipt);
    const decision = decide(receipt);
    const sources = decision.details.map(item => item.source.url);
    assert.deepEqual(evidence.map(item => item.id), [receipt]);
    assert.deepEqual(decision.evidenceIds, [receipt]);
    assert.ok(decision.details.some(item => changed.test(item.label)));
    assert.equal(new Set(sources).size, rowCount);
    assert.deepEqual(sources, links(evidence));
    for (const source of sources.map(value => new URL(value))) {
      assert.equal(source.origin + source.pathname, "https://dart.fss.or.kr/report/viewer.do");
      assert.equal(source.searchParams.get("rcpNo"), receipt);
      assert.equal(source.searchParams.get("dcmNo"), document);
      assert.match(source.hash, /^#XFormD8_Form0_RepeatTable0:~:text=.+/u);
    }
  }
  assert.ok(!decide("20260311802453").details.some(item => /배당기준일/u.test(item.label)));
  const qualified = decide("20260311802453에서 보통주 1주당 배당금과 2우선주 배당금총액 변경은?");
  assert.equal(qualified.details.length, 2);
  assert.deepEqual(qualified.details.map(item => item.equity), ["보통주식", "2우선주"]);
  assert.match(decodeURIComponent(new URL(qualified.details[1].source.url).hash), /2우선주-,배당금총액\(원\),134,388,800$/u);
});

test("a missing correction row remains unconfirmed when other receipts or unchanged body rows are available", () => {
  const partial = "JW중외제약 접수번호 20260205801275의 배당기준일과 배당금 총액을 정정했나요?";
  assert.equal(decide(partial).details.filter(item => item.source).length, 1);
  assert.deepEqual(decide(partial).details.filter(item => !item.source).map(item => item.label), ["배당금 총액"]);
  assert.match(decide(partial).details.at(-1).text, /^미확인/u);

  const withoutExact = reviewDisclosureDecision(chatQuery(partial, "all"), searchDisclosureLibrary("20260311802453"));
  assert.equal(withoutExact.details.length, 2);
  assert.ok(withoutExact.details.every(item => /^미확인/u.test(item.text) && !item.source));
  const controls = [
    "JW중외제약 20260311802453에서 배당기준일의 변경 행",
    "JW중외제약 20260311802453에서 6우선주 시가배당률 변경 행",
    "녹십자 20260331804256의 주총 개최일과 주당 배당금 변경 행",
    "녹십자 최초 접수번호 20260326802285 사외이사 정정 내역",
    "20260326802285",
    "20260205801177",
    "녹십자 접수번호 20260311802453의 변경 행",
    "2026-03-10 기준 20260311802453의 정정 내역",
    "JW중외제약 접수번호 20260205999999 정정 항목",
    "JW중외제약 접수번호 20260205801275와 20260311802453 변경 행",
  ];
  for (const query of controls) {
    const decision = decide(query);
    assert.match(decision.title, /^미확인/u);
    assert.deepEqual(decision.evidenceIds, []);
    assert.ok(decision.details.every(item => /^미확인/u.test(item.text) && !item.source));
    assert.deepEqual(links(searchDisclosureLibrary(query)), []);
  }
});

test("correction history lists only the registered filing versions published by the requested cutoff", () => {
  const cases = [
    ["2026-02-04 기준 JW중외제약 2025년 결산 현금·현물배당결정 정정 이력", []],
    ["2026년 2월 5일 기준 JW중외제약 2025년 결산 현금ㆍ현물 배당 결정 정정 이력", ["20260205801275", "20260205801177"]],
    ["2026-03-10 기준 JW 중외제약 2025년 결산 현금·현물배당결정", ["20260205801275", "20260205801177"]],
    ["회사명: JW중외제약, 공시 제목: 현금ㆍ현물배당결정, 결산기: 2025, 기준일: 2026-03-11", ["20260311802453", "20260205801275", "20260205801177"]],
    ["2026-03-25 기준 녹십자 2025년 결산 정기 주주총회 결과 정정 이력", []],
    ["2026-03-30 기준 녹십자 2025년 결산 정기주주총회결과 정정 이력", ["20260326802285"]],
    ["2026-03-31 기준 녹십자 2025년 결산 정기주총 결과 정정 이력", ["20260331804256", "20260326802285"]],
  ];
  for (const [question, ids] of cases) {
    const query = chatQuery(question, "all");
    const versions = searchDisclosureLibrary(question);
    const decision = reviewDisclosureDecision(query, versions);
    assert.ok(query.correctionHistoryLookup, question);
    assert.deepEqual(versions.map(item => item.id), ids, question);
    assert.deepEqual(decision.evidenceIds, ids);
    for (const version of versions) {
      assert.equal(new URL(version.links[0].url).searchParams.get("rcpNo"), version.id);
      assert.ok(version.date <= query.cutoff.date);
      assert.equal(version.correctionVersion, version === versions.at(-1) ? "original" : "correction");
      assert.equal(version.correctionChanges, undefined);
    }
    if (!versions.some(item => item.correctionVersion === "correction")) assert.match(decision.details[0].label, /^미확인/u);
  }
});

test("choosing a correction preserves the history cutoff and opens only the selected receipt's verified rows", () => {
  const question = "2026-03-11 기준 JW중외제약 2025년 결산 현금·현물배당결정 정정 이력에서 배당기준일과 배당금 총액 변경은?";
  const query = chatQuery(question, "all");
  const candidates = searchDisclosureLibrary(question).filter(item => item.correctionVersion === "correction");
  assert.equal(candidates.length, 2);
  for (const {id} of candidates) {
    const selected = correctionReceiptEvidence(query, id);
    const decision = referenceCorrectionDecision(query, id, selected);
    assert.deepEqual(decision.details.map(item => item.source?.url ?? null),
      decide(question + " 접수번호 " + id).details.map(item => item.source?.url ?? null));
    const confirmed = decision.details.filter(item => item.source);
    const missing = decision.details.find(item => !item.source);
    assert.equal(confirmed.length, id === "20260311802453" ? 4 : 1);
    assert.ok(confirmed.every(item => new URL(item.source.url).searchParams.get("rcpNo") === id));
    assert.match(missing.text, /^미확인/u);
    assert.equal(missing.source, undefined);
  }
  assert.equal(correctionReceiptEvidence(chatQuery(question.replace("03-11", "03-10"), "all"), "20260311802453"), undefined);
  assert.equal(correctionReceiptEvidence(query, "20260331804256"), undefined);
  assert.equal(correctionReceiptEvidence(query, "20260205801177"), undefined);
  const unavailable = [
    "2026-03-31 기준 JW중외제약 정기주주총회결과 정정 이력",
    "2026-03-31 기준 녹십자와 JW중외제약 현금·현물배당결정 정정 이력",
    "2026-03-31 기준 JW중외제약 2023년 결산 현금·현물배당결정 정정 이력",
    "2026-03-31 기준 JW중외제약 정정 이력",
    "JW중외제약 현금·현물배당결정 정정 이력",
    "2026-02-30 기준 JW중외제약 현금·현물배당결정 정정 이력",
    "2026-02-05와 2026-03-31 기준 JW중외제약 현금·현물배당결정 정정 이력",
  ];
  for (const input of unavailable) assert.deepEqual(searchDisclosureLibrary(input), [], input);
});

test("matching company and title span fiscal years while the public cutoff only limits versions", () => {
  const cutoff = "2026-03-31 기준 ";
  const groups = [
    ["JW중외제약", "현금·현물배당결정", "20250211801397", ["20260311802453", "20260205801275", "20260205801177"]],
    ["녹십자", "정기주주총회결과", "20250326802148", ["20260331804256", "20260326802285"]],
  ];
  for (const [company, title, original2024, versions2025] of groups) {
    const subject = `${company} ${title} 정정 이력`;
    const old = cutoff + subject + "\n결산기: 2024";
    const current = `FY2025 ${subject}, 조회 기준일: 2026-03-31`;
    assert.deepEqual(searchDisclosureLibrary(old).map(item => [item.id, item.reportYear, item.correctionVersion]),
      [[original2024, "2024", "original"]]);
    assert.match(decide(old).title, /2024년 결산/u);
    assert.match(decide(old).details[0].text, /정정본이 없습니다/u);
    assert.deepEqual(searchDisclosureLibrary(current).map(item => item.id), versions2025);
    assert.ok(searchDisclosureLibrary(current).every(item => item.reportYear === "2025"));
    assert.equal(correctionReceiptEvidence(chatQuery(old, "all"), versions2025[0]), undefined);
    assert.deepEqual(searchDisclosureLibrary(`${old} 접수번호 ${versions2025[0]}`), []);
    assert.match(decide(`${old} 접수번호 ${versions2025[0]}`).title, /^미확인/u);

    for (const unqualified of [cutoff + subject, cutoff + "2025년 " + subject]) {
      assert.deepEqual(searchDisclosureLibrary(unqualified), []);
      assert.equal(decide(unqualified).title, "결산기 선택");
      assert.deepEqual(chatQuery(unqualified, "all").correctionHistory.fiscalYears, ["2024", "2025"]);
    }
    const conflict = cutoff + "2024년과 2025년 결산 " + subject;
    assert.deepEqual(searchDisclosureLibrary(conflict), []);
    assert.equal(chatQuery(conflict, "all").correctionHistory.state, "conflict");
    assert.deepEqual(searchDisclosureLibrary(`2025-01-01 기준 ${subject} 결산기: 2024`), []);
    const closest = "2025-12-31 기준 " + subject;
    assert.deepEqual(searchDisclosureLibrary(closest).map(item => item.id), [original2024]);
    assert.match(decide(cutoff + "2023년 결산 " + subject).title, /^미확인/u);
  }
});

test("the JW dividend comparison uses each receipt's own body and correction rows", () => {
  const input = "JW중외제약 2025년 결산 배당의 최초본과 정정본 2건을 나란히 보여줘.";
  const query = chatQuery(input, "all");
  assert.equal(query.correctionHistoryThrough, "2026-12-11");
  assert.ok(query.dividendComparisonAvailable && query.dividendComparisonRequested);
  const sources = searchDisclosureLibrary(input);
  const comparison = buildDividendVersionComparison(sources);
  assert.deepEqual(comparison.columns.map(item => item.id), ["20260205801177", "20260205801275", "20260311802453"]);
  const row = label => comparison.rows.find(item => item.label === label).cells;
  assert.deepEqual(row("배당기준일").map(item => item.current.value), ["2025-04-01", "2026-04-01", "2026-04-01"]);
  assert.deepEqual(row("보통주 주당 배당금").map(item => item.current.value), ["500원", "500원", "650원"]);
  assert.deepEqual(row("배당금 총액").map(item => item.current.value), ["12,087,046,950원", "12,087,046,950원", "15,710,630,400원"]);
  for (const item of comparison.rows) {
    assert.ok(item.cells.every(cell => new URL(cell.current.source.url).searchParams.get("rcpNo") === cell.receipt));
    assert.ok(item.cells.filter(cell => cell.change?.state === "changed").every(cell =>
      new URL(cell.change.source.url).searchParams.get("rcpNo") === cell.receipt));
  }
  assert.equal(row("배당기준일")[1].change.text, "2025-04-01 → 2026-04-01");
  assert.equal(row("배당기준일")[2].change.state, "same");
  assert.equal(row("배당금 총액")[1].change.state, "same");
  assert.equal(row("배당금 총액")[2].change.text, "12,087,046,950원 → 15,710,630,400원");
  assert.equal(comparison.rows.flatMap(row => row.cells).filter(cell => cell.change?.state === "changed").length, 6);
  const beforeLast = buildDividendVersionComparison(searchDisclosureLibrary("2026-03-10 기준 " + input));
  assert.equal(beforeLast.columns.length, 2);
  assert.ok(beforeLast.rows.flatMap(row => row.cells).every(cell => cell.receipt !== "20260311802453"));
  assert.deepEqual(buildDividendVersionComparison(searchDisclosureLibrary("2026-03-31 기준 " + input.replace("2025년", "2024년"))).columns, []);
});

test("the dividend table displays unconfirmed where a current body row or its correction evidence is missing", () => {
  const sources = searchDisclosureLibrary("JW중외제약 2025년 결산 배당 최초본과 정정본 비교");
  const original = sources.find(item => item.id === "20260205801177");
  const first = sources.find(item => item.id === "20260205801275");
  const last = sources.find(item => item.id === "20260311802453");
  delete original.dividendVersion.values.common;
  delete first.dividendVersion.values.recordDate;
  last.dividendVersion.corrections = last.dividendVersion.corrections.filter(row => !(row.field === "total" && !row.equity));
  const {rows} = buildDividendVersionComparison(sources);
  assert.equal(rows.find(row => row.label === "보통주 주당 배당금").cells[0].current, undefined);
  assert.equal(rows.find(row => row.label === "배당기준일").cells[1].current, undefined);
  assert.deepEqual(rows.find(row => row.label === "배당기준일").cells[2].change, {state: "unconfirmed"});
  assert.deepEqual(rows.find(row => row.label === "배당금 총액").cells[2].change, {state: "unconfirmed"});
  const html = renderToStaticMarkup(createElement(DividendVersionTable, {versions: sources}));
  assert.match(html, /<strong>미확인<\/strong>/u);
  assert.match(html, /<strong>15,710,630,400원<\/strong><small>전후 변경 미확인<\/small>/u);
  assert.doesNotMatch(html, /20260205801275 배당기준일 (?:본문|정정표) 행|20260311802453 배당금 총액 정정표 행/u);
});

test("a published merger resolution gives a scoped decision and a transition source dated to the cutoff", () => {
  const before = "2026-08-21 기준 카카오 합병의 이사회 결의와 적용 기준은?";
  assert.match(decide(before).title, /종전 기준/);
  assert.ok(!links(searchDisclosureLibrary(before)).some(url => url.includes("lsId=010513")));
  assert.ok(!decide(before).details.some(detail => detail.text.includes("12월 9일")));

  const old = "2026-12-09 기준 메디포스트 합병에는 개정 공정가액을 적용하나요?";
  assert.match(decide(old).title, /종전 기준/);
  assert.match(decide(old).details[0].text, /2026-12-07/);
  assert.ok(decide(old).ruleSources.some(source => source.url.includes("lsId=010513")));

  const current = "이사회 결의일 2026-12-09. 합병 공정가액을 적용할 판본은?";
  assert.match(decide(current).title, /개정 기준/);
  assert.equal(decide(current).details[0].label, "질문에 제시된 결의일");

  const conflicting = "2026-12-09 기준 메디포스트 합병 이사회 결의일 2026-12-09라고 보면?";
  assert.equal(decide(conflicting).title, "이사회 결의일 대조 필요");
  const noResolution = "2026-12-09 기준 이사회에서 확정하기 전인 합병의 적용 판본은?";
  assert.equal(decide(noResolution), undefined);
});

test("a named company outside monitoring never falls back to a monitored company or another company's case", () => {
  for (const question of [
    "2026-08-14 기준으로 툴젠의 2026년 반기보고서 최초 제출 당시 자기주식보고서가 실제로 첨부됐나요?",
    "2026-10-23 기준으로 툴젠의 2026년 반기보고서에서 최초 제출 때와 정정 제출 때 자기주식보고서의 실제 첨부 상태가 어떻게 달라졌나요?",
    "툴젠 자기주식 처분을 삼성전자 사례와 비교해 확인해줘",
  ]) {
    assert.deepEqual(chatQuery(question, "ckd").externalCompanies, ["툴젠"]);
    assert.deepEqual(searchDisclosureLibrary(question, "ckd"), []);
    assert.match(decide(question, "ckd").title, /미확인/);
    assert.match(decide(question, "ckd").details[0].text, /툴젠/);
  }
  assert.deepEqual(chatQuery("종근당바이오 반기보고서의 자기주식보고서가 첨부됐나요?", "all").companies, []);
  assert.match(decide("종근당바이오 반기보고서의 자기주식보고서가 첨부됐나요?").title, /미확인/);
  assert.deepEqual(chatQuery("이번 반기보고서 자기주식보고서의 첨부 기준은?", "all").externalCompanies, []);
});

test("a registered case is limited to its company, subject, published cutoff, and receipt", () => {
  const subject = "한세실업 감사위원 분리선임 사례의 원문은?";
  assert.deepEqual(searchDisclosureLibrary("2026-03-04 기준 " + subject), []);
  const matches = searchDisclosureLibrary("2026-03-05 기준 " + subject);
  assert.equal(matches.length, 1);
  assert.equal(matches[0].company, "한세실업");
  assert.equal(matches[0].kind, "example");
  assert.ok(links(matches).some(url => url.includes("20260305004158")));
  assert.match(decide("2026-03-05 기준 " + subject).title, /등록된 공시 사례/);
  assert.match(decide("2026-12-09 기준 한세실업 반기보고서의 자기주식보고서 첨부 여부").title, /미확인/);
  assert.match(decide("2026-12-09 기준 메디포스트 합병 접수번호 20261208000125").title, /미확인/);
});

test("the electronic meeting scenario applies the annual approval and keeps assumed amounts out of actual facts", () => {
  const base = "판단 기준일 2026-12-09. 종근당 전자주주총회 의무는? ";
  const after = amount => base + "가정상 2026년 말 별도 확정 자산이 처음 " + amount +
    "이고 2027년 3월 26일 정기주총에서 결산을 승인한다면?";
  const over = decide(after("2.05조 원"));
  assert.match(over.title, /승인 후 첫 주총/);
  assert.match(over.details[0].text, /17,869\.38/);
  assert.match(over.details[1].text, /20,500억 원.*2027-03-26.*그 이후 첫 임시 또는 정기주총/);
  assert.match(decide(after("2조 원")).title, /승인 후 첫 주총/);
  assert.match(decide(after("2조 500억 원")).details[1].text, /20,500억 원/);
  assert.match(decide(after("19,999.99억 원")).title, /기준 미달/);
  assert.match(decide(after("1,999,999,999,999원")).title, /기준 미달/);
  assert.match(decide(after("2,000,000,000,000원")).title, /승인 후 첫 주총/);
  assert.match(decide(after("1.9조 원 또는 2조 원")).title, /가정 확인/);
  assert.match(decide(base + "가정상 2026년 말 별도 확정 자산이 처음 2.05조 원이라면?").title, /적용 주총 확인 필요/);
  assert.match(decide(base + "가정상 2026년 3분기 별도 확정 자산이 처음 2.05조 원이라면?").title, /가정 확인/);
});

test("asset evidence distinguishes a reported amount, a later approval, and a missing consolidated statement", () => {
  const prior = searchDisclosureLibrary("2026-03-18 기준 경보제약의 별도와 연결 자산 2조 원을 검토해줘");
  const asset = prior.find(item => item.id === "assets-dated-kb");
  assert.match(asset.text, /319,537,836,305원.*승인 원문 미확인.*연결재무제표.*해당사항 없음/u);
  assert.ok(!links(prior).some(url => url.includes("20260326802440")));
  const current = decide("2026-12-11 기준 종근당홀딩스 2025년 말 연결 자산과 별도 자산을 포함해 전자주총 의무를 확인해줘.");
  assert.match(current.details.find(row => row.label.includes("별도")).text, /444,745,023,793원/u);
  assert.match(current.details.find(row => row.label.includes("연결")).text, /1,628,780,738,713원/u);
  assert.match(current.details.find(row => row.label === "정기주총 승인").source.url, /20260326803185/u);
});

test("dividend O/X keeps a later filing rule and the next preparation date out of the original filing decision", () => {
  const subject = " 종근당홀딩스 2026년 기업지배구조보고서 배당 O/X와 6주 전 공시로 정정해야 하는지?";
  const later = decide("2026-12-09 기준" + subject);
  assert.equal(later.title, "현금배당 예측가능성 · O");
  assert.match(later.details[1].text, /2026-11-06.*정정할 사유가 없습니다/);
  assert.match(later.details[2].text, /2027-02-12까지/);
  const prior = decide("2026-11-05 기준" + subject);
  assert.equal(prior.details.length, 1);
  assert.equal(decide("2026-05-31 기준" + subject), undefined);
  assert.equal(decide("2026-12-09 기준" + subject.replace("2026년 기업", "2027년 기업")), undefined);
});

test("an attachment correction does not move SK Signet's resolution across the merger reform", () => {
  const subject = " 기준 sk 시그넷 합병에서 계약서 첨부정정으로 공정가액 서식이 바뀌나요?";
  const initial = "2026-12-08" + subject;
  const corrected = "2026-12-09" + subject;
  assert.equal(chatQuery(corrected, "all").resolution, "2026-12-08");
  assert.match(decide(corrected).title, /종전 기준/);
  assert.match(decide(corrected).details[0].text, /2026-12-08/);
  assert.ok(links(searchDisclosureLibrary(initial)).some(url => url.includes("20261208000339")));
  assert.ok(!links(searchDisclosureLibrary(initial)).some(url => url.includes("20261209000224")));
  assert.ok(links(searchDisclosureLibrary(corrected)).some(url => url.includes("20261209000224")));
  assert.ok(!searchDisclosureLibrary(corrected).some(item => item.id === "merger-final-form"));
});

test("the exploratory cases show the reporting action supported by their original sources", () => {
  const quarter = searchDisclosureLibrary("2026-11-16 기준 종근당 2026년 3분기보고서 자기주식보고서 첨부 예외와 본문은?");
  assert.match(quarter[0].action, /미첨부만으로 정정할 필요는 없습니다.*본문 I\.4.*사업·반기보고서 기말/);

  const dividend = decide("2026-12-09 기준 경보제약 2026년 지배구조보고서 배당 예측가능성 핵심지표와 정정은?");
  assert.match(dividend.title, /· X$/);
  assert.match(dividend.details.find(detail => detail.label === "정관과 실제 배당 절차").text,
    /세부원칙 1-4 가\(3\).*정관 반영은 Y, 실제 시행은 N.*2025-12-31.*2026-02-24/);
  assert.match(dividend.details.find(detail => detail.label === "2027년 제출 준비").text, /2027-02-12/);

  const beforeOrder = "2026-12-07 기준 HLB생명과학 합병 정정명령 대응은?";
  assert.ok(!links(searchDisclosureLibrary(beforeOrder)).some(url => url.includes("20261208100012")));
  const order = decide("2026-12-09 기준 HLB생명과학 합병 정정명령 대응은?");
  assert.match(order.details.find(detail => detail.label === "공시 점검").text,
    /보완 제출 여부와 구체적인 지적 항목이 미확인.*정정 접수번호와 제출본/);
});

test("a cash dividend record-date change shows filings, statutory notice, and the separate governance check", () => {
  const question = "배당 기준일 3월로 옮겨지면 어떤 공시해야하는지?";
  const decision = decide(question);
  assert.equal(decision.title, "유가증권시장 결산 현금배당 · 기준일 변경 시 공시");
  assert.match(decision.details.find(detail => detail.label === "기준일 결정").text, /결정 당일.*주주명부폐쇄\(기준일\) 결정/);
  assert.match(decision.details.find(detail => detail.label === "기준일 공고").text, /상법 제354조 제4항.*2주 전.*특정일/);
  assert.match(decision.details.find(detail => detail.label === "배당액 결정").text, /현금·현물배당 결정.*정기주주총회결과/);
  assert.match(decision.details.find(detail => detail.label === "이미 공시한 날짜를 바꾸는 경우").text, /기존 기준일.*관련 공시의 정정/);
  assert.match(decision.details.find(detail => detail.label === "지배구조 핵심지표").text, /기준일 전에 공개.*O\/X.*6주 전.*따로/);
  const evidence = searchDisclosureLibrary(question);
  assert.ok(links(evidence).some(url => url.includes("lsiSeq=273629")));
  assert.ok(links(evidence).some(url => url.includes("11635") && url.endsWith("#page=97")));
  assert.ok(links(evidence).some(url => url.includes("20260225800628")));
  assert.ok(links(evidence).some(url => url.includes("articleNo=58573")));
  assert.ok(links(evidence).some(url => url.includes("20260225800635")));
  assert.ok(!evidence.some(item => item.id === "dividend-record-company"));

  const companyCase = "종근당 " + question;
  assert.ok(searchDisclosureLibrary(companyCase).some(item => item.id === "dividend-record-company" &&
    item.company === "종근당" && /3분기보고서에는 결산기말/.test(item.text)));
  const september = "판단 기준일 2026-09-10. " + companyCase;
  assert.ok(!decide(september).details.some(detail => detail.label === "지배구조 핵심지표"));
  assert.ok(!links(searchDisclosureLibrary(september)).some(url => url.includes("20261116002243")));
  assert.ok(!searchDisclosureLibrary("2026-09-09 기준 " + question).some(item => item.id === "dividend-record-disclosures"));
  assert.ok(!searchDisclosureLibrary("코스닥 " + question).some(item => item.id === "dividend-record-disclosures"));
  assert.ok(!searchDisclosureLibrary("분기배당 기준일을 3월로 옮기면?").some(item => item.id === "dividend-record-disclosures"));
});

test("the year-end dividend notice and voting record filing remain distinct through the March payout example", () => {
  const subject = " 종근당홀딩스 배당기준일 변경 안내와 주주명부폐쇄기간 또는 기준일 설정이 필요한가요?";
  const withReceipts = subject + " https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20251212801226" +
    " https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20251212801213";
  const answer = decide(withReceipts);
  assert.match(answer.details[0].label, /자율공시/);
  assert.match(answer.details[1].label, /거래소 신고/);
  assert.match(answer.details[1].text, /의결권 기준일.*지체 없이/);
  const sources = searchDisclosureLibrary(withReceipts);
  const december = sources.find(item => item.id === "dividend-record-hold-december");
  assert.match(december.text, /추후 정한다고.*의결권 기준일을 2025년 12월 31일/);
  assert.ok(december.links.some(link => link.url.includes("10921978")));
  assert.ok(december.links.some(link => link.url.includes("10921946")));
  assert.ok(links(sources).some(url => url.endsWith("#page=307")));

  const before = searchDisclosureLibrary("2025-12-11 기준" + subject);
  assert.ok(!links(before).some(url => url.includes("202512128012")));
  const whenFiled = searchDisclosureLibrary("2025-12-12 기준" + withReceipts);
  assert.deepEqual(whenFiled.map(item => item.id), ["dividend-record-hold-december"]);
  assert.ok(!links(whenFiled).some(url => url.includes("20260225800628")));
  const february = searchDisclosureLibrary("2026-02-25 기준" + subject);
  assert.ok(links(february).some(url => url.includes("20260225800628")));
  assert.ok(!links(february).some(url => url.includes("20260326803185")));
  const march = searchDisclosureLibrary("2026-03-26 기준" + subject);
  assert.ok(links(march).some(url => url.includes("20260326803185")));
});
