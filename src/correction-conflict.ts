import {dartRowBelongsTo, encodeDartText} from "./correction-reference-cases";
import type {ChatEvidence, ChatSource} from "./disclosure-library";
import type {FilingRevision, RevisionSource} from "./revision-review";
import holdingsConflictRows from "./holdings-correction-conflict-rows.json";

type QuotedValue = {value: string; source: ChatSource; alternative?: ChatSource; proof?: RevisionSource};
type Corroboration = QuotedValue & {
  publishedOn: string;
  scope: "same-period" | "related" | "later-period";
  location: string;
};
type Conflict = {
  field: string;
  correction: QuotedValue;
  body: QuotedValue;
  corroboration: Corroboration[];
};
export type CorrectionComparison = {
  field: string;
  correction?: QuotedValue;
  body?: QuotedValue;
  state: "match" | "conflict" | "unconfirmed";
  corroboration: Corroboration[];
  confirmedValue?: string;
};

const receipt = "20261012000414";
const receivedOn = "2026-10-12";
const kindCorrection = "https://kind.krx.co.kr/external/2026/10/12/000638/20261012001527/11012.htm";
const signedReport = "https://kind.krx.co.kr/external/2026/10/12/000643/20261012001537/90287.htm";
const reviewReport = "https://kind.krx.co.kr/external/2026/08/14/003437/20260814012110/90020.htm";
const bondFiling = "https://kind.krx.co.kr/external/2025/10/15/000607/20251015001594/11326.htm";

function citedFilingValue(value: string, label: string, section: "correction" | "body", proof: RevisionSource): QuotedValue {
  return {
    value, proof,
    source: {label, url: proof.url, excerpt: proof.excerpt},
    alternative: {label: section === "body" ? "KIND 본문 절" : "KIND 정정사항", url: kindCorrection + (section === "body" ? "#toc_8" : "")},
  };
}

function thirdQuarterValue(value: string, label: string, location: string, proof: RevisionSource): Corroboration {
  return {value, scope:"later-period", publishedOn:"2026-11-16", location, proof,
    source:{label, url:proof.url, excerpt:proof.excerpt}};
}

const stockClass: Conflict = {
  field: "2026년 6월 30일 기준 자기주식 249,303주의 주식 종류",
  correction: citedFilingValue("우선주 249,303주", "취득·처분 현황의 기말수량 총계", "correction", holdingsConflictRows.stockClassCorrection),
  body: citedFilingValue("보통주 249,303주", "자기주식 보유현황의 보유수량 총계", "body", holdingsConflictRows.stockClassBody),
  corroboration: [
    {scope: "same-period", publishedOn: receivedOn, value: "보통주 249,303주",
      source: {label: "자기주식보고서 날인본", url: signedReport},
      location: "1쪽 · 2026년 6월 30일 자기주식 보유현황 총계"},
    {scope: "same-period", publishedOn: "2026-08-14", value: "보통주 249,303주",
      source: {label: "반기재무제표 검토보고서", url: reviewReport + "#:~:text=" + encodeDartText("기명식 보통주 249,303주를 한국예탁결제원에 예탁하고")},
      location: "2026년 6월 30일 반기재무제표 주석 · 교환사채 아래 주석 1"},
    thirdQuarterValue("보통주 249,303주", "3분기 자기주식 보유현황", "2026년 9월 30일 · 자기주식 보유수량 총계",
      holdingsConflictRows.stockClassSecondPeriod),
  ],
};

const exchangeEnd: Conflict = {
  field: "제3회 교환사채 권리행사 가능기간 종료일",
  correction: citedFilingValue("2030-09-23", "자기주식 보유현황 주석 2", "correction", holdingsConflictRows.exerciseEndCorrection),
  body: citedFilingValue("2030-09-30", "단기 자기주식 취득·처분·소각 계획 주석 1", "body", holdingsConflictRows.exerciseEndBody),
  corroboration: [
    {scope: "same-period", publishedOn: receivedOn, value: "2030-09-23",
      source: {label: "자기주식보고서 날인본", url: signedReport},
      location: "1쪽 · 자기주식 보유현황 주석 2 및 단기 계획의 계속보유 행"},
    {scope: "same-period", publishedOn: "2026-08-14", value: "2030-09-23",
      source: {label: "반기재무제표 검토보고서", url: reviewReport + "#:~:text=" + encodeDartText("종료일") + "-," + encodeDartText("2030년 09월 23일")},
      location: "2026년 6월 30일 반기재무제표 주석 · 제3회 교환사채 표"},
    {scope: "related", publishedOn: "2025-10-15", value: "2030-09-23",
      source: {label: "제3회 교환사채권 발행결정", url: bondFiling + "#:~:text=" + encodeDartText("종료일") + "-," + encodeDartText("2030년 09월 23일")},
      location: "9. 교환에 관한 사항 · 발행 결정 당시 교환청구기간 종료일"},
    thirdQuarterValue("2030-09-23", "3분기 자기주식 보유현황 주석", "2026년 9월 30일 · 보유현황 주석 2",
      holdingsConflictRows.exerciseEndSecondPeriodHoldings),
    thirdQuarterValue("2030-09-23", "3분기 단기 계획 주석", "2026년 9월 30일 · 단기 자기주식 계획 주석 1",
      holdingsConflictRows.exerciseEndSecondPeriodPlan),
  ],
};

