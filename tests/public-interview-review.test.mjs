import assert from 'node:assert/strict';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';

const {outputFiles} = await build({
  entryPoints: [fileURLToPath(new URL('../src/public-interview-review.ts', import.meta.url))],
  bundle: true, write: false, format: 'esm',
  define: {__KDP_CENTRAL_PREVIEW__: 'false', __KDP_MERGER_RAG_PREVIEW__: 'false'},
});
const {reviewPublicQuestion} = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));

test('short gift query returns the completed transfer and the separate plan with exact original links', () => {
  const response = reviewPublicQuestion('종근당 증여');
  assert.equal(response.title, '종근당 주식 증여 공시');
  const [result, plan] = response.details;
  assert.match(result.text, /2026-10-02.*528,807주/);
  assert.match(result.text, /204,813주.*733,620주/);
  assert.match(result.links[0].url, /kind\.krx\.co\.kr\/external\/2026\/10\/08\/000868\/.*#:~:text=/);
  assert.match(result.links[1].url, /rcpNo=20261008000694.*#:~:text=/);
  assert.match(plan.text, /2026-09-30~2026-10-29/);
});

test('gift review respects the public cutoff and the selected receipt', () => {
  const beforeResult = reviewPublicQuestion('2026-10-05 기준 종근당 증여');
  assert.match(beforeResult.details[0].label, /사전 거래계획/);
  assert.match(beforeResult.details[1].text, /미확인/);
  const dartOnly = reviewPublicQuestion('종근당 증여 접수번호 20261008000694');
  assert.equal(dartOnly.details.length, 1);
  assert.equal(dartOnly.details[0].links.length, 1);
  assert.match(dartOnly.details[0].links[0].url, /rcpNo=20261008000694/);
  for (const question of ['2025년 종근당 증여', '2026년 10월 3일 종근당 증여', '종근당홀딩스 증여', '종근당 증여 접수번호 20261008000695']) {
    assert.equal(reviewPublicQuestion(question).title, '미확인', question);
  }
});
