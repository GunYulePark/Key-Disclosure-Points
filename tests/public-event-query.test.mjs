import assert from 'node:assert/strict';
import test from 'node:test';
import {asksForFundDifference, debtFundDifference, eventFilingScope, individualDirectorSelection, publicEventLookup, subsidiaryInvestmentText} from '../src/public-event-query.mjs';

const filing = {rows:[
  {key:'useOcio',value:'250 · 180'},
  {key:'useKodex',value:'300 · 301'},
  {key:'useBalance',value:'700 · 800'},
]};

test('separates the two evaluations from the sum of changes since acquisition', () => {
  assert.equal(debtFundDifference(filing,'OCIO와 KODEX 두 상품의 평가금액 간 차이').total,121n);
  assert.equal(debtFundDifference(filing,'OCIO와 KODEX 두 상품의 평가차액 합계').total,-69n);
  assert.equal(debtFundDifference(filing,'미사용자금 전체 평가차액').total,100n);
  assert.equal(asksForFundDifference('OCIO와 KODEX의 실제 현금화는?'),false);
});

test('requires every requested value from the selected filing', () => {
  assert.equal(debtFundDifference(filing,'OCIO와 국내리츠 두 상품의 평가차액 합계'),undefined);
  assert.equal(debtFundDifference({rows:[{key:'useOcio',value:'250 · -'}]},'OCIO 평가차액'),undefined);
  assert.equal(debtFundDifference({rows:[{key:'useOcio',value:'2,50 · 180'}]},'OCIO 평가차액'),undefined);
});

test('director questions keep the latest eligible receipt for each requested company', () => {
  const lookup = publicEventLookup('세 회사 독립이사 선임 신고의 최근 임기를 각각 알려줘.',[]);
  const {filings} = eventFilingScope(lookup,['ckd','hold','kb'],[],'2026-03-26');
  assert.deepEqual(filings.map(filing => filing.issuer).sort(),['ckd','hold','kb']);
  const hold = filings.find(filing => filing.issuer === 'hold');
  const result = individualDirectorSelection(hold,'나승용 이사의 임기와 실제 임기 종료일은?');
  assert.ok(result.rows.every(row => row.director.name === '나승용'));
  assert.equal(result.missing[0].field,'director_term_end');
});

test('a subsidiary note uses the requested calendar column and withholds an absent column', () => {
  const receipt = '20261116002243';
  const lookup = publicEventLookup('종근당 별도 주석 11의 아첼라 장부금액',[receipt]);
  const {filings:[amended]} = eventFilingScope(lookup,['ckd'],[receipt],'2026-11-16');
  const {investment} = amended.rows.find(row => row.investment?.name === '아첼라');
  const answer = text => subsidiaryInvestmentText(investment,text,amended.periodEnd);
  assert.equal(answer('2025년 말 장부금액'),'전기말 · 장부금액 2,891,353천원');
  assert.equal(answer('2025년 12월 31일과 2026년 9월 말 장부금액'),
    '당분기말 · 장부금액 5,242,394천원 / 전기말 · 장부금액 2,891,353천원');
  assert.equal(answer('2025년 9월 말 장부금액'),'2025-09-30 · 이 주석의 해당 날짜 열은 미확인입니다.');
});
