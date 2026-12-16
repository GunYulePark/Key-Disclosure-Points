import {hash} from './central-rag-batch.mjs';

function regulationRows({versions,passages}) {
  const editions = versions.filter(row=>row.kind === 'regulation');
  const ids = new Set(editions.map(row=>row.version_id));
  return {editions,segments:passages.filter(row=>ids.has(row.version_id))};
}

export function ruleSnapshotDigest(snapshot) {
  const {editions,segments} = regulationRows(snapshot);
  // Re-check dates and re-encoded vectors do not change a source or its position.
  const payload = [editions.map(({checked_through,row_sha256,...row})=>row),
    segments.map(({embedding,row_sha256,...row})=>row)];
  return {versions:editions.length, passages:segments.length, digest:hash(JSON.stringify(payload))};
}

const signature = (rows, project) => JSON.stringify(rows.map(row=>JSON.stringify(project(row))).sort());
const body = row => [row.content_kind,row.body];
const proof = row => [row.passage_id,row.title,row.source_url,row.source_sha256,row.location];

function articleDifferences(fromRows, toRows) {
  const before = Map.groupBy(fromRows, row=>row.article);
  const after = Map.groupBy(toRows, row=>row.article);
  return [...new Set([...before.keys(),...after.keys()])].flatMap(article => {
    const old = before.get(article) ?? [];
    const next = after.get(article) ?? [];
    const textChanged = signature(old,body) !== signature(next,body);
    const proofChanged = signature(old,proof) !== signature(next,proof);
    if (!textChanged && !proofChanged) return [];
    return [{article, textChanged, proofChanged, beforeCount:old.length, afterCount:next.length,
      beforeUrl:old[0]?.source_url, afterUrl:next[0]?.source_url}];
  });
}

function editionIdentity(row) {
  if (!row) return;
  const {checked_through,row_sha256,...metadata} = row;
  return metadata;
}

function reference(row) {
  return row && {id:row.version_id,publishedOn:row.published_on,availableOn:row.available_on,effectiveOn:row.effective_on,
    sourceUrl:row.source_url,sourceSha256:row.source_sha256};
}

export function compareRuleSnapshots(before, after) {
  const old = regulationRows(before);
  const next = regulationRows(after);
  const oldIDs = new Map(old.editions.map(row=>[row.version_id,row]));
  const newIDs = new Map(next.editions.map(row=>[row.version_id,row]));
  const oldChunks = Map.groupBy(old.segments,row=>row.version_id);
  const newChunks = Map.groupBy(next.segments,row=>row.version_id);
  const oldSeries = Map.groupBy(old.editions,row=>row.series);
  const changes = [];
  for (const id of new Set([...oldIDs.keys(),...newIDs.keys()])) {
    const previous = oldIDs.get(id);
    const current = newIDs.get(id);
    const state = !previous ? 'edition_added' : !current ? 'edition_removed' : 'edition_changed';
    // An added edition compares to the most recent previous edition effective on or before it.
    const baseline = previous ?? (oldSeries.get(current.series) ?? [])
      .filter(row=>(row.effective_on ?? row.published_on) <= (current.effective_on ?? current.published_on))
      .sort((a,b)=>(a.effective_on ?? a.published_on).localeCompare(b.effective_on ?? b.published_on) ||
        a.available_on.localeCompare(b.available_on)).at(-1);
    const articles = articleDifferences(oldChunks.get(baseline?.version_id) ?? [], newChunks.get(id) ?? []);
    if (state === 'edition_changed' && !articles.length &&
        JSON.stringify(editionIdentity(previous)) === JSON.stringify(editionIdentity(current))) continue;
    changes.push({state,series:(current ?? previous).series, title:(current ?? previous).title,
      before:reference(baseline), after:reference(current), articles});
  }
  return changes;
}
