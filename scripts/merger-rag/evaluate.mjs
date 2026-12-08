import {readFile} from 'node:fs/promises';
import {performance} from 'node:perf_hooks';
import {createLab} from './lab.mjs';

const path = process.argv[2];
if (!path) throw new Error('Usage: node scripts/merger-rag/evaluate.mjs .local/merger-rag/questions.json');
const cases = JSON.parse(await readFile(path, 'utf8'));
if (!Array.isArray(cases) || !cases.length || cases.length > 100 ||
    cases.some(item => !item.input || typeof item.status !== 'string' ||
      item.status === 'review' && (!Array.isArray(item.evidence) || !item.evidence.length || !['old', 'new'].includes(item.era)))) {
  throw new Error('Invalid local evaluation set');
}

const totals = {keyword: 0, semantic: 0, hybrid: 0, graphExpanded: 0, graphAddedHits: 0};
const complete = {queries: 0, keyword: 0, semantic: 0, hybrid: 0, graphExpanded: 0};
let statusPass = 0;
let reviewQueries = 0;
let eraPass = 0;
let reviewLatency = 0;
const failures = [];
const lab = await createLab();
try {
  for (const [index, item] of cases.entries()) {
    const start = performance.now();
    const result = await lab.review(item.input);
    if (result.status === item.status) statusPass++;
    else failures.push({case: index + 1, expectedStatus: item.status, actualStatus: result.status});
    if (item.status !== 'review') continue;
    reviewLatency += performance.now() - start;
    reviewQueries++;
    if (result.status !== 'review') continue;
    if (result.era === item.era) eraPass++;
    else failures.push({case: index + 1, expectedEra: item.era, actualEra: result.era});
    const hit = ids => item.evidence.some(expected => ids.includes(expected));
    for (const key of ['keyword', 'semantic', 'hybrid']) if (hit(result.search[key])) totals[key]++;
    if (hit([...result.search.hybrid, ...result.search.related])) totals.graphExpanded++;
    if (!hit(result.search.hybrid) && hit(result.search.related)) totals.graphAddedHits++;
    if (item.evidence.length > 1) {
      complete.queries++;
      const includesAll = ids => item.evidence.every(expected => ids.includes(expected));
      for (const key of ['keyword', 'semantic', 'hybrid']) if (includesAll(result.search[key])) complete[key]++;
      if (includesAll([...result.search.hybrid, ...result.search.related])) complete.graphExpanded++;
    }
  }
  console.log(JSON.stringify({caseCount: cases.length, reviewQueries, statusPass, eraPass,
    evidenceHit: totals, multiEvidenceComplete: complete, averageReviewMs: reviewQueries ? Math.round(reviewLatency / reviewQueries) : null,
    strictComparisons: 'keyword/semantic/hybrid @4; graphExpanded @up to 8', failures}, null, 2));
  if (failures.length) process.exitCode = 1;
} finally {
  await lab.close();
}
