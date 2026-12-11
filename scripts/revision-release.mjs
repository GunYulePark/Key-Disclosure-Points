import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const data = fileURLToPath(new URL('../.local/revision-review/', import.meta.url));
const legacyIndex = fileURLToPath(new URL('../.local/revision-search/index.json', import.meta.url));
const identity = /^[a-f0-9]{32}$/;
const digest = /^[a-f0-9]{64}$/;
const day = /^\d{4}-\d{2}-\d{2}$/;

async function readOptional(filename) {
  try {
    return JSON.parse(await readFile(filename, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return null;
  }
}

export async function revisionRelease() {
  const [pointer, attempt] = await Promise.all([readOptional(join(data, 'current.json')),
    readOptional(join(data, 'attempt.json')).catch(() => null)]);
  if (pointer && (pointer.schemaVersion !== 1 || !identity.test(pointer.release) || !digest.test(pointer.snapshotSha256) ||
      !digest.test(pointer.indexFingerprint) || !day.test(pointer.through))) throw new Error('invalid_revision_release');
  const updating = attempt && identity.test(attempt.release) && attempt.release !== pointer?.release &&
    ['refreshing','failed'].includes(attempt.state) && day.test(attempt.through) && typeof attempt.startedAt === 'string';
  const collectionAttempt = updating ? {state:attempt.state, through:attempt.through, startedAt:attempt.startedAt,
    ...(Number.isInteger(attempt.sourceFailures) && attempt.sourceFailures >= 0 && {sourceFailures:attempt.sourceFailures})} : undefined;
  const folder = pointer ? join(data, 'releases', pointer.release) : data;
  return {snapshot:join(folder, 'snapshot.json'), index: pointer ? join(folder, 'index.json') : legacyIndex,
    collectionAttempt, fingerprint:pointer?.indexFingerprint, snapshotSha256:pointer?.snapshotSha256};
}

export async function revisionSnapshotBody() {
  const {snapshot,snapshotSha256,fingerprint,collectionAttempt} = await revisionRelease();
  const body = await readFile(snapshot);
  if (snapshotSha256 && createHash('sha256').update(body).digest('hex') !== snapshotSha256) throw new Error('invalid_published_revision_snapshot');
  return fingerprint || collectionAttempt ? JSON.stringify({...JSON.parse(body.toString('utf8')),
    ...(fingerprint && {searchFingerprint:fingerprint}), ...(collectionAttempt && {collectionAttempt})}) : body;
}
