import assert from 'node:assert/strict';
import test from 'node:test';
import {kyongboFundingScope} from '../src/kyongbo-facility-query.mjs';

const half = '20260814003323';
const quarter = '20261116001891';

test('a notice uses the publication date independently of the report period', () => {
  const question = '경보제약 반기보고서의 공장 투자계획과 국민성장펀드의 406억원 포함 범위';
  const earlier = kyongboFundingScope(question,['kb'],[],'2026-08-27');
  const published = kyongboFundingScope(question,['kb'],[],'2026-08-28');
  assert.deepEqual(earlier.plans.map(plan => plan.receipt),[half]);
  assert.deepEqual(earlier.agencyFields,[]);
  assert.deepEqual(earlier.industryFields,['scope']);
  assert.deepEqual(earlier.unavailable,['agency_notice','funding_scope']);
  assert.deepEqual(published.plans.map(plan => plan.periodEnd),['2026-06-30']);
  assert.deepEqual(published.agencyFields,['scope']);
  assert.deepEqual(published.unavailable,['funding_scope']);
});

test('the two official publications use their respective public posting dates', () => {
  const question = '경보제약 국민성장펀드의 산업통상부 참고자료와 금융위 홈페이지 게시일';
  const before = kyongboFundingScope(question,['kb'],[],'2026-08-26');
  const industry = kyongboFundingScope(question,['kb'],[],'2026-08-27');
  const both = kyongboFundingScope(question,['kb'],[],'2026-08-28');
  assert.deepEqual(before.agencyFields,[]);
  assert.deepEqual(before.industryFields,[]);
  assert.deepEqual(before.unavailable,['agency_notice','industry_notice']);
  const industryOnly = kyongboFundingScope('경보제약 국민성장펀드 산업통상부 참고자료의 공장 투자금액 406억원과 대출 신청액',
    ['kb'],[],'2026-08-26');
  assert.deepEqual(industryOnly.plans,[]);
  assert.deepEqual(industryOnly.unavailable,['industry_notice']);
  assert.deepEqual(industry.agencyFields,[]);
  assert.deepEqual(industry.industryFields,['meeting']);
  assert.deepEqual(industry.unavailable,['agency_notice']);
  assert.deepEqual(both.agencyFields,['meeting']);
  assert.deepEqual(both.industryFields,['meeting']);
  const selected = kyongboFundingScope(question,['kb'],[half],'2026-08-28');
  assert.deepEqual(selected.agencyFields,[]);
  assert.deepEqual(selected.industryFields,[]);
});

test('an exact periodic receipt excludes announcement claims and later reports', () => {
  const question = '경보제약 국민성장펀드 관련 실제 공장 투자 집행액과 준공';
  const selected = kyongboFundingScope(question,['kb'],[half],'2026-11-16');
  const future = kyongboFundingScope(question,['kb'],[quarter],'2026-11-15');
  assert.deepEqual(selected.plans.map(plan => [plan.receipt,plan.amount]),[[half,'960억원']]);
  assert.deepEqual(selected.agencyFields,[]);
  assert.deepEqual(selected.unavailable,['facility_execution']);
  assert.deepEqual(future.plans,[]);
  assert.deepEqual(future.missingReceipts,[quarter]);
  assert.deepEqual(future.unavailable,['company_plan','requested_original_missing','facility_execution']);
  const kind = '20261116002174';
  const both = kyongboFundingScope(question,['kb'],[quarter,kind],'2026-11-16');
  assert.deepEqual(both.plans.map(plan => [plan.receipt,plan.authority]),[[quarter,'DART'],[kind,'KIND']]);
  assert.deepEqual(both.agencyFields,[]);
});

test('requesting a holding company filing blocks subsidiary policy and DART evidence', () => {
  const question = '종근당홀딩스가 제출한 자회사 경보제약의 국민성장펀드 공장 투자와 대출 실행';
  const scope = kyongboFundingScope(question,['hold','kb'],[half],'2026-11-16');
  assert.equal(scope.companyMatches,false);
  assert.deepEqual(scope.plans,[]);
  assert.deepEqual(scope.agencyFields,[]);
  assert.deepEqual(scope.unavailable,['company_scope']);
  const parentReport = kyongboFundingScope('종근당홀딩스 2026년 반기보고서의 자회사 경보제약 공장 투자계획과 국민성장펀드',
    ['hold','kb'],[],'2026-11-16');
  assert.deepEqual(parentReport.unavailable,['company_scope']);
  const namedSubsidiary = kyongboFundingScope('종근당홀딩스의 자회사 경보제약은 국민성장펀드 대출을 신청했나요?',
    ['hold','kb'],[],'2026-08-28');
  assert.deepEqual(namedSubsidiary.agencyFields,['approval','request']);
});

test('construction balance comparisons preserve both title periods and report a period before release', () => {
  const question = '경보제약 2026년 반기보고서와 2026년 3분기보고서의 ADC 건설중인자산 장부금액';
  const complete = kyongboFundingScope(question,['kb'],[],'2026-11-16');
  assert.deepEqual(complete.constructionRows.map(row => row.plan.receipt),[half,quarter]);
  assert.deepEqual(complete.planRows,[]);
  assert.deepEqual(complete.missingPeriods,[]);
  const earlier = kyongboFundingScope(question,['kb'],[],'2026-11-15');
  assert.deepEqual(earlier.constructionRows.map(row => row.plan.receipt),[half]);
  assert.deepEqual(earlier.missingPeriods,['2026-09-30']);
  assert.ok(earlier.unavailable.includes('company_plan'));
});
