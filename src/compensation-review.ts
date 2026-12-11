import raw from "./compensation-review-evidence.json";
import type {ChatCompany, ChatDetail, ChatSource} from "./disclosure-library";
import {verifiedAnnualCashDividend} from "./dividend-review";

type Original = {url: string; excerpt: string};
type Aggregate = Original & {count: string; total: string; average: string; equity?: Record<string, string>};
type Performance = Original & {directorTotal: string; auditorTotal: string; operatingProfit: string; tsr: string};
type Report = {companyId: string; receipt: string; publishedOn: string; periodEnd: string; role: string;
  omission?: Original; aggregate?: Partial<Record<string, Aggregate>>; performance?: Partial<Record<string, Performance>>;
  priorPrices?: Original & {startWon: number; endWon: number}; priorCashDividend?: Original & {won: number}};
type Period = "annual" | "half" | "quarter";
const performanceFields = [
  {key: "directorTotal", label: "이사 보수총액", unit: "백만원", match: /이사(?:의)?\s*보수/u},
  {key: "auditorTotal", label: "감사 보수총액", unit: "백만원", match: /감사(?:의)?\s*보수/u},
  {key: "operatingProfit", label: "영업이익", unit: "백만원", match: /영업이익/u},
  {key: "tsr", label: "TSR", unit: "", match: /tsr|총\s*주주\s*수익률/iu},
] as const;
const reports: Report[] = raw.filings;
const pdf = (file: number, page: number) => `https://www.fss.or.kr/fss/cmmn/file/fileDown.do?atchFileId=4f6a4647bbc745e8b1b3c4335023047c&fileSn=${file}#page=${page}`;
export const compensationTitle = {annual: "2025년 사업보고서", half: "2026년 반기보고서", quarter: "2026년 3분기보고서"};
export const compensationCheckedThrough = raw.checkedThrough;
export const compensationRules = {
  proposal: {label: "금융위 기업공시 개선방안 · 2025.11.17", url: "https://www.fsc.go.kr/no010101/85650"},
  adoption: {label: "금융위 개정 의결 · 2026.01.28", url: "https://www.fsc.go.kr/no010101/86150#:~:text=" + encodeURIComponent("임원보수 공시 내실화")},
  notice: {label: "금감원 기업공시서식 공지 · 2026.04.27", url: "https://dart.fss.or.kr/info/selectGuide.do?seqno=443"},
  timing: {label: "증권의 발행 및 공시 등에 관한 규정 · 제2026-6호 부칙", url: "https://www.law.go.kr/LSW/admRulLsInfoR.do?admRulSeq=2100000283270&chrClsCd=010201#:~:text=" + encodeURIComponent("제4-3조제1항제3호더목 및 러목 개정규정은 2026년 5월 1일부터 시행한다.")},
  form: {label: "금감원 작성기준 제9-2-1조 · PDF 200쪽", url: pdf(4, 200)},
  performance: {label: "금감원 성과표와 산식 · PDF 202쪽", url: pdf(4, 202)},
  omission: {label: "금감원 별지 제35호 · PDF 391쪽", url: pdf(5, 391)},
} satisfies Record<string, ChatSource>;

