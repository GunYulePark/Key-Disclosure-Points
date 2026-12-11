import {ckdTreasuryBody} from "./disclosure-changes";
import type {ChatDetail} from "./disclosure-library";

// The three original I.4 sections have the same verified content. Their
// document IDs and section positions still belong to different receipts.
const sectionsByReceipt = new Map([
  ["20261022000303", {document: "11623761", correctionLength: 73055, bodyOffset: 132324, kindSuffix: "000386", kindDocument: "20261022000986", kindTime: "15:41"}],
  ["20261022000477", {document: "11624610", correctionLength: 73036, bodyOffset: 132305, kindSuffix: "000682", kindDocument: "20261022001617", kindTime: "17:26"}],
  ["20261022000500", {document: "11624747", correctionLength: 73036, bodyOffset: 132305, kindSuffix: "000721", kindDocument: "20261022001693", kindTime: "17:46"}],
]);

export const ckdTreasuryCorrectionDate = "2026-10-22";

export function hasTreasuryCorrectionReceipt(receipt: string) {
  return sectionsByReceipt.has(receipt);
}

const kindDocumentUrl = (entry: {kindSuffix: string; kindDocument: string}) =>
  `https://kind.krx.co.kr/external/2026/10/22/${entry.kindSuffix}/${entry.kindDocument}/11012.htm`;

export function ckdTreasuryCorrectionVersions() {
  return [...sectionsByReceipt].map(([receipt, entry]) => ({receipt, kindTime: entry.kindTime,
    correction: kindDocumentUrl(entry) + "#:~:text=" + ckdTreasuryBody.correctionTable.row,
    body: kindDocumentUrl(entry) + "#toc_8"}));
}

export function treasuryCorrectionFields(receipt: string): ChatDetail[] | undefined {
  const entry = sectionsByReceipt.get(receipt);
  if (!entry) return;
  const viewer = "https://dart.fss.or.kr/report/viewer.do?rcpNo=" + receipt + "&dcmNo=" + entry.document;
  const menu = "https://dart.fss.or.kr/dsaf001/main.do?rcpNo=" + receipt + "#att";
  const kindDocument = kindDocumentUrl(entry);
  const kindMenu = `https://kind.krx.co.kr/common/disclsviewer.do?method=search&acptno=20261022${entry.kindSuffix}`;
  return [
    {
      label: "정정표에 적힌 변경",
      text: ckdTreasuryBody.correctionTable.text,
      source: {label: "이 판본의 정정사항 표", url: viewer + "&eleId=1&offset=893&length=" + entry.correctionLength
        + "&dtd=dart4.xsd#:~:text=" + ckdTreasuryBody.correctionTable.row, excerpt: ckdTreasuryBody.correctionTable.excerpt},
      alternative: {label: "KIND 정정표 첨부 행", url: kindDocument + "#:~:text=" + ckdTreasuryBody.correctionTable.row},
    },
    {
      label: "정정 후 본문",
      text: ckdTreasuryBody.corrected.text,
      source: {label: "이 판본의 I.4 주식의 총수 등", url: viewer + "&eleId=9&offset=" + entry.bodyOffset
        + "&length=59337&dtd=dart4.xsd#:~:text=" + encodeURIComponent(ckdTreasuryBody.corrected.fragment)},
      alternative: {label: "KIND 본문 I.4", url: kindDocument + "#toc_8"},
    },
    {
      label: "첨부선택 메뉴",
      text: "이 판본의 현재 DART 메뉴에 2026-10-22 [추가] 자기주식보고서가 표시됩니다.",
      source: {label: "이 판본의 DART 첨부선택 메뉴", url: menu},
      alternative: {label: "KIND 첨부문서 선택 · 누적", url: kindMenu},
    },
    {
      label: "실제 첨부가 추가된 접수",
      text: "미확인. 첨부 메뉴는 누적 목록이며 추가 게시일을 표시합니다.",
    },
  ];
}
