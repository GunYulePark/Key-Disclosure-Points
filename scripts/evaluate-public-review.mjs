import {createHash} from 'node:crypto';
import {readFile, realpath} from 'node:fs/promises';
import {isAbsolute, relative, sep} from 'node:path';
import {performance} from 'node:perf_hooks';
import {setTimeout as delay} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import courtNotices from '../src/kyongbo-court-notices.json' with {type:'json'};
import coverage from '../src/kyongbo-coverage-attachments.json' with {type:'json'};
import englishRules from '../src/krx-english-rules.json' with {type:'json'};
import coverageGazette from '../src/kyongbo-coverage-gazette.json' with {type:'json'};
import {krxEnglishDocument} from '../src/krx-english-query.mjs';
import {englishAgmEditions} from '../src/kind-english-agm.mjs';
import {kyongboGazetteRule} from '../src/kyongbo-court-query.mjs';
import {kyongboFundingAgency} from '../src/kyongbo-facility-query.mjs';
import {kindTreasuryCorrectionSource} from '../src/treasury-kind-corrections.mjs';

const root = new URL('../', import.meta.url);
const kinds = ['dividend', 'treasury', 'revision', 'event'];
const receiptNumber = /^\d{14}$/;
const agencyDocument = /^(?:(?:fsc|moj|hira|kha|kpa|nhis|motir|korea):\d+|krx:\d+:\d+)$/;
const englishRulePages = new Map(Object.keys(englishRules.sections).map(field => {
  const {document,url} = krxEnglishDocument(field);
  return [url,document.documentId];
}));
const englishAgmRows = new Map(Object.values(englishAgmEditions).flatMap(edition =>
  [edition.meetingSource,edition.agendaSource].map(source => [source.url,edition.englishReceipt])));
const fundingNoticeRows = new Map(['fsc','motir','korea'].flatMap(edition => {
  const {documentId,publishedOn,proofs} = kyongboFundingAgency(edition);
  return Object.values(proofs).map(row => [row.url,{documentId,publishedOn}]);
}));
const isoDate = /^\d{4}-\d{2}-\d{2}$/;
const publicationMinute = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const digest = /^[a-f0-9]{64}$/;

async function readLocal(path) {
  const base = await realpath(fileURLToPath(new URL('.local/', root)));
  const file = await realpath(path);
  const position = relative(base, file);
  if (!position || position === '..' || position.startsWith('..' + sep) || isAbsolute(position)) {
    throw new Error('Use an evaluation file inside .local.');
  }
  return readFile(file, 'utf8');
}

function pdfPosition(value) {
  return value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === 2 &&
    Number.isSafeInteger(value.page) && value.page > 0 && (Number.isSafeInteger(value.question) && value.question > 0 ||
      typeof value.section === 'string' && value.section.trim());
}

function sheetPosition(value) {
  return value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === 2 &&
    typeof value.sheet === 'string' && value.sheet.trim() && typeof value.range === 'string' &&
    /^[A-Z]{1,3}[1-9]\d*(?::[A-Z]{1,3}[1-9]\d*)?$/u.test(value.range);
}

function validTarget(tuple) {
  return Array.isArray(tuple) && tuple.length >= 2 && tuple.length <= 5 &&
    (receiptNumber.test(tuple[0]) || agencyDocument.test(tuple[0])) && typeof tuple[1] === 'string' &&
    (tuple[2] == null || typeof tuple[2] === 'string') &&
    (tuple[3] == null || typeof tuple[3] === 'string' && tuple[3].startsWith('/html/') || pdfPosition(tuple[3]) || sheetPosition(tuple[3])) &&
    (tuple[4] == null || typeof tuple[4] === 'string' && officialRowIdentity(tuple[4]) === tuple[0]);
}

