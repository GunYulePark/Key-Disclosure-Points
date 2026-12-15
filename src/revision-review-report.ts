import {availableInquiryReports, matchingKindRevisionRow, reviewFilterNames, reviewNoteLabels, revisionAttachmentMenuSource, revisionAttemptMessage, revisionCompanyNames, revisionKindPublishedAt, revisionReviewHref, revisionWorkState,
  type FilingRevision, type InquiryFollowUpReport, type InquiryReviewMode, type ReviewNote, type RevisionSnapshot, type RevisionSource} from "./revision-review";
import {revisionConflictEvidence} from "./correction-conflict";
import {kyongboCourtBaseline, kyongboCourtConflictUnconfirmed, kyongboCourtForRevision, kyongboCourtUnconfirmed, kyongboCoverageForRevision, kyongboGazetteForRevision, kyongboInstitutionForRevision,
  kyongboSuspensionFields, kyongboSuspensionReport, kyongboSuspensionSource, latestKyongboSuspension, type SuspensionField} from "./kyongbo-suspension-status";
import {kyongboTradingForRevision} from "./kyongbo-trading-status";
import {kyongboFundingForRevision} from "./kyongbo-facility-funding";
import {treasuryRevisionKindLinks} from "./treasury-correction-receipts";

function plain(value: string) {
  return value.replace(/\s+/gu, " ").replace(/[\\`*_{}[\]<>!~|&]/gu, char => `\\${char}`).trim();
}

const link = (label: string, url: string) => `[${plain(label)}](<${url}>)`;
const stateLabel = {verified_addition: "추가 확인", verified_update: "변경 확인", verified_attachment: "첨부 게시 확인", unconfirmed: "미확인"};

function source(label: string, original?: RevisionSource | null, alternative?: {label: string; url: string}) {
  if (!original) return [`- ${label} · 미확인`];
  const kind = matchingKindRevisionRow(original);
  return [
    `- ${link(label, original.url)}`,
    `  - 발췌 · ${plain(original.excerpt)}`,
    `  - 위치 · ${plain(original.xpath)}`,
    `  - SHA-256 · ${original.sha256}`,
    ...(kind ? [`  - ${link(`KIND 같은 판본의 원문 ${kind.kindReceipt}`, kind.kindUrl)}`,
      `  - KIND 위치 · ${plain(kind.kindXPath)}`, `  - KIND SHA-256 · ${kind.kindSha256}`] : []),
    ...(alternative ? [`  - ${link(alternative.label, alternative.url)}`] : []),
  ];
}

function memoBlock(memo: string) {
  const fence = "~".repeat(Math.max(3, ...(memo.match(/~+/gu) ?? []).map(run => run.length + 1)));
  return [fence, memo, fence];
}

function inquiryReportLines(item: FilingRevision, report: InquiryFollowUpReport, includeAmount: boolean) {
  return [
    `- ${revisionCompanyNames[report.company]} · ${report.company === item.company ? "직접 제출" : "자회사 주요경영사항"} · ${report.publishedOn} · ${report.receipt}`,
    ...source("공소 제기 확인 원문", report.stage), ...source("같은 조회 요구에 답한 근거", report.confirmation),
    ...source("관련 공시의 접수 링크", report.related),
    ...(includeAmount ? [`- 공소장 기재 혐의금액 · ${report.amountWon.toLocaleString("ko-KR")}원`,
      ...source("혐의금액 원문", report.amount), ...source("금액 확정 여부에 관한 원문", report.amountNote)] : []),
  ];
}

const unconfirmedInquiryResult = "- 법원 최종 판결·확정 손실액 · 미확인";

export function inquiryReceiptReport(item: FilingRevision, report: InquiryFollowUpReport, mode: InquiryReviewMode) {
  return [`# ${revisionCompanyNames[report.company]} ${plain(report.title)}`, "",
    ...(mode === "final" ? [] : inquiryReportLines(item, report, mode === "amount")), unconfirmedInquiryResult, ""].join("\n");
}

export function revisionReviewReport(item: FilingRevision, snapshot: RevisionSnapshot,
  {asOf, stale, note, followUpNote, includeMemo, inquiryMode = "full"}: {
    asOf?: string; stale: boolean; note?: ReviewNote; followUpNote?: ReviewNote; includeMemo?: boolean; inquiryMode?: InquiryReviewMode;
  }) {
  const cutoff = asOf ?? snapshot.through;
  if (item.publishedOn > cutoff || !snapshot.items.includes(item)) throw new Error("revision_report_scope_invalid");
  const historical = cutoff < snapshot.through;
  const notes = [note,followUpNote].filter((record): record is ReviewNote => record?.receipt === item.receipt &&
    record.fingerprint === item.fingerprint && (historical ? record.asOf === cutoff && record.outcome === "follow_up" : record.asOf === undefined))
    .sort((a,b) => b.savedAt.localeCompare(a.savedAt));
  const work = revisionWorkState(item, snapshot, notes, stale);
  const {evidence} = item;
  const attempt = revisionAttemptMessage(snapshot);
  const previous = evidence.prior?.receipt !== evidence.initialReceipt ? evidence.prior : undefined;
  const time = revisionKindPublishedAt(item);
  const treasuryLinks = treasuryRevisionKindLinks(item,cutoff);
  const report = [
    `# ${revisionCompanyNames[item.company]} ${plain(item.title)} 정정 검토`, "",
    `- 정정 접수 · ${item.receipt} (${item.publishedOn})`,
    ...(time ? [`- KIND 공개 시각 · ${item.publishedOn} ${time} (한국시간)`] : []),
    ...(evidence.subsidiary ? [`- 자회사 · ${revisionCompanyNames[evidence.subsidiary]}`] : []),
    ...(item.periodEnd ? [`- 보고기간 말 · ${item.periodEnd}`] : []),
    `- 조회 기준일 · ${cutoff}`, `- 공개 자료 확인 범위 · ${snapshot.start}~${snapshot.through}`,
    `- 원문 대조 상태 · ${historical ? "조회일의 공시 원문" : reviewFilterNames[work.status]}`,
    ...(!historical && inquiryMode === "full" && work.followUpKey ? [`- 후속 원문 검토 · ${work.followUpPending ? "검토 필요" : "원문 대조 완료"}`] : []),
    `- 검토 근거 식별값 · ${item.fingerprint}`,
    `- ${link(`최초 공시 ${evidence.initialReceipt}`, evidence.initial.url)}`,
    ...(previous ? [`- ${link(`직전 공시 ${previous.receipt}`, previous.url)}`] : []),
    `- ${link(`정정 공시 ${item.receipt}`, evidence.updated.url)}`,
    `- 개발판 경로 · \`${revisionReviewHref({receipt: item.receipt, company: item.company, asOf: cutoff})}\``,
    ...(attempt ? [`- ${plain(attempt)}`] : []),
    ...(stale ? ["- 요청 범위의 최신 원문을 추가로 확인해야 합니다."] : []),
    "", "## 정정 사항과 원문", "",
  ];
  for (const change of evidence.changes) {
    const heading = plain(change.field);
    report.push(`### ${heading}`, "", `- 원문 대조 · ${stateLabel[change.state]}`, `- 정정 사유 · ${plain(change.reason)}`,
      `- 정정표의 전 값 · ${plain(change.displayBefore ?? change.before) || "미확인"}`,
      `- 정정표의 후 값 · ${plain(change.displayAfter ?? change.after) || "미확인"}`, ...source("정정표 해당 행", change.table));
    if (change.statementNote) report.push(...source("정오표 미기재 설명", change.statementNote),
      "- XBRL 세부 태그와 재무 수치의 전후 차이 · 미확인");
    if (change.attachment) {
      const proof = change.attachment;
      report.push(...source("최초 첨부 목록", revisionAttachmentMenuSource(proof.initialMenu)),
        ...source("정정 접수의 첨부 목록", revisionAttachmentMenuSource(proof.currentMenu), treasuryLinks?.menu));
      report.push(proof.postedOn ? `- 첨부 게시일 · ${proof.postedOn}` : "- 첨부 게시일 · 미확인");
      if (proof.sameDayAmbiguous) report.push("- 동일일 정정 중 최초 첨부 접수 · 미확인");
      if (proof.viewer) report.push(...source(proof.sameDayAmbiguous ? "당일 별도 게시" : "첨부 원문", proof.viewer, treasuryLinks?.separateAttachment));
      if (proof.assetUrl && proof.assetSha256) report.push(`- ${link("첨부 이미지 원문", proof.assetUrl)} · SHA-256 ${proof.assetSha256}`);
    } else {
      report.push(...source(previous ? "직전 공시 본문" : "최초 공시 본문", change.initialBody),
        ...source("정정 공시 본문", change.correctedBody, change.scope === "treasury_body" ? treasuryLinks?.body : undefined));
    }
    for (const row of change.supportingRows ?? []) {
      report.push(`- ${plain(row.label)}`);
      if (row.initialBody) report.push(...source("최초 본문", row.initialBody));
      if (row.correction) report.push(...source("정정신고 상세", row.correction));
      report.push(...source("정정 후 본문", row.correctedBody));
    }
    report.push("");
  }
  const conflicts = revisionConflictEvidence(item, cutoff)?.correctionComparisons;
  if (conflicts?.length) {
    report.push("## 정정표와 본문의 표시 차이", "");
    for (const change of conflicts) {
      report.push(`### ${plain(change.field)}`, "",
        `- 정정표 · ${plain(change.correction?.value ?? "미확인")}`,
        ...source("정정표 원문", change.correction?.proof),
        `- 정정 본문 · ${plain(change.body?.value ?? "미확인")}`,
        ...source("정정 본문 원문", change.body?.proof),
        `- 공식 근거 확인값 · ${plain(change.confirmedValue ?? "미확인")}`,
        ...change.corroboration.filter(entry => entry.scope === "same-period")
          .map(entry => `- ${link(entry.source.label, entry.source.url)} · ${plain(entry.location)}`),
        ...change.corroboration.filter(entry => entry.scope === "later-period").flatMap(entry => [
          `- 후속 보고기간 · ${plain(entry.value)} · ${plain(entry.location)} · ${entry.publishedOn} 공개`,
          ...source(entry.source.label, entry.proof),
        ]), "");
    }
  }
  if (evidence.referenceDateMismatch) report.push("## 관련 공시 제출일", "",
    `- 정정표의 관련 공시 제출일 · ${evidence.referenceDateMismatch.date}`, "- 앞선 접수일과 달라 경위와 정정 필요 여부는 미확인입니다.",
    ...source("정정표의 관련 공시 제출일", evidence.referenceDateMismatch.source), "");
  if (evidence.initialDateNotation) report.push("## 최초제출일 표기", "",
    `- 정정신고 원문 표기 · ${plain(evidence.initialDateNotation.reported)}`,
    ...source("최초제출일 표기 원문", evidence.initialDateNotation.source), "");
  if (evidence.investmentDeadline) report.push("## 후속 공시 확인", "",
    `- 투자 종료 예정일 · ${evidence.investmentDeadline.date}`, "- 실제 준공·투자 완료 · 미확인", ...source("투자기간 종료일", evidence.investmentDeadline.source), "");
  if (evidence.changes.some(change => change.scope === "business_suspension")) report.push("## 후속 공시 확인", "",
    "- 항소심 본안과 실제 종료일 · 후속 공시에서 확인", "");
  const suspensionFollowUp = inquiryMode === "full" && item.company === "kb" && latestKyongboSuspension(item.receipt, cutoff);
  if (suspensionFollowUp) {
    report.push("## 3분기보고서의 항소심 진행 상황", "",
      `- 보고기간 말 · ${suspensionFollowUp.periodEnd} · ${suspensionFollowUp.publishedOn} 공개 · ${suspensionFollowUp.receipt}`);
    for (const field of Object.keys(kyongboSuspensionFields) as SuspensionField[]) {
      const {label,text} = kyongboSuspensionFields[field];
      report.push(`- ${label} · ${text}`, ...source(label + " DART 원문", kyongboSuspensionSource(field)));
    }
    report.push("- 정정의 결정문 송달일 · 2026-09-30", "- 항소심 본안 결과와 실제 집행정지 종료일 · 미확인", "");
  }
  const courtStatus = inquiryMode === "full" ? kyongboCourtForRevision(item.receipt, cutoff) : [];
  const courtNotices = inquiryMode === "full" ? kyongboInstitutionForRevision(item.receipt,cutoff) : [];
  if (courtStatus.length) {
    report.push("## 23개 품목 허가취소 소송의 3분기보고서 표기 비교", "",
      `- 보고기간 말 · ${kyongboSuspensionReport.periodEnd} · 두 공시 모두 ${kyongboSuspensionReport.publishedOn} 공개`);
    for (const row of courtStatus) report.push(`- ${row.company} · ${row.receipt} · ${row.text}`, ...source(`${row.company} DART 원문`, row.source));
    report.push(`- ${courtNotices.length ? kyongboCourtConflictUnconfirmed : kyongboCourtUnconfirmed}`, "");
    report.push("### 앞선 반기보고서의 기재", "", "- 6월 말 기준 반기보고서 세 판본은 모두 1심 진행중으로 기재");
    for (const row of kyongboCourtBaseline) report.push(...source(`${row.publishedOn} 공개 · ${row.label} DART 원문`,row.source));
    report.push("");
  }
  if (courtNotices.length) {
    report.push("## 후속 기관의 집행정지 안내", "", "- SHA-256은 기관 안내에서 검증한 제목·등록일·원문 문단의 지문입니다.");
    for (const notice of courtNotices) {
      for (const row of notice.rows) report.push(`- ${row.text}`, ...source(row.source.label,row.source));
    }
    report.push("- 항소심 본안 결과와 실제 종료일 · 미확인", "");
  }
  const gazette = inquiryMode === "full" ? kyongboGazetteForRevision(item.receipt,cutoff) : undefined;
  if (gazette) {
    const {rule,product} = gazette;
    const original = product.source;
    report.push("## 가스칸정 급여목록 삭제 고시", "", `- ${plain(rule.text)}`, ...source(rule.label,rule.source),
      `- ${link(rule.alternative.label,rule.alternative.url)}`, `- ${plain(product.text)}`, `- ${link(product.label,original.url)}`,
      `  - 발췌 · ${plain(original.excerpt)}`, `  - 위치 · ${plain(`${original.sheet}!${original.range}`)}`,
      `  - SHA-256 · ${original.sha256}`, `- ${link(product.alternative.label,product.alternative.url)}`, "");
  }
  const coverage = inquiryMode === "full" ? kyongboCoverageForRevision(item.receipt,cutoff) : [];
  if (coverage.length) {
    report.push("## 급여중지 해제 연장 목록의 비교", "");
    for (const attachment of coverage) {
      report.push(`- ${attachment.publishedOn} 공개 · ${link("대한병원협회 게시 공지", attachment.noticeUrl)}`);
      for (const row of attachment.rows) {
        const {url,excerpt,sheet,range,sha256} = row.source;
        report.push(`- ${plain(row.text)}`, `- ${link(row.label, url)}`, `  - 발췌 · ${plain(excerpt)}`,
          `  - 위치 · ${plain(`${sheet}!${range}`)}`, `  - SHA-256 · ${sha256}`);
      }
    }
    report.push("");
  }
  const fundingFollowUp = inquiryMode === "full" ? kyongboFundingForRevision(item.receipt,cutoff) : [];
  if (fundingFollowUp.length) {
    report.push("## 시설투자와 정책자금 후속 근거", "", "- 금융위 근거의 SHA-256은 동일 내용으로 확인한 보도자료 PDF의 지문입니다.");
    for (const entry of fundingFollowUp) {
      for (const row of entry.rows) report.push(`- ${entry.publishedOn} 공개 · ${row.text}`, ...source(row.label,row.source));
    }
    report.push("");
  }
  if (evidence.changes.some(change => change.scope === "inquiry_reference") && inquiryMode !== "none") {
    report.push(inquiryMode === "final" ? "## 조회 사안의 최종 결과" : "## 조회공시의 별도 후속 접수", "");
    const followups = inquiryMode === "final" ? [] : availableInquiryReports(item, cutoff, inquiryMode === "full");
    if (followups.length) {
      for (const next of followups) {
        report.push(...inquiryReportLines(item, next, next.company === item.company && (inquiryMode === "full" || inquiryMode === "amount")));
      }
    } else if (inquiryMode !== "final") report.push("- 실제 후속 공시 접수 · 미확인");
    report.push(unconfirmedInquiryResult, "");
  }
  const trading = inquiryMode === "full" && item.company === "kb" ? kyongboTradingForRevision(item.receipt,cutoff) : [];
  if (trading.length) {
    report.push("## 조회공시에 수반된 주권 거래 정지·해제", "");
    for (const entry of trading) report.push(`- ${entry.label} · ${entry.text}`,
      ...source(`${entry.receipt} DART 원문`,entry.source));
    report.push("");
  }
  if (notes.length) {
    report.push(historical ? "## 선택한 조회일의 검토 메모" : "## 이 근거의 검토 기록", "");
    for (const record of notes) {
      report.push(`- 저장 시각 · ${record.savedAt}`, `- 기록 상태 · ${reviewNoteLabels[record.outcome]}`);
      if (includeMemo && record.memo) report.push("", ...memoBlock(record.memo));
      report.push("");
    }
  }
  return report.join("\n").trimEnd() + "\n";
}
