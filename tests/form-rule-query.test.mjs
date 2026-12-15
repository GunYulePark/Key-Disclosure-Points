import assert from "node:assert/strict";
import test from "node:test";
import {formRuleQuery} from "../src/form-rule-query.mjs";

test("distinguishes the date of a lookup from the effective date of a requested FSS edition", () => {
  const query = formRuleQuery("2026-12-15 기준 기업공시서식 작성기준의 2026-11-13 시행본 제12-2-1조");
  assert.equal(query.cutoff.date,"2026-12-15");
  assert.deepEqual(query.editions,["2026-11-13"]);
  assert.deepEqual(query.codes,["12-2-1"]);
  assert.equal(query.outOfScope,false);
  const compare = formRuleQuery("2026-12-09 기준 기업공시서식 작성기준 제12-2-1조 신구 판본 비교");
  assert.equal(compare.compare,true);
  assert.deepEqual(compare.editions,[]);
});

test("does not widen an explicitly requested article or replace a receipt-specific draft", () => {
  const invalid = formRuleQuery("기업공시서식 작성기준 제3-4-2조의2와 제12-2-1조는?");
  assert.deepEqual(invalid.codes,["3-4-2의2","12-2-1"]);
  assert.equal(invalid.outOfScope,true);
  assert.equal(formRuleQuery("종근당 기업공시서식 작성기준 자기주식보고서 수정 문구 초안"),undefined);
  assert.equal(formRuleQuery("기업공시서식 작성기준과 DART 접수 20261022000500 보기"),undefined);
  assert.deepEqual(formRuleQuery("금감원 공시서식에서 자사주와 임원 보수 관련 조문").codes,["3-4-2","9-2-1"]);
  assert.equal(formRuleQuery("2026-12-09 09:00 기준 기업공시서식 작성기준 제12-2-1조").cutoff.state,"invalid");
});
