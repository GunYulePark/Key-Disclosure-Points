export {disclosureQueryScope} from '../../src/disclosure-query-base.mjs';

export function matchesDisclosureScope(chunk, scope, {strictPeriod = false} = {}) {
  const issuerPeriods = scope.issuerDividendPeriods?.[chunk.company] ??
    (scope.issuerPeriods ? [scope.issuerPeriods[chunk.company]] : scope.periodEnds);
  const cycles = scope.issuerDividendCycles?.[chunk.company] ?? scope.fiscalCycles;
  return !scope.invalidReportTitlePeriod &&
    (!scope.issuers.length || scope.issuers.includes(chunk.company)) &&
    (!scope.receipts.length || scope.receipts.includes(chunk.receipt)) &&
    (!scope.periodEnds.length || !strictPeriod && scope.receipts.length || issuerPeriods.includes(chunk.periodEnd)) &&
    (!cycles?.length || !chunk.fiscalCycle || cycles.includes(chunk.fiscalCycle));
}

export function rankTreasuryTotals(ranking, question, scope, chunks) {
  const text = question.normalize('NFKC');
  if (scope.issuers.length < 2 || (scope.periodEnds.length !== 1 && !scope.issuerPeriods) || scope.receipts.length ||
      !/자기\s*주식\s*(?:보유\s*)?(?:숫자|수량|수|주수)/u.test(text) || /최초|정정|변경|이력|전\s*후/u.test(text)) {
    return {ranking, promoted: []};
  }
  const stocks = ranking.filter(({id}) => {
    const chunk = chunks.get(id);
    return chunk.locations.some(location => location.kind === 'html-row') &&
      chunk.text.split('\n').some(line => /^\s*(?:Ⅴ|V)\.\s*자기주식수\s*\|/iu.test(line));
  });
  const promoted = scope.issuers.flatMap(issuer => {
    const candidates = stocks.filter(({id}) => chunks.get(id).company === issuer);
    candidates.sort((a, b) => chunks.get(b.id).publishedOn.localeCompare(chunks.get(a.id).publishedOn) ||
      chunks.get(b.id).receipt.localeCompare(chunks.get(a.id).receipt));
    return candidates[0] ?? [];
  });
  if (promoted.length !== scope.issuers.length) return {ranking, promoted: []};
  const selected = new Set(promoted.map(({id}) => id));
  return {ranking: [...ranking.filter(row => selected.has(row.id)), ...ranking.filter(row => !selected.has(row.id))],
    promoted: [...selected]};
}
