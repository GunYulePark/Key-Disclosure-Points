import {readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {hash, readPreparedBatch} from './central-rag-batch.mjs';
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
if (candidate.manifest.checked !== status.today || !Number.isFinite(prepared) ||
    !status.rows.length || !status.references.some(row=>row.id === 'moj-electronic') ||
    status.rows.some(row=>row.state !== 'indexed' || row.sourceThrough !== status.today || row.indexThrough !== status.today) ||
    status.references.some(row=>row.state !== 'original_verified' || row.checkedThrough !== status.today || row.followupUnverified) ||
    sourceTimes.some(at=>!Number.isFinite(Date.parse(at)) || Date.parse(at) > prepared))
  throw new Error('Refresh all rule sources successfully, then prepare the comparison batch again');

function rules({versions,passages}) {
  const editions = versions.filter(row=>row.kind === 'regulation');
  const ids = new Set(editions.map(row=>row.version_id));
  const segments = passages.filter(row=>ids.has(row.version_id));
  // Source bytes, location and text must match. A renewed check date or re-encoding the same text does not alter the official source.
  const payload = [editions.map(({checked_through,row_sha256,...row})=>row),
    segments.map(({embedding,row_sha256,...row})=>row)];
  return {versions:editions.length, passages:segments.length, digest:hash(JSON.stringify(payload))};
}

const sameRules = rules(active);
const newlyChecked = rules(candidate);
if (!sameRules.versions || !sameRules.passages || sameRules.digest !== newlyChecked.digest)
  throw new Error('Rule source identity, edition, location or text changed. Review and publish the changed batch.');

const quoted = value => `'${value.replaceAll("'","''")}'`;
const args = [approved.workspace_id,activeId,active.manifest.manifest,status.today,sameRules.digest].map(quoted);
const observed = new Date(Math.max(...sourceTimes.map(at=>Date.parse(at)))).toISOString();
const sql = `select * from kdp_private.kdp_record_rag_rule_check(${args.join(',')},${sameRules.versions},${sameRules.passages},${quoted(observed)});\n`;
const stamp = observed.replace(/[^0-9]/gu,'').slice(0,14);
const out = join('.local/central-rag',candidateId,`verify-rules-${stamp}.sql`);
await writeFile(out,sql);
console.log(JSON.stringify({state:'unchanged',checkedOn:status.today,observed,versions:sameRules.versions,
  passages:sameRules.passages,bytes:Buffer.byteLength(sql),sql:out}));
