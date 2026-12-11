import result from "./treasury-attachment-results.json";

export type TreasuryHistory = typeof result.cases[number];
export type TreasuryVersion = TreasuryHistory["initial" | "latest"];

const kind = "https://kind.krx.co.kr/external/";
const kindStockSections = new Map([
  ["20260814003547", "2026/08/14/002962/20260814010446/11012.htm#toc_7"],
  ["20261022000500", "2026/10/22/000721/20261022001693/11012.htm#toc_8"],
  ["20260814003989", "2026/08/14/003437/20260814012107/11012.htm#toc_7"],
  ["20261012000414", "2026/10/12/000638/20261012001527/11012.htm#toc_8"],
  ["20260814003323", "2026/08/14/002750/20260814009631/11012.htm#toc_7"],
  ["20261116002243", "2026/11/16/002562/20261116006074/11013.htm#toc_8"],
  ["20261116002123", "2026/11/16/002430/20261116005774/11013.htm#toc_7"],
  ["20261116001891", "2026/11/16/002174/20261116005204/11013.htm#toc_7"],
]);
const kindAttachmentDocuments = new Map([
  ["20260814003547", "2026/10/22/000445/20261022001095/90287.htm"],
  ["20260814003989", "2026/10/12/000643/20261012001537/90287.htm"],
]);
const zeroHoldingText = "나. 자기주식\n해당사항 없습니다.";

// The viewer lists attachments for the filing family, including ones published later.
export function treasuryFilingAt(item: TreasuryHistory, cutoff?: string) {
  const selected = cutoff ? item.versions.filter(version => version.date <= cutoff)
    .sort((a, b) => b.date.localeCompare(a.date) || b.receipt.localeCompare(a.receipt))[0] : item.latest;
  if (!selected) return;
  const latest = selected.receipt === item.latest.receipt;
  const initial = selected.receipt === item.initial.receipt ? item.initialAsOf : undefined;
  const original = latest ? item.latest : initial;
  const menu = latest ? item.latest : initial ? item.initial : undefined;
  const attachment = menu?.listingSha256 ? original?.attachment : undefined;
  const datedAttachment = cutoff && item.latest.listingSha256 && item.latest.attachment && item.latest.attachment.postedOn <= cutoff
    ? item.latest.attachment : null;
  const visibleAttachment = datedAttachment ?? (attachment && (!cutoff || attachment.postedOn <= cutoff) ? attachment : null);
  const reportedStockSource = latest ? item.holdings.stockSource : initial?.stockSource;
  const stockSource = reportedStockSource?.sha256 ? reportedStockSource : undefined;
  const shares = stockSource ? latest ? item.holdings.shares : initial?.shares : undefined;
  const filingState = original?.state ?? "needs_evidence";
  let state = "needs_evidence";
  if (visibleAttachment) {
    state = filingState === "reflected" ? "reflected" : "attached";
  } else if (filingState === "quarter_exempt") {
    state = filingState;
  } else if (filingState === "no_holding" && shares === 0 && latest && item.holdings.reason === "dated_zero_with_explicit_note") {
    state = filingState;
  } else if (filingState === "correction_candidate" && menu?.listingSha256 && shares != null && shares > 0) {
    state = filingState;
  }
  const kindStock = kindStockSections.get(selected.receipt);
  const kindAttachment = visibleAttachment && kindAttachmentDocuments.get(item.initial.receipt);
  return {selected, latest, state, shares, stockSource, visibleAttachment,
    kindStockSource: kindStock ? {label: "KIND 본문 I.4 주식의 총수 등", url: kind + kindStock} : undefined,
    kindNoHoldingSource: kindStock && shares === 0 && latest && item.holdings.reason === "dated_zero_with_explicit_note"
      ? {label: "KIND 본문 나. 자기주식", url: kind + kindStock + ":~:text=" + encodeURIComponent("나. 자기주식") + "," + encodeURIComponent("해당사항 없습니다."),
        excerpt: zeroHoldingText} : undefined,
    kindAttachmentSource: kindAttachment ? {label: "KIND 자기주식보고서 날인본", url: kind + kindAttachment} : undefined};
}

export const treasuryReviewPeriods = {
  "2026-06-30": "2026년 반기", "2026-09-30": "2026년 3분기",
} as const;
export type TreasuryReviewPeriod = keyof typeof treasuryReviewPeriods;
export const treasuryCheckedThrough = result.checkedOn;

export function treasuryCompanyReview(period: TreasuryReviewPeriod, through: string, companies?: string[]) {
  return result.cases.filter(item => item.periodEnd === period && (!companies?.length || companies.includes(item.company))).map(item => {
    const filing = treasuryFilingAt(item, through);
    if (!filing) return {company: item.company, shares: undefined, attachment: "미확인", published: undefined,
      receipt: undefined, date: undefined, sources: [], followUp: "조회 기준일까지 공개된 보고서 근거가 없습니다."};
    const {selected, state, shares, visibleAttachment, stockSource, kindStockSource, kindNoHoldingSource, kindAttachmentSource} = filing;
    const attachment = visibleAttachment ? "첨부 확인"
      : state === "quarter_exempt" ? "분기 첨부 예외"
      : state === "no_holding" ? "자기주식 미보유"
      : state === "correction_candidate" || state === "historical_missing" ? "당시 미첨부" : "미확인";
    const followUp = visibleAttachment
      ? item.company === "종근당홀딩스" ? "정정표와 본문의 주식 종류·행사 종료일을 대조합니다." : "보유현황과 날인 첨부를 대조합니다."
      : state === "correction_candidate" ? "첨부 보고서 준비와 정정 제출을 검토합니다."
      : state === "quarter_exempt" ? "본문 보유현황을 확인합니다."
      : state === "no_holding" ? "다음 결산 또는 반기 말의 보유 여부를 다시 확인합니다."
      : "같은 접수의 첨부 목록을 확인합니다.";
    return {company: item.company, shares, attachment, published: visibleAttachment?.postedOn,
      receipt: selected.receipt, date: selected.date, followUp,
      sources: [kindStockSource ?? (stockSource && {label: "DART 본문 I.4", url: stockSource.url}), kindNoHoldingSource,
        {label: "DART 접수·첨부선택", url: selected.url + "#att"},
        kindAttachmentSource ?? (visibleAttachment && {label: "DART 자기주식보고서", url: visibleAttachment.url})].flatMap(source => source ? [source] : [])};
  });
}
