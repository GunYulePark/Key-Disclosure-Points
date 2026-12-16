import assert from 'node:assert/strict';
import test from 'node:test';
import {build} from 'esbuild';

const {outputFiles: [module]} = await build({entryPoints:['src/ownership-plan.ts'], bundle:true, platform:'node', format:'esm', write:false});
const {assessPlanSize} = await import('data:text/javascript;base64,' + Buffer.from(module.contents).toString('base64'));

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