export function compensationQuestion(question: string) {
  const recalculate = /tsr|총\s*주주\s*수익률/iu.test(question) && /재계산|다시\s*계산|검산/u.test(question);
  if (!recalculate && !/임원.{0,10}보수|보수.{0,10}임원|이사[ㆍ·・와및\s]*감사.{0,12}보수|이사.{0,5}보수.{0,22}(?:성과|tsr|총주주)/iu.test(question)) return;
  const periods: Period[] = [];
  if (/사업\s*보고서|2025\s*년\s*결산/u.test(question)) periods.push("annual");
  if (/반기|상반기/u.test(question)) periods.push("half");
  if (/3\s*분기/u.test(question)) periods.push("quarter");
  const comparison = /비교|나란히|전후|같은|다른|대조/u.test(question);
  const year = /\b(20\d{2})\s*년\s*(?:결산|전기|귀속)/u.exec(question)?.[1];
  const calculationYears = [...new Set([...question.matchAll(/\b(20\d{2})\s*년(?!\s*(?:반기|상반기|[1-4]\s*분기|사업\s*보고서))/gu)]
    .map(match => match[1]))];
  const prior = /전기|전년|전년도|전전기/u.test(question);
  const requestedYear = year ?? (/전전기/u.test(question) ? "2024" : prior ? "2025" : undefined);
  const unsupportedPeriod = /(?:202[0-46-9]|203\d)\s*년\s*결산|(?:202[0-57-9]|203\d)\s*년\s*(?:반기|[1-4]\s*분기)|[124]\s*분기/u.test(question);
  const performance = /성과|영업이익|tsr|총\s*주주\s*수익률|이사(?:의)?\s*보수\s*총액/u.test(question);
  const metrics = performanceFields.filter(field => field.match.test(question));
  const aggregate = /이사[ㆍ·・와및\s]*감사\s*전체|전체\s*보수|보수지급|보수인원/u.test(question);
  const equity = /\brsu\b|주식\s*기준\s*보상|스톡옵션|미지급수량|시장가치/iu.test(question);
  const rule = /규정|개정|시행|의무|시작|언제부터|다음 공시|바뀌|작성기준/u.test(question);
  const correction = /정정\s*(?:본|판본|공시)|기재\s*정정/u.test(question);
  const latest = /(?:최종|최신|마지막)\s*정정/u.test(question);
  return {periods, comparison, requestedYear, unsupportedPeriod, performance, metrics, aggregate, equity, rule, correction, latest, recalculate,
    calculationYear: calculationYears.length === 1 ? calculationYears[0] : calculationYears.length === 0 ? requestedYear : undefined};
}

type Request = NonNullable<ReturnType<typeof compensationQuestion>>;

export function compensationRuleSources(asOf: string) {
  return [
    ...(asOf >= "2025-11-17" ? [compensationRules.proposal] : []),
    ...(asOf >= "2026-01-28" ? [compensationRules.adoption, compensationRules.timing] : []),
    ...(asOf >= "2026-04-27" ? [compensationRules.notice, compensationRules.form, compensationRules.performance, compensationRules.omission] : []),
  ];
}

export function compensationRuleDetails(asOf: string): ChatDetail[] {
  if (asOf < "2025-11-17") return [{label: "조회 범위", text: "공시 개선안의 공개 근거가 미확인입니다."}];
  if (asOf < "2026-01-28") return [{label: "금융위 개선방안", text: "2025-11-17 개선안을 발표했습니다. 조회일의 최종 개정 의결과 시행일은 미확인입니다."}];
  return [{label: "개정 적용 시점", text: `고시 부칙은 2026-05-01 시행을 정했습니다. 12월 결산사의 2026년 반기보고서부터 적용합니다.${asOf < "2026-05-01" ? " 조회일은 시행 전입니다." : ""}`},
    {label: "새 보수 표", text: "최근 3년의 이사·감사 보수총액과 1인당 평균 보수액을 영업이익·총주주수익률(TSR)과 함께 기재합니다. 주식기준보상은 실제 지급액과 아직 지급되지 않은 보상의 평가액을 구분하고 보수 종류별 산정 근거를 기재합니다."}];
}

export function compensationReports(company: ChatCompany, asOf: string, receipts: string[] = [], periods: Period[] = []) {
  return reports.filter(report => report.companyId === company && report.publishedOn <= asOf &&
    (!receipts.length || receipts.includes(report.receipt)) &&
    (!periods.length || periods.some(period => report.role === period || period === "half" && report.role === "half-correction")));
}

export function compensationReportName(report: Report) {
  return report.role === "half-correction" ? "2026년 반기 정정본" : compensationTitle[report.role as Period];
}

export function compensationOriginal(report: Report, row: Original, label: string): ChatSource {
  return {label: `DART ${label} · ${report.receipt}`, url: row.url, excerpt: row.excerpt};
}

export function compensationComparison(company: ChatCompany, asOf: string, period: Period, year: string, aggregate = false) {
  const report = compensationReports(company, asOf, [], [period]).find(item => item.role === period);
  if (!report) return;
  return {report, row: aggregate ? report.aggregate?.[year] : report.performance?.[year]};
}

const won = new Intl.NumberFormat("ko-KR");

