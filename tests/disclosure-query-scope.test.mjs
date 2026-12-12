import assert from 'node:assert/strict';
import test from 'node:test';
import {disclosureQueryScope, matchesDisclosureScope, rankTreasuryTotals} from '../scripts/merger-rag/disclosure-query-scope.mjs';
import {rankAnnualDividendEvidence} from '../scripts/merger-rag/dividend-retrieval.mjs';
import {kyongboReportingIssuer} from '../src/disclosure-query-base.mjs';

test('company aliases, report periods and exact receipts constrain candidate metadata independently', () => {
  const question = '종근당홀딩스와 KB Pharma 2026년 반기 자기주식수';
  const scope = disclosureQueryScope(question);
  assert.deepEqual(scope, {issuers:['종근당홀딩스','경보제약'], receipts:[], periodEnds:['2026-06-30']});
  assert.equal(matchesDisclosureScope({company:'경보제약',periodEnd:'2026-06-30'}, scope), true);
  assert.equal(matchesDisclosureScope({company:'경보제약',periodEnd:'2026-09-30'}, scope), false);
  assert.equal(matchesDisclosureScope({company:'종근당',periodEnd:'2026-06-30'}, scope), false);
  const pinned = disclosureQueryScope('185750 20261022000500 정정본');
  assert.equal(matchesDisclosureScope({company:'종근당',receipt:'20261022000303'}, pinned), false);
  assert.equal(matchesDisclosureScope({company:'종근당',receipt:'20261022000500'}, pinned), true);
});

test('different reporting periods are paired only with clearly adjacent issuers', () => {
  const question = '종근당홀딩스 2026년 3분기와 경보제약 2026년 반기 자기주식 수량';
  const scope = disclosureQueryScope(question);
  assert.deepEqual(scope.issuerPeriods, {'종근당홀딩스':'2026-09-30', '경보제약':'2026-06-30'});
  assert.equal(matchesDisclosureScope({company:'경보제약',periodEnd:'2026-09-30'}, scope), false);
  assert.equal(matchesDisclosureScope({company:'경보제약',periodEnd:'2026-06-30'}, scope), true);
  const ambiguous = disclosureQueryScope('종근당홀딩스와 경보제약의 2026년 3분기와 2026년 반기 자기주식 수량');
  assert.equal(ambiguous.issuerPeriods, undefined);
  assert.equal(matchesDisclosureScope({company:'경보제약',periodEnd:'2026-09-30'}, ambiguous), true);
});

test('official aliases and adjacent stock codes preserve each issuer’s separate reporting periods', () => {
  const scope = disclosureQueryScope('CKD Pharm(종목코드: 185750) 2025년 결산과 CKD Holdings[001630] 2024년 결산의 배당금');
  assert.deepEqual(scope.issuerDividendPeriods, {'종근당':['2025-12-31'], '종근당홀딩스':['2024-12-31']});
  assert.deepEqual(disclosureQueryScope('KYONGBO PHARMACEUTICAL CO., LTD 제39기와 CKD홀딩스 제71기 배당 비교').issuerDividendCycles,
    {'경보제약':['39'], '종근당홀딩스':['71']});
  assert.deepEqual(disclosureQueryScope('CKD–510, CKD Bio, 종근당바이오, 종근당산업의 보고서').issuers, []);
});

test('the year and month in a filed title constrain its period without replacing the lookup date', () => {
  const scope = disclosureQueryScope('2026-12-12 기준 종근당홀딩스 [정정]분기보고서(일반법인)(2023.09)의 XBRL 정정표');
  assert.deepEqual(scope.periodEnds, ['2023-09-30']);
  const comparison = disclosureQueryScope('종근당 반기보고서 (2026.06)과 종근당홀딩스 분기보고서 (2026.09) 비교');
  assert.deepEqual(comparison.issuerPeriods, {'종근당':'2026-06-30', '종근당홀딩스':'2026-09-30'});
  const impossible = disclosureQueryScope('종근당홀딩스 분기보고서 (2023.13) XBRL 정정표');
  assert.equal(impossible.invalidReportTitlePeriod, true);
  assert.equal(matchesDisclosureScope({company:'종근당홀딩스',periodEnd:'2023-09-30'}, impossible), false);
});

