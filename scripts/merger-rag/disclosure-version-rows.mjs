import {contextSize} from './disclosure-candidates.mjs';
import {indexDisclosureRows} from './disclosure-rows.mjs';

const boardDate = /결의일|결정일|이사회\s*날짜|언제/u;
const meetingDate = /회의일|주총일|개최일|날짜|언제/u;
const amount = /얼마|배당[액금]|주당\s*액|금액/u;
const meetingWord = /정기\s*주주총회|정기\s*주총|주총\s*결과|주주총회\s*결과/u;
const correctionFields = [
  ['record-date-change', /배당\s*기준일/u, /배당\s*기준일|주주\s*기준일/u],
  ['common-amount-change', /1주당\s*배당금.*보통주/u, /보통주[^,.?]{0,20}(?:배당|금액|주당)|주당\s*배당/u],
  ['total-amount-change', /배당금\s*총액/u, /배당금?\s*총액|총\s*배당금/u],
  ['board-date-change', /이사회\s*(?:결의일|결정일)/u, /이사회\s*(?:결의일|결정일|날짜)/u],
  ['director-status-change', /사외이사.*선임\s*여부/u, /사외이사[^,.?]{0,20}(?:선임|구분)/u],
  ['voting-record-change', /정관상\s*기준일\s*설정/u, /권리주주\s*확정\s*기준일/u],
];

export function indexDisclosureVersionRows(chunks, versions, rowIndex) {
  const mergerAmendments = chunks.filter(row => /회사합병\s*결정\s*기재정정$/u.test(row.title))
    .map(row => ({...row, title: row.title.replace(/기재정정$/u, '최초 공시')}));
  const amended = indexDisclosureRows(mergerAmendments, versions).byId;
  const byId = new Map(rowIndex.byId);
  for (const [id, entry] of amended) byId.set(id, {...entry, edition: 'amended'});
  const correctedReceipts = new Set();

  for (const chunk of chunks) {
    const filing = byId.get(chunk.id);
    if (!filing || !['dividend', 'meeting'].includes(filing.kind)) continue;
    const lines = chunk.text.normalize('NFKC').split('\n');
    if (lines.length !== chunk.locations.length || !lines.some(line => /^정정\s*항목\s*\|\s*정정\s*전\s*\|\s*정정\s*후$/u.test(line))) continue;
    const corrections = lines.flatMap((line, index) => {
      const [label, before, after, ...extra] = line.split(' | ');
      const location = chunk.locations[index];
      if (!before || !after || before === after || extra.length || location.kind !== 'html-row') return [];
      const field = correctionFields.find(([, matcher]) => matcher.test(label));
      if (!field) return [];
      const {xpath, table, rowNumber} = location;
      return [{role: field[0], xpath, table, rowNumber}];
    });
    if (corrections.length) {
      correctedReceipts.add(filing.version);
      byId.set(chunk.id, {...filing, roles: [...filing.roles, ...corrections]});
    }
  }
  for (const [id, filing] of byId) {
    if (correctedReceipts.has(filing.version) && filing.edition !== 'amended') byId.set(id, {...filing, edition: 'amended'});
  }
  return {byId, names: rowIndex.names};
}

function dateDescriptors(text, suffix) {
  const pattern = new RegExp(`(?:(20\\d{2})\\s*년\\s*)?(\\d{1,2})\\s*월\\s*(\\d{1,2})\\s*일[^\\d.,?]{0,18}?(?:${suffix})`, 'gu');
  return [...text.matchAll(pattern)].map(match => ({year: match[1],
    monthDay: `${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}`, index: match.index}));
}

function onDate(publishedOn, date) {
  return !date || publishedOn.slice(5) === date.monthDay && (!date.year || publishedOn.slice(0, 4) === date.year);
}

