// Local PostgreSQL/WASM check. Supabase Auth/Storage tables below are fixtures;
// this does NOT verify hosted Auth, Storage HTTP, advisors, or two physical PCs.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import {createLocalCentralPostgres, setupLocalCentralPostgres} from './local_central_postgres.mjs';
const db = createLocalCentralPostgres();
let passed = 0;
async function test(name, fn) {
  await fn(); passed++; console.log(`PASS ${name}`);
}
async function rejected(sql, pattern) {
  await assert.rejects(db.exec(sql), pattern);
}
async function asUser(user, fn) {
  await db.exec(`set role authenticated; set request.jwt.claim.sub = '${user}'`);
  try { await fn(); } finally { await db.exec('reset role'); }
}
const ws='11111111-1111-4111-8111-111111111111';
const other='22222222-2222-4222-8222-222222222222';
const user='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const viewer='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const outsider='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const source='33333333-3333-4333-8333-333333333333';
const doc='44444444-4444-4444-8444-444444444444';
const version='55555555-5555-4555-8555-555555555555';
const file='66666666-6666-4666-8666-666666666666';
const hash='a'.repeat(64);
const object=`${ws}/originals/${doc}/${version}/${hash}.pdf`;
try {
  await test('all migrations execute in PostgreSQL',()=>setupLocalCentralPostgres(db));
  await test('complete file identity FK has a covering index',async()=>{
    const r=await db.query("select indexdef from pg_indexes where schemaname='public' and indexname='kdp_files_version_identity_idx'");
    assert.equal(r.rows.length,1);
    assert.match(r.rows[0].indexdef,/\(workspace_id, document_version_id, sha256, byte_length\)/);
  });
  await test('hosted SQL verification script executes and rolls back fixtures',async()=>{
    await db.exec(await readFile(resolve('scripts/check_hosted_central.sql'),'utf8'));
    assert.equal((await db.query('select count(*)::int n from auth.users')).rows[0].n,0);
    assert.equal((await db.query('select count(*)::int n from public.kdp_workspaces')).rows[0].n,0);
  });
  await test('intake access and missing object checks roll back fixtures', async()=>{
    await db.exec(await readFile(resolve('scripts/check_hosted_intake.sql'),'utf8'));
    assert.equal((await db.query('select count(*)::int n from public.kdp_intake_entries')).rows[0].n,0);
    assert.equal((await db.query('select count(*)::int n from public.kdp_intake_notes')).rows[0].n,0);
    assert.equal((await db.query('select count(*)::int n from public.kdp_reference_sites')).rows[0].n,0);
  });
  await db.exec(`
    insert into auth.users values ('${user}'),('${viewer}'),('${outsider}');
    insert into public.kdp_workspaces(id,slug,name) values ('${ws}','test-a','Fixture A'),('${other}','test-b','Fixture B');
    insert into public.kdp_workspace_members(workspace_id,user_id,member_role) values
      ('${ws}','${user}','editor'),('${ws}','${viewer}','viewer'),('${other}','${outsider}','owner');
    insert into public.kdp_sources(workspace_id,id,source_url,rights_status,transfer_approved,approved_by,approved_at)
      values ('${ws}','${source}','https://dart.fss.or.kr/test','permitted',true,'local-fixture',now());
    insert into public.kdp_documents(workspace_id,id,source_id,legacy_identity,title,document_type)
      values ('${ws}','${doc}','${source}','fixture','Fixture only','regulation');
    insert into public.kdp_document_versions(workspace_id,id,document_id,sha256,byte_length,version_label)
      values ('${ws}','${version}','${doc}','${hash}',100,'fixture');
    insert into public.kdp_document_files(workspace_id,id,document_version_id,bucket_id,object_path,sha256,byte_length,mime_type)
      values ('${ws}','${file}','${version}','kdp-dev-originals','${object}','${hash}',100,'application/pdf');
  `);
  await test('intake PDF only opens to members after an immutable object is registered', async()=>{
    const intake='77777777-7777-4777-8777-777777777777';
    const privateIntake='88888888-8888-4888-8888-888888888888';
    const candidate=`${ws}/intake/${intake}.pdf`;
    const privatePath=`${ws}/intake/${privateIntake}.pdf`;
    const holding='99999999-9999-4999-8999-999999999999';
    await db.exec('begin');
    try {
      await db.exec(`insert into auth.users values ('${holding}');
        insert into public.kdp_workspace_members(workspace_id,user_id,member_role,intake_company_id)
        values ('${ws}','${holding}','editor','hold');`);
      await asUser(user, async()=>{
        await db.exec(`insert into public.kdp_intake_entries(workspace_id,id,kind,title,company_id,rights_basis,sha256,byte_length)
          values ('${ws}','${intake}','pdf','Fixture','all','fixture','${hash}',100),
                 ('${ws}','${privateIntake}','pdf','Fixture','ckd','fixture','${hash}',100)`);
        await db.exec(`insert into storage.objects(bucket_id,name,metadata)
          values ('kdp-dev-originals','${candidate}','{"size":100}'),
                 ('kdp-dev-originals','${privatePath}','{"size":100}')`);
        await db.exec(`update public.kdp_intake_entries set stored_at=now() where id in ('${intake}','${privateIntake}')`);
      });
      await asUser(holding, async()=>{
        const result = await db.query(`select name from storage.objects where name in ('${candidate}','${privatePath}')`);
        assert.deepEqual(result.rows,[{name:candidate}]);
        assert.equal((await db.query(`select stored_at from public.kdp_intake_entries where id='${privateIntake}'`)).rows.length,0);
      });
      await asUser(viewer, async()=>{
        const result = await db.query(`select name from storage.objects where name='${candidate}'`);
        assert.deepEqual(result.rows,[{name:candidate}]);
      });
      await asUser(outsider, async()=>assert.equal((await db.query(`select name from storage.objects where name='${candidate}'`)).rows.length,0));
    } finally {await db.exec('rollback');}
  });
  await test('all development tables enable RLS', async()=>{
    const r=await db.query("select count(*)::int n from pg_tables where schemaname='public' and tablename like 'kdp_%' and not rowsecurity");
    assert.equal(r.rows[0].n,0);
  });
  await test('central RAG transfer preserves signed binary32 components', async()=>{
    const vectorBytes=Buffer.alloc(384*4);
    const sample=[0.25,-0.125,2**-25,-(2**-25),0.03125];
    sample.forEach((value,index)=>vectorBytes.writeFloatLE(value,index*4));
    const decoded=await db.query('select kdp_private.kdp_decode_rag_vector($1)::text as value',[vectorBytes.toString('base64')]);
    assert.deepEqual(JSON.parse(decoded.rows[0].value).map(Math.fround),[...sample,...Array(384-sample.length).fill(0)]);
    await rejected("select kdp_private.kdp_decode_rag_vector('AAAA')",/Invalid RAG vector length/);
  });
  await test('central RAG applies fiscal period and verified same-day KIND time before ranking',async()=>{
    await db.exec(`begin;
      insert into public.kdp_rag_batches(workspace_id,batch_id,checked_on,embedding_model,version_count,passage_count,manifest_sha256,active)
      values ('${ws}','${hash}','2026-10-22','fixture',5,5,'${hash}',true);
      insert into public.kdp_rag_versions(workspace_id,batch_id,version_id,series,kind,company_id,company_name,receipt,title,
        published_on,available_on,checked_through,source_url,details,row_sha256)
      select '${ws}','${hash}','filing:'||receipt,'filing:ckd','filing','ckd','종근당',receipt,'반기보고서',
        published::date,published::date,'2026-10-22','https://dart.fss.or.kr',
        jsonb_build_object('authority',authority,'published_at',minute,'period_end',period),'${hash}'
      from (values ('20261022000386','2026-10-22','KIND','15:41','2026-06-30'),
        ('20261022000682','2026-10-22','KIND','17:26','2026-06-30'),('20261022000721','2026-10-22','KIND','17:46','2026-06-30'),
        ('20261022000500','2026-10-22','DART',null,'2026-06-30'),('20260814003547','2026-08-14','DART',null,'2025-06-30'))
        entries(receipt,published,authority,minute,period);
      insert into public.kdp_rag_passages(workspace_id,batch_id,passage_id,version_id,title,body,content_kind,source_url,source_sha256,location,row_sha256)
      select workspace_id,batch_id,version_id||':row',version_id,'자기주식','자기주식 보유행','excerpt',source_url,'${hash}',
         jsonb_build_object('period_end',details->>'period_end','xpath','/html/body/p'),'${hash}' from public.kdp_rag_versions where batch_id='${hash}'`);
    try {
      const receipts = async (period, clock, pinned) => (await db.query(`select receipt from public.kdp_search_disclosure_rag_scoped(
        '${ws}','자기주식','2026-10-22','filing','ckd',p_receipt=>$3,p_period_end=>$1,p_kind_clock=>$2) order by receipt`,
        [period,clock,pinned])).rows.map(row=>row.receipt);
      await asUser(viewer,async()=>{
        assert.deepEqual(await receipts('2026-06-30','17:26',null),['20261022000386','20261022000682']);
        assert.deepEqual(await receipts('2026-06-30','17:25','20261022000682'),[]);
        assert.deepEqual(await receipts('2026-06-30','17:46','20261022000500'),[]);
        assert.deepEqual(await receipts('2025-06-30','15:41',null),['20260814003547']);
        assert.deepEqual(await receipts('2026-06-30','25:00',null),[]);
        assert.deepEqual(await receipts('2026-06-30',null,'20261022000500'),['20261022000500']);
        assert.equal((await db.query(`select count(*)::int as n from public.kdp_search_disclosure_rag(
          '${ws}','자기주식','2026-10-22','filing','ckd')`)).rows[0].n,5);
      });
      await asUser(outsider,async()=>assert.deepEqual(await receipts('2026-06-30','17:26',null),[]));
      const groups = ['DART','KIND'].flatMap(authority => ['ckd','hold','kb'].map(company => ({
        authority,company,listed:2,candidates:company === 'ckd' && authority === 'KIND' ? 2 : 0,
        excluded:company === 'ckd' && authority === 'KIND' ? 1 : 0,indexed:company === 'ckd' && authority === 'KIND' ? 1 : 0,
      })));
      const cohort = [{authority:'KIND',company:'ckd',receipt:'20261022000682',published:'2026-10-22',excluded:false},
        {authority:'KIND',company:'ckd',receipt:'20261022007999',published:'2026-10-22',excluded:true}];
      const saveAudit = `select kdp_private.kdp_record_rag_filing_audit($1,$2,$3,'2026-01-01','2026-10-22',now()-interval '1 second',
        $4,$5::jsonb,$6::jsonb) as saved`;
      const readAudit = () => db.query('select portal_groups from public.kdp_rag_filing_audits');
      const args = [ws,hash,hash,hash,JSON.stringify(groups),JSON.stringify(cohort)];
      assert.equal((await db.query(saveAudit,args)).rows[0].saved,true);
      assert.equal((await db.query(saveAudit,args)).rows[0].saved,false);
      await asUser(viewer,async()=>assert.deepEqual((await readAudit()).rows,[{portal_groups:groups}]));
      await asUser(outsider,async()=>assert.equal((await readAudit()).rows.length,0));
      await db.exec('savepoint wrong_count');
      const wrong = groups.map(group => group.indexed ? {...group,indexed:2} : group);
      await assert.rejects(db.query(saveAudit,[...args.slice(0,4),JSON.stringify(wrong),args[5]]),/counts differ/u);
      await db.exec('rollback to savepoint wrong_count');
    } finally { await db.exec('rollback'); }
    assert.equal((await db.query("select has_table_privilege('anon','public.kdp_rag_filing_audits','select') as allowed")).rows[0].allowed,false);
    assert.equal((await db.query(`select has_function_privilege('anon',
      'public.kdp_search_disclosure_rag_scoped(uuid,text,date,text,text,text,text,text,text,extensions.vector,integer,date,text)','execute') as allowed`)).rows[0].allowed,false);
  });
  await test('a verified unchanged rule set extends only the active regulatory coverage',async()=>{
    await db.exec(`begin;
      insert into public.kdp_rag_batches(workspace_id,batch_id,checked_on,embedding_model,version_count,passage_count,manifest_sha256,active)
      values ('${ws}','${hash}',(now() at time zone 'Asia/Seoul')::date-1,'fixture',1,1,'${hash}',true);
      insert into public.kdp_rag_versions(workspace_id,batch_id,version_id,series,kind,title,
        published_on,available_on,effective_on,checked_through,source_url,details,row_sha256)
      values ('${ws}','${hash}','rule-test','test','regulation','검증 규정','2024-01-01','2024-01-01','2024-01-01',
        (now() at time zone 'Asia/Seoul')::date-1,'https://www.law.go.kr','{}','${hash}');
      insert into public.kdp_rag_passages(workspace_id,batch_id,passage_id,version_id,title,body,content_kind,source_url,article,location,row_sha256)
      values ('${ws}','${hash}','rule-test:1','rule-test','검증 규정','공개 규정 원문','official_text','https://www.law.go.kr','1',
        '{"xpath":"/html/body/p"}','${hash}')`);
    try {
      const today = `(now() at time zone 'Asia/Seoul')::date`;
      const visible = () => db.query(`select checked_through::text from public.kdp_search_disclosure_rag(
        '${ws}','',${today},'regulation',p_series=>'test',p_article=>'1')`);
      await asUser(viewer,async()=>assert.equal((await visible()).rows.length,0));
      await db.exec('savepoint wrong_manifest');
      await rejected(`select * from kdp_private.kdp_record_rag_rule_check('${ws}','${hash}','${'b'.repeat(64)}',
        ${today},'${hash}',1,1,now())`,/does not match/);
      await db.exec('rollback to savepoint wrong_manifest');
      const ok = await db.query(`select recorded,checked_on::text from kdp_private.kdp_record_rag_rule_check(
        '${ws}','${hash}','${hash}',${today},'${hash}',1,1,now())`);
      assert.equal(ok.rows[0].recorded,true);
      await asUser(viewer,async()=>{
        assert.deepEqual((await visible()).rows,[{checked_through:ok.rows[0].checked_on}]);
        assert.equal((await db.query(`select count(*)::int as n from public.kdp_rag_rule_checks`)).rows[0].n,1);
      });
      await asUser(outsider,async()=>assert.equal((await visible()).rows.length,0));
      assert.equal((await db.query("select has_table_privilege('anon','public.kdp_rag_rule_checks','select') as allowed")).rows[0].allowed,false);
    } finally { await db.exec('rollback'); }
  });
  await test('member sees only own workspace',async()=>asUser(user,async()=>{
    const r=await db.query('select id from public.kdp_workspaces'); assert.deepEqual(r.rows,[{id:ws}]);
    assert.equal((await db.query('select * from public.kdp_workspace_members')).rows.length,1);
  }));
  await test('other workspace cannot read metadata',async()=>asUser(outsider,async()=>{
    assert.equal((await db.query('select * from public.kdp_document_files')).rows.length,0);
  }));
  await test('anon cannot select core tables',async()=>{
    await db.exec('set role anon');
    try { await rejected('select * from public.kdp_documents',/permission denied/); }
    finally { await db.exec('reset role'); }
  });
  await test('membership cannot be self-promoted',async()=>asUser(viewer,async()=>{
    await rejected("update public.kdp_workspace_members set member_role='owner'",/permission denied/);
  }));
  await test('client cannot approve transfer or metadata',async()=>asUser(user,async()=>{
    await rejected('update public.kdp_sources set transfer_approved=true',/permission denied/);
  }));
  await test('cross-workspace foreign key rejected',async()=>rejected(`
    insert into public.kdp_documents(workspace_id,id,source_id,legacy_identity,title,document_type)
    values('${other}','${doc}','${source}','cross','bad','bad')`,/foreign key/));
  await test('file hash/length must match parent version',async()=>rejected(`
    insert into public.kdp_document_files(workspace_id,id,document_version_id,bucket_id,object_path,sha256,byte_length,mime_type)
    values('${ws}','${source}','${version}','kdp-dev-originals','${ws}/originals/wrong','${hash}',101,'application/pdf')`,/foreign key/));
  await test('original path identity is immutable',async()=>rejected(
    "update public.kdp_document_files set object_path=object_path||'x'",/immutable_original_identity/));
  await test('version hash is immutable',async()=>rejected(
    `update public.kdp_document_versions set sha256='${'b'.repeat(64)}',revision=revision+1`,/immutable_version_identity/));
  await test('ready blocked before bytes and evidence verified',async()=>rejected(
    "update public.kdp_document_versions set processing_status='ready',revision=revision+1",/ready_requires/));
  await test('stale revision updates zero rows',async()=>{
    assert.equal((await db.query(`update public.kdp_documents set title='changed',revision=1 where workspace_id='${ws}' and id='${doc}' and revision=0 returning id`)).rows.length,1);
    assert.equal((await db.query(`update public.kdp_documents set title='stale',revision=1 where workspace_id='${ws}' and id='${doc}' and revision=0 returning id`)).rows.length,0);
  });
  await test('revision increment is required',async()=>rejected(
    "update public.kdp_documents set title='blind'",/revision_must_increment/));
  await test('viewer cannot upload staged original',async()=>asUser(viewer,async()=>{
    await rejected(`insert into storage.objects values ('kdp-dev-originals','${object}')`,/row-level security/);
  }));
  await test('editor can insert approved pre-registered path',async()=>asUser(user,async()=>{
    await db.exec(`insert into storage.objects values ('kdp-dev-originals','${object}')`);
    assert.equal((await db.query('select * from storage.objects')).rows.length,0);
  }));
  await test('unregistered storage path denied',async()=>asUser(user,async()=>{
    await rejected(`insert into storage.objects values ('kdp-dev-originals','${ws}/unexpected.pdf')`,/row-level security/);
  }));
  await test('unapproved source upload denied',async()=>{
    await db.exec('update public.kdp_sources set transfer_approved=false');
    try { await asUser(user,()=>rejected(`insert into storage.objects values ('kdp-dev-originals','${object}')`,/row-level security/)); }
    finally { await db.exec('update public.kdp_sources set transfer_approved=true'); }
  });
  await db.exec(`update public.kdp_document_files set verification_status='verified',verified_at=now()`);
  await test('member can read verified storage original',async()=>asUser(viewer,async()=>{
    assert.equal((await db.query('select * from storage.objects')).rows.length,1);
  }));
  await test('other workspace cannot read original',async()=>asUser(outsider,async()=>{
    assert.equal((await db.query('select * from storage.objects')).rows.length,0);
  }));
  await test('revoked transfer approval blocks storage read',async()=>{
    await db.exec('update public.kdp_sources set transfer_approved=false');
    try { await asUser(user,async()=>assert.equal((await db.query('select * from storage.objects')).rows.length,0)); }
    finally { await db.exec('update public.kdp_sources set transfer_approved=true'); }
  });
  await test('authenticated overwrite/delete denied',async()=>asUser(user,async()=>{
    assert.equal((await db.query("update storage.objects set name='replacement' returning name")).rows.length,0);
    assert.equal((await db.query('delete from storage.objects returning name')).rows.length,0);
    await rejected(`insert into storage.objects values ('kdp-dev-originals','${object}')`,/row-level security/);
  }));
  await test('unverified anchor still blocks ready',async()=>{
    await db.exec(`insert into public.kdp_evidence_spans(workspace_id,id,document_version_id,legacy_evidence_id,kind,exact_text,normalized_text_start)
      values('${ws}','${source}','${version}','fixture-anchor','text','fixture',0)`);
    await rejected("update public.kdp_document_versions set parser_version='fixture',processing_status='ready',revision=revision+1",/ready_requires/);
  });
  await test('verified original/evidence allows ready',async()=>{
    await db.exec(`update public.kdp_evidence_spans set verification_status='text_verified';
      update public.kdp_document_versions set parser_version='fixture',processing_status='ready',revision=revision+1`);
    assert.equal((await db.query('select processing_status from public.kdp_document_versions')).rows[0].processing_status,'ready');
  });
  const locationColumns = '(workspace_id,document_version_id,legacy_evidence_id,extractor_version,sha256,byte_length,location)';
  const location = '{"kind":"text","normalized_start":0,"normalized_end":7}';
  const insertLocation = (digest,payload) => `insert into public.kdp_evidence_locations ${locationColumns}
    values ('${ws}','${version}','fixture-anchor','kdp-locator-v1','${digest}',100,'${payload}')`;
  await test('stored location requires the exact original identity and known locator schema',async()=>{
    await rejected(insertLocation('b'.repeat(64),location),/foreign key/);
    await rejected(insertLocation(hash,'{"kind":"text","normalized_start":0,"normalized_end":7,"extra":true}'),/check constraint/);
    await db.exec(insertLocation(hash,location));
  });
  await test('location visible to viewer but not writable, anonymous or cross-workspace',async()=>{
    await asUser(viewer,async()=>{
      assert.equal((await db.query('select * from public.kdp_evidence_locations')).rows.length,1);
      await rejected('update public.kdp_evidence_locations set location=location',/permission denied/);
    });
    await asUser(outsider,async()=>assert.equal((await db.query('select * from public.kdp_evidence_locations')).rows.length,0));
    await db.exec('set role anon');
    try {await rejected('select * from public.kdp_evidence_locations',/permission denied/);}
    finally {await db.exec('reset role');}
  });
  await test('revoking source approval hides stored location without deleting it',async()=>{
    await db.exec('update public.kdp_sources set transfer_approved=false');
    try {await asUser(viewer,async()=>assert.equal((await db.query('select * from public.kdp_evidence_locations')).rows.length,0));}
    finally {await db.exec('update public.kdp_sources set transfer_approved=true');}
    assert.equal((await db.query('select * from public.kdp_evidence_locations')).rows.length,1);
  });
  await test('shared Gemini quota is service-only, member-scoped and capped at 15', async()=>{
    const reserve = id => "select public.kdp_reserve_shared_chat('" + ws + "','" + id + "') as reserved";
    await asUser(viewer, () => rejected(reserve(viewer), /permission denied/));
    await db.exec('set role anon');
    try { await rejected(reserve(viewer), /permission denied/); }
    finally { await db.exec('reset role'); }
    await db.exec('set role service_role');
    try {
      assert.deepEqual((await db.query(reserve(outsider))).rows, [{reserved:false}]);
      const attempts = await Promise.all(Array.from({length:17}, () => db.query(reserve(viewer))));
      assert.equal(attempts.filter(result => result.rows[0].reserved).length, 15);
      assert.deepEqual((await db.query('select requests from kdp_private.shared_chat_usage')).rows, [{requests:15}]);
    } finally { await db.exec('reset role'); }
  });
  console.log(JSON.stringify({passed,engine:'PGlite PostgreSQL fixture',hosted_supabase_verified:false}));
} finally { await db.close(); }
