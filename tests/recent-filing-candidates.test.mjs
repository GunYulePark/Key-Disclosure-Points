import assert from "node:assert/strict";
import {createRequire} from "node:module";
import test from "node:test";
import {build} from "esbuild";
import {eventFilingScope, publicEventLookup, resolvePublicEventReceipts} from "../src/public-event-query.mjs";

const {outputFiles} = await build({
  stdin: {contents: `
    import {createElement} from 'react';
    import {renderToStaticMarkup} from 'react-dom/server';
    import {FilingCandidateList, parseFilingCandidates} from './src/RecentFilingCandidates';
    import {EvidencePreviewScope} from './src/EvidencePreview';
    export {parseFilingCandidates};
    export const render = (list, location, revisions) => renderToStaticMarkup(createElement(EvidencePreviewScope, null,
      createElement(FilingCandidateList, {list, location, revisions})));
  `, resolveDir: process.cwd()},
  bundle: true, write: false, platform: "node", format: "cjs", packages: "external", loader:{".css":"empty"},
});
const compiled = {exports: {}};
new Function("module", "exports", "require", outputFiles[0].text)(compiled, compiled.exports, createRequire(import.meta.url));
const {parseFilingCandidates, render} = compiled.exports;
const parseKindCandidates = value => parseFilingCandidates(value, "KIND");

const successful = {
  schemaVersion: 1, kind: "kind-review-candidates", start: "2026-12-11", through: "2026-12-12",
  checkedAt: "2026-12-12T06:41:06+09:00", stats: [{company: "ckd"}, {company: "hold"}, {company: "kb"}], failures: [],
  candidates: [{company: "ckd", kindReceipt: "20261211000885", publishedOn: "2026-12-11", publishedAt: "16:25", title: "주주명부폐쇄기간 또는 기준일 설정"}],
};
const refreshFailure = {start: "2026-12-06", through: "2026-12-12", checkedAt: "2026-12-12T09:23:50+09:00", companies: ["ckd"]};

test("a scoped KIND outage retains the audited rows and marks their separate refresh attempt", () => {
  const list = parseKindCandidates({...successful, refreshFailure:{...refreshFailure, serviceNoticeCompanies:["ckd"]}});
  const ckd = render(list, {company: "ckd"});
  assert.match(ckd, /공시 후보 \(1\) · 조회 실패/);
  assert.match(ckd, /20261211000885/);
  assert.match(ckd, /2026-12-12T06:41:06\+09:00/);
  assert.match(ckd, /2026-12-12T09:23:50\+09:00/);
  assert.match(ckd, /마지막으로 확인한 목록을 표시합니다/);
  assert.match(ckd, /종근당의 조회가 거래소 서비스 안내 주소로 연결됐습니다/);
  const holdings = render(list, {company: "hold"});
  assert.match(holdings, /확인한 범위에서 찾은 검토 후보가 없습니다/);
  assert.doesNotMatch(holdings, /조회 실패|20261211000885|서비스 안내/);
  assert.doesNotMatch(render(list, {company: "ckd", asOf: "2026-12-11"}), /조회 실패|09:23:50/);
  assert.doesNotMatch(render(parseKindCandidates(successful), {company: "ckd"}), /조회 실패/);
  assert.throws(() => parseKindCandidates({...successful, refreshFailure: {...refreshFailure, through: "2026-12-10"}}),
    /invalid_filing_refresh_failure_scope/);
});