test('the named filing issuer can be the parent or the subsidiary even when both names appear', () => {
  assert.equal(kyongboReportingIssuer('CKD Holdings(001630)가 자회사 경보제약의 영업정지로 제출한 정정표'), 'hold');
  assert.equal(kyongboReportingIssuer('종근당홀딩스의 자회사 Kyongbo Pharm이 직접 제출한 영업정지 정정표'), 'kb');
  assert.equal(kyongboReportingIssuer('종근당홀딩스와 경보제약의 영업정지 공시를 각각 확인'), undefined);
  assert.equal(kyongboReportingIssuer('종근당홀딩스와 경보제약이 제출한 9월 30일 공시를 각각 확인'), undefined);
  assert.equal(kyongboReportingIssuer('경보제약 및 CKD Holdings(001630)가 공시한 9월 30일 정정 비교'), undefined);
  assert.equal(kyongboReportingIssuer('종근당홀딩스와 경보제약 중 경보제약이 직접 제출한 9월 30일 정정표'), 'kb');
});

test('a joint treasury total lookup promotes each issuer’s latest dated stock row without adding candidates', () => {
  const question = '2026년 반기 종근당과 종근당홀딩스의 자기주식 수량을 비교';
  const make = (company, receipt, publishedOn, text, kind) => ({company, receipt, publishedOn, text, locations:[{kind}]});
  const chunks = new Map([
    ['note',make('종근당홀딩스','20261012000414','2026-10-12','교환사채 주석', 'html')],
    ['initial',make('종근당홀딩스','20260814003989','2026-08-14','Ⅴ. 자기주식수 | 249,303','html-row')],
    ['ckd',make('종근당','20260814003547','2026-08-14','Ⅴ. 자기주식수 | 626,712','html-row')],
    ['corrected',make('종근당홀딩스','20261012000414','2026-10-12','Ⅴ. 자기주식수 | 249,303','html-row')],
  ]);
  const ranking = [...chunks.keys()].map(id => ({id}));
  const scope = disclosureQueryScope(question);
  const result = rankTreasuryTotals(ranking, question, scope, chunks);
  assert.deepEqual(result.ranking.map(row => row.id), ['ckd','corrected','note','initial']);
  assert.deepEqual(rankTreasuryTotals(ranking, question + ' 최초·정정 이력', scope, chunks).ranking, ranking);
  const incomplete = ranking.filter(row => row.id !== 'ckd');
  assert.deepEqual(rankTreasuryTotals(incomplete, question, scope, chunks).ranking, incomplete);
});

test('annual dividend scope uses the year of accounts instead of the receipt or lookup year', () => {
  const scope = disclosureQueryScope('2026-03-26 기준 경보제약 2024년 결산 배당 승인');
  assert.deepEqual(scope.periodEnds, ['2024-12-31']);
  assert.equal(matchesDisclosureScope({company:'경보제약',periodEnd:'2025-12-31'}, scope), false);
});

test('annual dividend scope can pair two closing years to one issuer and one to another', () => {
  const paired = disclosureQueryScope('종근당 2025·2026년 결산과 종근당홀딩스 2025년 결산 배당기준일');
  assert.deepEqual(paired.issuerDividendPeriods, {'종근당':['2025-12-31', '2026-12-31'], '종근당홀딩스':['2025-12-31']});
  assert.equal(matchesDisclosureScope({company:'종근당홀딩스',periodEnd:'2026-12-31'}, paired), false);
  const shared = disclosureQueryScope('종근당과 종근당홀딩스 2025·2026년 결산 배당기준일');
  assert.equal(shared.issuerDividendPeriods, undefined);
  assert.equal(matchesDisclosureScope({company:'종근당홀딩스',periodEnd:'2026-12-31'}, shared), true);
});

