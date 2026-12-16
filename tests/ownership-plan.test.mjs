import assert from 'node:assert/strict';
import test from 'node:test';
import {build} from 'esbuild';

const {outputFiles: [module]} = await build({
  stdin:{contents:"export * from './src/ownership-plan'; export * from './src/ownership-scenario';",resolveDir:process.cwd()},
  bundle:true, platform:'node', format:'esm', write:false,
});
const {assessPlanSize, ownershipScenario, ownershipScenarioExample} = await import('data:text/javascript;base64,' + Buffer.from(module.contents).toString('base64'));

const plan = {start:'2027-01-15',shares:'100,000',unitWon:'49,999',totalSecurities:'10,000,001'};
const noPreviousTrades = {shares:'0',won:'0'};

test('uses the exact thresholds without rounding and keeps the two parties separate',()=>{
  const result = assessPlanSize(plan,{seller:{shares:'1',won:'0'},buyer:{shares:'0',won:'100,000'}});
  assert.equal(result.minimumShares,100001n);
  assert.equal(result.amount,4999900000n);
  assert.equal(result.seller.quantityReached,true);
  assert.equal(result.seller.moneyReached,false);
  assert.equal(result.buyer.quantityReached,false);
  assert.equal(result.buyer.moneyReached,true);
  assert.equal(result.buyer.aggregateWon,5000000000n);
  assert.equal(result.referenceDate,'2026-12-16');
});

test('distinguishes confirmed zero from missing or invalid inputs',()=>{
  const result = assessPlanSize(plan,{seller:noPreviousTrades,buyer:{shares:'',won:'1,2'}});
  assert.equal(result.seller.size,'below');
  assert.equal(result.buyer.size,'unknown');
  assert.equal(result.buyer.aggregateWon,undefined);
  assert.equal(assessPlanSize({...plan,totalSecurities:'0'},{seller:noPreviousTrades,buyer:noPreviousTrades}).seller.size,'unknown');
  const partial = assessPlanSize({...plan,totalSecurities:'',unitWon:'50,000'}, {seller:noPreviousTrades,buyer:{shares:'',won:''}});
  assert.equal(partial.seller.size,'reached');
  assert.equal(partial.buyer.size,'unknown');
});

test('does not invent dates for a month or invalid calendars and handles leap years',()=>{
  const parties = {seller:noPreviousTrades,buyer:noPreviousTrades};
  assert.equal(assessPlanSize({...plan,start:'2027-01'},parties).referenceDate,undefined);
  assert.equal(assessPlanSize({...plan,start:'2027-02-30'},parties).referenceDate,undefined);
  assert.equal(assessPlanSize({...plan,start:'2028-03-01'},parties).referenceDate,'2028-01-31');
});

test('a 50억원 case reaches both advance thresholds and keeps contract and settlement clocks distinct',()=>{
  const scenario = ownershipScenario(`양수도 공시를 알려줘.\n${ownershipScenarioExample}`);
  assert.deepEqual(scenario.issues,[]);
  assert.equal(scenario.plan.amount,5_000_000_000n);
  assert.equal(scenario.plan.seller.aggregateWon,undefined);
  assert.equal(scenario.plan.buyer.aggregateWon,undefined);
  assert.deepEqual(scenario.advance,{seller:'reached',buyer:'reached'});
  assert.equal(scenario.plan.referenceDate,'2026-12-23');
  assert.deepEqual(scenario.disposition, {ownershipNeeded:true, ownershipDate:'2027-01-29',
    largeHolding:{seller:'2027-01-29',buyer:'2027-01-19'}});
});

test('low current amount stays unknown without history and may produce different advance reports for the two parties',()=>{
  const scenario = '가정: 수량 4만주, 단가 5만원, 계약일 2027년 1월 12일, 결제일 2027-01-22';
  assert.deepEqual(ownershipScenario(scenario).advance,{seller:'unknown',buyer:'unknown'});
  const before = ownershipScenario(scenario + ', 특정증권등 총수량 1000만주');
  assert.deepEqual(before.advance,{seller:'unknown',buyer:'unknown'});
  const after = ownershipScenario(scenario + ', 특정증권등 총수량 1000만주, 매도인 6개월 수량 6만주, 매도인 6개월 금액 28억원, 매수인 6개월 수량 0주, 매수인 6개월 금액 0원');
  assert.deepEqual(after.issues,[]);
  assert.equal(after.plan.amount,2_000_000_000n);
  assert.equal(after.plan.seller.aggregateShares,100000n);
  assert.equal(after.plan.seller.moneyReached,false);
  assert.deepEqual(after.advance,{seller:'reached',buyer:'below'});
});

