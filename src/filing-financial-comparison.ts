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

type NotePeriod = {year: number; period: string; unit: string};

export function financialNoteCaption(note: NotePeriod) {
  return `${note.year}년 ${note.period}`;
}

export function filedNoteValue(value: string, note: NotePeriod) {
  return value ? value + note.unit : "원문 공란";
}

export function reconcileAnnualNetIncome(beforePretax: string, beforeNet: string, afterPretax: string, afterNet: string) {
  const before = filedInteger(beforePretax);
  const initial = filedInteger(beforeNet);
  const after = filedInteger(afterPretax);
  const final = filedInteger(afterNet);
  if (before === undefined || initial === undefined || after === undefined || final === undefined) return;
  const beforeGap = (before - initial) * 1000n;
  const afterGap = after - final;
  return {beforeGap, afterGap, pretaxChange:after - before * 1000n,
    gapReduction:beforeGap - afterGap, netChange:final - initial * 1000n};
}

export function annualNetIncomeReconciliation(bridge: NonNullable<ReturnType<typeof reconcileAnnualNetIncome>>) {
  const won = (amount: bigint) => amount.toLocaleString("ko-KR") + "원";
  const delta = (amount: bigint) => `${won(amount < 0n ? -amount : amount)} ${amount > 0n ? "증가" : "감소"}`;
  const gap = bridge.gapReduction === 0n ? "같고" : delta(-bridge.gapReduction) + "하고";
  const pretax = bridge.pretaxChange === 0n ? "변화가 없습니다" : delta(bridge.pretaxChange) + "했습니다";
  return {
    gaps: `세전이익에서 순이익을 뺀 표시값은 감사 전 ${won(bridge.beforeGap)} · 감사 후 ${won(bridge.afterGap)}입니다.`,
    combined: `세전이익과 순이익의 차이는 ${gap} 세전이익 표시값은 ${pretax}. 순이익 표시값 차이는 ${won(bridge.netChange)}입니다.`,
    unconfirmed: "감사 전 법인세비용의 별도 기재액과 구체적 조정 사유는 미확인입니다.",
  };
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