function calculateTsr(startWon: number, endWon: number, dividendWon: number) {
  const basis = BigInt(startWon);
  const numerator = (BigInt(endWon) - basis + BigInt(dividendWon)) * 1000n;
  const absolute = numerator < 0n ? -numerator : numerator;
  const rounded = (2n * absolute + basis) / (2n * basis);
  return `${numerator < 0n && rounded ? "-" : ""}${rounded / 10n}.${rounded % 10n}%`;
}

export function compensationTsrInputs(company: ChatCompany, asOf: string): ChatDetail[] {
  const available = compensationReports(company, asOf);
  const stock = available.find(report => report.role === "half");
  const annual = available.find(report => report.role === "annual");
  const dividend = annual?.priorCashDividend;
  const approved = verifiedAnnualCashDividend(company, "2025", asOf);
  const prices = stock?.priorPrices;
  const quarter = available.find(report => report.role === "quarter");
  const laterPrices = quarter?.priorPrices;
  const same = !laterPrices || prices && prices.startWon === laterPrices.startWon && prices.endWon === laterPrices.endWon;
  const matchedDividend = dividend && approved && dividend.won === approved.won;
  const details: ChatDetail[] = [];
  if (stock && prices) details.push({label: "기초·기말 종가", text: `2024-12-30 ${won.format(prices.startWon)}원 · 2025-12-30 ${won.format(prices.endWon)}원. 보수 공시의 주식기준보상 시장가치 각주.`,
    source: compensationOriginal(stock, prices, "반기 사업연도말 종가 각주"),
    alternative: same && quarter && laterPrices ? compensationOriginal(quarter, laterPrices, "3분기 사업연도말 종가 각주") : undefined});
  if (annual && dividend && matchedDividend) details.push({label: "2025년 보통주 배당", text: `주당 현금배당금 ${won.format(dividend.won)}원. 사업보고서와 주총 승인 금액이 일치합니다.`,
    source: compensationOriginal(annual, dividend, "배당에 관한 사항"), alternative: approved.source});
  if (!prices || prices.startWon <= 0 || !dividend || !matchedDividend || !same) return [...details, {label: "2025년 TSR 재계산",
    text: same ? "미확인 · 조회일 기준으로 연말 종가와 승인된 주당 배당금 양쪽의 근거를 모두 확인해야 합니다."
      : "미확인 · 반기와 3분기의 종가 각주가 다릅니다.",
    source: !same && quarter && laterPrices ? compensationOriginal(quarter, laterPrices, "3분기 사업연도말 종가 각주") : undefined}];
  const value = calculateTsr(prices.startWon, prices.endWon, dividend.won);
  return [...details, {label: "2025년 TSR 재계산", text: `(${won.format(prices.endWon)} − ${won.format(prices.startWon)} + ${won.format(dividend.won)}) ÷ ${won.format(prices.startWon)} × 100 = ${value} (재계산)`,
    source: compensationRules.performance}, {label: "판단 범위",
    text: "공개 원문에서 확인한 입력을 금감원 산식에 넣은 값입니다. 각 판본에서 원래 사용한 산식 입력과 정정 필요 여부는 미확인입니다."}];
}

function compensationTsrDetails(company: ChatCompany, asOf: string, selected: Report[], onlyEdition: boolean): ChatDetail[] {
  const reported = selected.flatMap((report): ChatDetail[] => {
    const row = report.performance?.["2025"];
    if (row) return [{label: `${compensationReportName(report)}에 기재된 TSR`, text: row.tsr,
      source: compensationOriginal(report, row, "2025년 성과표 TSR")}];
    return report.omission ? [{label: compensationReportName(report), text: "임원 보수 기재 생략 · TSR 미확인",
      source: compensationOriginal(report, report.omission, "임원 보수 기재 생략")}] : [];
  });
  if (onlyEdition) return [...reported, {label: "지정 판본의 TSR 재계산",
    text: "미확인 · 지정한 접수 안에서 재계산에 필요한 입력을 모두 확인하지 못했습니다."}];
  return [...reported, ...compensationTsrInputs(company, asOf)];
}

