import {createHash} from 'node:crypto';
import {appendFile} from 'node:fs/promises';
import {performance} from 'node:perf_hooks';
import {createLab} from './lab.mjs';
import {defaultDraftModel, draftWithGemini} from './optional-draft.mjs';

const profiles = [
  {
    label: 'Medipost filing, previous rules',
    question: '메디포스트와 이뮤니크 합병의 기준시가, 외부평가와 이사회 의견서를 검토합니다.',
    eventDate: '2026-12-07', affiliated: 'yes', whollyOwnedNoShares: 'no',
    expected: [
      {title: '종전 판본 적용', cite: 'transition', terms: [/종전|기존|개정\s*전|구\s*규정/]},
      {title: '이사회 의견서와 첨부 확인', cite: 'old-board', terms: [/이사회\s*의견서/, /첨부|공시|제출/]},
      {title: '외부평가 대상과 감사 절차', cite: 'old-appraisal', terms: [/외부\s*평가/, /감사/]},
    ],
  },
  {
    label: 'Revised rules, exception unconfirmed',
    question: '계열사 합병에서 외부평가기관과 공시 사항을 검토합니다.',
    eventDate: '2026-12-09', affiliated: 'yes', whollyOwnedNoShares: 'unknown',
    expected: [
      {title: '개정 판본 적용', cite: 'transition', terms: [/개정|현행|새\s*규정/, /공정\s*가액/, /이사회\s*의견서/]},
      {title: '외부평가 예외 확인', cite: 'wholly-owned', terms: [/전부|전체|모두|100\s*%|완전\s*자회사/,
        /신주.{0,16}(?:미발행|발행하지|발행하지\s*않|없)/, /확인|확정|입증|충족\s*여부/]},
    ],
  },
  {
    label: 'Revised rules, no new shares exception',
    question: '발행주식을 전부 보유하고 신주를 발행하지 않는 계열 합병의 외부평가 예외를 검토합니다.',
    eventDate: '2026-12-09', affiliated: 'yes', whollyOwnedNoShares: 'yes',
    expected: [{title: '외부평가 면제 요건 대조', cite: 'wholly-owned', terms: [/전부|전체|모두|100\s*%|완전\s*자회사/,
      /신주.{0,16}(?:미발행|발행하지|없)/, /면제|생략|예외/, /(?:다른|별도|기타|그\s*외|나머지).{0,12}공시|공시\s*의무는/]}],
  },
];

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
  const lab = await createLab();
  const rows = [];
  let passed = 0;
  try {
    for (const {label, expected, ...input} of profiles) {
      const review = await lab.review(input);
      if (review.status !== 'review' || !expected.every(({title, cite}) =>
        review.checks.some(check => check.title === title && check.evidence.includes(cite)))) {
        throw new Error('public_smoke_fixture_unavailable');
      }
      const start = performance.now();
      const draft = await draftWithGemini(review, {key, timeoutMs: 75_000});
      const milliseconds = Math.round(performance.now() - start);
      if (draft.status !== 'generated') {
        const failure = draft.reason ?? draft.status;
        rows.push(`| ${label} | ${failure} | — | — | ${milliseconds} | — |`);
        if (['quota', 'access_denied', 'model_unavailable', 'unconfigured'].includes(failure)) break;
        continue;
      }
      const missed = expected.filter(({title, cite, terms}) => {
        const item = draft.items.find(check => check.title === title);
        return !item?.citations.includes(cite) || !terms.every(term => term.test(item.text));
      });
      const tokens = Object.values(draft.usage).reduce((sum, count) => sum + (count ?? 0), 0);
      const anchors = missed.length ? missed.map(({title}) => title).join(', ') : 'passed';
      const rulesKept = draft.items.filter(item => item.source === 'rule').length;
      rows.push(`| ${label} | accepted | ${anchors} | ${rulesKept}/${draft.items.length} | ${milliseconds} | ${tokens} |`);
      if (!missed.length) passed++;
    }
    const summary = [
      `## Public merger draft smoke test (${defaultDraftModel})`,
      '',
      '| Scenario | Response contract | Expected terms and citations | Fixed rule items | Request ms | Reported tokens |',
      '|---|---|---|---:|---:|---:|',
      ...rows, '',
      `Passed both checks: ${passed}/${profiles.length}; generation requests attempted: ${rows.length}.`,
      'The content checks include fixed rule text and its citations. The provider generates the remaining items.',
      '',
    ].join('\n');
    console.log(summary);
    if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, summary, 'utf8');
    if (passed !== profiles.length) process.exitCode = 1;
  } finally {
    await lab.close();
  }
}
