import {contextSize} from './disclosure-candidates.mjs';

const filingTitles = {
  dividend: /현금[·ㆍ・‧\s]*현물배당\s*결정$/u,
  meeting: /정기\s*주주총회\s*결과$/u,
  merger: /회사합병\s*결정\s*최초\s*공시$/u,
  attachment: /회사합병\s*결정\s*첨부정정$/u,
};
const boardDate = /^(?:\d+\.\s*)?이사회\s*(?:결의일|결정일)(?:\s*\(결정일\))?$/u;
const dayValue = /^20\d{2}\s*(?:[.-]|년)\s*\d{1,2}\s*(?:[.-]|월)\s*\d{1,2}(?:일)?$/u;
const moneyValue = /^(?:\d{1,3}(?:,\d{3})+|\d+)$/u;
const dateIntent = /언제|날짜|일자|결의일|결정일|회의일|개최일|통과한\s*날|승인일|결의한\s*날/u;
const amountIntent = /얼마|주당\s*액|배당금|금액/u;

function rowRole(filing, row) {
  const cells = row.split(' | ');
  const label = cells[0];
  const value = cells.at(-1);
  if (filing === 'dividend' || filing === 'merger') {
    if (cells.length === 2 && boardDate.test(label) && dayValue.test(value)) return `${filing}-date`;
    if (filing === 'merger' && /^외부평가기관\s*(?:의\s*)?명칭$/u.test(label) && /[\p{L}]/u.test(value)) return 'appraiser';
  }
  if (filing === 'meeting' && /^(?:\d+\.\s*)?주주총회\s*일자$/u.test(label) && dayValue.test(value)) return 'meeting-date';
  if ((filing === 'dividend' || filing === 'meeting') && /^(?:\d+\.\s*)?1주당\s*배당금\s*\(원\)$/u.test(label) &&
      cells[1] === '보통주식' && (filing !== 'meeting' || cells[2] === '기말배당금') && moneyValue.test(value)) {
    return `${filing}-amount`;
  }
  if (filing === 'attachment' && cells.length === 4 && /계약서|계획서/u.test(label) &&
      cells[2] !== value && /날인/u.test(value)) return 'attachment-change';
  return null;
}

export function indexDisclosureRows(chunks, versions) {
  const byId = new Map();
  const companies = new Set();
  for (const chunk of chunks) {
    const version = versions.get(chunk.id);
    if (!/^\d{14}$/.test(version)) continue;
    const title = chunk.title.normalize('NFKC');
    const kind = Object.keys(filingTitles).find(key => filingTitles[key].test(title));
    if (!kind) continue;
    const company = title.split(' ', 1)[0];
    const period = title.match(/(20\d{2})\s*년\s*결산/u)?.[1];
    const edition = /기재정정/u.test(title) ? 'amended' : 'original';
    const transaction = /^(?:\S+)\s+(.+?)\s+회사합병\s*결정/u.exec(title)?.[1];
    const roles = [];
    const rows = chunk.text.normalize('NFKC').split('\n');
    if (rows.length === chunk.locations.length) {
      for (const [i, row] of rows.entries()) {
        const location = chunk.locations[i];
        if (location.kind !== 'html-row') continue;
        const role = rowRole(kind, row);
        if (role) roles.push({role, xpath: location.xpath});
      }
    }
    companies.add(company);
    byId.set(chunk.id, {company, kind, period, edition, transaction, roles, version, publishedOn: chunk.publishedOn});
  }
  const names = new Map([...companies].map(name => [name, new RegExp(
    `(?:^|[^\\p{L}\\p{N}])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=(?:의|은|는|을|를|과|와|에|에서|이|가)?(?:$|[^\\p{L}\\p{N}]))`, 'iu')]));
  return {byId, names};
}

function evidenceRequest(question) {
  const board = question.search(/이사회/u);
  if ((board >= 0 || /최초\s*결의/u.test(question)) && /합병/u.test(question) && dateIntent.test(question) &&
      /첨부|계약서|날인|교체한\s*자료/u.test(question) &&
      /정정|교체|변경|전후|날인/u.test(question)) {
    const roles = ['merger-date', 'attachment-change'];
    if (/외부\s*평가\s*기관/u.test(question)) roles.push('appraiser');
    return {kinds: ['merger', 'attachment'], roles};
  }
  const meeting = question.search(/주주\s*총회|주총/u);
  if (board < 0 || meeting < 0 || !/배당/u.test(question)) return null;
  const first = question.slice(Math.min(board, meeting), Math.max(board, meeting));
  const last = question.slice(Math.max(board, meeting));
  const [boardPart, meetingPart] = board < meeting ? [first, last] : [last, first];
  const sharedAmount = /(?:양쪽|두\s*(?:공시|단계|문서)|각각)[^.?!]{0,36}(?:배당금|주당\s*액|금액)/u.test(question);
  const roles = [];
  if (dateIntent.test(boardPart)) roles.push('dividend-date');
  if (dateIntent.test(meetingPart)) roles.push('meeting-date');
  if (sharedAmount || amountIntent.test(boardPart)) roles.push('dividend-amount');
  if (sharedAmount || amountIntent.test(meetingPart)) roles.push('meeting-amount');
  if (!roles.some(role => role.startsWith('dividend-')) || !roles.some(role => role.startsWith('meeting-'))) return null;
  return {kinds: ['dividend', 'meeting'], roles,
    period: question.match(/(20\d{2})\s*년(?:도)?\s*(?:의\s*)?(?:결산|기말)/u)?.[1]};
}

