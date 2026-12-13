import data from "./krx-threshold-evidence.json";
import englishRules from "./krx-english-rules.json";
import {krxEnglishDocument} from "./krx-english-query.mjs";
import {groupAssetEvidence} from "./group-assets";
import {wonAmount} from "./milestone-review";
import type {ChatCompany, ChatSource} from "./disclosure-library";

export const krxMarketThresholdWon = 2_000_000_000_000n;
export const krxMarketThresholdThrough = data.checkedThrough;
export const krxEnglishApprovedOn = "2026-01-28";
export const krxEnglishBylawOn = englishRules.publishedOn;

export const krxEnglishProposal: ChatSource = {
  label: "금융위원회 기업공시 개선방안 · 2025.11.17",
  url: "https://www.fsc.go.kr/no010101/85650#:~:text=%EC%98%81%EB%AC%B8%EA%B3%B5%EC%8B%9C%20%EC%9D%98%EB%AC%B4%20%EB%8C%80%EC%83%81%EB%B2%95%EC%9D%B8%20%ED%99%95%EB%8C%80",
  excerpt: "코스피 영문공시 의무 대상 확대 방안",
};
export const krxEnglishAdoption: ChatSource = {
  label: "금융위원회 거래소 공시규정 개정 의결 · 2026.01.28",
  url: "https://www.fsc.go.kr/no010101/86150#:~:text=%EC%98%81%EB%AC%B8%EA%B3%B5%EC%8B%9C%20%EC%9D%98%EB%AC%B4%ED%99%94%20%ED%99%95%EB%8C%80",
  excerpt: "2단계 대상 확대와 주주총회 표결결과 적용 시점",
};
export const krxEnglishNotice: ChatSource = {
  label: "한국거래소 개정 통보 · 2026.01.30",
  url: englishRules.notice.url,
  excerpt: englishRules.notice.excerpt,
};
export const krxFinalEnglishRule: ChatSource = {
  label: "거래소 법무포털 · 공시규정 제48조 및 시행세칙 제18조의4",
  url: "https://rule.krx.co.kr/out/index.do",
  excerpt: "시행세칙 제18조의4 제2항부터 제4항, 2026.01.30 제2407호 부칙 제1·2조",
};

export function krxEnglishSource(field: keyof typeof englishRules.sections): ChatSource {
  const {section,document,url} = krxEnglishDocument(field);
  return {label: `거래소 통보 첨부 · ${section.label} · PDF ${section.page}쪽`, url,
    excerpt: section.quote, sha256: document.sha256};
}
export const krxEnglishDeadlines = "일반 의무법인은 국문 공시 후 3매매거래일 이내입니다. 최근 3사업연도 평균 외국인지분율이 10조원 이상 회사에서 5% 이상이거나 2조원 이상 10조원 미만 회사에서 30% 이상이면 원칙적으로 당일입니다. 당일 제출 대상의 오후 국문공시는 다음 날 오전, 공시규정 제8조 자회사 공시는 3매매거래일 이내입니다.";
export const krxEnglishTransitionText = "3월 1일부터 4월 30일까지는 종전 1단계 의무법인에 주주총회 결의 영문공시를 적용합니다. 특례의 영문공시 기한은 국문공시 후 3매매거래일 이내입니다.";
const facilityManual: ChatSource = {
  label: "한국거래소 공시·상장 업무해설서 · PDF 61쪽",
  url: "https://kind.krx.co.kr/external/dst/reference/11635/%EC%9C%A0%EA%B0%80%EC%A6%9D%EA%B6%8C%EC%8B%9C%EC%9E%A5%20%EA%B3%B5%EC%8B%9C_%EC%83%81%EC%9E%A5%20%EC%97%85%EB%AC%B4%ED%95%B4%EC%84%A4%EC%84%9C.pdf#page=61",
  excerpt: "공시규정 제7조제1항제2호나목(1) · 신규시설투자 자기자본의 10%, 대규모법인 5% 이상",
};
const legacyFacilityManual: ChatSource = {
  ...facilityManual,
  label: "한국거래소 2023년 공시·상장 업무해설서 · PDF 29쪽",
  url: facilityManual.url.replace("/11635/", "/10827/").replace("#page=61", "#page=29"),
};

