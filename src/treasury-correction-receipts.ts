import {ckdTreasuryBody} from "./disclosure-changes";
import type {ChatDetail, ChatSource} from "./disclosure-library";
import treasury from "./treasury-attachment-results.json";

// The three original I.4 sections have the same verified content. Their
// document IDs and section positions still belong to different receipts.
const sectionsByReceipt = new Map([
  ["20261022000303", {document: "11623761", correctionLength: 73055, bodyOffset: 132324, kindSuffix: "000386", kindDocument: "20261022000986", kindTime: "15:41"}],
  ["20261022000477", {document: "11624610", correctionLength: 73036, bodyOffset: 132305, kindSuffix: "000682", kindDocument: "20261022001617", kindTime: "17:26"}],
  ["20261022000500", {document: "11624747", correctionLength: 73036, bodyOffset: 132305, kindSuffix: "000721", kindDocument: "20261022001693", kindTime: "17:46"}],
]);

export const ckdTreasuryCorrectionDate = "2026-10-22";
export const ckdTreasuryInitialReceipt = "20260814003547";
export const ckdTreasuryPostedDocument = {
  label:"DART 10월 22일 별도 게시 문서", excerpt:"이미지: 자기주식보고서(26년상반기)_날인본",
  url:"https://dart.fss.or.kr/report/viewer.do?rcpNo=20260814003547&dcmNo=11623928&eleId=1&offset=604&length=339&dtd=dart4.xsd",
} satisfies ChatSource;

export function hasTreasuryCorrectionReceipt(receipt: string) {
  return sectionsByReceipt.has(receipt);
}

const kindDocumentUrl = (entry: {kindSuffix: string; kindDocument: string}) =>
  `https://kind.krx.co.kr/external/2026/10/22/${entry.kindSuffix}/${entry.kindDocument}/11012.htm`;

function correctionVersion(receipt: string, entry: NonNullable<ReturnType<typeof sectionsByReceipt.get>>) {
  const viewer = "https://dart.fss.or.kr/report/viewer.do?rcpNo=" + receipt + "&dcmNo=" + entry.document;
  const kindDocument = kindDocumentUrl(entry);
  const heading = ckdTreasuryBody.correctionTable;
  const body = ckdTreasuryBody.corrected;
  return {receipt, kindTime:entry.kindTime,
    correction:{label:"이 판본의 정정사항 표", url:viewer + "&eleId=1&offset=893&length=" + entry.correctionLength +
      "&dtd=dart4.xsd#:~:text=" + heading.row, excerpt:heading.excerpt},
    correctionKind:{label:"KIND 정정표 첨부 행",url:kindDocument + "#:~:text=" + heading.row},
    body:{label:"이 판본의 I.4 주식의 총수 등",url:viewer + "&eleId=9&offset=" + entry.bodyOffset +
      "&length=59337&dtd=dart4.xsd#:~:text=" + encodeURIComponent(body.exerciseExcerpt),excerpt:body.exerciseExcerpt},
    bodyKind:{label:"KIND 본문 I.4",url:kindDocument + "#toc_8"},
    menu:{label:"이 판본의 DART 첨부선택 메뉴",url:"https://dart.fss.or.kr/dsaf001/main.do?rcpNo=" + receipt + "#att",
      excerpt:"2026.10.22 [추가] 자기주식보고서"},
    menuKind:{label:"KIND 첨부문서 선택 · 누적",url:`https://kind.krx.co.kr/common/disclsviewer.do?method=search&acptno=20261022${entry.kindSuffix}`},
  };
}

export function ckdTreasuryCorrectionVersions() {
  return [...sectionsByReceipt].map(([receipt, entry]) => correctionVersion(receipt, entry))
    .sort((a,b) => a.kindTime.localeCompare(b.kindTime));
}

export function treasuryCorrectionFields(receipt: string): ChatDetail[] | undefined {
  const entry = sectionsByReceipt.get(receipt);
  if (!entry) return;
  const version = correctionVersion(receipt,entry);
  return [
    {
      label: "정정표에 적힌 변경",
      text: ckdTreasuryBody.correctionTable.text,
      source: version.correction,
      alternative: version.correctionKind,
    },
    {
      label: "정정 후 본문",
      text: ckdTreasuryBody.corrected.text,
      source: version.body,
      alternative: version.bodyKind,
    },
    {
      label: "첨부선택 메뉴",
      text: "이 판본의 현재 DART 메뉴에 2026-10-22 [추가] 자기주식보고서가 표시됩니다.",
      source: version.menu,
      alternative: version.menuKind,
    },
    {
      label: "실제 첨부가 추가된 접수",
      text: "미확인. 첨부 메뉴는 누적 목록이며 추가 게시일을 표시합니다.",
    },
  ];
}

