import assert from 'node:assert/strict';
import test from 'node:test';
import {asksForFundDifference, debtFundDifference} from '../src/public-event-query.mjs';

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
