import {useEffect, useMemo, useState} from "react";
import {EvidencePreviewScope, EvidenceToggle} from "./EvidencePreview";
import {availableInquiryReports, loadRevisionSnapshot, matchingKindRevisionRow, reviewFilterNames, reviewNoteLabels, revisionAttachmentMenuSource, revisionAttemptMessage, revisionCompanyNames, revisionKindPublishedAt, revisionNotes, revisionReviewHref,
  previousRevisionReviews, relatedRevisionVersions, revisionSelection, revisionWorkState, saveRevisionNote,
  type FilingRevision, type InquiryFollowUpReport, type InquiryReviewMode, type ReviewNote, type RevisionReviewLocation, type RevisionSnapshot, type RevisionSource} from "./revision-review";
import {revisionReviewReport} from "./revision-review-report";
import RecentFilingCandidates from "./RecentFilingCandidates";
import {revisionConflictEvidence} from "./correction-conflict";
import CorrectionConflictReview from "./CorrectionConflictReview";
import KyongboGazetteEvidence from "./KyongboGazetteEvidence";
import {kyongboCourtBaseline, kyongboCourtConflictUnconfirmed, kyongboCourtForRevision, kyongboCourtUnconfirmed, kyongboCoverageForRevision, kyongboGazetteForRevision, kyongboInstitutionForRevision,
  kyongboSuspensionFields, kyongboSuspensionReport, kyongboSuspensionSource, latestKyongboSuspension, type SuspensionField} from "./kyongbo-suspension-status";
import {kyongboTradingForRevision} from "./kyongbo-trading-status";
import {kyongboFundingForRevision} from "./kyongbo-facility-funding";
import {treasuryRevisionKindLinks} from "./treasury-correction-receipts";
import {centralFilingHref} from "./central-rag-route";
import "./filing-revision-review.css";

const reviewTimes = new Intl.DateTimeFormat("ko-KR", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Seoul",
});
const short = (value: string) => value.length > 120 ? value.slice(0, 120) + "…" : value;

function Original({title, original, alternative, noteLabel = "원문 발췌"}: {
  title: string; original?: RevisionSource | null; alternative?: {label: string; url: string}; noteLabel?: string;
}) {
  if (!original) return <span>미확인</span>;
  const kind = matchingKindRevisionRow(original);
  const counterpart = alternative ?? (kind && {label: "KIND 같은 판본의 원문 열기", url: kind.kindUrl});
  const menu = original.url.endsWith("#att");
  return <EvidenceToggle label={title} preview={{
    title, location: menu ? "DART 첨부선택 메뉴" : original.xpath, verifiedDartRow: !menu,
    note: {label: noteLabel, text: original.excerpt},
    links: [{label: "DART 원문 열기", url: original.url},
      ...(counterpart ? [counterpart] : [])],
  }}/>;
}

