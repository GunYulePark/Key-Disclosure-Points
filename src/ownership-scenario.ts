import {assessPlanSize, planCivilDate} from './ownership-plan';

export const ownershipScenarioExample = '가정: 수량 100,000주, 단가 50,000원, 계약일 2027-01-12, 결제일 2027-01-22';
export const ownershipScenarioCalendar = 'https://www.kasa.go.kr/prog/bbsArticle/BBSMSTR_000000000018/view.do?nttId=B000000003234Li6nD2';

// Published civil holidays relevant to the supported filing-date calculation.
const calendarStart = '2026-12-01';
const calendarEnd = '2027-12-31';
const holidays = new Set([
  '2026-12-25', '2027-01-01', '2027-02-06', '2027-02-07', '2027-02-08', '2027-02-09',
  '2027-03-01', '2027-05-01', '2027-05-03', '2027-05-05', '2027-05-13', '2027-06-06',
  '2027-07-17', '2027-07-19', '2027-08-15', '2027-08-16', '2027-09-14', '2027-09-15',
  '2027-09-16', '2027-10-03', '2027-10-04', '2027-10-09', '2027-10-11',
  '2027-12-25', '2027-12-27',
]);

const fields = [
  ['shares', '수량', /^(?:(?:거래\s*)?수량\s*[:=]?\s*|(?=\d.*주$))(.+)$/u, '주'],
  ['unitWon', '단가', /^(?:(?:주당\s*)?단가|주당(?:\s*(?:거래)?가격)?)\s*[:=]?\s*(.+)$/u, '원'],
  ['contract', '계약일', /^계약(?:\s*체결)?\s*일\s*[:=]?\s*(.+)$/u, 'date'],
  ['settlement', '결제일', /^결제\s*일\s*[:=]?\s*(.+)$/u, 'date'],
  ['issued', '특정증권등 총수량', /^(?:특정\s*증권\s*등\s*총\s*수량|분모)\s*[:=]?\s*(.+)$/u, '주'],
  ['sellerShares', '매도인 6개월 수량', /^매도인\s*(?:직전\s*|과거\s*)?6\s*개월\s*수량\s*[:=]?\s*(.+)$/u, '주'],
  ['sellerWon', '매도인 6개월 금액', /^매도인\s*(?:직전\s*|과거\s*)?6\s*개월\s*금액\s*[:=]?\s*(.+)$/u, '원'],
  ['buyerShares', '매수인 6개월 수량', /^매수인\s*(?:직전\s*|과거\s*)?6\s*개월\s*수량\s*[:=]?\s*(.+)$/u, '주'],
  ['buyerWon', '매수인 6개월 금액', /^매수인\s*(?:직전\s*|과거\s*)?6\s*개월\s*금액\s*[:=]?\s*(.+)$/u, '원'],
] as const;

function assumptionValue(raw: string, unit: 'date' | '주' | '원', allowZero: boolean) {
  if (unit === 'date') {
    const korean = /^(20\d{2})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일$/u.exec(raw);
    const iso = korean ? `${korean[1]}-${korean[2].padStart(2, '0')}-${korean[3].padStart(2, '0')}` : raw;
    if (planCivilDate(iso)) return iso;
    return;
  }
  const typed = /^(\d{1,21}|\d{1,3}(?:,\d{3}){1,6})\s*(만|억)?\s*([주원])$/u.exec(raw);
  if (!typed || typed[3] !== unit) return;
  const scale = typed[2] === '만' ? 10_000n : typed[2] === '억' ? 100_000_000n : 1n;
  const value = BigInt(typed[1].replaceAll(',', '')) * scale;
  if ((allowZero || value > 0n) && value.toString().length <= 21) return value.toString();
}

function excluded(day: string, weekday: number) {
  return weekday === 0 || weekday === 6 || holidays.has(day);
}

