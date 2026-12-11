import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';

const path = process.argv[2];
if (!path) throw new Error('Usage: node scripts/trace-disclosure-chat.mjs <local-questions.json>');
const cases = JSON.parse(await readFile(path, 'utf8'));
if (!Array.isArray(cases) || !cases.length || cases.some(item =>
  typeof item?.id !== 'string' || !item.id || typeof item.question !== 'string' ||
  !item.question.trim() || item.question.trim().length > 450) ||
  new Set(cases.map(item => item.id)).size !== cases.length) {
  throw new Error('Provide unique case IDs and questions of 1–450 characters');
}

const root = fileURLToPath(new URL('..', import.meta.url));
const {outputFiles} = await build({
  absWorkingDir: root,
  stdin: {
    contents: `export {chatQuery, searchDisclosureLibrary} from './src/disclosure-library';
      export {reviewDisclosureDecision} from './src/disclosure-decisions';
      export {parseOperations} from './src/operations-types';`,
    resolveDir: root,
  },
  bundle: true, write: false, platform: 'node', format: 'esm',
});
const {chatQuery, searchDisclosureLibrary, reviewDisclosureDecision, parseOperations} =
  await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'));

const operationsFile = new URL('../public/data/operations.json', import.meta.url);
let filings = [];
try {
  filings = parseOperations(JSON.parse(await readFile(operationsFile, 'utf8'))).filings;
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

const results = cases.map(({id, question}) => {
  const query = chatQuery(question.trim(), 'all');
  const evidence = searchDisclosureLibrary(question.trim(), 'all', filings);
  return {
    id, question,
    scope: {cutoff: query.cutoff, companies: query.companies, externalCompanies: query.externalCompanies, periods: query.periods},
    decision: reviewDisclosureDecision(query, evidence) ?? null,
    evidence,
  };
});
console.log(JSON.stringify({mode: 'public-disclosure-chat', results}, null, 2));