function evidenceScopes(question) {
  const years = [...new Set([...question.matchAll(/(20\d{2})\s*년(?!\s*\d{1,2}\s*월)/gu)].map(match => match[1]))];
  const meeting = question.search(meetingWord);
  const board = question.search(/이사회/u);
  if (/배당/u.test(question) && years.length >= 2 && meeting >= 0 && board >= 0 && /결산/u.test(question)) {
    const leading = question.slice(Math.min(board, meeting), Math.max(board, meeting));
    const trailing = question.slice(Math.max(board, meeting));
    const [decisionPart, meetingPart] = board < meeting ? [leading, trailing] : [trailing, leading];
    const decision = [boardDate.test(decisionPart) && 'dividend-date', amount.test(decisionPart) && 'dividend-amount'].filter(Boolean);
    const result = [meetingDate.test(meetingPart) && 'meeting-date', amount.test(meetingPart) && 'meeting-amount'].filter(Boolean);
    if (decision.length && result.length) return {kind: 'fiscal_years', scopes: years.flatMap(period => [
      {kind: 'dividend', period, roles: decision}, {kind: 'meeting', period, roles: result},
    ])};
  }

  if (/합병/u.test(question) && /최초\s*(?:공시|제출본)/u.test(question) && /같은\s*날[^.?!]{0,18}기재\s*정정/u.test(question) &&
      /첨부\s*정정/u.test(question) && boardDate.test(question) && /계약서/u.test(question)) {
    return {kind: 'same_day_merger', scopes: [
      {kind: 'merger', edition: 'original', roles: ['merger-date'], date: dateDescriptors(question, '최초\\s*(?:공시|제출본)')[0]},
      {kind: 'merger', edition: 'amended', roles: ['merger-date'], sameDay: true},
      {kind: 'attachment', roles: ['attachment-change'], date: dateDescriptors(question, '첨부\\s*정정')[0]},
    ]};
  }

  const corrections = dateDescriptors(question, '기재\\s*정정|정정표');
  if (!corrections.length) return null;
  const period = question.match(/(20\d{2})\s*년\s*결산/u)?.[1];
  const regularMeetings = dateDescriptors(question, '(?:정기\\s*)?(?:주주총회|주총)\\s*결과')
    .filter(date => !corrections.some(correction => correction.index === date.index));
  const boundaries = [...corrections, ...regularMeetings].sort((a, b) => a.index - b.index);
  const clauseFor = date => question.slice(date.index, boundaries[boundaries.indexOf(date) + 1]?.index);
  const scopes = corrections.map(date => {
    const clause = clauseFor(date);
    const marker = /기재\s*정정|정정표/u.exec(clause);
    const endOfMarker = marker.index + marker[0].length;
    const regularMeetingAfterCorrection = clause.slice(endOfMarker).search(meetingWord);
    const correction = regularMeetingAfterCorrection < 0 ? clause : clause.slice(0, endOfMarker + regularMeetingAfterCorrection);
    const roles = correctionFields.filter(([, , matcher]) => matcher.test(correction)).map(([role]) => role);
    const kind = roles.some(role => role === 'director-status-change' || role === 'voting-record-change') ? 'meeting' : 'dividend';
    return {kind, period, edition: 'amended', date, roles};
  });
  for (const date of regularMeetings) {
    const part = clauseFor(date);
    const roles = [meetingDate.test(part) && 'meeting-date', amount.test(part) && 'meeting-amount'].filter(Boolean);
    if (roles.length) scopes.push({kind: 'meeting', period, date, roles});
  }
  if (!regularMeetings.length && meeting > corrections[0].index && corrections.length === 1 &&
      scopes[0].kind === 'dividend' && /변경|전후|달라|바뀌/u.test(question)) {
    const part = question.slice(meeting);
    const roles = [meetingDate.test(part) && 'meeting-date', amount.test(part) && 'meeting-amount'].filter(Boolean);
    if (roles.length) scopes.push({kind: 'meeting', period, roles});
  }
  return scopes.length > 1 && scopes.every(scope => scope.roles.length) ? {kind: 'dated_corrections', scopes} : null;
}

function resolveScopes(scopes, filings, receipts) {
  const resolved = [];
  for (const scope of scopes) {
    const initial = resolved[0];
    const matches = filings.filter(filing => filing.kind === scope.kind &&
      (!scope.edition || filing.edition === scope.edition) && (!scope.period || filing.period === scope.period) &&
      onDate(filing.publishedOn, scope.date) && (!scope.sameDay || filing.publishedOn === initial.publishedOn) &&
      (!initial?.transaction || initial.transaction === filing.transaction));
    const named = matches.filter(filing => receipts.has(filing.version));
    const candidates = named.length ? named : matches;
    if (candidates.length !== 1 || resolved.some(entry => entry.version === candidates[0].version)) return null;
    resolved.push({...candidates[0], requiredRoles: scope.roles});
  }
  return [...receipts].every(receipt => resolved.some(row => row.version === receipt)) ? resolved : null;
}