type MarketTopic = "english" | "facility";
export function krxMarketTopic(text: string): MarketTopic | undefined {
  if (/영문\s*공시/u.test(text)) return "english";
  if (/(?:신규\s*)?시설\s*투자|공장\s*신설/u.test(text) && /2\s*조|대규모법인|공시\s*기준/u.test(text)) return "facility";
}

export function krxFacilityRule(asOf: string) {
  return asOf >= "2026-01-08" ? facilityManual : legacyFacilityManual;
}

export function krxAssetWindow(asOf: string, topic: MarketTopic) {
  const month = topic === "english" ? "05" : "04";
  const year = Number(asOf.slice(0, 4));
  const fiscalYear = year - (asOf.slice(5, 7) >= month ? 1 : 2);
  return {periodEnd: `${fiscalYear}-12-31`, appliesFrom: `${fiscalYear + 1}-${month}-01`};
}

const cleanAnchor = (value: string) => encodeURIComponent(value).replaceAll("-", "%2D");
function sectionTextLink(url: string, start: string, end?: string) {
  return url + ":~:text=" + cleanAnchor(start) + (end ? "," + cleanAnchor(end) : "");
}

export function krxMarketAsset(company: ChatCompany, asOf: string, topic: MarketTopic) {
  const window = krxAssetWindow(asOf, topic);
  if (window.periodEnd === "2025-12-31") {
    const {annual} = groupAssetEvidence(company, asOf);
    const row = annual?.consolidated ?? (annual?.noConsolidated ? annual.separate : undefined);
    return {window, asset: row && {value: row.valueWon, display: row.display, scope: row.scope,
      source: row.source, noConsolidated: annual?.noConsolidated}};
  }
  const historical = data.annual2024[company];
  if (window.periodEnd !== historical.periodEnd || historical.publishedOn > asOf) return {window, asset: undefined};
  const source: ChatSource = {
    label: `KIND 사업보고서 ${historical.scope === "consolidated" ? "연결" : "개별"} 자산총계 · ${historical.receipt}`,
    url: sectionTextLink(historical.url, "자산총계", historical.display),
    excerpt: `자산총계 | ${historical.header} | ${historical.display}원`,
  };
  const noConsolidated = "noConsolidated" in historical ? {
    label: "KIND 2024년 연결재무제표 절",
    url: sectionTextLink(historical.noConsolidated.url, historical.noConsolidated.excerpt),
    excerpt: historical.noConsolidated.excerpt,
  } : undefined;
  return {window, asset: {value: BigInt(historical.scaledWon), display: historical.display,
    scope: historical.scope, source, noConsolidated}};
}

export function krxReportedEnglish(company: ChatCompany, asOf: string) {
  const report = data.englishReported[company];
  if (report.publishedOn > asOf) return;
  const source: ChatSource = {
    label: `KIND 지배구조보고서 영문공시 절 · DART ${report.dartReceipt}`,
    url: "annualMeetingResultOn" in report ? sectionTextLink(report.url,
      company === "hold" ? report.annualMeetingResultOn.replaceAll("-", ".") : report.annualMeetingResultOn,
      "정기주주총회결과") : sectionTextLink(report.url, report.noEnglishText),
    excerpt: report.excerpt,
  };
  return {publishedOn: report.publishedOn, ratio: report.ratio, source, detail: "annualMeetingResultOn" in report
    ? `정기주주총회 결과의 영문 제출일을 ${report.annualMeetingResultOn}로 기재했습니다.` : report.noEnglishText};
}

export function krxThresholdScenario(assets: string, equity: string, investment: string) {
  const assetWon = wonAmount(assets.trim(), "원");
  const equityWon = wonAmount(equity.trim(), "원");
  const investmentWon = wonAmount(investment.trim(), "원");
  const englishEligible = assetWon === null ? null : assetWon >= krxMarketThresholdWon;
  const threshold = englishEligible === null ? null : englishEligible ? 5 : 10;
  const facilityState = equityWon === null || equityWon <= 0n || investmentWon === null || threshold === null
    ? "missing" : investmentWon * 100n >= equityWon * BigInt(threshold) ? "file" : "below";
  return {englishEligible, threshold, facilityState};
}