test("a successful company can show a new filing while another company's view keeps its previous coverage", () => {
  const notice = {company:"ckd",kindReceipt:"20261211001260",publishedOn:"2026-12-11",publishedAt:"17:24",title:"기타 경영사항(자율공시)"};
  const baseline = {...successful,start:"2026-12-04",through:"2026-12-10",checkedAt:"2026-12-10T19:00:00+09:00",candidates:[]};
  const range = {start:"2026-12-05",through:"2026-12-11",checkedAt:"2026-12-11T18:15:00+09:00"};
  const companySnapshots = {ckd:{...range,stats:{company:"ckd"},candidates:[notice]}};
  const attempt = {...range,companies:["hold"]};
  const list = parseKindCandidates({...baseline,refreshFailure:attempt,companySnapshots});
  const joined = render(list,{});
  assert.match(joined,/회사별 공시 목록 확인 범위/);
  assert.match(joined,/20261211001260/);
  assert.match(joined,/종근당홀딩스의 KIND 목록을 확인하지 못했습니다/);
  const ckd = render(list,{company:"ckd",asOf:"2026-12-11"});
  assert.match(ckd,/20261211001260/);
  assert.doesNotMatch(ckd,/조회 실패/);
  const historical = render(list,{company:"ckd",asOf:"2026-12-04"});
  assert.match(historical,/찾은 검토 후보가 없습니다/);
  assert.doesNotMatch(historical,/20261211001260|조회 실패/);
  const later = parseKindCandidates({...baseline,companySnapshots,refreshFailure:{...attempt,through:"2026-12-12",
    checkedAt:"2026-12-12T10:00:00+09:00",companies:["ckd"]}});
  const retained = render(later,{company:"ckd"});
  assert.match(retained,/20261211001260/);
  assert.match(retained,/종근당의 KIND 목록을 확인하지 못했습니다/);
  assert.throws(() => parseKindCandidates({...baseline,refreshFailure:attempt,companySnapshots:{hold:{...companySnapshots.ckd,
    stats:{company:"hold"}}}}),/invalid_filing_candidate_scope/);
});

test("DART candidates keep registered dividend and voting evidence scoped to the exact receipt and posting day", () => {
  const notice = {company:"ckd",dartReceipt:"20261211801260",publishedOn:"2026-12-11",title:"기타경영사항(자율공시)",category:"notice"};
  const vote = {...notice,dartReceipt:"20261211800885",title:"주주명부폐쇄기간또는기준일설정",category:"shareholders"};
  const dart = {...successful,kind:"dart-review-candidates",candidates:[notice,vote]};
  const html = render(parseFilingCandidates(dart,"DART"), {company:"ckd"});
  assert.match(html,/DART에서 찾은 공시 후보 \(2\)/);
  assert.match(html,/배당기준일 사전 안내 원문/);
  assert.match(html,/주총 의결권 기준일 설정 원문/);
  assert.match(html,/href="#changes-ckd-dividend\?asOf=2026-12-12&amp;receipt=20261211801260"/);
  assert.match(html,/href="#changes-ckd-dividend\?asOf=2026-12-12&amp;receipt=20261211800885"/);
  assert.doesNotMatch(html,/2026-12-11T|원문 행 대조 대기/);
  assert.doesNotMatch(render(parseFilingCandidates(dart,"DART"),{asOf:"2026-12-10"}),/DART에서 찾은 공시 후보|20261211801260/);
  const wrong = render(parseFilingCandidates({...dart,candidates:[{...notice,company:"hold"}]},"DART"),{company:"hold"});
  assert.match(wrong,/원문 행 대조 대기/);
  assert.doesNotMatch(wrong,/배당기준일 사전 안내 원문|changes-ckd-dividend/);
  assert.throws(() => parseFilingCandidates({...dart,candidates:[{...notice,publishedAt:"16:25"}]},"DART"),/invalid_filing_candidate_scope/);
  assert.throws(() => parseFilingCandidates(dart,"KIND"),/invalid_filing_candidates/);
});

test("the verified KIND vote candidate links to its own review only at the matched publication time", () => {
  const list = parseKindCandidates(successful);
  assert.match(render(list,{company:"ckd",asOf:"2026-12-11"}),
    /href="#changes-ckd-dividend\?asOf=2026-12-11&amp;receipt=20261211000885"/);
  const wrongTime = { ...successful,candidates:[{...successful.candidates[0],publishedAt:"16:24"}] };
  assert.doesNotMatch(render(parseKindCandidates(wrongTime),{company:"ckd"}),/changes-ckd-dividend/);
});