function filingDate(trigger: string | undefined) {
  if (!trigger || trigger < calendarStart || trigger > calendarEnd) return;
  const date = planCivilDate(trigger);
  if (!date) return;
  let counted = 0;
  while (counted < 5) {
    date.setUTCDate(date.getUTCDate() + 1);
    const day = date.toISOString().slice(0, 10);
    if (day > calendarEnd) return;
    if (!excluded(day, date.getUTCDay())) counted++;
    if (counted === 5) return day;
  }
}

export function ownershipScenario(question: string) {
  const blocks = [...question.matchAll(/(?:^|\s)가정(?:값|\s*조건)?\s*[:：][ \t]*/gu)];
  const inline = blocks.length ? null
    : /(?:^|\s)((?:거래\s*)?수량\s*[:=]?\s*\d[^\r\n]*?)\s*(?:으로|로)?\s*가정(?:하면|하고|해|하여|한다|할)/u.exec(question);
  if (!blocks.length && !inline) return;
  const issues: string[] = [];
  const values: Partial<Record<(typeof fields)[number][0], string>> = {};
  if (blocks.length > 1) issues.push('가정값은 한 건씩 입력해 주세요.');
  else {
    const marker = blocks[0];
    const body = marker ? question.slice(marker.index + marker[0].length).trim().split(/\r?\n[ \t]*\r?\n/u, 1)[0] : inline?.[1] ?? '';
    const entries = body.replace(/(?:으로|로)?\s*가정(?:하면|하고|해|하여|한다면|한다|할).*$/u, '')
      .replace(/(?:으로|로)\s*(?:두고|놓고|설정하고|해서)\s+.*$/u, '')
      .replace(/[.!?。]+$/u, '').split(/[,;·](?!\d)|\r?\n/u).map(entry => entry.trim());
    for (const [key, label, pattern, unit] of fields) {
      const supplied = entries.flatMap(entry => pattern.exec(entry)?.[1] ?? []);
      const unique = [...new Set(supplied.map(value => assumptionValue(value, unit, key.startsWith('seller') || key.startsWith('buyer'))))];
      if (supplied.length && (unique.length !== 1 || unique[0] === undefined)) issues.push(`${label}의 형식 또는 중복 값을 확인해 주세요.`);
      else if (unique[0] !== undefined) values[key] = unique[0];
    }
    if (!Object.keys(values).length && !issues.length) issues.push('가정값 예시처럼 수량·단가·계약일·결제일을 입력해 주세요.');
  }
  const {contract, settlement} = values;
  const reversed = Boolean(contract && settlement && settlement < contract);
  if (reversed) issues.push('결제일이 계약일보다 앞섭니다. 날짜를 다시 입력해 주세요.');
  const plan = assessPlanSize({start: reversed ? '' : settlement ?? '', shares: values.shares ?? '',
    unitWon: values.unitWon ?? '', totalSecurities: values.issued ?? ''}, {
    seller: {shares: values.sellerShares ?? '', won: values.sellerWon ?? ''},
    buyer: {shares: values.buyerShares ?? '', won: values.buyerWon ?? ''},
  });
  const {plannedSizeReached} = plan;
  const statusFor = (size: typeof plan.seller.size) => plannedSizeReached ? 'reached' : size;
  const referenceDay = plan.referenceDate;
  const reference = referenceDay ? planCivilDate(referenceDay) : undefined;
  const advanceExcluded = referenceDay && referenceDay >= calendarStart && referenceDay <= calendarEnd && reference
    ? excluded(referenceDay, reference.getUTCDay()) : undefined;
  const afterSettlement = reversed ? undefined : filingDate(settlement);
  return {
    issues, contract, settlement, reversed, plan, advanceExcluded, plannedSizeReached,
    advance: {seller: statusFor(plan.seller.size), buyer: statusFor(plan.buyer.size)},
    disposition: {
      ownershipNeeded: (plan.shares !== undefined && plan.shares >= 1_000n) ||
        (plan.amount !== undefined && plan.amount >= 10_000_000n),
      ownershipDate: afterSettlement,
      largeHolding: {seller: afterSettlement, buyer: reversed ? undefined : filingDate(contract)},
    },
  };
}

export type OwnershipScenario = NonNullable<ReturnType<typeof ownershipScenario>>;
