import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';

export const shaPattern = /^[a-f0-9]{64}$/u;
export const hash = value => createHash('sha256').update(value).digest('hex');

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

export async function readPreparedBatch(id, workspace) {
  if (!shaPattern.test(id ?? '')) throw new Error('Invalid central RAG batch ID');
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
