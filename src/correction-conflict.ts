import {encodeDartText} from "./correction-reference-cases";
import type {ChatEvidence, ChatSource} from "./disclosure-library";

type QuotedValue = {value: string; source: ChatSource};
export type CorrectionConflict = {
  field: string;
  correction: QuotedValue;
  body: QuotedValue;
};

const receipt = "20261012000414";
const holdingConflict: CorrectionConflict = {
  field: "2026년 6월 30일 기준 자기주식 249,303주의 주식 종류",
  correction: {
    value: "우선주 249,303주",
    source: rowSource("자기주식 취득 및 처분 현황 · 기말수량 총계", "1&offset=892&length=71768", "우선주"),
  },
  body: {
    value: "보통주 249,303주",
    source: rowSource("자기주식 보유현황 · 보유수량 총계", "9&offset=162209&length=63815", "보통주", "4.98"),
  },
};

function rowSource(label: string, section: string, shareClass: string, suffix?: string): ChatSource {
  const viewer = `https://dart.fss.or.kr/report/viewer.do?rcpNo=${receipt}&dcmNo=11610440&eleId=${section}&dtd=dart4.xsd`;
  const anchor = `${encodeDartText(shareClass)}-,${encodeDartText("249,303")}${suffix ? ",-" + encodeDartText(suffix) : ""}`;
  return {label, url: viewer + "#:~:text=" + anchor};
}

export function asksForCorrectionConflict(text: string, comparingVersions: boolean) {
  if (!/본문/u.test(text) || !/정정\s*(?:표|사항)/u.test(text)) return false;
  return /불일치|상충|충돌|엇갈|어느\s*(?:쪽|값)|값[이가은는]?\s*(?:실제로\s*)?(?:다르|다른|달라)/u.test(text) ||
    (!comparingVersions && /다르|다른|달라|차이|비교|대조|나란히/u.test(text));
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
  const {companies, externalCompanies, receipts, periods, year, knowledgeDate} = query;
  const date = "2026-10-12";
  if (externalCompanies.length || companies.some(company => company !== "hold") ||
      (receipts.length && (receipts.length !== 1 || receipts[0] !== receipt)) ||
      (!receipts.length && !companies.length && !/기존|등록|사례|예시/u.test(query.cutoff.text)) ||
      (periods.length && (periods.length !== 1 || periods[0] !== "반기")) ||
      (year && year !== "2026") || (knowledgeDate && knowledgeDate < date) ||
      (/배당|권리행사|교환청구|행사\s*(?:기간|종료일)|주총\s*일자/u.test(query.cutoff.text) &&
        !/주식\s*(?:의\s*)?종류|보통주|우선주/u.test(query.cutoff.text))) return;
  return {id: receipt, title: "종근당홀딩스 2026년 반기보고서 기재정정", kind: "example",
    company: "종근당홀딩스", date, availableOn: date,
    text: holdingConflict.field, correctionConflict: holdingConflict, links: [holdingConflict.correction.source, holdingConflict.body.source]};
}