function filingEvidence(selected: Conflict[], knowledgeDate?: string, includeLater = true): ChatEvidence {
  const correctionComparisons = selected.map(conflict => resolveCorrectionConflict(includeLater ? conflict : {
    ...conflict, corroboration:conflict.corroboration.filter(source => source.scope !== "later-period"),
  }, knowledgeDate));
  const sources = correctionComparisons.flatMap(item => [item.correction.source, item.body.source, ...item.corroboration.map(entry => entry.source)]);
  return {id: receipt, title: "종근당홀딩스 2026년 반기보고서 기재정정", kind: "example",
    company: "종근당홀딩스", date: receivedOn, availableOn: receivedOn,
    text: selected.map(item => item.field).join("\n"), correctionComparisons,
    links: [...new Map(sources.map(source => [source.url, source])).values()]};
}

export function registeredCorrectionConflict(receiptNo: string, asOf?: string) {
  return receiptNo === receipt && (!asOf || asOf >= receivedOn) ? filingEvidence([stockClass, exchangeEnd], asOf) : undefined;
}

export function revisionConflictEvidence(item: FilingRevision, asOf?: string) {
  if (item.company === "hold" && item.publishedOn === receivedOn && item.periodEnd === "2026-06-30") {
    return registeredCorrectionConflict(item.receipt, asOf);
  }
}

export function resolveCorrectionConflict(conflict: Conflict, asOf?: string): Conflict & CorrectionComparison {
  const corroboration = conflict.corroboration.filter(source => !asOf || source.publishedOn <= asOf);
  const values = new Set(corroboration.filter(source => source.scope === "same-period").map(source => source.value));
  const [value] = values;
  const confirmedValue = values.size === 1 && [conflict.correction.value, conflict.body.value].includes(value) ? value : undefined;
  return {...conflict, corroboration, confirmedValue, state: "conflict"};
}

export function compareFilingValues(field: string, filingReceipt: string, changedValue?: QuotedValue, bodyValue?: QuotedValue,
  kindDocument?: string): CorrectionComparison {
  const belongsToFiling = (source: ChatSource) => dartRowBelongsTo(filingReceipt, source) ||
    (kindDocument?.startsWith("https://kind.krx.co.kr/external/") && source.url.startsWith(kindDocument + "#") && source.url.includes(":~:text="));
  const correction = changedValue && belongsToFiling(changedValue.source) ? changedValue : undefined;
  const body = bodyValue && belongsToFiling(bodyValue.source) ? bodyValue : undefined;
  return {field, correction, body, corroboration: [],
    state: correction && body ? correction.value === body.value ? "match" : "conflict" : "unconfirmed"};
}

export function correctionComparisonStatus(item: CorrectionComparison) {
  if (item.state === "match") return "두 원문 값 일치";
  if (item.state === "unconfirmed") return "미확인 · 대조할 원문 행 부족";
  return item.confirmedValue ? "공식 근거 확인값 " + item.confirmedValue : "확정값 미확인 · 같은 기준일의 별도 근거가 필요합니다.";
}

export function asksForLaterCorrectionEvidence(text: string) {
  return /후속|이후|다음\s*(?:분기|보고서)|3\s*분기/u.test(text);
}

export function asksForCorrectionConflict(text: string, comparingVersions: boolean) {
  if (asksForLaterCorrectionEvidence(text) && /반기\s*(?:보고서)?\s*정정|20261012000414/u.test(text) &&
      /(?:불일치|표기|오류|바로\s*잡|정리|고쳐)/u.test(text) && /자기\s*주식|교환\s*사채|권리\s*행사/u.test(text)) return true;
  if (!/본문/u.test(text) || !/정정\s*(?:표|사항)/u.test(text)) return false;
  return /불일치|상충|충돌|엇갈|어느\s*(?:쪽|값)|값[이가은는]?\s*(?:실제로\s*)?(?:다르|다른|달라)/u.test(text) ||
    (!comparingVersions && /다르|다른|달라|차이|비교|대조|나란히|일치|같나|같은지|같습니까/u.test(text));
}

export function correctionConflictEvidence(query: {
  cutoff: {text: string};
  companies: string[];
  externalCompanies: string[];
  receipts: string[];
  periods: string[];
  year: string;
  knowledgeDate?: string;
}): ChatEvidence | undefined {
  const {cutoff: {text}, companies, externalCompanies, receipts, periods, year, knowledgeDate} = query;
  const includesHalfYear = periods.includes("반기") || receipts[0] === receipt;
  const includesLater = asksForLaterCorrectionEvidence(text);
  if (externalCompanies.length || companies.some(company => company !== "hold") ||
      (receipts.length && (receipts.length !== 1 || receipts[0] !== receipt)) ||
      (!receipts.length && !companies.length && !/기존|등록|사례|예시/u.test(text)) ||
      (periods.length && (!includesHalfYear || periods.some(period => period !== "반기" && !(includesLater && period === "3분기")))) ||
      (year && year !== "2026") || (knowledgeDate && knowledgeDate < receivedOn)) return;
  const asksStockClass = /주식\s*(?:의\s*)?종류|보통주|우선주/u.test(text);
  const asksExchangeEnd = /권리행사|교환청구|교환\s*종료일|행사\s*(?:가능\s*)?(?:기간|종료일)/u.test(text);
  if (!asksStockClass && !asksExchangeEnd && /배당|주총\s*일자|사채\s*만기|발행\s*금액/u.test(text)) return;
  const selected = asksStockClass || asksExchangeEnd
    ? [...(asksStockClass ? [stockClass] : []), ...(asksExchangeEnd ? [exchangeEnd] : [])]
    : [stockClass, exchangeEnd];
  return filingEvidence(selected, knowledgeDate, includesLater);
}
