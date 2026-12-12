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

export type EquityTableColumns = {unit: string; columns: Record<string,string | undefined>; summaryColumns: string[]};

export function filedEquityValues(table: EquityTableColumns, request = "") {
  const names = new Map(Object.keys(table.columns).sort((a,b) => b.length - a.length)
    .map(name => [name.replace(/\s+/gu, ""),name]));
  const field = `(?:${[...names.keys()].join("|")})`;
  const list = new RegExp(`${field}(?:(?:과|와|및|[·/,])${field})*열`,"gu");
  const column = new RegExp(field,"gu");
  const requested = [...new Set((request.replace(/\s+/gu, "").match(list) ?? [])
    .flatMap(group => (group.match(column) ?? []).map(name => names.get(name)!)))];
  const shown = requested.length ? requested : table.summaryColumns;
  return shown.map(name => {
    const value = table.columns[name];
    return `${name} 열 ${value === undefined ? "미확인" : value === "" ? "공란" : value + table.unit}`;
  }).join(" · ");
}
