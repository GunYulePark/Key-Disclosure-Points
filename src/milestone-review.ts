export type MilestoneStage = 'unknown' | 'intermediate' | 'development-final' | 'approval-final' | 'contract-final';
export type ReceiptStatus = 'unknown' | 'expected' | 'confirmed' | 'received';

export interface MilestoneFacts {
  stage: MilestoneStage;
  receipt: ReceiptStatus;
  eventDate: string;
}

export const startingFacts: MilestoneFacts = {stage:'unknown', receipt:'unknown', eventDate:''};

export const stageLabels: Record<MilestoneStage, string> = {
  unknown:'미확인',
  intermediate:'중간 마일스톤',
  'development-final':'개발 단계 최종',
  'approval-final':'허가·판매 단계 최종',
  'contract-final':'계약 최종',
};

export const receiptLabels: Record<ReceiptStatus, string> = {
  unknown:'미확인',
  expected:'수령 예정',
  confirmed:'금액 확정 · 미수령',
  received:'수령 완료',
};

export const ckd510 = {
  code:'CKD-510',
  counterparty:'Novartis Pharma AG',
  contractDate:'2023-11-06',
  contractUsd:1_305_000_000,
  upfrontUsd:80_000_000,
  knownMilestoneUsd:5_000_000,
  financialYear:'2025',
  consolidatedAssets:1_800_298_497_462n,
  consolidatedEquity:1_006_355_957_106n,
  consolidatedSales:1_692_403_987_134n,
  shareCapital:34_506_950_000n,
  largeCompanyAssets:2_000_000_000_000n,
  guidancePosted:'2026-12-03',
};

const wonUnits = {조: 1_000_000_000_000n, 억: 100_000_000n, 만: 10_000n, 원: 1n};

export function wonAmount(value: string, unit: keyof typeof wonUnits) {
  if (!/^(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$/u.test(value)) return null;
  const [whole, fraction = ""] = value.replaceAll(",", "").split(".");
  if (whole.length > 16 || fraction.length > 12) return null;
  const scale = 10n ** BigInt(fraction.length);
  const numerator = BigInt(whole + fraction) * wonUnits[unit];
  return numerator % scale === 0n ? numerator / scale : null;
}

export function parseMilestoneQuestion(question: string) {
  const text = question.normalize('NFKC');
  const supported = /\bCKD[\s\-–‑]*510\b/i.test(text) && /마일\s*스톤|milestone/i.test(text) && !/종근당홀딩스|경보제약/.test(text);
  const tokens = Array.from(text.matchAll(/(?<![\d,.])[+-]?((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)\s*([조억만]|원)(?:\s*원)?(?!\d)/g));

  if (tokens.length !== 1 || /USD|EUR|달러|유로|\$|€|누적|합계|합산|총액|[조억만원]\s*(?:미만|초과|이상|이하)|(?:\d[\d,.]*\s*[~～–]\s*\d)|-\s+\d/i.test(text)) {
    return {supported, amount:null};
  }

  const [matched, value, unit] = tokens[0];
  if (matched.startsWith('-')) return {supported, amount:null};
  const amount = wonAmount(value, unit as '조' | '억' | '만' | '원');
  return {supported, amount:amount && amount > 0n ? amount : null};
}

export function compareMilestone(amount: bigint | null, equity: bigint | null, sales: bigint | null, capital: bigint | null, bps: bigint) {
  if (equity === null || sales === null) return null;
  const useCapital = equity <= 0n || sales <= 0n;
  const base = useCapital ? capital : equity < sales ? equity : sales;
  if (base === null || base <= 0n) return null;
  return {
    base,
    useCapital,
    meets:amount === null ? null : amount * 10_000n >= base * bps,
    thresholdEok:Number(base * bps) / 1_000_000_000_000,
    ratio:amount === null ? null : Number(amount) * 100 / Number(base),
  };
}

export function assessMilestone(amount: bigint | null, facts: MilestoneFacts) {
  const {consolidatedEquity, consolidatedSales, shareCapital, guidancePosted} = ckd510;
  const regular = compareMilestone(amount, consolidatedEquity, consolidatedSales, shareCapital, 500n)!;
  const large = compareMilestone(amount, consolidatedEquity, consolidatedSales, shareCapital, 250n)!;
  const dateState = !facts.eventDate ? 'unknown'
    : facts.eventDate < guidancePosted ? 'before'
      : facts.eventDate > '2026-12-31' ? 'new-year' : 'within';
  const finalStage = facts.stage !== 'unknown' && facts.stage !== 'intermediate';

  if (dateState === 'before') return {regular, large, dateState, headline:'사건일 당시 기준 확인', conclusion:'입력한 날짜는 12월 개정본 게시 전입니다. 당시 적용 판본과 공시 유형을 대조하세요.', level:'review'};
  if (dateState === 'new-year') return {regular, large, dateState, headline:'사건일 적용 기준 확인', conclusion:'사건일의 가이드라인 판본, 적용 재무제표와 대규모법인 해당 여부를 확인하세요. 아래 수치는 2025년 결산으로 계산한 비교값입니다.', level:'review'};
  if (finalStage) {
    const received = facts.receipt === 'received';
    return {regular, large, dateState, headline:received ? '공시 권고 · 최종 마일스톤 수령' : '공시 준비 · 최종 마일스톤', conclusion:'12월 개정 가이드라인은 단계별 최종 마일스톤의 실제 수령 시 금액과 관계없이 공시를 권고합니다.', level:'priority'};
  }
  if (amount === null) return {regular, large, dateState, headline:'단일 마일스톤 금액 확인', conclusion:'이번 건의 원화 금액 한 개와 해당 단계의 최종 여부를 확인하세요.', level:'review'};
  if (regular.meets) return {regular, large, dateState, headline:'5% 금액 기준 충족 · 공시 우선 검토', conclusion:'2025년 연결 결산 예시에서 단일 마일스톤 공시 권고 기준을 충족합니다. 사유 발생일 기준 재무 수치와 실제 수령 여부를 확인하세요.', level:'priority'};
  if (facts.stage === 'unknown') return {regular, large, dateState, headline:'최종 마일스톤 여부 확인', conclusion:'2025년 연결 결산 예시의 5% 금액 기준에는 미달합니다. 개발 또는 허가·판매 단계의 최종 마일스톤을 실제 수령하면 금액과 관계없이 공시를 권고합니다.', level:'review'};
  return {regular, large, dateState, headline:'5% 금액 기준 미달 · 중요성 별도 검토', conclusion:'중간 마일스톤으로 입력한 경우입니다. 과거 자율공시 선례와 투자판단에 미치는 영향을 검토해 공시 유형을 결정하세요.', level:'review'};
}
