import {ckdTreasuryBody} from "./disclosure-changes";
import type {ChatSource} from "./disclosure-library";

export type TreasuryReceiptField = {label: string; text: string; source?: ChatSource};

// The three original I.4 sections have the same verified content. Their
// document IDs and section positions still belong to different receipts.
const sectionsByReceipt = new Map([
  ["20261022000303", {document: "11623761", correctionLength: 73055, bodyOffset: 132324}],
  ["20261022000477", {document: "11624610", correctionLength: 73036, bodyOffset: 132305}],
  ["20261022000500", {document: "11624747", correctionLength: 73036, bodyOffset: 132305}],
]);

export const ckdTreasuryCorrectionDate = "2026-10-22";

export function hasTreasuryCorrectionReceipt(receipt: string) {
  return sectionsByReceipt.has(receipt);
}

export function treasuryCorrectionFields(receipt: string): TreasuryReceiptField[] | undefined {
  const entry = sectionsByReceipt.get(receipt);
  if (!entry) return;
  const viewer = "https://dart.fss.or.kr/report/viewer.do?rcpNo=" + receipt + "&dcmNo=" + entry.document;
  const menu = "https://dart.fss.or.kr/dsaf001/main.do?rcpNo=" + receipt + "#att";
  return [
    {
      label: "정정표에 적힌 변경",
      text: ckdTreasuryBody.correctionTable.text,
      source: {label: "이 판본의 정정사항 표", url: viewer + "&eleId=1&offset=893&length=" + entry.correctionLength
        + "&dtd=dart4.xsd#:~:text=" + ckdTreasuryBody.correctionTable.row},
    },
    {
      label: "정정 후 본문",
      text: ckdTreasuryBody.corrected.text,
      source: {label: "이 판본의 I.4 주식의 총수 등", url: viewer + "&eleId=9&offset=" + entry.bodyOffset
        + "&length=59337&dtd=dart4.xsd#:~:text=" + encodeURIComponent(ckdTreasuryBody.corrected.fragment)},
    },
    {
      label: "첨부선택 메뉴",
      text: "이 판본의 현재 DART 메뉴에 2026-10-22 [추가] 자기주식보고서가 표시됩니다.",
      source: {label: "이 판본의 DART 첨부선택 메뉴", url: menu},
    },
    {
      label: "실제 첨부가 추가된 접수",
      text: "미확인. 첨부 메뉴는 누적 목록이며 추가 게시일을 표시합니다.",
    },
  ];
}
