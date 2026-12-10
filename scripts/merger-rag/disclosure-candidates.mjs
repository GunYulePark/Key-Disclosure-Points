export const contextSize = 5;

export function filingVersion({url, source, sha256}) {
  const parsed = new URL(url);
  const [receipt, ...duplicates] = parsed.searchParams.getAll('rcpNo');
  if (parsed.origin === 'https://dart.fss.or.kr' && /^\d{14}$/.test(receipt) && !duplicates.length) return receipt;
  return `${source}:${sha256}`;
}

export function capFilingVersions(ranking, versions, limit) {
  const counts = new Map();
  const selected = new Set();
  for (const {id} of ranking) {
    const version = versions.get(id);
    const count = counts.get(version) ?? 0;
    if (count >= limit) continue;
    selected.add(id);
    counts.set(version, count + 1);
    if (selected.size === contextSize) break;
  }
  // If there are too few distinct filings, fill by the original score order.
  for (const {id} of ranking) {
    if (selected.size === contextSize) break;
    selected.add(id);
  }
  return [...ranking.filter(row => selected.has(row.id)), ...ranking.filter(row => !selected.has(row.id))];
}

export function applyFilingLink(ranking, query, links, chunks, versions) {
  if (!ranking.length) return {ranking};
  const question = query.text.normalize('NFKC');
  const asksMeeting = /배당/u.test(question) && /주(?:주총회|총)/u.test(question) && /확정|승인|가결/u.test(question);
  const asksMeetingDate = asksMeeting && /언제|(?:승인|확정|가결|주주총회|주총|개최)\s*(?:일자|날짜|일은|일을|일이|일과)/u.test(question);
  const asksAttachment = /합병/u.test(question) && /정정|교체|날인본/u.test(question);
  const origin = versions.get(ranking[0].id);
  const linked = new Map(links.filter(({from, kind}) => from === origin &&
    (kind === 'dividend_meeting' && asksMeeting || kind === 'merger_attachment' && asksAttachment))
    .map(link => [link.to, link]));
  if (!linked.size) return {ranking};

  // Use only candidates already screened by the retrieval cutoff. An explicit date
  // question uses the labelled meeting-date row so other meeting rows cannot fill it.
  const targetIndex = ranking.findIndex(({id}) => {
    const link = linked.get(versions.get(id));
    const chunk = chunks.get(id);
    return link && chunk.publishedOn <= query.asOf && !query.forbiddenSources.includes(chunk.source) &&
      (link.kind !== 'dividend_meeting' || !asksMeetingDate || /주주총회\s*일자\s*\|\s*20\d{2}/u.test(chunk.text));
  });
  if (targetIndex < contextSize) return {ranking};

  const insertion = contextSize - 1;
  const target = ranking[targetIndex];
  return {ranking: [...ranking.slice(0, insertion), target, ...ranking.slice(insertion, targetIndex),
    ...ranking.slice(targetIndex + 1)], promotion: {link: linked.get(versions.get(target.id)),
    chunkId: target.id, fromRank: targetIndex + 1, toRank: contextSize}};
}
