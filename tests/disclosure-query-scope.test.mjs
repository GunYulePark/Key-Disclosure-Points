import assert from 'node:assert/strict';
import test from 'node:test';
import {disclosureQueryScope, matchesDisclosureScope, rankTreasuryTotals} from '../scripts/merger-rag/disclosure-query-scope.mjs';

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
