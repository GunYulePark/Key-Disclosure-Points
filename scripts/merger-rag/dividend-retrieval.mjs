import {contextSize} from './disclosure-candidates.mjs';
import {allocateEvidence} from './disclosure-version-rows.mjs';
import {asksForDividendApproval,dividendNoticeIntents} from '../../src/disclosure-query-base.mjs';

function requestedFields(text, exactNotice) {
  const asksApproval = asksForDividendApproval(text);
  const proposedRecordDate = /이사회\s*안|배당\s*결정\s*공시/u.test(text);
  const {rights,noticeDate,noticeDeadline} = dividendNoticeIntents(text,exactNotice);
  const request = {
    recordDate: rights || /배당(?:의|은|는|에서)?\s*기준일|권리\s*기준일|배당(?:을)?\s*받(?:을|는)\s*주주/u.test(text),
    rights,
    voteDate: /의결권(?:을)?[^.?!]{0,14}기준일/u.test(text),
    votePurpose: /설정\s*사유|의결권[^.?!]{0,18}(?:설정\s*)?목적/u.test(text),
    perShare: /주\s*당|배당액|확정액|최종액|배당금|금액|얼마/u.test(text),
    totalWon: /총액|총\s*배당금/u.test(text),
    approval: asksApproval,
    meeting: /(?:승인|가결|주총|개최)\s*일/u.test(text),
    boardDate: /이사회(?:\s*결의|\s*결정)\s*(?:일|날짜)/u.test(text),
    plannedMeeting: /(?:주총|주주총회)\s*예정\s*(?:일|날짜)/u.test(text),
    noticeDate, noticeDeadline,
    payment: /실제\s*지급|지급\s*(?:된|확정|완료|일)|입금/u.test(text),
    finalAmount: /최종|확정(?:된)?\s*(?:액|금액|주당|배당금)|승인\s*(?:된\s*)?금액|주당\s*승인/u.test(text),
  };
  if (!Object.values(request).some(Boolean)) return {...request, proposedRecordDate, recordDate:true, perShare:true, approval:true};
  return {...request, proposedRecordDate};
}

function rowCandidates(filings, field, role) {
  return filings.filter(chunk => chunk.filingRole === role && Object.hasOwn(chunk.annualValues ?? {}, field));
}

function recordChoices(filings, proposed) {
  const preferredRoles = proposed ? ['decision', 'record'] : ['record', 'decision'];
  const publishedDates = preferredRoles.flatMap(role => {
    const chunks = rowCandidates(filings, 'recordDate', role);
    return chunks.length ? [{role, chunks}] : [];
  });
  const hasCompetingVersions = publishedDates.some(({chunks}) => new Set(chunks.map(chunk => chunk.receipt)).size > 1);
  if (hasCompetingVersions) return [{field: 'recordDate', status: 'ambiguous'}];
  const candidateRows = publishedDates.flatMap(({chunks}) => chunks);
  if (!candidateRows.length) return [];
  const values = new Set(candidateRows.map(chunk => chunk.annualValues.recordDate));
  if (values.size === 1) return [{field: 'recordDate', receipt: candidateRows[0].receipt,
    ids: publishedDates[0].chunks.map(chunk => chunk.id)}];
  return publishedDates.map(({role, chunks}) => ({field: 'recordDate-' + role, receipt: chunks[0].receipt,
    ids: chunks.map(chunk => chunk.id)}));
}

function evidenceChoices(request, filings, comparative) {
  const hasResult = rowCandidates(filings, 'approval', 'result').length > 0;
  const amountRoles = request.finalAmount || request.approval && hasResult ? ['result', 'decision'] : ['decision', 'result'];
  const approvalAlternatives = comparative && !hasResult
    ? [['plannedMeeting', 'decision'], ['pendingApproval', 'decision'], ['recordNotice', 'record']]
    : [['approval', 'result'], ['pendingApproval', 'decision'], ['recordNotice', 'record']];
  const record = request.recordDate ? recordChoices(filings, request.proposedRecordDate) : [];
  const roles = [
    [request.recordDate && !record.length, [['priorNotice', 'notice']]],
    [request.rights && !record.length, [['noticeRights', 'notice']]],
    [request.voteDate, [['voteDate', 'result'], ['voteDate', 'vote'], ['voteDate', 'notice'], ['voteMonthDay', 'result']]],
    [request.votePurpose, [['votePurpose', 'vote']]],
    [request.perShare, amountRoles.map(role => ['perShare', role])],
    [request.totalWon, amountRoles.map(role => ['totalWon', role])],
    [request.approval, approvalAlternatives],
    [request.meeting || request.approval && !comparative, [['meetingDate', 'result'], ['plannedMeeting', 'decision']]],
    [request.boardDate, [['decisionDate', 'decision']]],
    [request.plannedMeeting, [['plannedMeeting', 'decision']]],
    [request.noticeDate, [['noticeConfirmationDate', 'notice']]],
    [request.noticeDeadline, [['noticeDeadline', 'notice']]],
    [request.payment, [['payment', 'result']]],
  ];
  const facts = roles.flatMap(([wanted, alternatives]) => {
    if (!wanted) return [];
    for (const [field, role] of alternatives) {
      const exact = rowCandidates(filings, field, role);
      const receipts = new Set(exact.map(chunk => chunk.receipt));
      if (receipts.size > 1) return [{field, status: 'ambiguous'}];
      if (receipts.size === 1) return [{field, receipt: exact[0].receipt, ids: exact.map(chunk => chunk.id)}];
    }
    return [{field: alternatives[0][0], status: 'no_published_row'}];
  });
  const distinct = new Map(facts.map(fact => [fact.field + ':' + (fact.receipt ?? ''), fact]));
  return [...record, ...distinct.values()];
}