function ReviewEntry({item, snapshot, stale, historical, asOf, notes, family, previousReviews, onSaved}: {
  item: FilingRevision; snapshot: RevisionSnapshot; stale: boolean; historical: boolean; asOf?: string; notes: ReviewNote[];
  family: FilingRevision[]; previousReviews: ReturnType<typeof previousRevisionReviews>; onSaved: () => void;
}) {
  const {current, followUpNote, earlier, mayConfirm, mayConfirmFollowUp, status, followUpPending, followUpKey} = revisionWorkState(item, snapshot, notes, stale);
  const [draft, setDraft] = useState<string>();
  const [memoSelection, setMemoSelection] = useState<string>();
  const [message, setMessage] = useState("");
  const [reportFile, setReportFile] = useState<{content:string; url:string}>();
  const cutoff = asOf ?? snapshot.through;
  const savedMemo = followUpNote?.memo ?? current?.memo ?? "";
  const memo = draft ?? savedMemo;
  const memoIds = [current, followUpNote].flatMap(note => note?.memo ? [note.id] : []);
  const memoVersion = memoIds.length ? [cutoff, ...memoIds].join(":") : undefined;
  const includeMemo = memoVersion !== undefined && memoVersion === memoSelection;
  const reportContent = useMemo(() => {
    try {
      return revisionReviewReport(item, snapshot, {asOf, stale, note:current, followUpNote, includeMemo});
    } catch {
      return undefined;
    }
  }, [item, snapshot, asOf, stale, current, followUpNote, includeMemo]);
  useEffect(() => {
    if (!reportContent) return;
    const url = URL.createObjectURL(new Blob([reportContent], {type:"text/markdown;charset=utf-8"}));
    setReportFile({content:reportContent, url});
    return () => URL.revokeObjectURL(url);
  }, [reportContent]);
  const reportUrl = reportFile?.content === reportContent ? reportFile?.url : undefined;

  function store(outcome: ReviewNote["outcome"]) {
    if (historical && outcome !== "follow_up" || outcome === "confirmed" && !mayConfirm || outcome === "follow_up_confirmed" && !mayConfirmFollowUp) return;
    try {
      saveRevisionNote(localStorage, item, snapshot, outcome, memo, new Date().toISOString(), historical ? cutoff : undefined);
      setDraft(undefined);
      setMessage("이 브라우저에 기록했습니다.");
      onSaved();
    } catch {
      setMessage("검토를 기록하지 못했습니다. 원문 상태와 브라우저 저장 설정을 확인하세요.");
    }
  }
  const currentId = "revision-" + item.receipt;
  return <article className="revision-entry" aria-labelledby={currentId}>
    <header className="change-header">
      <div>
        <p>{revisionCompanyNames[item.company]}{item.evidence.subsidiary && ` · 자회사 ${revisionCompanyNames[item.evidence.subsidiary]}`}{item.periodEnd && <>
          {" · 보고 기준일 "}<time dateTime={item.periodEnd}>{item.periodEnd}</time>
        </>}</p>
        <h3 id={currentId}>{item.title}</h3>
      </div>
      <span className="change-status">{historical ? "조회일의 공시 원문" : reviewFilterNames[status]}</span>
    </header>
    {(item.company === "ckd" || item.company === "hold" || item.company === "kb") && <p className="change-case-return">
      <a href={centralFilingHref({company:item.company,receipt:item.receipt,asOf:cutoff})}>이 접수의 중앙 근거 검색</a>
    </p>}
    {!!family.length && <details className="revision-family">
      <summary>같은 공시의 다른 정정 접수</summary>
      <ul>{family.map(edition => <li key={edition.receipt}>
        <RevisionPublishedDate item={edition}/>
        {" · "}{edition.publishedOn === item.publishedOn ? "같은 날 별도 접수"
          : edition.publishedOn < item.publishedOn ? "이전 정정" : "후속 정정"}
        {" · "}<a href={revisionReviewHref({receipt: edition.receipt, company: item.company, asOf})}>{edition.receipt} 검토 열기</a>
      </li>)}</ul>
    </details>}
    {!historical && !current && !!previousReviews.length && <section className="revision-unavailable" aria-label="이전 검토의 후속 정정">
      <p>같은 공시의 이전 접수에 검토 기록이 있습니다. 이번 접수의 정정표와 본문을 대조한 뒤 새 기록을 남깁니다.</p>
      <ul>{previousReviews.map(({item: prior, note}) => <li key={prior.receipt}>
        <a href={revisionReviewHref({receipt: prior.receipt, company: item.company, asOf})}>{prior.receipt} 이전 검토 기록</a>
        {" · "}{reviewNoteLabels[note.outcome]} · {reviewTimes.format(new Date(note.savedAt))}
      </li>)}</ul>
    </section>}
    {!historical && followUpPending && <p className="chat-note" role="status">
      별도 후속 공시가 연결됐습니다. 아래 원문을 확인한 뒤 검토 기록을 남기세요.
    </p>}
    <RevisionEvidence item={item} asOf={asOf ?? snapshot.through} showLaterEvidence/>
    <div className="revision-actions revision-export">
      {reportUrl && <a className="secondary" href={reportUrl} download={`정정검토_${item.receipt}_${cutoff}${includeMemo ? "_메모포함" : ""}.md`}
        onClick={() => setMessage("검토표 다운로드를 요청했습니다.")}>정정 검토표 다운로드</a>}
      {!reportContent && <p role="status">이 조회 범위의 정정 검토표를 만들지 못했습니다.</p>}
      {memoVersion && <label><input type="checkbox" checked={includeMemo}
        onChange={event => setMemoSelection(event.target.checked ? memoVersion : undefined)}/>이 근거의 저장 메모 포함</label>}
    </div>
    {reportContent && <details className="revision-report-preview">
      <summary>정정 검토표 미리보기</summary>
      <pre aria-label="검토표 원문" tabIndex={0}>{reportContent}</pre>
    </details>}
    <section className="revision-record" aria-label="담당자 확인 기록">
      {historical && <p className="chat-note">{cutoff} 원문을 대조한 메모를 저장합니다. <a href={revisionReviewHref({company:item.company,receipt:item.receipt})}>
        같은 접수를 현재 확인 범위 {snapshot.through}에서 열기</a></p>}
      <label htmlFor={currentId + "-memo"}>검토 메모</label>
      <textarea id={currentId + "-memo"} value={memo} maxLength={1000} rows={3}
        onChange={event => setDraft(event.target.value === savedMemo ? undefined : event.target.value)}/>
      <div className="revision-actions">
        {!historical && <button type="button" onClick={() => store("confirmed")} disabled={!mayConfirm}>
          {followUpKey && mayConfirm ? "정정·후속 공시 원문 대조 완료 기록" : "정정 원문 대조 완료 기록"}
        </button>}
        {!historical && followUpKey && !mayConfirm && <button type="button" className="secondary" disabled={!mayConfirmFollowUp}
          onClick={() => store("follow_up_confirmed")}>후속 원문 대조 완료 기록</button>}
        <button type="button" className="secondary" onClick={() => store("follow_up")}>추가 확인으로 기록</button>
        {current && <span>정정 최근 기록 {reviewTimes.format(new Date(current.savedAt))}</span>}
        {followUpNote && <span>후속 확인 기록 {reviewTimes.format(new Date(followUpNote.savedAt))}</span>}
      </div>
      {!historical && !mayConfirm && <p className="chat-note">원문을 새로 확인한 뒤 완료를 기록할 수 있습니다.</p>}
      {earlier && !current && <p className="chat-note">이전 근거의 기록이 있습니다. 현재 원문에 대한 새 검토를 남길 수 있습니다.</p>}
      {message && <p role="status">{message}</p>}
      {notes.some(note => note.id !== current?.id && note.id !== followUpNote?.id) && <details>
        <summary>이전 검토 기록</summary>
        <ul>{notes.filter(note => note.id !== current?.id && note.id !== followUpNote?.id).map(note =>
          <li key={note.id}>{reviewTimes.format(new Date(note.savedAt))} ·
            {note.fingerprint !== item.fingerprint && "이전 근거 ·"}
            {reviewNoteLabels[note.outcome]}{note.memo && <p>{note.memo}</p>}</li>)}</ul>
      </details>}
    </section>
  </article>;
}

