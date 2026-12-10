import {resolve} from 'node:path';
import {env, pipeline} from '@huggingface/transformers';

export const model = 'Xenova/multilingual-e5-small';
export const revision = '761b726dd34fb83930e26aab4e9ac3899aa1fa78';

export function openEmbedder(modelCache, {offline = false} = {}) {
  env.cacheDir = resolve(modelCache);
  return pipeline('feature-extraction', model, {revision, dtype: 'q8', device: 'cpu', local_files_only: offline});
}

export async function encode(embedder, texts, prefix) {
  const tensor = await embedder(texts.map(text => prefix + ': ' + text), {pooling: 'mean', normalize: true});
  const rows = tensor.tolist();
  if (rows.length !== texts.length || rows.some(row => row.length !== 384 || !row.every(Number.isFinite))) {
    throw new Error('invalid_embedding');
  }
  return rows.map(row => JSON.stringify(row));
}

export function rankFusion(...sets) {
  const scores = new Map();
  for (const list of sets) list.forEach(({id}, index) => scores.set(id, (scores.get(id) ?? 0) + 1 / (60 + index + 1)));
  return [...scores].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([id, score]) => ({id, score}));
}
