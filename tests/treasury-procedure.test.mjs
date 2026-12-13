import assert from 'node:assert/strict';
import test from 'node:test';
import {build} from 'esbuild';

const {outputFiles} = await build({stdin:{contents:'export * from "./src/treasury-procedure";',resolveDir:process.cwd()},
  bundle:true,write:false,platform:'node',format:'esm'});
const {asksForActualTreasuryApproval,treasuryProcedureDetails,treasuryProcedureQuestion} =
  await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'));

test('a dated Q&A answer opens the physical PDF page and keeps the statutory source distinct', () => {
  const question = '자기주식보유처분계획이 주총에서 부결돼 정정할 때 다시 이사회 결의가 필요한가요?';
  const topics = treasuryProcedureQuestion(question);
  assert.deepEqual(topics,['boardResubmission']);
  const before = treasuryProcedureDetails('2026-03-10',topics);
  assert.match(before[0].text,/게시는 미확인/u);
  assert.equal(before[1].source.label,'상법 제393조 제1항');
  assert.ok(before.every(row => !row.source?.url.includes('download.do')));
  const available = treasuryProcedureDetails('2026-03-11',topics);
  assert.match(available[0].source.url,/604236\/artclView\.do$/u);
  assert.match(available[1].source.url,/491790\/download\.do#page=18$/u);
  assert.match(available[1].source.label,/PDF 18쪽\(인쇄 14쪽\)/u);
  assert.match(available[1].text,/결의를 거치는 것이 상당/u);
  assert.equal(available[1].alternative.label,'상법 제393조 제1항');
});

test('registered procedures preserve the distinction between actual approval and a hypothetical question', () => {
  const question = '종근당홀딩스의 실제 자기주식보유처분계획이 올해 주총에서 승인됐는지와 매년 승인해야 하는지 알려줘';
  const topics = treasuryProcedureQuestion(question);
  assert.deepEqual(topics,['annualApproval']);
  assert.ok(asksForActualTreasuryApproval(question));
  assert.ok(!asksForActualTreasuryApproval('종근당이 자기주식 보유·처분계획을 승인받았다고 가정해줘'));
  const explanation = treasuryProcedureDetails('2026-12-12',topics,true);
  assert.match(explanation.at(-1).text,/회사별 실제 승인 여부는 미확인/u);
  assert.equal(explanation.at(-1).source,undefined);
  assert.deepEqual(treasuryProcedureQuestion('종근당이 발행한 교환사채의 미교환 자기주식 소각기한'),[]);
});