function RevisionPublishedDate({item}: {item: FilingRevision}) {
  const time = revisionKindPublishedAt(item);
  return time ? <time dateTime={`${item.publishedOn}T${time}+09:00`}>{item.publishedOn} · KIND {time}</time>
    : <time dateTime={item.publishedOn}>{item.publishedOn}</time>;
}

function InquiryReportOriginals({report, showAmount}: {report: InquiryFollowUpReport; showAmount: boolean}) {
  return <>
    <p>공소 제기 사실 확인{showAmount && ` · 공소장 기재 혐의금액 ${report.amountWon.toLocaleString("ko-KR")}원`}</p>
    <Original title="공소 제기 확인 원문" original={report.stage}/>
    <Original title="같은 조회 요구에 답한 근거" original={report.confirmation}/>
    <Original title="관련 공시의 접수 링크" original={report.related}/>
    {showAmount && <>
      <Original title="공소장 기재 혐의금액 원문" original={report.amount}/>
      <Original title="금액 확정 여부에 관한 원문" original={report.amountNote}/>
    </>}
  </>;
}

export function InquiryReceiptEvidence({item, report, mode}: {item: FilingRevision; report: InquiryFollowUpReport; mode: InquiryReviewMode}) {
  return <>
    {mode !== "final" && <>
      <p>{report.company === item.company ? "직접 제출" : "자회사 주요경영사항"} · <time dateTime={report.publishedOn}>{report.publishedOn}</time></p>
      <p><a href={`https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${report.receipt}`} target="_blank" rel="noreferrer">
        DART 접수 {report.receipt}</a></p>
      <InquiryReportOriginals report={report} showAmount={mode === "amount"}/>
    </>}
    <p>법원 최종 판결·확정 손실액은 미확인입니다.</p>
  </>;
}