test('annual dividend scope preserves fiscal year, cycle and receipt as separate inputs', () => {
  const scope = disclosureQueryScope('경보제약 제38기 2024년 사업연도의 결산 배당 승인 2026년 4월 1일 기준');
  assert.deepEqual(scope.periodEnds, ['2024-12-31']);
  assert.deepEqual(scope.fiscalCycles, ['38']);
  assert.equal(matchesDisclosureScope({company:'경보제약',periodEnd:'2024-12-31',fiscalCycle:'39'}, scope), false);
  assert.equal(matchesDisclosureScope({company:'경보제약',periodEnd:'2024-12-31',fiscalCycle:'38'}, scope), true);
  const pinned = disclosureQueryScope('경보제약 제38기 배당 승인 20250326800400');
  assert.deepEqual(pinned.receipts, ['20250326800400']);
  assert.equal(matchesDisclosureScope({company:'경보제약',receipt:'20260326800400',fiscalCycle:'38'}, pinned), false);
});

test('an exact dividend receipt cannot override a different closing period', () => {
  const scope = disclosureQueryScope('종근당 2026년 결산배당 기준일, 접수 20251211800218');
  const filing = {company:'종근당', periodEnd:'2025-12-31', receipt:'20251211800218'};
  assert.equal(matchesDisclosureScope(filing, scope, {strictPeriod:true}), false);
});

test('joint dividend ranking expands only for an additional distinct verified row', () => {
  const question = '종근당과 경보제약 2024년 결산배당 기준일, 의결권을 행사할 주주의 기준일과 주당 최종액 비교';
  const scope = disclosureQueryScope(question);
  const roleByField = {recordDate:'decision', voteDate:'result', perShare:'result'};
  const make = (company, field) => ({id:`${company}:${field}`, company, periodEnd:'2024-12-31',
    receipt:`${company}:${roleByField[field]}`, filingRole:roleByField[field], annualValues:{[field]: 'value'}});
  const chunks = scope.issuers.flatMap(company => Object.keys(roleByField).map(field => make(company, field)));
  const makeRanking = items => items.map(({id}) => ({id, score:1}));
  const full = rankAnnualDividendEvidence(makeRanking(chunks), question, scope, chunks);
  assert.equal(full.contextLimit, 6);
  assert.equal(full.ranking.length, 6);
  const combined = chunks.map(chunk => ({...chunk, annualValues:{...chunk.annualValues}}));
  combined[1].annualValues.perShare = 'value';
  combined.splice(2, 1);
  const packed = rankAnnualDividendEvidence(makeRanking(combined), question, scope, combined);
  assert.equal(packed.contextLimit ?? 5, 5);
  assert.equal(packed.ranking.length, 5);
});

test('a finalized dividend amount includes the approval even when the question also asks about payment', () => {
  const question = '종근당 2025년 결산 배당금이 주총에서 확정됐는지, 실제 지급됐는지 알려줘.';
  const scope = disclosureQueryScope(question);
  const chunk = (field, filingRole, receipt) => ({id:field, company:'종근당', periodEnd:'2025-12-31',
    receipt, filingRole, annualValues:{[field]: 'value'}});
  const chunks = [chunk('perShare','result','20260326000001'),chunk('decisionDate','decision','20260311000001'),
    chunk('recordDate','record','20251211000001'),chunk('priorNotice','notice','20251210000001'),
    chunk('voteDate','vote','20251211000002'),chunk('approval','result','20260326000001')];
  const plan = rankAnnualDividendEvidence(chunks.map(({id}) => ({id,score:1})), question, scope, chunks);
  assert.ok(plan.ranking.slice(0,5).some(({id}) => id === 'approval'));
  assert.ok(plan.unavailable.some(({field,status}) => field === 'payment' && status === 'no_published_row'));
});
