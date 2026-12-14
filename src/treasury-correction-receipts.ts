import {ckdTreasuryBody, ckdTreasuryBodySources} from "./disclosure-changes";
import type {ChatDetail, ChatSource} from "./disclosure-library";
import {matchingKindRevisionRow, type FilingRevision} from "./revision-review";
import treasury from "./treasury-attachment-results.json";
import signedAttachment from "./treasury-kind-attachment.json";

// The three original I.4 sections have the same verified content. Their
// document IDs and section positions still belong to different receipts.
const sectionsByReceipt = new Map([
  ["20261022000303", {document: "11623761", correctionLength: 73055, bodyOffset: 132324, kindSuffix: "000386", kindDocument: "20261022000986", kindTime: "15:41"}],
  ["20261022000477", {document: "11624610", correctionLength: 73036, bodyOffset: 132305, kindSuffix: "000682", kindDocument: "20261022001617", kindTime: "17:26"}],
  ["20261022000500", {document: "11624747", correctionLength: 73036, bodyOffset: 132305, kindSuffix: "000721", kindDocument: "20261022001693", kindTime: "17:46"}],
]);

export const ckdTreasuryCorrectionDate = "2026-10-22";
export const ckdTreasuryInitialReceipt = "20260814003547";
export const ckdTreasuryKindReceipt = signedAttachment.kindReceipt;
export const ckdTreasuryKindDocument = {
  label: "KIND 별도 첨부 날인본",
  url: signedAttachment.kindBodyUrl + "#toc_1",
  excerpt: signedAttachment.caption,
} satisfies ChatSource;
export const ckdTreasuryPostedDocument = {
  label:"DART 10월 22일 별도 게시 문서", excerpt:"이미지: " + signedAttachment.caption,
  url:signedAttachment.dartBodyUrl,
} satisfies ChatSource;
const kindDocumentDescription = `KIND 별도 첨부 접수 ${signedAttachment.kindReceipt} · 문서번호 ${signedAttachment.kindDocument}`;

export function hasTreasuryCorrectionReceipt(receipt: string) {
  return sectionsByReceipt.has(receipt);
}

const kindDocumentUrl = (entry: {kindSuffix: string; kindDocument: string}) =>
  `https://kind.krx.co.kr/external/2026/10/22/${entry.kindSuffix}/${entry.kindDocument}/11012.htm`;