export function RevisionEvidence({item, asOf, inquiryMode = "full", showLaterEvidence}: {
  item: FilingRevision; asOf?: string; inquiryMode?: InquiryReviewMode; showLaterEvidence?: boolean;
}) {
  const treasuryLinks = treasuryRevisionKindLinks(item,asOf);
  const comparison = item.evidence.prior?.receipt !== item.evidence.initialReceipt ? item.evidence.prior : undefined;
  const suspension = item.evidence.changes.some(change => change.scope === "business_suspension");
  const suspensionFollowUp = showLaterEvidence && suspension && item.company === "kb" && latestKyongboSuspension(item.receipt, asOf);
  const courtStatus = showLaterEvidence ? kyongboCourtForRevision(item.receipt, asOf) : [];
  const courtNotices = showLaterEvidence ? kyongboInstitutionForRevision(item.receipt, asOf) : [];
  const coverage = showLaterEvidence ? kyongboCoverageForRevision(item.receipt, asOf) : [];
  const fundingFollowUp = showLaterEvidence ? kyongboFundingForRevision(item.receipt,asOf) : [];
  const trading = showLaterEvidence && item.company === "kb" ? kyongboTradingForRevision(item.receipt,asOf) : [];
  const inquiry = item.evidence.changes.some(change => change.scope === "inquiry_reference");
  const {referenceDateMismatch, investmentDeadline, initialDateNotation} = item.evidence;
  const showsBodyExcerpt = (change: FilingRevision["evidence"]["changes"][number]) =>
    change.scope === "business_suspension" || change.scope === "facility_investment" || change.scope === "executive_pay_total" ||
    change.scope === "business_purpose" || change.scope === "agm_vote_hours" || change.scope === "inquiry_reference";
  const supportingRows = item.evidence.changes.flatMap(change => change.supportingRows ?? []);
  const conflicts = revisionConflictEvidence(item, asOf);
  const inquiryReports = inquiryMode === "full" || inquiryMode === "direct" || inquiryMode === "amount"
    ? availableInquiryReports(item, asOf, inquiryMode === "full") : [];
  const showAllegedAmount = inquiryMode === "full" || inquiryMode === "amount";
  return <>
    <div className="revision-filing-links">
      <a href={item.evidence.initial.url} target="_blank" rel="noreferrer">최초 접수 {item.evidence.initialReceipt}</a>
      {comparison && <a href={comparison.url} target="_blank" rel="noreferrer">직전 접수 {comparison.receipt}</a>}
      <a href={item.evidence.updated.url} target="_blank" rel="noreferrer">정정 접수 {item.receipt}</a>
      <span>접수일 <RevisionPublishedDate item={item}/></span>
    </div>
    {referenceDateMismatch && <aside className="revision-unavailable" aria-label="공시 제출일 대조 필요">
      <p>정정표의 관련 공시 제출일은 {referenceDateMismatch.date}입니다. 위 DART 접수 이력의 앞선 접수와 일치하지 않습니다. 표기의 경위와 추가 정정 필요 여부는 미확인입니다.</p>
      <Original title="정정표의 관련 공시 제출일 원문" original={referenceDateMismatch.source}/>
    </aside>}
    {initialDateNotation && <aside className="revision-unavailable" aria-label="최초제출일의 원문 표기">
      <p>정정신고의 최초제출일 표기는 {initialDateNotation.reported}입니다. DART 최초 접수에서 확인한 접수일은
        {" "}{item.evidence.initialReceipt.slice(0, 8).replace(/^(\d{4})(\d{2})(\d{2})$/, "$1-$2-$3")}입니다.</p>
      <Original title="최초제출일 표기 원문" original={initialDateNotation.source}/>
    </aside>}
    <CorrectionConflictReview filing={conflicts}/>
    <div className="change-conflict-table" role="region" aria-label="정정 전후 원문 비교" tabIndex={0}>
      <table>
        <thead><tr><th scope="col">정정 항목</th><th scope="col">{comparison ? "직전 공시" : "최초 공시"}</th><th scope="col">정정 공시</th><th scope="col">정정표</th></tr></thead>
        <tbody>{item.evidence.changes.map(change => <tr key={change.table.xpath}>
          <th scope="row">{change.field}{change.state === "unconfirmed" && <p>변경 검증 미확인</p>}</th>
          <td>{change.attachment ? <>
            <p>{change.attachment.initialMenu.excerpt}</p>
            <Original title="최초 접수의 첨부 목록" original={revisionAttachmentMenuSource(change.attachment.initialMenu)} noteLabel="최초 접수일 기준"/>
          </> : <>
            {change.initialBody && <p>{showsBodyExcerpt(change) ? short(change.initialBody.excerpt) :
              change.scope === "treasury_body" ? "자기주식 검토 대상 절" :
              change.initialBody.hasBody ? "주석 본문 있음" : "주석 제목만 기재"}</p>}
            <Original title={showsBodyExcerpt(change) ? "정정 전 본문 행" :
              change.scope === "treasury_body" ? "최초 주식의 총수 등" : "최초 주석 원문"} original={change.initialBody}/>
          </>}
          </td>
          <td>{change.attachment ? <>
            <p>{change.attachment.postedOn ? `첨부 게시일 ${change.attachment.postedOn}` : "조회일 기준 첨부 미확인"}</p>
            {change.attachment.sameDayAmbiguous && <p>첨부 목록은 누적 표시입니다. 동일일 정정 중 최초 반영 접수는 미확인입니다.</p>}
            <Original title="정정 접수의 첨부 목록" original={revisionAttachmentMenuSource(change.attachment.currentMenu)}
              alternative={treasuryLinks?.menu} noteLabel="공개일 적용 결과"/>
            {change.attachment.viewer && <Original title={change.attachment.sameDayAmbiguous
              ? "당일 별도 게시 문서" : "자기주식 첨부 문서"} original={change.attachment.viewer}
              alternative={treasuryLinks?.separateAttachment}/>}
            {change.attachment.assetUrl && <p><a href={change.attachment.assetUrl} target="_blank" rel="noreferrer">
              {change.attachment.sameDayAmbiguous ? "게시 이미지 원문" : "첨부 이미지 원문"}
            </a></p>}
          </> : <>
            {change.correctedBody && <p>{showsBodyExcerpt(change) ? short(change.correctedBody.excerpt) :
              change.scope === "treasury_body" ? "자기주식 검토 대상 절" :
              change.correctedBody.hasBody ? "주석 본문 확인" : "주석 제목만 기재"}</p>}
            <Original title={showsBodyExcerpt(change) ? "정정 후 본문 행" :
              change.scope === "treasury_body" ? "정정 주식의 총수 등" : "정정 주석 원문"} original={change.correctedBody}
              alternative={change.scope === "treasury_body" ? treasuryLinks?.body : undefined}/>
          </>}
          </td>
          <td><p>{change.scope === "business_suspension" ? change.reason :
            change.scope === "xbrl_metadata" ? "변경 전후 열은 모두 ‘-’로 표시됐습니다." :
             (change.displayBefore ?? short(change.before)) + " → " + (change.displayAfter ?? short(change.after))}</p>
            {change.scope !== "business_suspension" && <p>{change.reason}</p>}
            <Original title="공식 정정표 해당 행" original={change.table}/>
            {change.statementNote && <>
              <p>정정신고에 정오표 미기재 사유가 있습니다. 변경된 세부 태그와 재무 수치의 전후 차이는 미확인입니다.</p>
              <Original title="정오표 미기재 설명" original={change.statementNote}/>
            </>}
          </td>
        </tr>)}</tbody>
      </table>
    </div>
    {supportingRows.length > 0 && <details className="change-case-details">
      <summary>변경 사항별 원문</summary>
      <ul className="change-tasks">{supportingRows.map(row => <li key={row.field}>
        <h4>{row.label}</h4>
        <p>{row.correctedBody.excerpt}</p>
        {row.initialBody && <Original title="최초 본문" original={row.initialBody}/>}
        {row.correction && <Original title="정정신고의 상세 항목" original={row.correction}/>}
        <Original title="정정 후 본문" original={row.correctedBody}/>
      </li>)}</ul>
    </details>}
    {investmentDeadline && <div className="chat-note">
      <p>공시의 투자 종료 예정일 {investmentDeadline.date} · 실제 준공·투자 완료는 미확인</p>
      <Original title="투자기간 종료일 원문" original={investmentDeadline.source}/>
    </div>}
    {suspension && !suspensionFollowUp && <p className="chat-note">항소심 본안 결과와 실제 종료일은 후속 공시를 별도로 확인합니다.</p>}
    {suspensionFollowUp && <section className="revision-unavailable" aria-label="품목허가취소 항소심 후속 확인">
      <h4>3분기보고서의 항소심 진행 상황</h4>
      <p>보고기간 말 <time dateTime={suspensionFollowUp.periodEnd}>{suspensionFollowUp.periodEnd}</time>{" · "}
        <time dateTime={suspensionFollowUp.publishedOn}>{suspensionFollowUp.publishedOn}</time> 공개 · {suspensionFollowUp.receipt}</p>
      <ul className="change-tasks">{(Object.keys(kyongboSuspensionFields) as SuspensionField[]).map(field => <li key={field}>
        <p>{kyongboSuspensionFields[field].label} · {kyongboSuspensionFields[field].text}</p>
        <Original title={kyongboSuspensionFields[field].label + " DART 원문"} original={kyongboSuspensionSource(field)}/>
      </li>)}</ul>
      <p>9월 30일 정정에서 확인한 날짜는 결정문 송달일입니다. 항소심 본안 결과와 실제 집행정지 종료일은 미확인입니다.</p>
    </section>}
    {courtStatus.length > 0 && <section className="revision-unavailable" aria-label="23개 품목 허가취소 소송의 두 공시 비교">
      <h4>같은 날 공개된 3분기보고서의 소송 진행상황 비교</h4>
      <p>엘도코프캡슐 등 23개 품목 · {kyongboSuspensionReport.periodEnd} 기준 · {kyongboSuspensionReport.publishedOn} 공개</p>
      <div className="change-conflict-table" role="region" aria-label="제출회사별 소송 진행상황" tabIndex={0}>
        <table><thead><tr>{courtStatus.map(row => <th scope="col" key={row.receipt}>{row.company} · {row.receipt}</th>)}</tr></thead>
          <tbody><tr>{courtStatus.map(row => <td key={row.receipt}><p>{row.text}</p>
            <Original title={`${row.company} 3분기보고서 우발부채 원문 행`} original={row.source}/></td>)}</tr></tbody></table>
      </div>
      <p>{courtNotices.length ? kyongboCourtConflictUnconfirmed : kyongboCourtUnconfirmed}</p>
      <details>
        <summary>앞선 반기보고서의 기재</summary>
        <p>6월 말 기준 반기보고서 세 판본은 같은 행을 모두 1심 진행중으로 기재했습니다. 경보제약의 2심 표기는 11월 16일 공개한 3분기보고서에서 확인했습니다.</p>
        <ul>{kyongboCourtBaseline.map(row => <li key={row.source.url}>
          <time dateTime={row.publishedOn}>{row.publishedOn}</time>{" "}
          <Original title={row.label + " 우발부채 원문 행"} original={row.source}/>
        </li>)}</ul>
      </details>
    </section>}
    {courtNotices.length > 0 && <section className="revision-unavailable" aria-label="후속 기관의 집행정지 안내">
      <h4>후속 기관의 집행정지 안내</h4>
      {courtNotices.flatMap(notice => notice.rows.map(row => <div key={row.key}>
        <p>{row.text}</p>
        <EvidenceToggle label={`${notice.publisher} 원문 근거`} preview={{title:row.source.label,location:row.source.xpath,
          note:{label:"원문 발췌",text:row.source.excerpt},links:[{label:"기관 안내 원문 열기",url:row.source.url}]}}/>
      </div>))}
      {courtStatus.length === 0 && <p>항소심 본안 결과는 미확인입니다.</p>}
    </section>}
    {showLaterEvidence && asOf && kyongboGazetteForRevision(item.receipt,asOf) && <KyongboGazetteEvidence asOf={asOf}/>}
    {coverage.length > 0 && <section className="revision-unavailable" aria-label="급여중지 해제 연장 목록의 비교">
      <h4>급여중지 해제 연장 목록의 비교</h4>
      <div className="change-conflict-table" role="region" aria-label="병원협회 급여 목록의 전후 값" tabIndex={0}>
        <table><thead><tr>{coverage.map(attachment => <th key={attachment.documentId} scope="col">
          <time dateTime={attachment.publishedOn}>{attachment.publishedOn}</time> 공개 · {attachment.count}품목
        </th>)}</tr></thead>
          <tbody><tr>{coverage.map(attachment => <td key={attachment.documentId}>{attachment.rows.map(row => <div key={row.key}>
            <p>{row.text}</p>
            <EvidenceToggle label={row.label} preview={{title:row.source.label,location:`${row.source.sheet}!${row.source.range}`,
              note:{label:"원문 발췌",text:row.source.excerpt},links:[{label:"공식 XLSX 열기",url:row.source.url},
                {label:"대한병원협회 게시 공지",url:attachment.noticeUrl}]}}/>
          </div>)}</td>)}</tr></tbody></table>
      </div>
    </section>}
    {fundingFollowUp.length > 0 && <section className="revision-unavailable" aria-label="시설투자와 정책자금 후속 근거">
      <h4>시설투자와 정책자금 후속 근거</h4>
      {fundingFollowUp.map(entry => <div key={entry.key}>
        <time dateTime={entry.publishedOn}>{entry.publishedOn}</time>
        {entry.rows.map(row => <div key={row.source.url}><p>{row.text}</p>
          <EvidenceToggle label={row.label + " 원문"} preview={{title:row.label,location:row.source.xpath,
            note:{label:"원문 발췌",text:row.source.excerpt},links:[{label:"원문 열기",url:row.source.url}]}}/>
        </div>)}
      </div>)}
    </section>}
    {inquiry && inquiryMode !== "none" && <section className="revision-unavailable" aria-label="조회공시의 별도 후속 접수">
      <h4>{inquiryMode === "final" ? "조회 사안의 최종 결과" : "조회공시의 별도 후속 접수"}</h4>
      {inquiryReports.length > 0 ? <ul className="change-tasks">{inquiryReports.map(report => <li key={report.receipt}>
        <h5>{revisionCompanyNames[report.company]} · {report.company === item.company ? "직접 제출" : "자회사 주요경영사항"}</h5>
        <p><time dateTime={report.publishedOn}>{report.publishedOn}</time> · {report.receipt} · {report.title}</p>
        <InquiryReportOriginals report={report} showAmount={report.company === item.company && showAllegedAmount}/>
      </li>)}</ul> : inquiryMode !== "final" && <p>조회 기준일까지 실제 후속 공시 접수는 미확인입니다.</p>}
      <p>법원 최종 판결·확정 손실액은 미확인입니다.</p>
    </section>}
    {trading.length > 0 && <details className="change-case-details">
      <summary>조회공시에 수반된 주권 거래 정지·해제</summary>
      <ul className="change-tasks">{trading.map(entry => <li key={entry.field}>
        <p>{entry.label} · {entry.text}</p>
        <Original title={`${entry.receipt} DART 원문`} original={entry.source}/>
      </li>)}</ul>
    </details>}
    {conflicts && <p><a href="#changes-treasury-holdings">이 정정본의 자기주식 공시서식과 작성 배경</a></p>}
    {item.receipt === "20250325000403" && <p><a href="#changes-ckd-annual-amendment">연결 손익계산서의 최초·정정 원문과 달라진 부호 보기</a></p>}
  </>;
}

