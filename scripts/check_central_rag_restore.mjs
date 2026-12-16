import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {performance} from 'node:perf_hooks';
import {createLocalCentralPostgres, setupLocalCentralPostgres} from './local_central_postgres.mjs';
import {readPreparedBatch, shaPattern} from './merger-rag/central-rag-batch.mjs';

const [batch, extra] = process.argv.slice(2);
if (!shaPattern.test(batch ?? '') || extra) throw new Error('Provide the prepared development RAG batch ID');
const approved = JSON.parse(await readFile('.local/task01/approved-target.json','utf8'));
const workspace = approved.workspace_id;
const {manifest,versions,passages} = await readPreparedBatch(batch,workspace);
execFileSync(process.execPath,['scripts/merger-rag/central-rag-sql.mjs',batch,'--recovery']);

const recovery = join('.local/central-rag',batch,'recovery');
const read = filename => readFile(join(recovery,filename),'utf8');
const parts = JSON.parse(await read('parts.json'));
const viewer = 'ddddd000-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const outsider = 'ddddd000-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const elapsed = performance.now();
const db = createLocalCentralPostgres();
try {
  await setupLocalCentralPostgres(db);
  await db.query('insert into auth.users values ($1),($2)',[viewer,outsider]);
  await db.query("insert into public.kdp_workspaces(id,slug,name) values ($1,'local-rag-recovery','Local recovery rehearsal')",[workspace]);
  await db.query("insert into public.kdp_workspace_members(workspace_id,user_id,member_role) values ($1,$2,'viewer')",[workspace,viewer]);
  await db.exec('set role service_role');
  await db.exec(await read('begin.sql'));
  const publish = await read('publish.sql');
  await assert.rejects(db.exec(publish),/RAG batch is incomplete or manifest differs/u);
  for (const part of parts) {
    assert.match(part.file,/^\d{3,}-(versions|passages)\.sql$/u);
    const sql = await read(part.file);
    assert.equal(Buffer.byteLength(sql),part.bytes);
    assert.equal((await db.exec(sql))[0].rows[0].inserted,part.rows);
  }
  await db.exec(await read('begin.sql'));
  assert.equal((await db.exec(await read(parts.at(-1).file)))[0].rows[0].inserted,0);
  await db.exec(publish);
  await db.exec('reset role');

  const rules = new Map(versions.map(row => [row.version_id,row]));
  const samples = ['regulation','ckd','hold','kb','precedent'].map(scope => {
    const match = passages.find(row => {
      const version = rules.get(row.version_id);
      return row.embedding && (version.company_id ?? version.kind) === scope;
    });
    assert.ok(match,`Missing recovery sample ${scope}`);
    return match;
  });
  const ruleDate = manifest.checked;
  await db.exec('set role authenticated');
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[viewer]);
  const restored = await db.query(`select b.manifest_sha256,b.version_count,b.passage_count,
    (select count(*)::int from public.kdp_rag_passages where embedding is not null) as embedded
    from public.kdp_rag_batches b where b.workspace_id=$1 and active`,[workspace]);
  const embeddings = passages.filter(row=>row.embedding).length;
  assert.deepEqual(restored.rows,[{manifest_sha256:manifest.manifest,version_count:versions.length,passage_count:passages.length,embedded:embeddings}]);
  const readCoverage = async () => (await db.query('select * from public.kdp_rag_coverage_summary($1,$2)',[workspace,batch])).rows;
  const coverage = await readCoverage();
  assert.deepEqual(coverage.map(row=>row.scope),['ckd','hold','kb','precedent','regulation']);
  assert.equal(coverage.reduce((total,row)=>total+row.version_count,0),versions.length);
  assert.equal(coverage.reduce((total,row)=>total+row.passage_count,0),passages.length);
  for (const sample of samples) {
    const version = rules.get(sample.version_id);
    const bytes = Buffer.from(sample.embedding,'base64');
    const sent = (await db.query('select extensions.vector_send(embedding) vector from public.kdp_rag_passages where passage_id=$1',[sample.passage_id])).rows[0].vector;
    const reconstructed = Buffer.from(sent);
    assert.equal(reconstructed.readUInt16BE(0),384);
    // pgvector serializes the length and a reserved field before the big-endian floats.
    assert.deepEqual(reconstructed.subarray(4),Buffer.from(bytes).swap32());
    const embedding = `[${Array.from({length:384},(_,index)=>bytes.readFloatLE(index*4)).join(',')}]`;
    const nearest = await db.query(`select passage_id,source_sha256,source_url,location
      from public.kdp_search_disclosure_rag_scoped($1,'',$2,$3,$4,$5,p_version=>$6,
        p_embedding=>$7::extensions.vector,p_limit=>20) where passage_id=$8`,
      [workspace,ruleDate,version.kind,version.company_id,version.receipt,version.version_id,embedding,sample.passage_id]);
    const {passage_id,source_sha256,source_url,location} = sample;
    assert.deepEqual(nearest.rows,[{passage_id,source_sha256,source_url,location}]);
  }
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[outsider]);
  assert.equal((await db.query('select count(*)::int as n from public.kdp_rag_passages')).rows[0].n,0);
  assert.deepEqual(await readCoverage(),[]);
  await db.exec('reset role; set role anon');
  await assert.rejects(db.query('select version_id from public.kdp_rag_versions'),/permission denied/u);
  await assert.rejects(readCoverage(),/permission denied/u);
  console.log(JSON.stringify({versions:versions.length,passages:passages.length,embeddings,parts:parts.length,
    verifiedScopes:samples.length,elapsedSeconds:Math.round((performance.now()-elapsed)/1000),
    engine:'local PostgreSQL/pgvector',hostedAuth:false,storageObjectsReplayed:false}));
} finally {
  await db.close();
}