export function allocateEvidence(ranking, required, hits, allowExpansion) {
  const bitByRole = new Map(required.map((role, i) => [role, 1 << i]));
  const full = (1 << required.length) - 1;
  const maxChunks = allowExpansion ? Math.min(ranking.length, required.length) : contextSize;
  const table = Array.from({length: maxChunks + 1}, () => new Map());
  table[0].set(0, {ids: [], additions: 0, rankSum: 0});
  const preference = (a, b) => a.additions - b.additions || a.ids.length - b.ids.length || a.rankSum - b.rankSum;
  for (const [rank, {id}] of ranking.entries()) {
    const mask = (hits.get(id) ?? []).reduce((bits, hit) => bits | bitByRole.get(hit.slot), 0);
    if (!mask) continue;
    for (let size = maxChunks - 1; size >= 0; size--) {
      for (const [used, state] of table[size]) {
        const covered = used | mask;
        if (covered === used) continue;
        const current = table[size + 1].get(covered);
        const next = {ids: [...state.ids, id], additions: state.additions + Number(rank >= contextSize), rankSum: state.rankSum + rank};
        if (!current || preference(next, current) < 0) table[size + 1].set(covered, next);
      }
    }
  }
  const complete = table.map(line => line.get(full)).filter(Boolean);
  const standard = complete.filter(plan => plan.ids.length <= contextSize).sort(preference)[0];
  // States are in ascending size order, so the first overflow uses the fewest chunks.
  return standard ?? complete.find(plan => plan.ids.length > contextSize);
}

export function rerankDisclosureVersions(ranking, query, index, {allowExpansion = false} = {}) {
  const question = query.text.normalize('NFKC');
  const request = evidenceScopes(question);
  if (!request) return {ranking, status: 'outside_scope'};
  const companies = [...index.names].filter(([, expression]) => expression.test(question));
  if (companies.length !== 1) return {ranking, status: 'company_unresolved'};
  const [[company]] = companies;
  const available = ranking.flatMap(({id}) => {
    const row = index.byId.get(id);
    return row?.company === company && row.publishedOn <= query.asOf ? [{...row, id}] : [];
  });
  const filings = [...new Map(available.map(row => [row.version, row])).values()];
  const receipts = new Set(question.match(/\b\d{14}\b/g) ?? []);
  const resolved = resolveScopes(request.scopes, filings, receipts);
  if (!resolved) return {ranking, status: 'filing_versions_unresolved', scope: request.kind};
  const byVersion = new Map(resolved.map(row => [row.version, row.requiredRoles]));
  const required = resolved.flatMap(row => row.requiredRoles.map(role => `${row.version}:${role}`));
  if (required.length > 12) return {ranking, status: 'too_many_required_rows', scope: request.kind};
  const hits = new Map(available.map(row => [row.id, row.roles.filter(hit => byVersion.get(row.version)?.includes(hit.role))
    .map(hit => ({...hit, slot: `${row.version}:${hit.role}`}))]));
  const allocation = allocateEvidence(ranking, required, hits, allowExpansion);
  if (!allocation) return {ranking, status: 'required_rows_unresolved', scope: request.kind, required};
  if (!allocation.additions) return {ranking, status: 'already_covered', scope: request.kind, required};
  const expanded = allocation.ids.length > contextSize;
  const contextLimit = expanded ? allocation.ids.length : contextSize;
  const selected = new Set(allocation.ids);
  for (const {id} of ranking) {
    if (selected.size === contextLimit) break;
    selected.add(id);
  }
  const ordered = [...ranking.filter(row => selected.has(row.id)), ...ranking.filter(row => !selected.has(row.id))];
  const moves = ordered.slice(0, contextLimit).flatMap(({id}, index) => {
    const fromRank = ranking.findIndex(row => row.id === id) + 1;
    return fromRank > contextSize ? [{id, fromRank, toRank: index + 1, rows: hits.get(id)}] : [];
  });
  return {ranking: ordered, status: expanded ? 'expanded' : 'reranked', scope: request.kind, required, moves,
    ...(expanded && {contextLimit})};
}