function readNotes(receipt: string, asOf?: string) {
  try {
    return revisionNotes(localStorage, receipt, asOf);
  } catch {
    return [];
  }
}

function RevisionReceiptOption({item, status}: {item: FilingRevision; status?: string}) {
  const publishedAt = revisionKindPublishedAt(item);
  const published = item.publishedOn + (publishedAt ? ` ${publishedAt} (KIND)` : "");
  const label = [published, revisionCompanyNames[item.company], item.title, item.receipt, status].filter(Boolean).join(" · ");
  return <option value={item.receipt}>{label}</option>;
}

export default function FilingRevisionReview({location}: {location: RevisionReviewLocation | "invalid"}) {
  const [refresh, setRefresh] = useState(0);
  const [, setRecordChanges] = useState(0);
  const [result, setResult] = useState<{snapshot?: RevisionSnapshot; message?: string}>({});
  useEffect(() => {
    const stop = new AbortController();
    loadRevisionSnapshot(stop.signal).then(snapshot => {
      if (!stop.signal.aborted) setResult({snapshot});
    }).catch(() => {
      if (!stop.signal.aborted) setResult(previous => ({...previous, message: previous.snapshot
        ? "새 내역을 불러오지 못해 이전에 확인한 내역을 표시합니다."
        : "이 PC에서 읽을 수 있는 정정 검토 내역이 없습니다."}));
    });
    return () => stop.abort();
  }, [refresh]);
  useEffect(() => {
    const refresh = () => setRecordChanges(changes => changes + 1);
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, []);
  const {snapshot, message} = result;
  const valid = location !== "invalid";
  const {items, selected: scoped, historical} = valid && snapshot ? revisionSelection(snapshot, location) :
    {items: [], selected: undefined, historical: false};
  const requested = valid ? location.receipt : undefined;
  const stale = Boolean(message) || Boolean(valid && snapshot && location.asOf && location.asOf > snapshot.through);
  const workFilter = valid && !historical ? location.review : undefined;
  const noteDate = valid && historical ? location.asOf : undefined;
  const notesByReceipt = new Map(items.map(item => [item.receipt, readNotes(item.receipt,noteDate)]));
  const entries = snapshot ? items.map(item => {
    const notes = notesByReceipt.get(item.receipt) ?? [];
    const family = relatedRevisionVersions(item, items);
    const previousReviews = previousRevisionReviews(item, family, notesByReceipt);
    return {item, notes, family, previousReviews, ...revisionWorkState(item, snapshot, notes, stale)};
  }) : [];
  const matches = (entry: typeof entries[number], filter: keyof typeof reviewFilterNames) =>
    filter === "earlier" ? entry.earlier :
      filter === "related" ? !entry.current && entry.previousReviews.length > 0 :
        filter === "inquiry" ? entry.followUpPending : entry.status === filter;
  const visible = workFilter ? entries.filter(entry => matches(entry, workFilter)) : entries;
  const selectedEntry = requested ? entries.find(({item}) => item.receipt === scoped?.receipt) : visible[0];
  const selected = selectedEntry?.item;
  function navigate(next: RevisionReviewLocation) {
    if (!valid) return;
    window.location.hash = revisionReviewHref({asOf: location.asOf, company: location.company, review: location.review, ...next});
  }
  const failures = valid && snapshot ? snapshot.failures.filter(problem => {
    if (location.company && problem.company !== location.company) return false;
    if (requested && problem.receipt && problem.receipt !== requested) return false;
    return !location.asOf || !problem.receipt || problem.receipt.slice(0, 8) <= location.asOf.replaceAll("-", "");
  }) : [];
  return <EvidencePreviewScope key={`${selected?.receipt ?? ""}:${selected?.fingerprint ?? ""}`}>
    <section className="change-overview revision-review" aria-labelledby="revision-review-title">
      <header className="change-header">
        <div><p>종근당 · 종근당홀딩스 · 경보제약</p><h2 id="revision-review-title">최근 정정 검토</h2></div>
        <button type="button" className="secondary" onClick={() => setRefresh(value => value + 1)}>새로 고침</button>
      </header>
      {message && <p role="status">{message}</p>}
      {valid && !requested && <>
        <RecentFilingCandidates source="DART" location={location} refresh={refresh} revisions={items}/>
        <RecentFilingCandidates source="KIND" location={location} refresh={refresh} revisions={items}/>
      </>}
      {!snapshot && !message && <p role="status">정정 검토 내역을 불러오는 중입니다.</p>}
      {!valid && <p role="status">접수번호와 조회 기준일의 형식을 확인하세요. <a href={revisionReviewHref()}>최근 정정 검토 전체 보기</a></p>}
      {snapshot && valid && <>
        {snapshot.collectionAttempt && <p role="status">{revisionAttemptMessage(snapshot)}</p>}
        <div className="revision-filters">
          <label className="revision-select">제출회사
            <select value={location.company ?? ""} onChange={event => navigate({
              company: (event.target.value || undefined) as RevisionReviewLocation["company"],
            })}>
              <option value="">세 회사 전체</option>
              {Object.entries(revisionCompanyNames).map(([company, label]) =>
                <option key={company} value={company}>{label}</option>)}
            </select>
          </label>
          <label className="revision-select">조회 기준일
            <input type="date" value={location.asOf ?? ""} onChange={event => navigate({
              receipt: requested, asOf: event.target.value || undefined, review: undefined,
            })}/>
          </label>
          {!historical && <label className="revision-select">검토 상태
            <select value={workFilter ?? ""} onChange={event => navigate({
              review: (event.target.value || undefined) as RevisionReviewLocation["review"],
            })}>
              <option value="">전체 상태 ({entries.length})</option>
              {(Object.keys(reviewFilterNames) as (keyof typeof reviewFilterNames)[]).map(filter =>
                <option key={filter} value={filter}>{reviewFilterNames[filter]} ({entries.filter(entry => matches(entry, filter)).length})</option>)}
            </select>
          </label>}
        </div>
        <p>공시 조회 <time dateTime={snapshot.start}>{snapshot.start}</time> ~ <time dateTime={snapshot.through}>{snapshot.through}</time>
          {!location.asOf && !location.company && ` · 발견한 기재정정 ${snapshot.listedCorrections}건`}</p>
        {location.asOf && <p>선택한 조회 기준일 <time dateTime={location.asOf}>{location.asOf}</time></p>}
        {location.asOf && location.asOf > snapshot.through && <p role="status">선택한 날짜까지 확인한 공시 목록이 없습니다.</p>}
        {!!failures.length && <aside className="revision-unavailable" aria-label="원문을 확인하지 못한 공시">
          <p>일부 공시의 원문을 확인하지 못했습니다.</p>
          <ul>{failures.map((problem, index) =>
            <li key={problem.receipt ?? problem.company + index}>
              {revisionCompanyNames[problem.company as keyof typeof revisionCompanyNames]}{" "}
              {problem.receipt ? `접수 ${problem.receipt}` : "공시 목록"}
            </li>)}</ul>
        </aside>}
        {(visible.length > 0 || selected) && <>
          <label className="revision-select">검토할 접수
            <select value={selected?.receipt ?? ""} onChange={event => {
              if (event.target.value) navigate({receipt: event.target.value});
            }}>
              {!selected && <option value="" disabled>검토할 접수를 선택하세요</option>}
              {selected && !visible.some(({item}) => item.receipt === selected.receipt) &&
                <RevisionReceiptOption item={selected} status="현재 필터 밖의 선택"/>}
              {visible.map(({item, status}) => <RevisionReceiptOption key={item.receipt} item={item}
                status={historical ? undefined : reviewFilterNames[status]}/>)}
            </select>
          </label>
        </>}
        {requested && !selected && <p role="status">미확인 · 접수 {requested}의 원문을 지정한 범위에서 찾지 못했습니다.
          {historical && <> <a href={revisionReviewHref({receipt: requested, company: location.company})}>현재 조회 범위 확인</a></>}
        </p>}
        {selectedEntry && <>
          <ReviewEntry key={`${selectedEntry.item.receipt}:${selectedEntry.item.fingerprint}:${noteDate ?? ""}`}
            item={selectedEntry.item} snapshot={snapshot} stale={stale} historical={historical} asOf={location.asOf} notes={selectedEntry.notes}
            family={selectedEntry.family} previousReviews={selectedEntry.previousReviews}
            onSaved={() => {
              setRecordChanges(changes => changes + 1);
              if (workFilter && !requested) navigate({receipt: selectedEntry.item.receipt});
            }}/>
        </>}
        {!requested && !visible.length && !failures.length && <p>{workFilter
          ? "선택한 상태의 정정 검토가 없습니다."
          : "선택한 범위에서 열 수 있는 정정 공시가 없습니다."}</p>}
      </>}
    </section>
  </EvidencePreviewScope>;
}
