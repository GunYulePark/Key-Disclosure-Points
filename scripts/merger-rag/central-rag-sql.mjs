import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {readPreparedBatch, shaPattern} from './central-rag-batch.mjs';

const [batch, mode, parentId, ...extra] = process.argv.slice(2);
const recovery = mode === '--recovery';
const validMode = !mode || recovery && !parentId ||
  mode === '--reuse-from' && shaPattern.test(parentId ?? '') && parentId !== batch;
if (!shaPattern.test(batch ?? '') || !validMode || extra.length) {
  throw new Error('Use a prepared RAG batch ID, optionally with --recovery or --reuse-from <active batch ID>');
}
const directory = join('.local/central-rag',batch,recovery ? 'recovery' : '');
const path = name => join(directory,name);
const approved = JSON.parse(await readFile('.local/task01/approved-target.json','utf8'));
const workspace = approved.workspace_id;
if (approved.approved !== true || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/iu.test(workspace ?? ''))
  throw new Error('Invalid approved workspace');

const {manifest, versions, passages, versionHashes, passageHashes} = await readPreparedBatch(batch,workspace);
const parent = parentId ? await readPreparedBatch(parentId,workspace) : undefined;
const {checked,embeddingModel} = manifest;
if (parent && (parent.manifest.checked > checked || parent.manifest.embeddingModel !== embeddingModel))
  throw new Error('Use an active batch from the same embedding model and a prior source check');
const literal = value => `'${value.replaceAll("'","''")}'`;
const prefix = `select ${literal(workspace)}::uuid,${literal(batch)}`;

if (recovery) await mkdir(directory,{recursive:true});
await writeFile(path('begin.sql'),`insert into public.kdp_rag_batches
  (workspace_id,batch_id,checked_on,embedding_model,version_count,passage_count,manifest_sha256)
values (${literal(workspace)},${literal(batch)},${literal(checked)},${literal(embeddingModel)},
  ${versions.length},${passages.length},${literal(manifest.manifest)}) on conflict do nothing;\n`);

const versionFields = 'version_id text,series text,kind text,company_id text,company_name text,receipt text,title text,' +
  'published_on date,available_on date,effective_on date,checked_through date,source_url text,source_sha256 text,details jsonb,row_sha256 text';
const passageFields = 'passage_id text,version_id text,title text,body text,content_kind text,article text,source_url text,source_sha256 text,' +
  'location jsonb,embedding text,row_sha256 text';

const parts = [];
async function writeParts(table, fields, allRows, id, current, previous) {
  const names = fields.split(',').map(field=>field.split(' ')[0]);
  const columns = names.map(name=>name==='embedding' ? 'kdp_private.kdp_decode_rag_vector(r.embedding)' : `r.${name}`).join(',');
  const excluded = previous ? [...previous].filter(([id,sha]) => current.get(id) !== sha).map(([id]) => id) : [];
  const copyCount = previous ? previous.size - excluded.length : 0;
  async function writeReuse(ids, count, exclude) {
    const file = `${String(parts.length+1).padStart(3,'0')}-${table}-reuse.sql`;
    const list = `select 1 from jsonb_array_elements_text(${literal(ids)}::jsonb) eligible(id) where eligible.id=r.${id}`;
    const sql = `with parent as (select workspace_id,batch_id from public.kdp_rag_batches\n`+
      `  where workspace_id=${literal(workspace)} and batch_id=${literal(parentId)} and active\n`+
      `    and manifest_sha256=${literal(parent.manifest.manifest)}),\n`+
      `  copied as (insert into public.kdp_rag_${table} (workspace_id,batch_id,${names.join(',')})\n`+
      `  ${prefix},${names.map(name=>`r.${name}`).join(',')} from parent p join public.kdp_rag_${table} r using (workspace_id,batch_id)\n`+
      `  where ${exclude ? 'not ' : ''}exists (${list})\n`+
      `  on conflict do nothing returning 1)\n`+
      `select exists(select 1 from parent) as parent_matched,count(*)::int as inserted from copied;\n`;
    await writeFile(path(file),sql);
    parts.push({file,rows:count,bytes:Buffer.byteLength(sql),mode:'reuse'});
  }
  if (copyCount > 0) {
    const exclusion = JSON.stringify(excluded);
    if (Buffer.byteLength(exclusion) < 100_000) {
      await writeReuse(exclusion,copyCount,true);
    } else {
      // Copy unchanged rows in bounded groups even when the list of changes is large.
      let included = [];
      let size = 2;
      for (const [key,sha] of previous) {
        if (current.get(key) !== sha) continue;
        const serialized = JSON.stringify(key);
        const elementBytes = Buffer.byteLength(serialized) + 1;
        if (size + elementBytes >= 100_000 && included.length) {
          await writeReuse(`[${included.join(',')}]`,included.length,false);
          included = [];
          size = 2;
        }
        included.push(serialized);
        size += elementBytes;
      }
      if (included.length) await writeReuse(`[${included.join(',')}]`,included.length,false);
    }
  }
  const rows = copyCount ? allRows.filter(row => row.row_sha256 !== previous.get(row[id])) : allRows;
  let group = [];
  let bytes = 0;
  async function writeGroup() {
    if (!group.length) return;
    const data = `[${group.join(',')}]`;
    let tag = '$kdp_rag_data$';
    while (data.includes(tag)) tag = tag.replace(/\$$/u,'_$');
    const file = `${String(parts.length+1).padStart(3,'0')}-${table}.sql`;
    const sql = `with inserted as (insert into public.kdp_rag_${table} (workspace_id,batch_id,${names.join(',')})\n`+
      `  ${prefix},${columns} from jsonb_to_recordset(${tag}${data}${tag}::jsonb) as r(${fields})\n`+
      `  on conflict do nothing returning 1) select count(*)::int as inserted from inserted;\n`;
    await writeFile(path(file),sql);
    parts.push({file,rows:group.length,bytes:Buffer.byteLength(sql)});
    group = [];
    bytes = 0;
  }
  for (const row of rows) {
    const value = JSON.stringify(row);
    if (bytes + Buffer.byteLength(value) > 114_000) await writeGroup();
    group.push(value);
    bytes += Buffer.byteLength(value) + 1;
  }
  await writeGroup();
}
await writeParts('versions',versionFields,versions,'version_id',versionHashes,parent?.versionHashes);
await writeParts('passages',passageFields,passages,'passage_id',passageHashes,parent?.passageHashes);
await writeFile(path('publish.sql'),`select kdp_private.kdp_publish_rag_batch(${literal(workspace)},${literal(batch)});\n`);
await writeFile(path('parts.json'),JSON.stringify(parts,null,2)+'\n');
console.log(JSON.stringify({parts:parts.length,rows:parts.reduce((sum,part)=>sum+part.rows,0),
  reused:parts.filter(part=>part.mode==='reuse').reduce((sum,part)=>sum+part.rows,0),
  bytes:parts.reduce((sum,part)=>sum+part.bytes,0),maxPartBytes:Math.max(...parts.map(part=>part.bytes))}));
