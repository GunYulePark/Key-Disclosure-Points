import assert from 'node:assert/strict';
import test from 'node:test';
import {prepareRagModelRequest} from '../scripts/rag-model-requests.mjs';

const excerpt = {
  id: 'demo-asset', versionId: 'demo-filing-v1', text: '예시 재무상태표의 표시 단위는 원이다.',
  verified: true, accessScope: 'public', approvedProviders: ['google', 'openai'],
  internalNote: 'server-only metadata',
};
const inquiry = {
  question: '이 표의 표시 단위는 무엇인가?',
  questionApprovedForProvider: true,
  evidence: [excerpt],
};

test('prepares Gemini Flash structured requests for the three indexing jobs', () => {
  const fields = {index_metadata: 'keywords', classify_chunk: 'keep', contextualize_chunk: 'prefix'};
  for (const [task, field] of Object.entries(fields)) {
    const prepared = prepareRagModelRequest({task, evidence: [excerpt]});
    assert.equal(prepared.status, 'prepared');
    assert.equal(prepared.model, 'gemini-3.8-flash');
    assert.equal(prepared.endpoint, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent');
    assert.ok(prepared.body.generationConfig.responseJsonSchema.properties[field]);
    assert.deepEqual(JSON.parse(prepared.body.contents[0].parts[0].text).evidence, [{
      id: excerpt.id, versionId: excerpt.versionId, text: excerpt.text,
    }]);
  }
});

test('prepares Sol Responses requests with separate reasoning settings and citation fields', () => {
  for (const [task, effort] of [['answer', 'low'], ['analyze', 'medium']]) {
    const prepared = prepareRagModelRequest({task, ...inquiry});
    assert.equal(prepared.status, 'prepared');
    assert.equal(prepared.provider, 'openai');
    assert.equal(prepared.endpoint, 'https://api.openai.com/v1/responses');
    assert.equal(prepared.body.model, 'gpt-6.2-sol');
    assert.equal(prepared.body.reasoning.effort, effort);
    assert.equal(prepared.body.store, false);
    assert.equal(prepared.body.text.format.strict, true);
    assert.ok(prepared.body.text.format.schema.properties.claims.items.required.includes('evidenceIds'));
  }
});

test('does not prepare requests without checked evidence', () => {
  assert.deepEqual(prepareRagModelRequest({task: 'answer', ...inquiry, evidence: []}), {status: 'insufficient_evidence'});
  assert.deepEqual(prepareRagModelRequest({task: 'index_metadata', evidence: [{...excerpt, verified: false}]}),
    {status: 'insufficient_evidence'});
});

test('requires specific provider permission and excludes private evidence', () => {
  const googleOnly = {...excerpt, approvedProviders: ['google']};
  assert.equal(prepareRagModelRequest({task: 'answer', ...inquiry, evidence: [googleOnly]}).status,
    'external_send_not_approved');
  assert.equal(prepareRagModelRequest({task: 'answer', question: inquiry.question, evidence: [excerpt]}).status,
    'external_send_not_approved');
  const privateExcerpt = {...excerpt, accessScope: 'workspace'};
  assert.equal(prepareRagModelRequest({task: 'classify_chunk', evidence: [privateExcerpt]}).status,
    'external_send_not_approved');
});

test('prevents enrichment from combining document versions or duplicate evidence IDs', () => {
  assert.throws(() => prepareRagModelRequest({task: 'contextualize_chunk',
    evidence: [excerpt, {...excerpt, id: 'new', versionId: 'demo-filing-v2'}]}), /invalid_chunk_scope/);
  assert.throws(() => prepareRagModelRequest({task: 'contextualize_chunk', evidence: [excerpt, excerpt]}),
    /invalid_rag_evidence/);
});
