import {createHash} from 'node:crypto';
import {appendFile} from 'node:fs/promises';
import {performance} from 'node:perf_hooks';
import {createLab} from './lab.mjs';
import {benchmarkModels, draftWithGemini} from './optional-draft.mjs';

const key = process.env.GEMINI_API_KEY?.trim() || process.env.KDP_RAG_GEMINI_KEY?.trim();
const proof = /^Gemini-Free-Proof: ([a-f0-9]{32}):([a-f0-9]{64})$/m.exec(process.env.GEMINI_FREE_PROOF_MESSAGE ?? '');
const verifiedAt = Date.parse(process.env.GEMINI_FREE_PROOF_COMMIT_AT ?? '');
const proofAge = Date.now() - verifiedAt;
const currentProof = proofAge >= 0 && proofAge < 24 * 60 * 60 * 1000 && proof;
const keyMatches = key && currentProof && createHash('sha256').update(proof[1] + ':' + key).digest('hex') === proof[2];
if (!key) {
  console.error('Gemini credential unavailable: 0 provider calls.');
  process.exitCode = 1;
} else if (process.argv.includes('--verify-free-key') && !keyMatches) {
  const status = currentProof ? 'free_project_key_mismatch' : 'free_project_confirmation_missing_or_expired';
  console.error(`Gemini generation skipped (${status}): 0 provider calls.`);
  process.exitCode = 1;
} else {
  const profiles = [
    {question: '계열사 합병에서 외부평가기관과 공시 사항을 검토합니다.', eventDate: '2026-12-08',
      affiliated: 'yes', whollyOwnedNoShares: 'unknown'},
    {question: '계열사 합병에서 외부평가기관과 공시 사항을 검토합니다.', eventDate: '2026-12-09',
      affiliated: 'yes', whollyOwnedNoShares: 'unknown'},
    {question: '발행주식을 전부 보유하고 신주를 발행하지 않는 계열 합병의 외부평가 예외를 검토합니다.',
      eventDate: '2026-12-09', affiliated: 'yes', whollyOwnedNoShares: 'yes'},
  ];
  const lab = await createLab();
  const comparison = [];
  try {
    const reviews = [];
    for (const profile of profiles) {
      const result = await lab.review(profile);
      if (result.status !== 'review') throw new Error('public_smoke_fixture_unavailable');
      reviews.push(result);
    }
    for (const model of benchmarkModels) {
      const report = {model, calls: 0, accepted: 0, failures: {}, milliseconds: 0, tokens: 0};
      comparison.push(report);
      for (const result of reviews) {
        const start = performance.now();
        report.calls++;
        const draft = await draftWithGemini(result, {key, model});
        report.milliseconds += Math.round(performance.now() - start);
        if (draft.status === 'generated') {
          report.accepted++;
          report.tokens += Object.values(draft.usage).reduce((sum, count) => sum + (count ?? 0), 0);
          continue;
        }
        const failure = draft.reason ?? draft.status;
        report.failures[failure] = (report.failures[failure] ?? 0) + 1;
        if (['quota', 'access_denied', 'model_unavailable', 'unconfigured'].includes(failure)) break;
      }
    }
    const rows = comparison.map(row => '| ' + [row.model, row.calls, row.accepted,
      row.calls ? Math.round(row.milliseconds / row.calls) : 0, row.tokens,
      Object.entries(row.failures).map(([code, count]) => code + ' ' + count).join(', ') || '—'].join(' | ') + ' |');
    const summary = [
      '## Public merger draft smoke test',
      '',
      '| Model | Requests | Accepted | Mean request ms | Reported tokens on accepted calls | Failure codes |',
      '|---|---:|---:|---:|---:|---|',
      ...rows, '',
      'Accepted means the API returned one valid item for each supplied check with only that check’s allowed citations.',
      'This is a connection and output-contract test. Semantic correctness and account billing tier are separate.',
      '',
    ].join('\n');
    console.log(summary);
    if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, summary, 'utf8');
    if (!comparison.every(row => row.accepted === reviews.length)) process.exitCode = 1;
  } finally {
    await lab.close();
  }
}