function validateSuite({schemaVersion, cases}) {
  if (schemaVersion !== 1 || !Array.isArray(cases) || !cases.length ||
      new Set(cases.map(item => item.id)).size !== cases.length) throw new Error('Invalid evaluation suite.');
  for (const {id, question, asOf, search, answer} of cases) {
    if (typeof id !== 'string' || !id || typeof question !== 'string' || !question.trim() || asOf && !isoDate.test(asOf) ||
        !search && !answer) throw new Error(`Invalid evaluation case ${id}.`);
    if (search && (!kinds.includes(search.kind) || !Array.isArray(search.required) ||
        search.asOfMinute !== undefined && (typeof search.asOfMinute !== 'string' || !publicationMinute.test(search.asOfMinute)) ||
        search.required.some(group => !Array.isArray(group) || !group.length || !group.every(validTarget)))) {
      throw new Error(`Invalid search targets in ${id}.`);
    }
    if (answer && (!Array.isArray(answer.required) ||
        (!answer.required.length && answer.kind !== 'revision_report') ||
        (answer.kind !== undefined && answer.kind !== 'revision_report') ||
        (answer.kind === 'revision_report' && !['evidence','unconfirmed','choose_revision'].includes(answer.state)) ||
        answer.required.some(item => typeof item.text !== 'string' || !item.text ||
          item.primary !== undefined && (typeof item.primary !== 'boolean' || answer.kind === 'revision_report' ||
            item.noCitation || !item.receipt && !item.url) ||
          item.receipt && !receiptNumber.test(item.receipt) ||
          item.cell && (answer.kind === 'revision_report' || !item.url || !sheetPosition(item.cell)) ||
          item.xpath && (!item.receipt && !item.url || typeof item.xpath !== 'string' || !item.xpath.startsWith('/html/'))))) {
      throw new Error(`Invalid answer targets in ${id}.`);
    }
  }
  return cases;
}

