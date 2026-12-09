import assert from 'node:assert/strict';
import test from 'node:test';
import {defaultDraftModel, draftWithGemini} from '../scripts/merger-rag/optional-draft.mjs';

const result = {
  question: '회사 내부 질문',
  checks: [
    {title: '적용일', detail: '결의일을 확인합니다.', evidence: ['date-rule']},
    {title: '예외', detail: '예외 두 요건을 모두 확인합니다.', evidence: ['exception-rule']},
  ],
  cards: [
    {id: 'date-rule', title: '공개 규정 적용일', body: '공개 요약 1', source_url: 'https://example.test/law'},
    {id: 'exception-rule', title: '공개 규정 예외', body: '공개 요약 2'},
    {id: 'unrelated', title: '별도 자료', body: '요청에 포함하지 않는 본문'},
  ],
};
const dateItem = {checkId: 'c1', text: '결의일을 확인한다.', citations: ['date-rule']};
const exceptionItem = {checkId: 'c2', text: '예외 요건을 모두 확인한다.', citations: ['exception-rule']};

function reply(items) {
  return Response.json({
    candidates: [{finishReason: 'STOP', content: {parts: [
      {thought: true, text: 'ignore'}, {text: JSON.stringify({items})},
    ]}}],
    usageMetadata: {promptTokenCount: 100, candidatesTokenCount: 60, thoughtsTokenCount: -1},
  });
}

test('calls the configured Gemini model with only relevant public evidence and restores checklist order', async () => {
  for (const model of [defaultDraftModel, 'gemini-3.5-flash-lite']) {
    const request = async (url, options) => {
      assert.equal(url, `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`);
      assert.equal(options.headers['x-goog-api-key'], 'fixture');
      const body = JSON.parse(options.body);
      const payload = JSON.parse(body.contents[0].parts[0].text);
      assert.deepEqual(payload.checks.map(check => check.checkId), ['c1', 'c2']);
      assert.deepEqual(payload.evidence.map(({id}) => id), ['date-rule', 'exception-rule']);
      assert.doesNotMatch(options.body, /회사 내부 질문|요청에 포함하지 않는 본문|example\.test/);
      assert.equal(body.generationConfig.responseMimeType, 'application/json');
      assert.deepEqual(body.generationConfig.thinkingConfig, {thinkingLevel: 'LOW'});
      return reply([exceptionItem, dateItem]);
    };
    const response = await draftWithGemini(result, {key: 'fixture', model, request});
    assert.equal(response.status, 'generated');
    assert.equal(response.model, model);
    assert.deepEqual(response.items.map(({title, citations}) => ({title, citations})), [
      {title: '적용일', citations: ['date-rule']}, {title: '예외', citations: ['exception-rule']},
    ]);
    assert.deepEqual(response.usage, {input: 100, output: 60, thinking: undefined});
  }
});

test('rejects a missing check, duplicate check or a citation from a different check', async () => {
  for (const items of [[dateItem], [dateItem, dateItem], [{...dateItem, citations: ['exception-rule']}, exceptionItem]]) {
    const outcome = await draftWithGemini(result, {key: 'fixture', request: async () => reply(items)});
    assert.deepEqual(outcome, {status: 'unavailable', reason: 'invalid_output', model: defaultDraftModel});
  }
});

test('keeps mandatory exception conditions and citations outside Gemini generation', async () => {
  const fixed = {...result.checks[1], fixedInDraft: true,
    detail: '발행주식 전부 보유와 신주 미발행을 함께 확인합니다. 다른 공시 의무도 확인합니다.'};
  const mixed = {...result, checks: [fixed, result.checks[0]]};
  const request = async (_url, options) => {
    const body = JSON.parse(options.body);
    const payload = JSON.parse(body.contents[0].parts[0].text);
    assert.deepEqual(payload.checks.map(check => check.checkId), ['c2']);
    assert.deepEqual(payload.evidence.map(card => card.id), ['date-rule']);
    assert.doesNotMatch(options.body, /발행주식 전부 보유/);
    return reply([{...dateItem, checkId: 'c2'}]);
  };
  const draft = await draftWithGemini(mixed, {key: 'fixture', request});
  assert.equal(draft.status, 'generated');
  assert.deepEqual(draft.items[0], {title: '예외', text: fixed.detail, citations: ['exception-rule'], source: 'rule'});
  assert.equal(draft.items[1].text, dateItem.text);

  const replaced = await draftWithGemini(mixed, {key: 'fixture', request: () => reply([
    {checkId: 'c1', text: '면제가 확정되었습니다.', citations: ['exception-rule']},
  ])});
  assert.equal(replaced.reason, 'invalid_output');

  assert.deepEqual(await draftWithGemini({...mixed, checks: [fixed]}, {
    key: 'fixture', request: () => assert.fail('no drafting request is needed'),
  }), {status: 'rules_only'});
});

test('missing configuration skips transport and provider failures return safe diagnostics', async () => {
  for (const config of [{}, {key: 'fixture', model: 'unsupported'}]) {
    const request = () => assert.fail('transport must not be called');
    assert.deepEqual(await draftWithGemini(result, {...config, request}), {status: 'unconfigured'});
  }
  const cases = [
    ['quota', () => new Response(null, {status: 429})],
    ['access_denied', () => new Response(null, {status: 403})],
    ['model_unavailable', () => new Response(null, {status: 404})],
    ['provider_unavailable', () => new Response(null, {status: 503})],
    ['truncated', () => Response.json({candidates: [{finishReason: 'MAX_TOKENS'}]})],
    ['blocked', () => Response.json({candidates: [{finishReason: 'SAFETY'}]})],
    ['invalid_output', () => Response.json({candidates: [{content: {parts: [{text: '{'}]}}]})],
    ['timeout', () => { throw new DOMException('fixture', 'TimeoutError'); }],
  ];
  for (const [reason, request] of cases) {
    assert.deepEqual(await draftWithGemini(result, {key: 'fixture', request}), {
      status: 'unavailable', reason, model: defaultDraftModel,
    });
  }
});
