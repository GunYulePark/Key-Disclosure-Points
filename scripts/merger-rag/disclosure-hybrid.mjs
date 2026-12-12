import {rankFusion} from './local-retrieval.mjs';

export const candidateLimit = 20;

export function retrievalText(chunk) {
  return [chunk.title, chunk.retrievalContext, chunk.text].filter(Boolean).join('\n');
}

function tokens(text) {
  const words = text.normalize('NFKC').toLowerCase().replace(/(?<=\d),(?=\d)/g, '').match(/[\p{L}\p{N}]+/gu) ?? [];
  const grams = words.flatMap(word => (word.match(/[가-힣]+/g) ?? []).flatMap(run => {
    const pairs = [];
    for (let i = 0; i + 1 < run.length; i++) pairs.push('ko:' + run.slice(i, i + 2));
    return pairs;
  }));
  return [...words.filter(word => word.length > 1 || /\d/.test(word)), ...grams];
}

export function buildKeywordIndex(chunks) {
  return chunks.map(chunk => {
    const terms = tokens(retrievalText(chunk));
    const counts = new Map();
    for (const token of terms) counts.set(token, (counts.get(token) ?? 0) + 1);
    return {id: chunk.id, publishedOn: chunk.publishedOn, counts, length: terms.length};
  });
}

export function keywordSearch(index, text, cutoff, scopedIds) {
  const eligible = index.filter(doc => doc.publishedOn <= cutoff && (!scopedIds || scopedIds.has(doc.id)));
  if (!eligible.length) return [];
  const average = eligible.reduce((sum, doc) => sum + doc.length, 0) / eligible.length || 1;
  const terms = [...new Set(tokens(text))].map(term => {
    const frequency = eligible.filter(doc => doc.counts.has(term)).length;
    return [term, Math.log1p((eligible.length - frequency + .5) / (frequency + .5))];
  });
  return eligible.map(({id, length, counts}) => {
    const normalization = 1.2 * (.25 + .75 * length / average);
    const score = terms.reduce((sum, [term, idf]) => {
      const frequency = counts.get(term) ?? 0;
      return sum + idf * (frequency * 2.2 / (frequency + normalization));
    }, 0);
    return {id, score};
  }).filter(item => item.score > 0).sort((a, b) => b.score - a.score || a.id.localeCompare(b.id)).slice(0, candidateLimit);
}

export async function scopedRanks(db, index, embedded, query, ids) {
  if (!ids.length) return {dense: [], sparse: [], hybrid: []};
  const {rows} = await db.query(`select id, 1 - (embedding <=> $1::vector) as score
    from passage where published_on <= $2::date and id = any($4::text[])
    order by embedding <=> $1::vector, id limit $3`, [embedded, query.asOf, candidateLimit, ids]);
  const sparse = keywordSearch(index, query.text, query.asOf, new Set(ids));
  return {dense: rows, sparse, hybrid: rankFusion(rows, sparse).slice(0, candidateLimit)};
}

export async function scopedRank(db, index, embedded, query, ids) {
  return (await scopedRanks(db, index, embedded, query, ids)).hybrid;
}