test("a failed first scan and an unchecked company cannot be displayed as zero confirmed rows", () => {
  const empty = render(parseKindCandidates({...successful, stats: [], candidates: [], failures: [{company: "ckd"}]}), {company: "ckd"});
  assert.match(empty, /조회 실패/);
  assert.match(empty, /후보 건수는 미확인/);
  assert.doesNotMatch(empty, /공시 후보 \(0\)|확인한 목록|검토 후보가 없습니다/);
  const scoped = render(parseKindCandidates({...successful, stats: [{company: "ckd"}]}), {company: "kb"});
  assert.match(scoped, /조회 범위 확인/);
  assert.match(scoped, /후보 건수는 미확인/);
  assert.doesNotMatch(scoped, /공시 후보 \(0\)|조회 실패/);
});

test("DART candidates pin the verified Kyongbo reporting period in the funding case", () => {
  const row = {company:"kb",dartReceipt:"20261116001891",publishedOn:"2026-11-16",title:"분기보고서 (2026.09)",category:"periodic"};
  const snapshot = {...successful,kind:"dart-review-candidates",start:"2026-11-15",through:"2026-11-16",candidates:[row]};
  const list = parseFilingCandidates(snapshot,"DART");
  const html = render(list,{company:"kb",asOf:"2026-11-16"});
  assert.match(html,/공장 투자계획/);
  assert.match(html,/href="#changes-kb-facility-funding\?asOf=2026-11-16&amp;receipt=20261116001891"/);
  assert.doesNotMatch(render(list,{company:"kb",asOf:"2026-11-15"}),/20261116001891|시설투자와 정책자금 비교/);
  assert.doesNotMatch(render(parseFilingCandidates({...snapshot,candidates:[{...row,company:"hold"}]},"DART"),{company:"hold"}),
    /공장 투자계획|시설투자와 정책자금 비교/);
});

