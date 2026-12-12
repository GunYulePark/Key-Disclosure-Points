import {calendarDate, dateToken} from "./disclosure-cutoff-base.mjs";

function filedInteger(value: string) {
  const raw = value.trim().replaceAll(",", "").replace(/^\((\d+)\)$/u, "-$1");
  return /^-?\d+$/u.test(raw) ? BigInt(raw) : undefined;
}

export function compareAnnualAmounts(beforeThousands: string, afterWon: string) {
  const before = filedInteger(beforeThousands);
  const after = filedInteger(afterWon);
  if (before === undefined || after === undefined) return;
  const sign = after < 0n ? -1n : 1n;
  return {sameAtThousandWon: ((after * sign + 500n) / 1000n) * sign === before,
    displayedDifferenceWon: after - before * 1000n};
}

export function sameFiledWon(left: string, right: string) {
  const amount = filedInteger(left);
  return amount !== undefined && amount === filedInteger(right);
}

export function annualAuditCutoff(query: string | undefined, checkedThrough: string) {
  if (query === undefined) return checkedThrough;
  const entries = [...new URLSearchParams(query)];
  if (entries.length !== 1 || entries[0][0] !== "asOf") return null;
  const value = entries[0][1];
  const [match] = value.matchAll(dateToken);
  return match && calendarDate(match) === value && value <= checkedThrough ? value : null;
}
