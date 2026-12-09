import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';

const path = process.argv[2];
if (!path) throw new Error('Usage: node scripts/check-disclosure-search.mjs .local/disclosure-search-cases.json');
const cases = JSON.parse(await readFile(path, 'utf8'));
const ids = new Set();
const isList = value => Array.isArray(value) && value.every(item => typeof item === 'string' && item.length > 0);
if (!Array.isArray(cases) || !cases.length) throw new Error('Expected an array of development search cases');
for (const item of cases) {
  if (typeof item?.id !== 'string' || !item.id || ids.has(item.id) || typeof item.question !== 'string' ||
      !item.question.trim() || !['all', 'ckd', 'hold', 'kb'].includes(item.company ?? 'all') ||
      !isList(item.expect ?? []) || !isList(item.exclude ?? []) || !isList(item.sourceUrls ?? []) ||
      (item.first !== undefined && typeof item.first !== 'string') ||
      (item.empty !== undefined && typeof item.empty !== 'boolean') ||
      (!item.first && !item.empty && !item.expect?.length && !item.exclude?.length && !item.sourceUrls?.length)) {
    throw new Error('Invalid development search case');
  }
  ids.add(item.id);
}

const {outputFiles} = await build({
  entryPoints: [fileURLToPath(new URL('../src/disclosure-library.ts', import.meta.url))],
  bundle: true, write: false, platform: 'node', format: 'esm',
});
const {searchDisclosureLibrary} = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'));

const results = cases.map(item => {
  const evidence = searchDisclosureLibrary(item.question, item.company ?? 'all');
  const found = evidence.map(entry => entry.id);
  const urls = new Set(evidence.flatMap(entry => entry.links.map(source => source.url)));
  const missing = (item.expect ?? []).filter(id => !found.includes(id));
  const unexpected = (item.exclude ?? []).filter(id => found.includes(id));
  const missingSources = (item.sourceUrls ?? []).filter(url => !urls.has(url));
  const ordering = item.first && found[0] !== item.first ? {expected: item.first, actual: found[0] ?? null} : undefined;
  const unexpectedResults = item.empty === true && found.length > 0;
  return {id: item.id, passed: !missing.length && !unexpected.length && !missingSources.length && !ordering && !unexpectedResults,
    found, missing, unexpected, missingSources, ordering, unexpectedResults};
});

const passed = results.filter(result => result.passed).length;
console.log(JSON.stringify({mode: 'development_search_diagnostic', caseCount: results.length, passed, results}, null, 2));
if (passed !== results.length) process.exitCode = 1;