function eligiblePair(candidates, request, question, links) {
  const [firstKind, secondKind] = request.kinds;
  const unique = kind => [...new Map(candidates.filter(row => row.kind === kind &&
    (!request.period || row.period === request.period)).map(row => [row.version, row])).values()];
  const revisionDate = /(?:(20\d{2})\s*년\s*)?(\d{1,2})\s*월\s*(\d{1,2})\s*일\s*(?:자\s*)?(?:에\s*)?기재\s*정정/u.exec(question);
  const revision = /기재\s*정정/u.test(question);
  const initial = /최초\s*(?:본|공시|제출)/u.test(question);
  const requestedAmendment = row => row.edition === 'amended' && (!revisionDate ||
    (!revisionDate[1] || row.publishedOn.startsWith(revisionDate[1])) &&
    row.publishedOn.slice(5) === `${revisionDate[2].padStart(2, '0')}-${revisionDate[3].padStart(2, '0')}`);
  const explicit = new Set(question.match(/\b\d{14}\b/g) ?? []);
  const pairs = [];
  for (const a of unique(firstKind)) for (const b of unique(secondKind)) {
    const linked = links.some(link => link.from === a.version && link.to === b.version);
    if (explicit.size && [...explicit].some(receipt => receipt !== a.version && receipt !== b.version)) continue;
    if (firstKind === 'merger') {
      if (linked || a.transaction && a.transaction === b.transaction) pairs.push([a.version, b.version]);
      continue;
    }
    if (a.period && b.period && a.period !== b.period) continue;
    if (!linked && (!a.period || !b.period)) continue;
    if (initial && !revision && [a, b].some(row => row.edition !== 'original')) continue;
    if (revision && Number(requestedAmendment(a)) + Number(requestedAmendment(b)) !== 1) continue;
    pairs.push([a.version, b.version]);
  }
  // A shared date or a similar title cannot choose between competing filing versions.
  return pairs.length === 1 ? pairs[0] : null;
}

export function rerankDisclosureRows(ranking, query, links, index) {
  const question = query.text.normalize('NFKC');
  const request = evidenceRequest(question);
  if (!request) return {ranking, status: 'outside_scope'};
  const companies = [...index.names].filter(([, matcher]) => matcher.test(question));
  if (companies.length !== 1) return {ranking, status: 'company_unresolved'};
  const [[company]] = companies;
  const scoped = ranking.flatMap(row => {
    const filing = index.byId.get(row.id);
    return filing?.company === company && filing.publishedOn <= query.asOf ? [{...filing, id: row.id}] : [];
  });
  const pair = eligiblePair(scoped, request, question, links);
  if (!pair) return {ranking, status: 'filing_pair_unresolved'};

  const needed = new Set(request.roles);
  const candidates = scoped.filter(row => pair.includes(row.version));
  const roleHits = new Map(candidates.map(row => [row.id, row.roles.filter(({role}) => needed.has(role))]));
  const top = ranking.slice(0, contextSize);
  if (request.roles.every(role => top.some(({id}) => roleHits.get(id)?.some(hit => hit.role === role)))) {
    return {ranking, status: 'already_covered'};
  }

  const selected = new Set();
  while (needed.size && selected.size < contextSize) {
    // Prefer a chunk that covers multiple remaining rows. Original rank breaks ties.
    let best;
    let bestCount = 0;
    for (const [id, matches] of roleHits) {
      const count = new Set(matches.map(({role}) => role).filter(role => needed.has(role))).size;
      if (count > bestCount) [best, bestCount] = [id, count];
    }
    if (!best) break;
    selected.add(best);
    for (const {role} of roleHits.get(best)) needed.delete(role);
  }
  if (needed.size) return {ranking, status: 'required_rows_unresolved'};

  for (const {id} of ranking) {
    if (selected.size === contextSize) break;
    selected.add(id);
  }
  const ordered = [...ranking.filter(row => selected.has(row.id)), ...ranking.filter(row => !selected.has(row.id))];
  const moves = ordered.slice(0, contextSize).flatMap(({id}, index) => {
    const fromRank = ranking.findIndex(row => row.id === id) + 1;
    return fromRank > contextSize ? [{id, fromRank, toRank: index + 1, rows: roleHits.get(id)}] : [];
  });
  return {ranking: ordered, status: 'reranked', company, versions: pair, roles: request.roles, moves};
}
