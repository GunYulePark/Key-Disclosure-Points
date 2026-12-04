import assert from 'node:assert/strict';
import test from 'node:test';
import {assessMilestone, compareMilestone, parseMilestoneQuestion, startingFacts} from '../src/milestone-review.ts';

test('recognizes the selected pipeline and one explicit won amount', () => {
  assert.deepEqual(parseMilestoneQuestion('CKD-510 마일스톤 300억 받으면 공시?'), {supported:true, amount:30_000_000_000n});
  assert.equal(parseMilestoneQuestion('CKD510 마일스톤 30,000,000,000원').amount, 30_000_000_000n);
  assert.equal(parseMilestoneQuestion('CKD 510 마일스톤 30.25억원').amount, 3_025_000_000n);
  assert.equal(parseMilestoneQuestion('경보제약 CKD-510 마일스톤 300억').supported, false);
  assert.equal(parseMilestoneQuestion('CKD-510 임상 결과 공시').supported, false);
});

test('asks for clarification on ambiguous, non-won, or cumulative amounts', () => {
  for (const amount of ['300억 및 100억', '1조 300억', '300억 이상', '300~400억', '- 300억', '0원', 'USD 300만', '누적 300억']) {
    assert.equal(parseMilestoneQuestion('CKD-510 마일스톤 ' + amount).amount, null, amount);
  }
});

test('compares unrounded values at both thresholds and uses the smaller base', () => {
  const evaluate = (amount, bps) => compareMilestone(amount, 100_000n, 99_000n, 10_000n, bps);
  assert.equal(evaluate(4_949n, 500n).meets, false);
  assert.equal(evaluate(4_950n, 500n).meets, true);
  assert.equal(evaluate(4_951n, 500n).meets, true);
  assert.equal(evaluate(2_474n, 250n).meets, false);
  assert.equal(evaluate(2_475n, 250n).meets, true);
  assert.equal(evaluate(2_476n, 250n).meets, true);
});

test('uses share capital for a nonpositive input and leaves an unknown base unresolved', () => {
  assert.equal(compareMilestone(500n, 0n, 200_000n, 10_000n, 500n).base, 10_000n);
  assert.equal(compareMilestone(500n, 200_000n, -1n, 10_000n, 500n).meets, true);
  assert.equal(compareMilestone(500n, null, 200_000n, 10_000n, 500n), null);
  assert.equal(compareMilestone(500n, 0n, 200_000n, 0n, 500n), null);
});

test('keeps the amount illustration distinct from a final-stage receipt', () => {
  const amount = 30_000_000_000n;
  const unresolved = assessMilestone(amount, startingFacts);
  assert.equal(unresolved.regular.meets, false);
  assert.equal(unresolved.large.meets, true);
  assert.match(unresolved.headline, /최종 마일스톤 여부/);
  assert.match(assessMilestone(amount, {...startingFacts, stage:'intermediate'}).headline, /중요성 별도 검토/);
  assert.match(assessMilestone(amount, {...startingFacts, stage:'development-final', receipt:'expected'}).headline, /공시 준비/);
  assert.match(assessMilestone(1n, {...startingFacts, stage:'approval-final', receipt:'received'}).headline, /공시 권고/);
  assert.match(assessMilestone(amount * 2n, startingFacts).headline, /5% 금액 기준 충족/);
});

test('leaves other event-date editions and financial snapshots for review', () => {
  const final = {...startingFacts, stage:'contract-final', receipt:'received'};
  assert.equal(assessMilestone(10n, {...final, eventDate:'2026-12-02'}).dateState, 'before');
  assert.equal(assessMilestone(10n, {...final, eventDate:'2026-12-03'}).dateState, 'within');
  assert.match(assessMilestone(10n, {...final, eventDate:'2027-01-01'}).headline, /적용 기준 확인/);
});