test("a KIND funding candidate uses the matched receipt and verified publication time", () => {
  const row = {company:"kb",kindReceipt:"20261116002174",publishedOn:"2026-11-16",publishedAt:"16:58",title:"분기보고서(일반법인)(2026.09)"};
  const snapshot = {...successful,start:"2026-11-16",through:"2026-11-16",candidates:[row]};
  const html = render(parseKindCandidates(snapshot),{company:"kb",asOf:"2026-11-16"});
  assert.match(html,/\/002174\/20261116005204\/11013\.htm#:~:text=/);
  assert.match(html,/href="#changes-kb-facility-funding\?asOf=2026-11-16&amp;receipt=20261116002174"/);
  const wrongTime = render(parseKindCandidates({...snapshot,candidates:[{...row,publishedAt:"16:57"}]}),{company:"kb"});
  assert.doesNotMatch(wrongTime,/20261116005204|changes-kb-facility-funding/);
});

test("historical land acquisition candidates attach evidence only to the verified issuer and posting", () => {
  const kind = {...successful,start:"2025-06-12",through:"2025-06-12",candidates:[{
    company:"ckd",kindReceipt:"20250612000223",publishedOn:"2025-06-12",publishedAt:"14:54",title:"유형자산취득결정",
  },{
    company:"hold",kindReceipt:"20250612000224",publishedOn:"2025-06-12",publishedAt:"15:01",title:"유형자산취득결정(자회사의 주요경영사항)",
  }]};
  const ckd = render(parseKindCandidates(kind),{company:"ckd",asOf:"2025-06-12"});
  assert.match(ckd,/000223\/20250416000085\/91379\.htm.*94%2C884%2C666%2C000/);
  assert.match(ckd,/유형자산 취득가액\(원\)/);
  assert.doesNotMatch(ckd,/20250612000224|원문 행 대조 대기/);
  assert.match(ckd,/href="#changes-ckd-bay-investment\?asOf=2025-06-12&amp;receipt=20250612000223"/);
  const hold = render(parseKindCandidates(kind),{company:"hold",asOf:"2025-06-12"});
  assert.match(hold,/000224\/20250612000723\/91379\.htm.*94%2C884%2C666%2C000/);
  assert.doesNotMatch(hold,/20250612000223|원문 행 대조 대기/);
  const wrongTime = render(parseKindCandidates({...kind,candidates:[{...kind.candidates[0],publishedAt:"14:55"}]}),{company:"ckd"});
  assert.match(wrongTime,/원문 행 대조 대기/);
  assert.doesNotMatch(wrongTime,/20250416000085|94%2C884%2C666%2C000/);
});

test("a KIND trust-result candidate opens its own original and pins that KIND receipt in the case", () => {
  const result = {company:"ckd",kindReceipt:"20250124000306",publishedOn:"2025-01-24",publishedAt:"13:29",title:"신탁계약해지결과보고서"};
  const snapshot = {...successful,start:"2025-01-22",through:"2025-01-24",candidates:[result]};
  const html = render(parseKindCandidates(snapshot),{company:"ckd"});
  assert.match(html,/kind\.krx\.co\.kr\/external\/2025\/01\/24\/000306\/20250124000975\/00693\.htm.*14%2C999%2C884%2C200/);
  assert.match(html,/href="#changes-ckd-treasury-trust\?asOf=2025-01-24&amp;receipt=20250124000306"/);
  assert.doesNotMatch(html,/원문 행 대조 대기/);
  assert.doesNotMatch(render(parseKindCandidates(snapshot),{company:"ckd",asOf:"2025-01-23"}),/20250124000306|20250124000375/);
  const wrongTime = render(parseKindCandidates({...snapshot,candidates:[{...result,publishedAt:"13:28"}]}),{company:"ckd"});
  assert.match(wrongTime,/원문 행 대조 대기/);
  assert.doesNotMatch(wrongTime,/20250124000975|changes-ckd-treasury-trust/);
});

test("the publication cutoff keeps the marketing approval correction out of the original candidate view", () => {
  const kind = parseKindCandidates({...successful,start:"2025-04-08",through:"2025-04-09",candidates:[{
    company:"ckd",kindReceipt:"20250408000987",publishedOn:"2025-04-08",publishedAt:"17:53",title:"투자판단 관련 주요경영사항",
  },{
    company:"ckd",kindReceipt:"20250409000753",publishedOn:"2025-04-09",publishedAt:"19:46",title:"[정정]투자판단 관련 주요경영사항",
  }]});
  const original = render(kind,{company:"ckd",asOf:"2025-04-08"});
  assert.match(original,/20250408000494\/92008\.htm/);
  assert.doesNotMatch(original,/20250409000753|품목허가 최초·정정 비교|공시 정정 사유/);
  const corrected = render(kind,{company:"ckd",asOf:"2025-04-09"});
  assert.match(corrected,/20250409001902\/92008\.htm/);
  assert.match(corrected,/공시 정정 사유/);
  assert.match(corrected,/품목허가 최초·정정 비교/);
});

test("a verified KIND receipt and its DART receipt select a single dated filing", () => {
  const receipts = ["20251211000186","20251211800186"];
  const topic = publicEventLookup("종근당 배곧 풍문 해명",receipts);
  assert.deepEqual(resolvePublicEventReceipts(receipts),["20251211800186"]);
  assert.deepEqual(eventFilingScope(topic,["ckd"],receipts,"2025-12-11").filings.map(row => row.receipt),["20251211800186"]);
  assert.equal(eventFilingScope(topic,["hold"],receipts,"2025-12-11").state,"no_evidence");
  assert.equal(eventFilingScope(topic,["ckd"],receipts,"2025-12-10").state,"no_evidence");
});