export function compensationDetails(request: Request, company: ChatCompany, asOf: string, receipts: string[]) {
  if (request.recalculate && request.calculationYear !== "2025") return {title: "미확인 · TSR 재계산 범위",
    details: [{label: "결산기", text: "재계산할 연도를 한 해로 지정해 주세요. 현재 검증한 입력의 결산기는 2025년입니다."}]};
  if (request.unsupportedPeriod || receipts.length > 1 || !request.recalculate && !receipts.length && !request.periods.length) return {title: "미확인 · 임원 보수 공시 범위",
    details: [{label: "보고기간", text: "확인할 결산·반기·3분기 또는 접수번호를 지정해 주세요."}]};
  const available = compensationReports(company, asOf, receipts, request.periods);
  const corrections = available.filter(report => report.role === "half-correction");
  if (!receipts.length && request.correction && !request.latest && corrections.length > 1) return {title: "정정 접수 선택",
    details: [], receiptChoices: corrections.map(({receipt, publishedOn}) => ({receipt, publishedOn}))};
  const selected = receipts.length ? available : request.correction ? corrections.slice(-1) : available.filter(report => report.role !== "half-correction");
  if (request.recalculate) return {title: "임원 보수 공시 · 총주주수익률 검산",
    details: compensationTsrDetails(company, asOf, selected, receipts.length > 0 || request.correction)};
  if (!selected.length) return {title: "미확인 · 지정 판본의 임원 보수 근거", details: [{label: "조회 결과", text: "조회일까지 공개된 지정 회사·보고기간·접수의 임원 보수 원문 근거가 미확인입니다."}]};
  const details: ChatDetail[] = [];
  const comparisons: string[] = [];
  const metrics = request.metrics.length ? request.metrics : performanceFields;
  for (const report of selected) {
    const name = compensationReportName(report);
    const fiscal = request.requestedYear ?? report.periodEnd.slice(0, 4);
    const aggregate = report.aggregate?.[fiscal];
    const performance = report.performance?.[fiscal];
    if (report.omission) {
      details.push({label: name, text: "공시가 서식에 따른 임원 보수 기재 생략을 밝혔습니다. 이 분기보고서에서 보수액과 TSR은 미확인입니다.",
        source: compensationOriginal(report, report.omission, "임원 보수 기재 생략"), alternative: compensationRules.omission});
      continue;
    }
    if (request.aggregate || request.equity || report.role === "annual" && !request.performance) {
      details.push({label: `${name} · ${fiscal}년 이사·감사 전체`,
        text: aggregate ? `인원 ${aggregate.count}명, 보수총액 ${aggregate.total}백만원, 1인당 평균 ${aggregate.average}백만원.` : "지정연도 보수총액은 미확인입니다.",
        source: aggregate && compensationOriginal(report, aggregate, "이사·감사 전체 보수 행")});
      if (aggregate && request.aggregate) comparisons.push(aggregate.total);
      if (request.equity) details.push({label: `${name} · 주식기준보상`,
        text: aggregate?.equity ? `지급액 ‘${aggregate.equity.payment}’, 미지급수량 ‘${aggregate.equity.unpaid}’, 시장가치 ‘${aggregate.equity.marketValue}’ 표기입니다. 실제 지급·부여 여부는 이 근거에서 미확인입니다.` : "요청한 주식기준보상 금액과 수량은 미확인입니다.",
        source: aggregate?.equity && compensationOriginal(report, aggregate, "주식기준보상 열의 해당 연도 행")});
    }
    if (request.performance || !request.aggregate && !request.equity && report.role !== "annual") {
      details.push({label: `${name} · ${fiscal}년 보수와 성과`,
        text: performance ? metrics.map(({label, key, unit}) => `${label} ${performance[key]}${unit}`).join(" · ") : "지정연도의 보수·성과 표는 미확인입니다.",
        source: performance && compensationOriginal(report, performance, "임원 보수 및 성과 행")});
      if (performance && !request.aggregate) comparisons.push(metrics.map(({key}) => performance[key]).join("|"));
    }
  }
  if (request.comparison && selected.length > 1 && comparisons.length === selected.length && request.requestedYear) {
    details.push({label: `${request.requestedYear}년 수치 대조`, text: new Set(comparisons).size > 1
      ? "같은 연도에 대한 표기가 다릅니다. 값이 달라진 이유와 확정값, 정정 필요 여부는 미확인입니다."
      : "확인한 항목의 기재값이 일치합니다."});
  }
  return {title: "임원 보수 · 공시에 기재된 값", details};
}