test('checks actual-time exclusions and rejects conflicting or reversed hypothetical fields',()=>{
  const holiday = ownershipScenario('가정: 수량 999주, 단가 9,999원, 계약일 2027-02-04, 결제일 2027-02-04');
  assert.equal(holiday.disposition.ownershipNeeded,false);
  assert.equal(holiday.disposition.ownershipDate,'2027-02-15');
  assert.equal(ownershipScenario('가정: 결제일 2027-01-31').advanceExcluded,true);
  const reversed = ownershipScenario('가정: 수량 1000주, 단가 10,000원, 계약일 2027-01-23, 결제일 2027-01-22');
  assert.equal(reversed.disposition.ownershipNeeded,true);
  assert.equal(reversed.plan.referenceDate,undefined);
  assert.deepEqual(reversed.disposition.largeHolding,{seller:undefined,buyer:undefined});
  const conflicting = ownershipScenario('가정: 수량 1000주, 수량 2000주, 결제일 2027-02-30, 단가 10,000원');
  assert.equal(conflicting.issues.length,2);
  assert.equal(conflicting.plan.amount,undefined);
  assert.equal(conflicting.disposition.ownershipDate,undefined);
  assert.equal(ownershipScenario('가정: 결제일 2028-01-15').disposition.ownershipDate,undefined);
  assert.equal(ownershipScenario('수량 10만주, 단가 5만원, 계약일 2027-01-12, 결제일 2027-01-22로 가정하면?').plan.amount,5_000_000_000n);
  assert.equal(ownershipScenario('가정값:\n100,000주\n주당 50,000원\n계약일 2027-01-12\n결제일 2027-01-22로 두고 검증해줘.').plan.start,'2027-01-22');
  assert.equal(ownershipScenario('수량 10만주, 단가 5만원, 계약일 2027-01-12, 결제일 2027-01-22'),undefined);
});

test('uses the earlier completed leg for five-day filings and holds the start of a split transaction',()=>{
  const base = '가정: 수량 10만주, 단가 5만원, 계약일 2027-01-18';
  const paymentFirst = ownershipScenario(base + ', 지급일 2027-01-20, 인도일 2027-01-29');
  const deliveryFirst = ownershipScenario(base + ', 지급일 2027-01-29, 인도일 2027-01-20');
  for (const scenario of [paymentFirst, deliveryFirst]) {
    assert.equal(scenario.variationDay,'2027-01-20');
    assert.equal(scenario.simultaneousDay,undefined);
    assert.equal(scenario.plan.referenceDate,undefined);
    assert.equal(scenario.disposition.ownershipDate,'2027-01-27');
    assert.deepEqual(scenario.disposition.largeHolding,{buyer:'2027-01-25',seller:'2027-01-27'});
  }
  const supplied = ownershipScenario(base + ', 지급일 2027-01-20, 인도일 2027-01-29, 거래개시일 2027-01-20');
  assert.equal(supplied.plan.referenceDate,'2026-12-21');
  assert.equal(supplied.disposition.ownershipDate,'2027-01-27');
  const openingConflict = ownershipScenario(base + ', 결제일 2027-01-29, 거래개시일 2027-01-20');
  assert.match(openingConflict.issues[0],/거래개시일/u);
  assert.equal(openingConflict.plan.referenceDate,undefined);
  assert.equal(openingConflict.disposition.ownershipDate,'2027-02-05');
  const partial = ownershipScenario(base + ', 지급일 2027-01-20');
  assert.equal(partial.disposition.ownershipDate,undefined);
  assert.equal(partial.disposition.largeHolding.buyer,'2027-01-25');
  const conflict = ownershipScenario(base + ', 결제일 2027-01-29, 지급일 2027-01-20, 인도일 2027-01-29');
  assert.equal(conflict.issues.length,1);
  assert.equal(conflict.variationDay,undefined);
  assert.equal(conflict.plan.referenceDate,undefined);
  assert.equal(conflict.disposition.largeHolding.buyer,undefined);
});