function correctionVersion(receipt: string, entry: NonNullable<ReturnType<typeof sectionsByReceipt.get>>) {
  const viewer = "https://dart.fss.or.kr/report/viewer.do?rcpNo=" + receipt + "&dcmNo=" + entry.document;
  const kindDocument = kindDocumentUrl(entry);
  const heading = ckdTreasuryBody.correctionTable;
  const [bodyCount, body] = ckdTreasuryBodySources("corrected", viewer + "&eleId=9&offset=" + entry.bodyOffset + "&length=59337&dtd=dart4.xsd");
  return {receipt, kindReceipt:`20261022${entry.kindSuffix}`,kindTime:entry.kindTime,
    correction:{label:"이 판본의 정정사항 표", url:viewer + "&eleId=1&offset=893&length=" + entry.correctionLength +
      "&dtd=dart4.xsd#:~:text=" + heading.row, excerpt:heading.excerpt},
    correctionKind:{label:"KIND 정정표 첨부 행",url:kindDocument + "#:~:text=" + heading.row},
    body, bodyCount,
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

export function treasuryRevisionKindLinks(item: FilingRevision, asOf?: string) {
  const version = sectionsByReceipt.get(item.receipt);
  if (!version || item.company !== "ckd" || item.publishedOn !== ckdTreasuryCorrectionDate ||
      asOf && asOf < item.publishedOn) return;
  const kindReceipt = `20261022${version.kindSuffix}`;
  const attachment = item.evidence.changes.find(change => change.scope === "treasury_attachment" &&
    matchingKindRevisionRow(change.table)?.kindReceipt === kindReceipt)?.attachment;
  if (!attachment) return;
  const {bodyKind, menuKind} = correctionVersion(item.receipt,version);
  return {
    body:bodyKind,
    menu:menuKind,
    separateAttachment:attachment.postedOn === signedAttachment.postedOn && attachment.assetSha256 === signedAttachment.imageSha256
      ? ckdTreasuryKindDocument : undefined,
  };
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
    {label:"상세 보유현황 합계 행",text:"보통주 626,712주 · 발행주식총수 대비 4.54%",source:version.bodyCount},
  ];
}

type AttachmentLookup = {statement: boolean; posted: boolean; actual: boolean; kindOnly?: boolean};

export function ckdTreasuryAttachmentLookup(question: string, kindOnly = false, asOf?: string): AttachmentLookup | undefined {
  if (kindOnly) return {statement:false,posted:true,actual:true,kindOnly};
  const namedYear = /(?<!\d)(20\d{2})\s*년(?:도)?\s*(?:반기|상반기)/u.exec(question)?.[1];
  const sameDay = asOf === ckdTreasuryCorrectionDate && /반기\s*보고서/u.test(question) && /같은\s*날|당일/u.test(question);
  if (!/자기\s*주식\s*보고서/u.test(question) ||
      namedYear && namedYear !== "2026" || !sameDay &&
      !/2026\s*년(?:도)?\s*(?:반기|상반기)|2026[-./]10[-./]22|10\s*월\s*22\s*일/u.test(question)) return;
  const statement = /정정\s*표|첨부\s*(?:라고|로)?\s*(?:기재|표기|적)|첨부(?:했다고|로\s*바꿨다고).{0,12}(?:적|기재|표기)/u.test(question);
  const posted = /별도\s*(?:첨부|게시)|게시\s*(?:일|시간|시각)|날인본|문서\s*번호/u.test(question);
  if (!posted && (!/첨부/u.test(question) ||
      !/가장\s*(?:이른|먼저)|처음|최초(?!\s*(?:본|제출))|첫\s*(?:번(?:째)?\s*)?(?:첨부|정정|접수)/u.test(question))) return;
  return {statement, posted, actual: !statement || posted || /실제|파일/u.test(question)};
}

export function ckdTreasuryInitialQuestion(question: string) {
  return /최초\s*(?:본|제출)|첫\s*제출|처음\s*(?:제출|낸|공시)/u.test(question) && /자기\s*주식\s*보고서/u.test(question) &&
    /첨부/u.test(question) && !/정정|현재|최근|최신/u.test(question);
}

export function ckdTreasuryInitialDetails(asOf?: string): ChatDetail[] {
  const history = treasury.cases.find(item => item.initial.receipt === ckdTreasuryInitialReceipt);
  if (!history || (asOf && asOf < history.initial.date)) return [];
  const {initial, initialAsOf} = history;
  const body = ckdTreasuryBody.initial;
  const bodyVerified = initialAsOf?.stockSource?.sha256 === body.sha256 && initialAsOf.stockSource.url === body.url;
  const sharesVerified = bodyVerified && initialAsOf.shares === 626712;
  const [countSource, omittedSource] = ckdTreasuryBodySources("initial");
  const missing = initial.listingSha256 && !initialAsOf?.attachment && initialAsOf?.state === "correction_candidate";
  return [
    {label:"최초 접수",text:`${initial.date} · ${initial.receipt}`},
    {label:"최초 제출 당시 첨부",text:missing
      ? "당시 미첨부. DART 첨부선택 메뉴는 게시일이 붙은 누적 목록입니다."
      : "첨부 상태 미확인.",
      source:initial.listingSha256 ? {label:"DART 최초 접수 · 현재 첨부선택 메뉴",url:initial.url + "#att"} : undefined},
    {label:"주식총수 표의 자기주식수",text:sharesVerified ? "626,712주" : "미확인", source:sharesVerified ? countSource : undefined},
    {label:"상세 자기주식 보유현황",text:bodyVerified ? "‘바. 자기주식 보유현황’의 상세 기재는 생략했습니다." : "미확인",
      source:bodyVerified ? omittedSource : undefined},
  ];
}

export function ckdTreasuryAttachmentDetails(lookup: AttachmentLookup, asOf?: string) {
  const available = !asOf || asOf >= signedAttachment.postedOn;
  if (lookup.kindOnly) return [
    available ? {label:"KIND 별도 첨부",text:kindDocumentDescription,source:ckdTreasuryKindDocument}
      : {label:"KIND 별도 첨부",text:"미확인"},
    {label:"공개 시각과 최초 첨부 판본",text:"미확인"},
  ];
  const [first] = ckdTreasuryCorrectionVersions();
  const details: ChatDetail[] = [];
  if (lookup.statement) details.push(available ? {label:"가장 이른 정정표 표기",
    text:`KIND 공개 ${first.kindTime} · ${first.receipt} · 미첨부 → 첨부. 앞의 접수번호는 DART이며 KIND 접수는 ${first.kindReceipt}입니다.`,
    source:first.correction, alternative:first.correctionKind} :
    {label:"가장 이른 정정표 표기",text:"미확인"});
  if (lookup.posted) {
    details.push(available ? {label:"DART 첨부 게시일",text:`${ckdTreasuryCorrectionDate} · 누적 첨부선택 목록`,source:first.menu} :
      {label:"DART 첨부 게시일",text:"미확인"});
    if (available) details.push({label:"별도 게시 문서",
      text:`${kindDocumentDescription} · DART와 KIND의 날인본 이미지가 일치합니다.`,
      source:ckdTreasuryPostedDocument,alternative:ckdTreasuryKindDocument});
    details.push({label:"별도 날인본의 공개 시각",text:"미확인"});
  }
  if (lookup.actual) details.push({label:"실제 최초 첨부 접수와 시각",text:"미확인"});
  return details;
}
