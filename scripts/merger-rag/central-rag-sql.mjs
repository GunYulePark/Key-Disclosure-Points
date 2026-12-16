import {createHash} from 'node:crypto';
import {readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';

const [batch, reuseFlag, parentId, ...extra] = process.argv.slice(2);
const sha = /^[a-f0-9]{64}$/u;
if (!sha.test(batch ?? '') || reuseFlag && (reuseFlag !== '--reuse-from' || !sha.test(parentId ?? '') || parentId === batch || extra.length)) {
  throw new Error('Use the prepared RAG batch ID and optionally --reuse-from <current active batch ID>');
}
const path = name => join('.local/central-rag',batch,name);
const approved = JSON.parse(await readFile('.local/task01/approved-target.json','utf8'));
const workspace = approved.workspace_id;
if (approved.approved !== true || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/iu.test(workspace ?? ''))
  throw new Error('Invalid approved workspace');

function hash(value) {
  return createHash('sha256').update(value).digest('hex');
}

function hashes(rows, key) {
  let last = '';
  const all = new Map();
  for (const {row_sha256, ...payload} of rows) {
    const id = payload[key];
    if (!/^[A-Za-z0-9:_-]+$/u.test(id ?? '') || id <= last || row_sha256 !== hash(JSON.stringify(payload)))
      throw new Error('Unverified or unordered RAG row');
    all.set(id,row_sha256);
    last = id;
  }
  return all;
}

async function readBatch(id) {
  const read = name => readFile(join('.local/central-rag',id,name),'utf8').then(JSON.parse);
  const [manifest, versions, passages] = await Promise.all([read('manifest.json'),read('versions.json'),read('passages.json')]);
  if (manifest.workspace !== workspace || manifest.batch !== id ||
      versions.length !== manifest.versions || passages.length !== manifest.passages ||
      !/^\d{4}-\d{2}-\d{2}$/u.test(manifest.checked) ||
      id !== hash(`${manifest.checked}\n${manifest.embeddingModel}\n${manifest.manifest}`)) throw new Error('Invalid central RAG manifest');
  const versionHashes = hashes(versions,'version_id');
  const passageHashes = hashes(passages,'passage_id');
  if (hash([...versionHashes.values(),...passageHashes.values()].join('')) !== manifest.manifest) throw new Error('Central RAG manifest has changed');
  return {manifest, versions, passages, versionHashes, passageHashes};
}

const {manifest, versions, passages, versionHashes, passageHashes} = await readBatch(batch);
const parent = parentId ? await readBatch(parentId) : undefined;
const {checked,embeddingModel} = manifest;
if (parent && (parent.manifest.checked > checked || parent.manifest.embeddingModel !== embeddingModel))
  throw new Error('Use an active batch from the same embedding model and a prior source check');
const literal = value => `'${value.replaceAll("'","''")}'`;
const prefix = `select ${literal(workspace)}::uuid,${literal(batch)}`;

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
  const exclusion = JSON.stringify(excluded);
  // For a large replacement, use the ordinary payload path and avoid oversized SQL statements.
  const reuse = copyCount > 0 && Buffer.byteLength(exclusion) < 100_000;
  if (reuse) {
    const file = `${String(parts.length+1).padStart(3,'0')}-${table}-reuse.sql`;
    const sql = `with parent as (select workspace_id,batch_id from public.kdp_rag_batches\n`+
      `  where workspace_id=${literal(workspace)} and batch_id=${literal(parentId)} and active\n`+
      `    and manifest_sha256=${literal(parent.manifest.manifest)}),\n`+
      `  copied as (insert into public.kdp_rag_${table} (workspace_id,batch_id,${names.join(',')})\n`+
      `  ${prefix},${names.map(name=>`r.${name}`).join(',')} from parent p join public.kdp_rag_${table} r using (workspace_id,batch_id)\n`+
      `  where not exists (select 1 from jsonb_array_elements_text(${literal(exclusion)}::jsonb) changed(id) where changed.id=r.${id})\n`+
      `  on conflict do nothing returning 1)\n`+
      `select exists(select 1 from parent) as parent_matched,count(*)::int as inserted from copied;\n`;
    await writeFile(path(file),sql);
    parts.push({file,rows:copyCount,bytes:Buffer.byteLength(sql),mode:'reuse'});
  }
  const rows = reuse ? allRows.filter(row => row.row_sha256 !== previous.get(row[id])) : allRows;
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
