import {useEffect, useState} from "react";
import {EvidencePreviewScope} from "./EvidencePreview";
import {InquiryReceiptEvidence, RevisionEvidence} from "./FilingRevisionReview";
import DisclosureSearchTrace from "./DisclosureSearchTrace";
import {revisionUnconfirmedLabels, unsupportedRevisionClaims} from "./revision-query-base.mjs";
import {findInquiryFollowUpEvidence, findRevisionEvidence, inquiryReviewMode, loadRevisionSnapshot, revisionAttemptMessage, revisionCompanyNames, revisionReviewHref,
  type RevisionEvidenceQuery, type RevisionSnapshot} from "./revision-review";

export default function RevisionChatAnswer({question, query}: {question: string; query: RevisionEvidenceQuery}) {
  const [snapshot, setSnapshot] = useState<RevisionSnapshot | null>();
  const [choice, setChoice] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    loadRevisionSnapshot(controller.signal).then(data => {
      if (!controller.signal.aborted) setSnapshot(data);
    }).catch(() => {
      if (!controller.signal.aborted) setSnapshot(null);
    });
    return () => controller.abort();
  }, []);

  const matches = snapshot ? findRevisionEvidence(snapshot, query) : [];
  const reply = snapshot ? findInquiryFollowUpEvidence(snapshot, query) : undefined;
  const selected = matches.length === 1 ? matches[0] : matches.find(item => item.receipt === choice);
  const inquiryMode = inquiryReviewMode(question, query.inquiryReceipt);
  const attachmentConfirmed = selected?.evidence.changes.some(change =>
    change.state === "verified_attachment" && change.attachment?.viewer && !change.attachment.sameDayAmbiguous);
  const explicitHoliday = selected?.evidence.changes.some(change => change.scope === "agm_vote_hours" &&
    change.state === "verified_update" && /공휴일도\s*행사\s*가능/u.test(change.correctedBody?.excerpt ?? ""));
  const unconfirmed = selected ? unsupportedRevisionClaims(question).filter(claim =>
    (claim !== "actual_treasury_attachment" || !attachmentConfirmed) &&
    (claim !== "agm_explicit_holidays" || !explicitHoliday) &&
    (claim !== "inquiry_actual_followup" || inquiryMode === "none") &&
    (claim !== "inquiry_final_result" || inquiryMode === "none")) : [];
  const heading = query.inquiryReceipt ? reply ? "지정한 후속 공시" : snapshot === undefined ? "후속 공시 원문 확인 중" : "미확인 · 지정 범위의 후속 공시"
    : selected ? "지정한 정정 공시의 변경 항목" : matches.length > 1 ? "검토할 정정 접수 선택"
    : snapshot === undefined ? "정정 원문 확인 중" : "미확인 · 지정 범위의 정정 원문";
  return <div className="chat-turn">
    <p className="chat-question" aria-label="입력한 질문">{question}</p>
    <article className="chat-answer" aria-labelledby="chat-library-title">
      <section className="chat-decision" data-level="review" aria-live="polite">
        <h2 id="chat-library-title">{heading}</h2>
        {query.asOf && <p>조회 기준일 <time dateTime={query.asOf}>{query.asOf}</time></p>}
        {snapshot === null && <p>이 개발판에서 읽을 수 있는 정정 원문 내역이 없습니다.</p>}
        {snapshot && <>
          <p>수집 범위 <time dateTime={snapshot.start}>{snapshot.start}</time> ~ <time dateTime={snapshot.through}>{snapshot.through}</time></p>
          {snapshot.collectionAttempt && <p>{revisionAttemptMessage(snapshot)}</p>}
          {query.publicationDates === null && <p>정정 공시의 접수일 형식을 확인하세요.</p>}
          {query.invalidReportTitlePeriod && <p>보고서 제목에 적은 결산 연도와 월을 확인하세요.</p>}
          {query.inquiryReceipt ? !reply && <p>지정한 회사·접수·조회 범위에서 확인한 후속 공시 원문이 없습니다.</p>
            : !matches.length && <p>지정한 회사·접수·조회 범위에서 확인한 정정 원문이 없습니다.</p>}
          {snapshot.failures.some(problem => (!query.company || problem.company === query.company) &&
            (!query.companies?.length || query.companies.some(company => company === problem.company)) &&
            (!query.receipt || !problem.receipt || problem.receipt === query.receipt) &&
            (!query.asOf || !problem.receipt || problem.receipt.slice(0, 8) <= query.asOf.replaceAll("-", ""))) &&
            <p>수집 범위의 일부 공식 원문을 확인하지 못했습니다.</p>}
        </>}
      </section>
      {matches.length > 1 && <ul className="chat-correction-versions" aria-label="해당 공시의 정정 판본">
        {matches.map(item => <li key={item.receipt}><button type="button" className="secondary"
          aria-pressed={item.receipt === selected?.receipt} onClick={() => setChoice(item.receipt)}>
          <time dateTime={item.publishedOn}>{item.publishedOn}</time> · {item.receipt} · {revisionCompanyNames[item.company]}
        </button></li>)}
      </ul>}
      {reply && <EvidencePreviewScope key={reply.report.receipt}><section className="chat-answer-body revision-entry">
        <h3>{revisionCompanyNames[reply.report.company]} · {reply.report.title}</h3>
        <InquiryReceiptEvidence item={reply.item} report={reply.report} mode={inquiryMode}/>
        <DisclosureSearchTrace question={question} asOf={query.asOf} issuer={revisionCompanyNames[reply.report.company]}
          kind="revision" snapshotFingerprint={snapshot?.searchFingerprint}/>
      </section></EvidencePreviewScope>}
      {selected && <EvidencePreviewScope key={`${selected.receipt}:${selected.fingerprint}`}><section className="chat-answer-body revision-entry">
        <h3>{revisionCompanyNames[selected.company]} · {selected.title}</h3>
        {selected.periodEnd && <p>보고기간 말 <time dateTime={selected.periodEnd}>{selected.periodEnd}</time></p>}
        {unconfirmed.length > 0 && <p className="chat-note">미확인 · {unconfirmed.map(claim => revisionUnconfirmedLabels[claim]).join(", ")}</p>}
        <RevisionEvidence item={selected} asOf={query.asOf} inquiryMode={inquiryMode}/>
        <a href={revisionReviewHref({receipt: selected.receipt, company: selected.company, asOf: query.asOf})}>이 정정 접수의 검토 기록 열기</a>
        <DisclosureSearchTrace question={query.receipt ? question : question + " " + selected.receipt}
          asOf={query.asOf} issuer={revisionCompanyNames[selected.company]} kind="revision" snapshotFingerprint={snapshot?.searchFingerprint}/>
      </section></EvidencePreviewScope>}
    </article>
  </div>;
}