export function ckdTreasuryAttachmentLookup(question: string) {
  if (!/자기\s*주식\s*보고서/u.test(question) || !/첨부/u.test(question) ||
      !/2026\s*년(?:도)?\s*(?:반기|상반기)|2026[-./]10[-./]22|10\s*월\s*22\s*일/u.test(question) ||
      !/가장\s*(?:이른|먼저)|처음|최초(?!\s*(?:본|제출))|첫\s*(?:번(?:째)?\s*)?(?:첨부|정정|접수)/u.test(question)) return;
  const statement = /정정\s*표|첨부\s*(?:라고|로)?\s*(?:기재|표기|적)|첨부했다고\s*(?:적|기재|표기)/u.test(question);
  const posted = /게시\s*(?:일|시간|시각)|날인본/u.test(question);
  return {statement, posted, actual: !statement || posted || /실제|파일/u.test(question)};
}

export function ckdTreasuryInitialQuestion(question: string) {
  return /최초\s*(?:본|제출)|첫\s*제출|처음\s*(?:제출|낸|공시)/u.test(question) && /자기\s*주식\s*보고서/u.test(question) &&
    /첨부/u.test(question) && !/정정|현재|최근|최신/u.test(question);
}

const initialSharesAnchor = ["Ⅴ. 자기주식수", "626,712"];

export function ckdTreasuryInitialDetails(asOf?: string): ChatDetail[] {
  const history = treasury.cases.find(item => item.initial.receipt === ckdTreasuryInitialReceipt);
  if (!history || (asOf && asOf < history.initial.date)) return [];
  const {initial, initialAsOf} = history;
  const body = ckdTreasuryBody.initial;
  const bodyVerified = initialAsOf?.stockSource?.sha256 === body.sha256 && initialAsOf.stockSource.url === body.url;
  const sharesVerified = bodyVerified && initialAsOf.shares === 626712;
  const missing = initial.listingSha256 && !initialAsOf?.attachment && initialAsOf?.state === "correction_candidate";
  return [
    {label:"최초 접수",text:`${initial.date} · ${initial.receipt}`},
    {label:"최초 제출 당시 첨부",text:missing
      ? "당시 미첨부. DART 첨부선택 메뉴는 게시일이 붙은 누적 목록입니다."
      : "첨부 상태 미확인.",
      source:initial.listingSha256 ? {label:"DART 최초 접수 · 현재 첨부선택 메뉴",url:initial.url + "#att"} : undefined},
    {label:"주식총수 표의 자기주식수",text:sharesVerified ? "626,712주" : "미확인",
      source:sharesVerified ? {label:"DART 최초본 · 주식총수 표의 자기주식수 행",
        url:body.url + "#:~:text=" + initialSharesAnchor.map(encodeURIComponent).join(","),excerpt:"Ⅴ. 자기주식수 | 626,712 | - | 626,712"} : undefined},
    {label:"상세 자기주식 보유현황",text:bodyVerified ? "‘바. 자기주식 보유현황’의 상세 기재는 생략했습니다." : "미확인",
      source:bodyVerified ? {label:"DART 최초본 · 상세 보유현황 생략 문구",
        url:body.url + "#:~:text=" + encodeURIComponent(body.fragment),excerpt:body.fragment} : undefined},
  ];
}

export function ckdTreasuryAttachmentDetails(lookup: NonNullable<ReturnType<typeof ckdTreasuryAttachmentLookup>>, asOf?: string) {
  const available = !asOf || asOf >= ckdTreasuryCorrectionDate;
  const [first] = ckdTreasuryCorrectionVersions();
  const details: ChatDetail[] = [];
  if (lookup.statement) details.push(available ? {label:"가장 이른 정정표 표기",
    text:`KIND 공개 ${first.kindTime} · ${first.receipt} · 미첨부 → 첨부`, source:first.correction, alternative:first.correctionKind} :
    {label:"가장 이른 정정표 표기",text:"미확인"});
  if (lookup.posted) {
    details.push(available ? {label:"DART 첨부 게시일",text:`${ckdTreasuryCorrectionDate} · 누적 첨부선택 목록`,source:first.menu} :
      {label:"DART 첨부 게시일",text:"미확인"});
    if (available) details.push({label:"별도 게시 문서",text:"자기주식보고서 날인본",source:ckdTreasuryPostedDocument});
  }
  if (lookup.actual) details.push({label:"실제 최초 첨부 접수와 시각",text:"미확인"});
  return details;
}