export function rankAnnualDividendEvidence(ranking, question, scope, eligible, timed = false) {
  const text = question.normalize('NFKC');
  if (!scope.issuers.length ||
      !timed && !/배당/u.test(text) || /정정|중간\s*배당|분기\s*배당|지배\s*구조/u.test(text)) {
    return {ranking, status: 'outside_scope'};
  }
  const exactNotice = scope.receipts.length === 1 && eligible.some(chunk => chunk.filingRole === 'notice');
  const request = requestedFields(text,exactNotice);
  const choices = scope.issuers.flatMap(issuer => {
    const own = eligible.filter(chunk => chunk.company === issuer && chunk.filingRole);
    const availablePeriods = [...new Set(own.map(chunk => chunk.periodEnd))];
    const requestedPeriods = !scope.periodEnds.length && scope.fiscalCycles?.length ? availablePeriods : scope.periodEnds;
    const periods = scope.issuerDividendPeriods?.[issuer] ??
      (scope.issuerPeriods?.[issuer] ? [scope.issuerPeriods[issuer]] : requestedPeriods);
    if (!periods.length && availablePeriods.length > 1) {
      return [{issuer, status: 'fiscal_period_unresolved'}];
    }
    return (periods.length ? periods : [null]).flatMap(periodEnd =>
      evidenceChoices(request, own.filter(chunk => !periodEnd || chunk.periodEnd === periodEnd),
        scope.issuers.length > 1 || periods.length > 1).map(choice => ({...choice, issuer, periodEnd})));
  });
  const requiring = choices.filter(choice => choice.ids);
  const unavailable = choices.filter(choice => !choice.ids);
  const required = requiring.map(({issuer, receipt, field}) => `${issuer}:${receipt}:${field}`);
  if (!required.length || required.length > 12) {
    return {ranking, status: required.length ? 'too_many_required_rows' : 'no_published_rows', unavailable};
  }
  const hits = new Map();
  requiring.forEach(({ids}, index) => {
    for (const id of ids) {
      if (!hits.has(id)) hits.set(id, []);
      hits.get(id).push({slot: required[index]});
    }
  });
  const allocation = allocateEvidence(ranking, required, hits, true);
  if (!allocation) return {ranking, status: 'required_rows_unresolved', required, unavailable};
  if (!allocation.additions) return {ranking, status: 'already_covered', required, unavailable};
  const contextLimit = Math.max(contextSize, allocation.ids.length);
  const selected = new Set(allocation.ids);
  for (const {id} of ranking) {
    if (selected.size >= contextLimit) break;
    selected.add(id);
  }
  return {ranking: [...ranking.filter(row => selected.has(row.id)), ...ranking.filter(row => !selected.has(row.id))],
    status: contextLimit > contextSize ? 'expanded' : 'reranked', contextLimit, required, unavailable,
    selected: allocation.ids};
}

export function annualDividendPartitions(eligible, question, scope) {
  if (!/배당/u.test(question) || /정정|중간\s*배당|분기\s*배당|지배\s*구조/u.test(question) ||
      scope.issuers.length <= 1 && scope.periodEnds.length <= 1 && (scope.fiscalCycles?.length ?? 0) <= 1) return [];
  const groups = new Map();
  for (const chunk of eligible) {
    if (!chunk.filingRole) continue;
    const key = chunk.company + ':' + chunk.periodEnd;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(chunk.id);
  }
  return groups.size > 1 ? [...groups.values()] : [];
}

export function interleaveDividendCandidates(partitions) {
  const candidates = [];
  const length = Math.max(0, ...partitions.map(rows => rows.length));
  for (let rank = 0; rank < length; rank++) {
    for (const rows of partitions) if (rows[rank]) candidates.push(rows[rank]);
  }
  return candidates;
}
