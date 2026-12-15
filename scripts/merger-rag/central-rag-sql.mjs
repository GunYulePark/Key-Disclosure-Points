import {readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';

const batch = process.argv[2];
if (!/^[a-f0-9]{64}$/u.test(batch ?? '')) throw new Error('Use the prepared RAG batch ID');
const path = name => join('.local/central-rag',batch,name);
const read = async name => JSON.parse(await readFile(path(name),'utf8'));
const [manifest, versions, passages, approved] = await Promise.all([
  read('manifest.json'),read('versions.json'),read('passages.json'),
  readFile('.local/task01/approved-target.json','utf8').then(JSON.parse),
]);
const {workspace,checked,embeddingModel} = manifest;
if (workspace !== approved.workspace_id || batch !== manifest.batch || !/^[0-9a-f-]{36}$/iu.test(workspace) ||
    versions.length !== manifest.versions || passages.length !== manifest.passages ||
    !/^\d{4}-\d{2}-\d{2}$/u.test(checked) || !/^[a-f0-9]{64}$/u.test(manifest.manifest)) throw new Error('Invalid central RAG manifest');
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
async function writeParts(table, fields, rows) {
  const names = fields.split(',').map(field=>field.split(' ')[0]);
  const columns = names.map(name=>name==='embedding' ? 'kdp_private.kdp_decode_rag_vector(r.embedding)' : `r.${name}`).join(',');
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
await writeParts('versions',versionFields,versions);
await writeParts('passages',passageFields,passages);
await writeFile(path('publish.sql'),`select kdp_private.kdp_publish_rag_batch(${literal(workspace)},${literal(batch)});\n`);
await writeFile(path('parts.json'),JSON.stringify(parts,null,2)+'\n');
console.log(JSON.stringify({parts:parts.length,rows:parts.reduce((sum,part)=>sum+part.rows,0),
  bytes:parts.reduce((sum,part)=>sum+part.bytes,0),maxPartBytes:Math.max(...parts.map(part=>part.bytes))}));
