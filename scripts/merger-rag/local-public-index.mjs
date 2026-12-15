import {createHash, randomUUID} from 'node:crypto';
import {mkdir, open, realpath, rename, rm, writeFile} from 'node:fs/promises';
import {dirname, isAbsolute, relative, resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {gzipSync, gunzipSync} from 'node:zlib';
import {PGlite} from '@electric-sql/pglite';
import {vector} from '@electric-sql/pglite-pgvector';
import {encode, model, openEmbedder, revision} from './local-retrieval.mjs';
import {buildKeywordIndex, retrievalText, scopedRanks} from './disclosure-hybrid.mjs';

export const localRoot = fileURLToPath(new URL('../../.local/', import.meta.url));
const modelCache = resolve(localRoot, 'merger-rag', 'models');
const indexLimit = 16 * 1024 * 1024;
const dimensions = 384;
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const isDigest = value => typeof value === 'string' && /^[a-f\d]{64}$/.test(value);

function validVector(value) {
  if (typeof value !== 'string') return false;
  try {
    const floats = JSON.parse(value);
    return Array.isArray(floats) && floats.length === dimensions && floats.every(Number.isFinite);
  } catch {
    return false;
  }
}

export async function localCorpusPath(input) {
  const filename = await realpath(resolve(input));
  const root = await realpath(localRoot);
  const position = relative(root, filename);
  if (position === '..' || position.startsWith('..' + sep) || isAbsolute(position)) {
    throw new Error('use_a_local_public_corpus');
  }
  return filename;
}

export function localPublicIndex(name, validateCorpus, corpusErrors, {maxIndexBytes = indexLimit, compressVectors = false} = {}) {
  const path = resolve(localRoot, name + '-search', 'index.json');
  const invalid = 'invalid_' + name + '_index';

  async function readBounded(filename, includeSize = false) {
    const file = await open(filename, 'r');
    try {
      const {size} = await file.stat();
      if (size > maxIndexBytes) throw new Error(name + '_index_too_large');
      const data = JSON.parse(await file.readFile('utf8'));
      return includeSize ? {data,size} : data;
    } finally {
      await file.close();
    }
  }

  function validate(value) {
    if (!value || typeof value !== 'object' || value.model !== model || value.revision !== revision ||
        value.dimensions !== dimensions || !isDigest(value.fingerprint) || !isDigest(value.vectorDigest)) throw new Error(invalid);
    const corpus = validateCorpus(value.corpus);
    let vectors = value.vectors;
    if (value.vectorArchive !== undefined) {
      const {encoding,data} = value.vectorArchive ?? {};
      if (vectors !== undefined || encoding !== 'gzip+base64' || typeof data !== 'string') throw new Error(invalid);
      try {
        // Every float is stored as its existing JSON token. Bound decoded size before parsing.
        const outputLimit = Math.min(maxIndexBytes * 2, corpus.chunks.length * (dimensions * 32 + 32) + 2);
        vectors = JSON.parse(gunzipSync(Buffer.from(data,'base64'), {maxOutputLength:outputLimit}).toString('utf8'));
      } catch {
        throw new Error(invalid);
      }
    }
    if (hash(corpus) !== value.fingerprint || !Array.isArray(vectors) || vectors.length !== corpus.chunks.length ||
        hash(vectors) !== value.vectorDigest || !vectors.every(validVector)) throw new Error(invalid);
    return {...value,vectors};
  }

  async function inspect(filename = path, {includeVectors = false} = {}) {
    const {data,size} = await readBounded(filename,true);
    const {corpus,dimensions,vectors} = validate(data);
    return {corpus,dimensions,size,...(includeVectors ? {vectors} : {})};
  }

  async function replace(corpusFilename, destination) {
    const corpus = validateCorpus(await readBounded(corpusFilename));
    const fingerprint = hash(corpus);
    let current;
    try {
      current = validate(await readBounded(destination));
    } catch (error) {
      if (error.code !== 'ENOENT' && !(error instanceof SyntaxError) &&
          ![invalid, ...corpusErrors].includes(error.message)) throw error;
    }
    if (current?.fingerprint === fingerprint && (!compressVectors || current.vectorArchive))
      return {fingerprint, chunkCount: corpus.chunks.length, reused: true};
    if (current && corpus.checkedThrough < current.corpus.checkedThrough) throw new Error('outdated_public_' + name + '_corpus');
    const cached = new Map(current?.corpus.chunks.map((chunk, i) => [retrievalText(chunk), current.vectors[i]]) ?? []);
    const missing = [...new Set(corpus.chunks.map(retrievalText))].filter(value => !cached.has(value));
    if (missing.length) {
      const embedder = await openEmbedder(modelCache, {offline: true});
      try {
        for (let i = 0; i < missing.length; i += 8) {
          const batch = missing.slice(i, i + 8);
          const result = await encode(embedder, batch, 'passage');
          batch.forEach((value, j) => cached.set(value, result[j]));
        }
      } finally {
        await embedder.dispose();
      }
    }
    const vectors = corpus.chunks.map(chunk => cached.get(retrievalText(chunk)));
    const vectorStorage = compressVectors ? {vectorArchive:{encoding:'gzip+base64',
      data:gzipSync(JSON.stringify(vectors)).toString('base64')}} : {vectors};
    const result = {model, revision, dimensions, fingerprint, corpus, ...vectorStorage, vectorDigest: hash(vectors)};
    validate(result);
    const serialized = JSON.stringify(result) + '\n';
    if (Buffer.byteLength(serialized) > maxIndexBytes) throw new Error(name + '_index_too_large');
    const temporary = resolve(dirname(destination), '.index-' + randomUUID() + '.json');
    try {
      await writeFile(temporary, serialized, {flag: 'wx'});
      await rename(temporary, destination);
    } finally {
      await rm(temporary, {force: true});
    }
    return {fingerprint, chunkCount: corpus.chunks.length, embedded: missing.length, reused: false};
  }

  async function write(input, destination = path) {
    await mkdir(dirname(destination), {recursive: true});
    const lockPath = destination + '.lock';
    const lock = await open(lockPath, 'wx');
    try {
      return await replace(input, destination);
    } finally {
      await lock.close();
      await rm(lockPath, {force: true});
    }
  }

  async function openIndex(filename = path) {
    const {corpus, vectors, fingerprint} = validate(await readBounded(filename));
    const db = new PGlite({extensions: {vector}});
    let embedder;
    try {
      await db.exec('create extension vector; create table passage (id text primary key, published_on date not null, embedding vector(384) not null);');
      await db.transaction(async tx => {
        for (const [i, chunk] of corpus.chunks.entries()) {
          await tx.query('insert into passage values ($1, $2::date, $3::vector)', [chunk.id, chunk.publishedOn, vectors[i]]);
        }
      });
      const keywords = buildKeywordIndex(corpus.chunks);
      embedder = await openEmbedder(modelCache, {offline:true});
      return {corpus, fingerprint, close: async () => {
        try { await db.close(); } finally { await embedder.dispose(); }
      }, async forQuery(text, asOf) {
        const [embedding] = await encode(embedder, [text], 'query');
        return ids => scopedRanks(db, keywords, embedding, {text, asOf}, ids);
      }};
    } catch (error) {
      try { await db.close(); } finally { if (embedder) await embedder.dispose(); }
      throw error;
    }
  }
  return {path, validate, write, open: openIndex, inspect};
}
