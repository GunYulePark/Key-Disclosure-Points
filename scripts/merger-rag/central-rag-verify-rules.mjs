import {readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {readPreparedBatch} from './central-rag-batch.mjs';
import {compareRuleSnapshots, ruleSnapshotDigest} from './central-rag-rule-diff.mjs';
import {ruleSearchStatus} from './rule-search-status.mjs';

const [activeId, candidateId, ...extra] = process.argv.slice(2);
if (!activeId || !candidateId || extra.length)
  throw new Error('Use the current active batch ID followed by the freshly prepared comparison batch ID');
const approved = JSON.parse(await readFile('.local/task01/approved-target.json','utf8'));
if (approved.approved !== true || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/iu.test(approved.workspace_id ?? ''))
  throw new Error('Use the approved central development workspace');
const [active,candidate,status] = await Promise.all([
  readPreparedBatch(activeId,approved.workspace_id),readPreparedBatch(candidateId,approved.workspace_id),ruleSearchStatus(),
]);
const prepared = Date.parse(candidate.manifest.preparedAt);
const sourceTimes = [...status.rows.map(row=>row.sourceAt), ...status.references.map(row=>row.checkedAt)];
const issuePath = join('.local/central-rag',candidateId,'rule-review-required.json');
async function reviewRequired(state, data) {
  await writeFile(issuePath,JSON.stringify({state,checkedOn:status.today,active:activeId,candidate:candidateId,...data},null,2)+'\n');
  throw new Error(`Official rule review required. See ${issuePath}`);
}
if (candidate.manifest.checked !== status.today || !Number.isFinite(prepared) ||
    !status.rows.length || !status.references.some(row=>row.id === 'moj-electronic') ||
    status.rows.some(row=>row.state !== 'indexed' || row.sourceThrough !== status.today || row.indexThrough !== status.today) ||
    status.references.some(row=>row.state !== 'original_verified' || row.checkedThrough !== status.today || row.followupUnverified) ||
    sourceTimes.some(at=>!Number.isFinite(Date.parse(at)) || Date.parse(at) > prepared)) {
  const sources = status.rows.map(({id,title,state,sourceThrough,indexThrough,pendingCount,sourceAt})=>
    ({id,title,state,sourceThrough,indexThrough,pendingCount,sourceAt}));
  const references = status.references.map(({id,title,state,checkedThrough,checkedAt,followupUnverified})=>
    ({id,title,state,checkedThrough,checkedAt,followupUnverified}));
  await reviewRequired('refresh_or_rebuild_needed',{candidatePreparedAt:candidate.manifest.preparedAt,sources,references});
}

const sameRules = ruleSnapshotDigest(active);
const newlyChecked = ruleSnapshotDigest(candidate);
if (!sameRules.versions || !sameRules.passages || sameRules.digest !== newlyChecked.digest)
  await reviewRequired('verified_source_changes',{before:sameRules,after:newlyChecked,changes:compareRuleSnapshots(active,candidate)});

const quoted = value => `'${value.replaceAll("'","''")}'`;
const args = [approved.workspace_id,activeId,active.manifest.manifest,status.today,sameRules.digest].map(quoted);
const observed = new Date(Math.max(...sourceTimes.map(at=>Date.parse(at)))).toISOString();
const sql = `select * from kdp_private.kdp_record_rag_rule_check(${args.join(',')},${sameRules.versions},${sameRules.passages},${quoted(observed)});\n`;
const stamp = observed.replace(/[^0-9]/gu,'').slice(0,14);
const out = join('.local/central-rag',candidateId,`verify-rules-${stamp}.sql`);
await writeFile(out,sql);
console.log(JSON.stringify({state:'unchanged',checkedOn:status.today,observed,versions:sameRules.versions,
  passages:sameRules.passages,bytes:Buffer.byteLength(sql),sql:out}));
