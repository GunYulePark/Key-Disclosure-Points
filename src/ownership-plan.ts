export type PlanNumbers = {start: string; shares: string; unitWon: string; totalSecurities: string};
export type PriorTrades = {shares: string; won: string};

const wonThreshold = 5_000_000_000n;
const isoShape = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/u;

function whole(value: string, zeroAllowed = false) {
  const raw = value.trim();
  if (!/^(?:[0-9]{1,21}|[0-9]{1,3}(?:,[0-9]{3}){1,6})$/u.test(raw)) return;
  const amount = BigInt(raw.replaceAll(',', ''));
  return amount > 0n || zeroAllowed ? amount : undefined;
}

export function planCivilDate(start: string) {
  if (!isoShape.test(start)) return;
  const value = new Date(start + 'T00:00:00Z');
  if (!Number.isFinite(value.getTime()) || value.toISOString().slice(0, 10) !== start) return;
  return value;
}

function daysBefore(start: string) {
  const value = planCivilDate(start);
  if (!value) return;
  value.setUTCDate(value.getUTCDate() - 30);
  return value.toISOString().slice(0, 10);
}

export function assessPlanSize(plan: PlanNumbers, parties: {seller: PriorTrades; buyer: PriorTrades}) {
  const shares = whole(plan.shares);
  const unitWon = whole(plan.unitWon);
  const securities = whole(plan.totalSecurities);
  const minimumShares = securities === undefined ? undefined : (securities + 99n) / 100n;
  const amount = shares === undefined || unitWon === undefined ? undefined : shares * unitWon;
  function assessParty(input: PriorTrades) {
    const priorShares = whole(input.shares, true);
    const priorWon = whole(input.won, true);
    const aggregateShares = shares === undefined || priorShares === undefined ? undefined : shares + priorShares;
    const aggregateWon = amount === undefined || priorWon === undefined ? undefined : amount + priorWon;
    const quantityReached = aggregateShares === undefined || minimumShares === undefined ? undefined : aggregateShares >= minimumShares;
    const moneyReached = aggregateWon === undefined ? undefined : aggregateWon >= wonThreshold;
    const size: 'reached' | 'below' | 'unknown' = quantityReached || moneyReached ? 'reached' :
      quantityReached === false && moneyReached === false ? 'below' : 'unknown';
    return {aggregateShares, aggregateWon, quantityReached, moneyReached, size};
  }
  const referenceDate = daysBefore(plan.start);
  const plannedSizeReached = (amount !== undefined && amount >= wonThreshold) ||
    (shares !== undefined && minimumShares !== undefined && shares >= minimumShares);
  return {shares, unitWon, amount, minimumShares, plannedSizeReached, referenceDate, start: referenceDate ? plan.start : undefined,
    seller: assessParty(parties.seller), buyer: assessParty(parties.buyer)};
}
