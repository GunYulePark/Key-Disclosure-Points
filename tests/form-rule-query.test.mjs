import assert from "node:assert/strict";
import test from "node:test";
import {bioRuleQuery,formRuleQuery,fssBioBestPracticeQuery,governanceRuleQuery} from "../src/form-rule-query.mjs";
import {statutoryRuleQuery} from "../src/statutory-rule-query.mjs";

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

test("KRX guide searches retain the trading market and multiple requested topics", () => {
  const query = bioRuleQuery("2026-12-15 기준 유가증권시장 제약·바이오 포괄공시 가이드라인의 임상시험 3상 결과와 기술이전 공시 작성 위치");
  assert.equal(query.cutoff.date,"2026-12-15");
  assert.deepEqual(query.codes,["clinical-results","links","license"]);
  assert.equal(query.otherMarket,false);
  assert.equal(bioRuleQuery("코스닥 제약바이오 포괄공시 가이드라인의 마일스톤").otherMarket,true);
  assert.equal(bioRuleQuery("종근당 기술이전 계약의 실제 수령 여부"),undefined);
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

test("governance questions keep the requested principle, cutoff and market", () => {
  const query = governanceRuleQuery("2026-11-05 기준 KRX 기업지배구조보고서 가이드라인 세부원칙 1-5 원문");
  assert.equal(query.cutoff.date,"2026-11-05");
  assert.deepEqual(query.codes,["1-5"]);
  assert.deepEqual(governanceRuleQuery("기업지배구조보고서 가이드라인 자기주식과 배당기준일").codes,["1-4","1-5"]);
  assert.equal(governanceRuleQuery("코스닥 기업지배구조보고서 가이드라인 전자투표").otherMarket,true);
  assert.equal(governanceRuleQuery("종근당 기업지배구조보고서에서 실제 배당 표시가 O였나"),undefined);
});

test("the statutory search resolves asset and meeting topics inside an explicitly named law", () => {
  const query = statutoryRuleQuery("2026-12-16 기준 상법 시행령 자산 2조 감사위원회 설치와 독립이사 기준");
  assert.deepEqual(query.requested.map(row=>[row.article,row.paragraph]),[["34",2],["37",1]]);
  assert.deepEqual(statutoryRuleQuery("상법 시행령 전자주총 사전신청과 본인확인").requested.map(row=>row.article),["42의7","42의8"]);
  assert.deepEqual(statutoryRuleQuery("상법 시행령 제33조 독립이사와 감사위원회 설치").requested.map(row=>row.article),["33"]);
  assert.equal(statutoryRuleQuery("상법 자기거래 실제 거래와 공시 초안"),undefined);
});

test("CP rule lookup keeps the edition and transition separate from the company's assessment", () => {
  const exact = statutoryRuleQuery("2026-12-16 기준 공정거래위원회 고시 제2025-3호 제17조와 부칙 제2조 원문");
  assert.equal(exact.family,"ftc-cp");
  assert.equal(exact.number,"2025-3");
  assert.deepEqual(exact.requested.map(row=>row.article),["17","부칙2"]);
  assert.deepEqual(statutoryRuleQuery("CP 운영 평가 고시 평가증의 유효기간").requested.map(row=>row.article),["17","22"]);
  assert.equal(statutoryRuleQuery("종근당 2026년 CP 등급 결과와 유효기간"),undefined);
});

test("insider trade rule lookup selects the latest notice articles without routing an actual filing question", () => {
  const query = statutoryRuleQuery("2026-12-16 기준 금융위 고시 제2026-44호 제9조의5 제2항 원문");
  assert.equal(query.family,"fsc-insider");
  assert.equal(query.number,"2026-44");
  assert.deepEqual(query.requested.map(row=>[row.article,row.paragraph]),[["9의5",2]]);
  assert.deepEqual(statutoryRuleQuery("단차규정 거래계획 예외와 거래규모 산정").requested.map(row=>row.article),["9의3","9의5"]);
  assert.equal(statutoryRuleQuery("종근당 임원의 장외매도 공시 문구 초안"),undefined);
});

test("FSS pharmaceutical periodic-report guidance and KRX event guidance keep their own search topics", () => {
  const query = fssBioBestPracticeQuery("2026-08-28 기준 금감원 제약·바이오 모범사례 파이프라인 총괄표 3년 범위");
  assert.equal(query.cutoff.date,"2026-08-28");
  assert.deepEqual(query.codes,["history"]);
  assert.deepEqual(fssBioBestPracticeQuery("제약바이오 모범사례 연결 재무제표 연구개발비와 정부 보조금").codes,["expense"]);
  assert.equal(fssBioBestPracticeQuery("KRX 제약바이오 포괄공시 모범사례 마일스톤"),undefined);
});