function officialRowReceipt(url) {
  if (englishAgmRows.has(url)) return englishAgmRows.get(url);
  try {
    const source = new URL(url);
    if (source.username || source.password) return;
    if (source.origin === 'https://dart.fss.or.kr' && source.pathname === '/report/viewer.do') {
      const receipt = source.searchParams.getAll('rcpNo').join(',');
      if (receiptNumber.test(receipt) && /^#[^#]*:~:text=[^&]+/.test(source.hash)) return receipt;
    }
    if (source.origin === 'https://kind.krx.co.kr' && !source.search) {
      const parts = source.pathname.match(/^\/external\/(\d{4})\/(\d{2})\/(\d{2})\/(\d{6})\/\d{14}\/\d{5}\.htm$/);
      const receipt = parts?.slice(1).join('');
      const treasuryEdition = kindTreasuryCorrectionSource(receipt);
      if (receipt && (/^#[^#]*:~:text=[^&]+/.test(source.hash) || treasuryEdition && `${treasuryEdition.url}#toc_8` === source.href)) return receipt;
    }
  } catch {
    return;
  }
}

function officialRowIdentity(url) {
  if (fundingNoticeRows.has(url)) return fundingNoticeRows.get(url).documentId;
  try {
    const source = new URL(url);
    if (source.href === coverageGazette.attachment.url) return coverageGazette.attachment.documentId;
    if (source.href === kyongboGazetteRule.source.url) return coverageGazette.article.documentId;
    const attachment = coverage.attachments.find(item => item.url === source.href);
    if (attachment) return attachment.documentId;
    if (englishRulePages.has(source.href)) return englishRulePages.get(source.href);
    if (source.origin === 'https://www.fsc.go.kr' && !source.search && !source.username && !source.password &&
        /^#:~:text=[^&]+/u.test(source.hash)) {
      const notice = /^\/no010101\/(\d+)$/u.exec(source.pathname);
      if (notice) return `fsc:${notice[1]}`;
    }
    if (source.origin === 'https://www.immigration.go.kr' && !source.search && !source.username && !source.password &&
        /^#page=[1-9]\d*$/u.test(source.hash)) {
      const guide = /^\/bbs\/moj\/182\/(\d+)\/download\.do$/u.exec(source.pathname);
      if (guide) return `moj:${guide[1]}`;
    }
    if (!source.username && !source.password && /^#:~:text=[^&]+/u.test(source.hash)) {
      source.hash = '';
      const notice = courtNotices.notices.find(item => item.url === source.href);
      if (notice) return notice.documentId;
    }
  } catch {
    return;
  }
  return officialRowReceipt(url);
}

function passageIdentity(passage) {
  return passage.receipt ?? passage.documentId;
}

function verifiedPassageRow(passage, [identity, field, role, position, expectedUrl]) {
  if (passageIdentity(passage) !== identity || role && (passage.filingRole ?? passage.role) !== role) return false;
  const rows = Array.isArray(passage.verifiedRows) ? passage.verifiedRows.filter(row => row.field === field)
    : [passage.verifiedRows?.[field]].filter(Boolean).map(row => ({
      ...row, url: row.anchor && passage.url + '#:~:text=' + encodeURIComponent(row.anchor),
    }));
  return rows.some(row => (!expectedUrl || row.url === expectedUrl) && officialRowIdentity(row.url) === identity &&
    (sheetPosition(position) ? row.sheet === position.sheet && row.range === position.range &&
      passage.locations.some(location => location.sheet === row.sheet && location.range === row.range)
      : pdfPosition(position) ? row.page === position.page && row.question === position.question && row.section === position.section &&
      new URL(row.url).hash === `#page=${row.page}` && passage.locations.some(location => location.page === row.page &&
        location.question === row.question && location.section === row.section)
      : typeof row.xpath === 'string' && (!position || row.xpath === position) && passage.locations.some(location => location.xpath === row.xpath)));
}

async function searchCase(origin, {question, asOf, search}) {
  const url = `${origin}/Key-Disclosure-Points/api/${search.kind}-search`;
  const request = {
    method: 'POST', headers: {Origin: origin, 'Content-Type': 'application/json'},
    body: JSON.stringify({question, asOf}), redirect: 'error', signal: AbortSignal.timeout(30_000),
  };
  const retryDelays = [400, 1_000, 2_000, 4_000];
  let response = await fetch(url,request);
  let busyRetries = 0;
  for (const wait of retryDelays) {
    if (response.status !== 429) break;
    await response.body?.cancel();
    await delay(wait);
    busyRetries++;
    response = await fetch(url,request);
  }
  if (!response.ok) throw new Error(`Search returned HTTP ${response.status}`);
  const result = await response.json();
  const {passages} = result;
  if (!Array.isArray(passages) || passages.length > 20 || !digest.test(result.fingerprint) ||
      passages.some((row, index) => row.rank !== index + 1 || !Array.isArray(row.locations) ||
        row.requestedSource && (search.kind !== 'event' || row.requestedSource.authority !== 'KIND' ||
          row.requestedSource.publishedOn !== row.publishedOn || !receiptNumber.test(row.requestedSource.receipt) ||
          !Array.isArray(row.requestedSource.locations) || !Array.isArray(row.requestedSource.verifiedRows) ||
          row.requestedSource.verifiedRows.some(proof => officialRowReceipt(proof.url) !== row.requestedSource.receipt)))) {
    throw new Error('Search response is missing valid ranked candidates.');
  }
  const displayed = passages.map(row => row.requestedSource ? {...row,...row.requestedSource} : row);
  const selected = displayed.filter(row => row.selected);
  const ranksFor = list => search.required.map(group =>
    list.find(row => group.some(target => verifiedPassageRow(row, target)))?.rank ?? null);
  const ranks = ranksFor(displayed);
  const selectedRanks = ranksFor(selected);
  const violations = displayed.filter(row => (search.forbiddenReceipts ?? []).includes(passageIdentity(row)) ||
    row.publishedOn > result.asOf || row.revisionOn > result.asOf).map(passageIdentity);
  const expectedState = search.state ?? (search.required.length ? 'evidence' : undefined);
  const failures = [];
  if (expectedState && result.state !== expectedState) failures.push('search_state');
  if (asOf && result.asOf !== asOf) failures.push('search_cutoff');
  if (search.asOfMinute !== undefined && result.asOfMinute !== search.asOfMinute) failures.push('search_publication_minute');
  if (result.asOfMinute && displayed.some(row => row.authority !== 'KIND' || !publicationMinute.test(row.publishedAt) ||
      row.publishedOn === result.asOf && row.publishedAt > result.asOfMinute)) failures.push('search_intraday_publication_scope');
  if (result.refresh !== 'current') failures.push('previous_search_snapshot');
  if (violations.length) failures.push('search_publication_or_receipt_scope');
  if (selectedRanks.includes(null)) failures.push('required_row_not_selected');
  if (!search.required.length && selected.length) failures.push('selected_without_verified_target');
  if (search.unavailable?.some(claim => !(result.unavailable ?? []).includes(claim))) failures.push('unconfirmed_claim');
  if (search.choices && [...search.choices].sort().join(',') !== (result.choices ?? []).map(row => row.receipt).sort().join(',')) {
    failures.push('search_choices');
  }
  return {kind: search.kind, state: result.state, asOf: result.asOf, ...(result.asOfMinute && {asOfMinute:result.asOfMinute}), fingerprint: result.fingerprint,
    ranks, selectedRanks, contextCount: selected.length, elapsedMs: result.elapsedMs, ...(busyRetries ? {busyRetries} : {}),
    candidates: displayed.map(({id, rank, receipt, documentId, publishedOn, selected}) => ({id, rank, receipt, documentId, publishedOn, selected})),
    violations: [...new Set(violations)], failures};
}

async function loadAnswerPath() {
  const {outputFiles} = await build({stdin: {
    contents: `
      export {chatQuery, searchDisclosureLibrary} from "./src/disclosure-library";
      export {reviewDisclosureDecision} from "./src/disclosure-decisions";
      export {collectedRevisionQuery, findInquiryFollowUpEvidence, findRevisionEvidence, inquiryReviewMode, parseRevisionSnapshot} from "./src/revision-review";
      export {inquiryReceiptReport, revisionReviewReport} from "./src/revision-review-report";
    `,
    resolveDir: fileURLToPath(root),
  }, bundle: true, write: false, platform: 'node', format: 'esm'});
  return import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'));
}

async function loadRevisionAnswerSnapshot(origin, engine) {
  const reply = await fetch(`${origin}/Key-Disclosure-Points/data/disclosure-revisions.json`,
    {redirect:'error', signal:AbortSignal.timeout(30_000)});
  if (!reply.ok) throw new Error(`Revision snapshot returned HTTP ${reply.status}.`);
  return engine.parseRevisionSnapshot(await reply.json());
}

function revisionReportAnswer(engine, snapshot, {question, asOf, answer}) {
  const start = performance.now();
  const scope = engine.chatQuery(question, 'all');
  const decision = engine.reviewDisclosureDecision(scope, engine.searchDisclosureLibrary(question));
  const query = engine.collectedRevisionQuery(scope, decision);
  const matches = query ? engine.findRevisionEvidence(snapshot, query) : [];
  const reply = query?.inquiryReceipt ? engine.findInquiryFollowUpEvidence(snapshot, query) : undefined;
  const state = !query ? 'different_answer_path' : reply || matches.length === 1 ? 'evidence'
    : matches.length > 1 ? 'choose_revision' : 'unconfirmed';
  const report = reply ? engine.inquiryReceiptReport(reply.item, reply.report, engine.inquiryReviewMode(question,true))
    : matches.length === 1 ? engine.revisionReviewReport(matches[0], snapshot, {
    asOf:query.asOf, stale:false, inquiryMode:engine.inquiryReviewMode(question),
  }) : '';
  const unescape = text => text.replace(/\\([\\`*_{}[\]<>!~|&])/gu,'$1');
  const proofBlocks = [...report.matchAll(/^- \[[^\n]+\]\(<([^<>\n]+)>\)\n  - 발췌 · ([^\n]+)\n  - 위치 · ([^\n]+)/gmu)]
    .map(([,url,excerpt,xpath]) => ({url, excerpt:unescape(excerpt), xpath:unescape(xpath)}));
  const text = unescape(report);
  const hasProof = item => proofBlocks.some(proof => proof.excerpt.includes(item.text) &&
    (!item.xpath || proof.xpath === item.xpath) && (!item.url || item.url === proof.url) &&
    (!item.receipt || officialRowReceipt(proof.url) === item.receipt));
  const facts = answer.required.map(item => text.includes(item.text));
  const citations = answer.required.flatMap(item => item.noCitation
    ? [!hasProof(item) && text.split('\n').some(line => line.includes(item.text) && !line.includes('https://'))]
    : item.receipt || item.url ? [hasProof(item)] : []);
  const violations = [...report.matchAll(/\]\(<(https:\/\/dart\.fss\.or\.kr\/[^<>\n]+)>\)/gmu)].flatMap(([,url]) => {
    const receipt = new URL(url).searchParams.get('rcpNo');
    if (!receiptNumber.test(receipt)) return [];
    const publishedOn = `${receipt.slice(0,4)}-${receipt.slice(4,6)}-${receipt.slice(6,8)}`;
    return (answer.forbiddenReceipts ?? []).includes(receipt) || asOf && publishedOn > asOf ? [receipt] : [];
  });
  const choices = reply ? [reply.report.receipt] : matches.map(item => item.receipt).sort();
  const failures = [];
  if (state !== answer.state || answer.choices && choices.join(',') !== [...answer.choices].sort().join(',')) failures.push('answer_revision_state');
  if (facts.includes(false)) failures.push('answer_fact');
  if (citations.includes(false)) failures.push('answer_citation');
  if (asOf && (scope.cutoff.state !== 'dated' || scope.cutoff.date !== asOf)) failures.push('answer_cutoff');
  if (violations.length) failures.push('answer_publication_or_receipt_scope');
  if (answer.forbiddenText?.some(term => text.includes(term))) failures.push('unsupported_answer_text');
  return {kind:'revision_report', state, facts, citations, violations:[...new Set(violations)], choices,
    elapsedMs:Math.round(performance.now() - start), failures};
}

function answerCase(engine, {question, asOf, answer}) {
  const start = performance.now();
  const {chatQuery, searchDisclosureLibrary, reviewDisclosureDecision} = engine;
  const query = chatQuery(question, 'all');
  const decision = reviewDisclosureDecision(query, searchDisclosureLibrary(question));
  const details = decision?.details ?? [];
  const sources = detail => [detail.source, detail.alternative].filter(Boolean);
  const textMatches = (detail, item) => (!item.label || detail.label === item.label) && detail.text.includes(item.text);
  const facts = answer.required.map(item => details.some(detail => textMatches(detail, item)));
  const citations = answer.required.flatMap(item => {
    if (!item.noCitation && !item.receipt && !item.url) return [];
    return [details.some(detail => textMatches(detail, item) && (item.noCitation ? !sources(detail).length
      : (item.primary ? [detail.source].filter(Boolean) : sources(detail)).some(source => (!item.receipt || officialRowReceipt(source.url) === item.receipt && source.excerpt?.trim()) &&
        (!item.url || item.url === source.url) && (!item.xpath || item.xpath === source.xpath) &&
        (!item.cell || source.excerpt?.trim() && item.cell.sheet === source.sheet && item.cell.range === source.range))))];
  });
  const allLinks = [...details.flatMap(sources), ...(decision?.ruleSources ?? [])];
  const violations = allLinks.flatMap(source => {
    const fundingNotice = fundingNoticeRows.get(source.url);
    if (fundingNotice) return (answer.forbiddenReceipts ?? []).includes(fundingNotice.documentId) || asOf && fundingNotice.publishedOn > asOf
      ? [fundingNotice.documentId] : [];
    const gazette = source.url === coverageGazette.attachment.url ? coverageGazette.attachment :
      source.url === kyongboGazetteRule.source.url ? {...coverageGazette.article,publishedOn:coverageGazette.publishedOn} : undefined;
    if (gazette) return (answer.forbiddenReceipts ?? []).includes(gazette.documentId) || asOf && gazette.publishedOn > asOf
      ? [gazette.documentId] : [];
    const englishRule = englishRulePages.get(source.url);
    if (englishRule) return (answer.forbiddenReceipts ?? []).includes(englishRule) || asOf && englishRules.publishedOn > asOf
      ? [englishRule] : [];
    const attachment = coverage.attachments.find(item => item.url === source.url);
    if (attachment) return (answer.forbiddenReceipts ?? []).includes(attachment.documentId) || asOf && attachment.publishedOn > asOf
      ? [attachment.documentId] : [];
    const receipt = officialRowReceipt(source.url) ?? new URL(source.url).searchParams.get('rcpNo');
    if (!receiptNumber.test(receipt)) return [];
    const publishedOn = `${receipt.slice(0, 4)}-${receipt.slice(4, 6)}-${receipt.slice(6, 8)}`;
    return (answer.forbiddenReceipts ?? []).includes(receipt) || asOf && publishedOn > asOf ? [receipt] : [];
  });
  const content = [decision?.title, ...details.map(detail => detail.text)].join('\n');
  const failures = [];
  if (!decision || facts.includes(false)) failures.push('answer_fact');
  if (citations.includes(false)) failures.push('answer_citation');
  if (asOf && (query.cutoff.state !== 'dated' || query.cutoff.date !== asOf)) failures.push('answer_cutoff');
  if (violations.length) failures.push('answer_publication_or_receipt_scope');
  if (answer.forbiddenText?.some(value => content.includes(value))) failures.push('unsupported_answer_text');
  return {facts, citations, violations: [...new Set(violations)], elapsedMs: Math.round(performance.now() - start), failures};
}

const rate = (count, total) => total ? Number((count / total).toFixed(4)) : null;
const countTrue = items => items.filter(Boolean).length;

function searchMetrics(rows) {
  const supported = rows.filter(row => row.ranks.length);
  const ranksAt = (ranks, k) => ranks.filter(rank => rank !== null && rank <= k);
  const byK = Object.fromEntries([5, 20].map(k => {
    const ranks = supported.map(row => ranksAt(row.ranks, k));
    return [k, {hitRate: rate(ranks.filter(row => row.length).length, ranks.length),
      recall: rate(ranks.flat().length, supported.flatMap(row => row.ranks).length),
      mrr: rate(ranks.reduce((sum, row) => sum + (row.length ? 1 / Math.min(...row) : 0), 0), ranks.length),
      complete: ranks.filter((row, index) => row.length === supported[index].ranks.length).length}];
  }));
  const latencies = rows.map(row => row.elapsedMs).sort((a, b) => a - b);
  return {queries: rows.length, supported: supported.length, byK,
    selectedComplete: supported.filter(row => row.selectedRanks.every(Boolean)).length,
    unsupported: rows.length - supported.length, unsupportedWithoutSelection: rows.filter(row => !row.ranks.length && !row.contextCount).length,
    p95Ms: latencies[Math.ceil(latencies.length * 0.95) - 1] ?? null, maxMs: latencies.at(-1) ?? null};
}

const [suitePath, portArgument = '4175', baselinePath] = process.argv.slice(2);
const port = Number(portArgument);
if (!suitePath || !Number.isInteger(port) || port < 1024 || port > 65535 || process.argv.length > 5) {
  throw new Error('Usage: node scripts/evaluate-public-review.mjs .local/suite.json [port] [.local/baseline.json]');
}
const raw = await readLocal(suitePath);
const suiteSha256 = createHash('sha256').update(raw).digest('hex');
const cases = validateSuite(JSON.parse(raw.replace(/^\uFEFF/, '')));
const baseline = baselinePath && JSON.parse((await readLocal(baselinePath)).replace(/^\uFEFF/, ''));
if (baseline && (baseline.schemaVersion !== 1 || baseline.suiteSha256 !== suiteSha256 ||
    !Array.isArray(baseline.results) || baseline.results.length !== cases.length ||
    cases.some((item, index) => baseline.results[index].id !== item.id))) {
  throw new Error('Baseline must use the same evaluation suite and report schema.');
}
const engine = cases.some(item => item.answer) ? await loadAnswerPath() : undefined;
const origin = `http://127.0.0.1:${port}`;
const revisionSnapshot = cases.some(item => item.answer?.kind === 'revision_report')
  ? await loadRevisionAnswerSnapshot(origin, engine) : undefined;
const results = [];
for (const item of cases) {
  const row = {id: item.id};
  if (item.search) {
    try {
      row.search = await searchCase(origin, item);
    } catch (error) {
      row.searchError = error.message;
    }
  }
  if (item.answer) {
    try {
      row.answer = item.answer.kind === 'revision_report'
        ? revisionReportAnswer(engine, revisionSnapshot, item) : answerCase(engine, item);
    } catch (error) {
      row.answerError = error.message;
    }
  }
  row.passed = !row.searchError && !row.answerError && !row.search?.failures.length && !row.answer?.failures.length;
  results.push(row);
}
const search = Object.fromEntries(kinds.map(kind => [kind, searchMetrics(results.flatMap(row => row.search?.kind === kind ? [row.search] : []))]));
const facts = results.flatMap(row => row.answer?.facts ?? []);
const citations = results.flatMap(row => row.answer?.citations ?? []);
const answer = {facts: countTrue(facts), requiredFacts: facts.length, citations: countTrue(citations), requiredCitations: citations.length};
const previous = new Map(baseline?.results.map(row => [row.id, row]));
const comparison = baseline && {
  improved: results.filter(row => row.passed && previous.get(row.id)?.passed === false).map(row => row.id),
  regressed: results.filter(row => !row.passed && previous.get(row.id)?.passed === true).map(row => row.id),
  changedIndex: kinds.filter(kind => results.some(row => row.search?.kind === kind &&
    previous.get(row.id)?.search?.fingerprint !== row.search.fingerprint)),
};
const report = {schemaVersion: 1, suiteSha256, cases: results.length, passed: results.filter(row => row.passed).length,
  search, answer, externalModelCalls: 0, ...(baseline && {comparison}), results};
console.log(JSON.stringify(report, null, 2));
if (report.passed !== report.cases) process.exitCode = 1;
