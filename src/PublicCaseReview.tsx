import {useEffect, useId, useState} from "react";
import {caseRecordAuthority,caseRecordFundingNotice,caseRecordFundingReference,caseRecordLabel,caseRecordRowLabel,caseRecordRowText,caseRecordSources,caseRecordUnconfirmed,caseReviewCounterpart,caseReviewOutcomes,earlierPublicCaseRecords,publicCaseReviewChoices,publicCaseRecordReport,
  publicCaseRecordScope, publicCaseReviewHref, readPublicCaseRecords, savePublicCaseRecord,
  type CaseReviewNote, type CaseReviewScope, type EventFiling} from "./public-case-record";
import {kyongboFacilityFunding,kyongboFundingUnconfirmed} from "./kyongbo-facility-funding";
import "./filing-revision-review.css";

const koreanTime = new Intl.DateTimeFormat("ko-KR",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Seoul"});
const shownTime = (time:string) => koreanTime.format(new Date(time));

function SelectedFilingReview({filing,asOf,route,at}: {filing:EventFiling;asOf:string;route:string;at?:string}) {
  const labelId = useId();
  const [scope,setScope] = useState<CaseReviewScope>();
  const [notes,setNotes] = useState<CaseReviewNote[]>([]);
  const [earlier,setEarlier] = useState<CaseReviewNote[]>([]);
  const [draft,setDraft] = useState<string>();
  const [status,setStatus] = useState("");
  const [memoSelection,setMemoSelection] = useState<string>();
  const [working,setWorking] = useState(false);
  const [download,setDownload] = useState<{url:string;report:string}>();
  const current = notes.find(note => note.fingerprint === scope?.fingerprint);
  const savedMemo = current?.memo ?? "";
  const memo = draft ?? savedMemo;
  const includeMemo = Boolean(current?.memo && current.id === memoSelection);
  const report = scope && publicCaseRecordReport(filing,scope,includeMemo,current,at);
  const notice = caseRecordFundingNotice(filing,asOf);
  const reference = caseRecordFundingReference(filing,asOf);
  const usageBasis = filing.rows.find(row => row.key === "useBasis");

  useEffect(() => {
    let active = true;
    void publicCaseRecordScope(filing,asOf).then(scoped => {
      if (!active) return;
      const found = readPublicCaseRecords(localStorage,scoped);
      setNotes(found);
      setEarlier(earlierPublicCaseRecords(localStorage,scoped));
      setScope(scoped);
    }).catch(() => { if (active) setStatus("이 브라우저에서 검토 기록을 불러오지 못했습니다."); });
    return () => { active = false; };
  }, [filing,asOf]);

  useEffect(() => {
    if (!scope) return;
    function sync(event: StorageEvent) {
      if (!scope || event.storageArea !== localStorage) return;
      setNotes(readPublicCaseRecords(localStorage,scope));
      setEarlier(earlierPublicCaseRecords(localStorage,scope));
    }
    window.addEventListener("storage",sync);
    return () => window.removeEventListener("storage",sync);
  }, [scope]);

  useEffect(() => {
    if (!report) return;
    const url = URL.createObjectURL(new Blob([report],{type:"text/markdown;charset=utf-8"}));
    setDownload({url,report});
    return () => URL.revokeObjectURL(url);
  }, [report]);

  async function save(outcome: CaseReviewNote["outcome"]) {
    if (!scope || working) return;
    setWorking(true);
    try {
      await savePublicCaseRecord(localStorage,scope,outcome,memo,new Date().toISOString());
      setNotes(readPublicCaseRecords(localStorage,scope));
      setDraft(undefined);
      setStatus("이 브라우저에 검토를 기록했습니다.");
    } catch {
      setStatus("검토를 기록하지 못했습니다. 브라우저 저장 설정을 확인하세요.");
    } finally {
      setWorking(false);
    }
  }

  return <>
    <details className="revision-report-preview">
      <summary>선택한 접수의 원문</summary>
      {usageBasis && <p>{usageBasis.value} · 조달금액과 사용금액을 비교합니다.{" "}
        <a href={usageBasis.source.url} target="_blank" rel="noreferrer">{usageBasis.label}</a></p>}
      <ul>{filing.rows.filter(row => row.key !== "useBasis").map(row => <li key={row.key}><strong>{caseRecordRowLabel(row)}</strong>
        {"investment" in row && Boolean(row.investment) && <p>{caseRecordRowText(row)}</p>}<p>{row.source.excerpt}</p>
        <div className="revision-filing-links">{caseRecordSources(filing,row).map(proof =>
          <a key={proof.url} href={proof.url} target="_blank" rel="noreferrer">{proof.label}</a>)}</div>
      </li>)}{"selectedAuthority" in filing && filing.missingOriginals.map(label =>
        <li key={label}><strong>{label}</strong> · 이 접수의 원문 위치 미확인</li>)}</ul>
    </details>
    {caseRecordUnconfirmed(filing).map(check => <p key={check}>{check}</p>)}
    {filing.topic === "kyongbo_facility_plan" && <details className="revision-report-preview">
      <summary>금융위원회 별도 공지</summary>
      {notice ? <>
        <p>금융위 홈페이지 게시일 <time dateTime={notice.publishedOn}>{notice.publishedOn}</time></p>
        <ul>{notice.proofs.map(proof => <li key={proof.url}>
          <a href={proof.url} target="_blank" rel="noreferrer">{proof.label}</a><p>{proof.excerpt}</p>
        </li>)}</ul>
        <div className="revision-filing-links">
          <a href={notice.pdf.url} target="_blank" rel="noreferrer">금융위원회 보도자료 PDF {notice.pdf.companyPage}쪽</a>
          <a href={`${kyongboFacilityFunding.agency.fscRepublication.pdfUrl}#page=${notice.pdf.companyPage}`} target="_blank" rel="noreferrer">
            정책브리핑에 게시된 같은 PDF {notice.pdf.companyPage}쪽</a>
        </div>
      </> : <p>조회 기준일까지 금융위 홈페이지 게시는 미확인입니다.</p>}
      <p>{kyongboFundingUnconfirmed}</p>
    </details>}
    {reference && <details className="revision-report-preview">
      <summary>산업통상부 참고자료 · {reference.publishedOn}</summary>
      <ul>{reference.proofs.map(proof => <li key={proof.url}>
        <a href={proof.url} target="_blank" rel="noreferrer">{proof.label}</a><p>{proof.excerpt}</p></li>)}</ul>
      <a href={reference.pdf.url} target="_blank" rel="noreferrer">산업통상부 참고자료 PDF {reference.pdf.companyPage}쪽</a>
    </details>}
    <div className="revision-record">
      <label htmlFor={labelId}>검토 메모</label>
      <textarea id={labelId} maxLength={1000} rows={3} value={memo} disabled={!scope || working}
        onChange={event => setDraft(event.target.value === savedMemo ? undefined : event.target.value)}/>
      <div className="revision-actions">
        <button type="button" disabled={!scope || working} onClick={() => void save("confirmed")}>원문 대조 완료 기록</button>
        <button type="button" className="secondary" disabled={!scope || working} onClick={() => void save("follow_up")}>추가 확인으로 기록</button>
        {current && <span>{caseReviewOutcomes[current.outcome]} · {shownTime(current.savedAt)}</span>}
      </div>
      {status && <p role="status">{status}</p>}
      {notes.some(note => note.id !== current?.id) && <details>
        <summary>이전 검토 기록</summary>
        <ul>{notes.filter(note => note.id !== current?.id).map(note => <li key={note.id}>{shownTime(note.savedAt)} ·
          {note.fingerprint !== scope?.fingerprint && " 이전 근거 · "}{caseReviewOutcomes[note.outcome]}{note.memo && <p>{note.memo}</p>}</li>)}</ul>
      </details>}
      {earlier.length > 0 && <details>
        <summary>같은 접수의 이전 조회일 기록</summary>
        <ul>{earlier.map(note => <li key={note.asOf}>
          <a href={publicCaseReviewHref(route,note.asOf,filing.receipt)}><time dateTime={note.asOf}>{note.asOf}</time> 검토 열기</a>
          {` · ${caseReviewOutcomes[note.outcome]}`}{note.fingerprint !== scope?.fingerprint && " · 이전 원문 근거"}
        </li>)}</ul>
      </details>}
      {!!report && <details className="revision-report-preview">
        <summary>공시 검토표 미리보기</summary>
        {current?.memo && <label><input type="checkbox" checked={includeMemo}
          onChange={event => setMemoSelection(event.target.checked ? current.id : undefined)}/>이 접수의 저장 메모 포함</label>}
        {download?.report === report && <a className="secondary" href={download.url}
          download={`공시검토_${filing.receipt}_${asOf}${at ? "_" + at.replace(":", "") : ""}${includeMemo ? "_메모포함" : ""}.md`}
          onClick={() => setStatus("검토표 다운로드를 요청했습니다.")}>공시 검토표 다운로드</a>}
        <pre aria-label="공시 검토표 원문" tabIndex={0}>{report}</pre>
      </details>}
    </div>
  </>;
}

export default function PublicCaseReview({receipts,asOf,route,receipt,at}: {receipts:string[];asOf:string;route:string;receipt?:string;at?:string}) {
  const inputId = useId();
  const eligible = publicCaseReviewChoices(receipts,asOf,at);
  const filing = receipt ? eligible.find(item => item.receipt === receipt) : eligible[0];
  const choices = at && filing ? eligible.filter(item => item.issuer === filing.issuer) : eligible;
  const counterpart = filing && caseReviewCounterpart(filing,choices);
  if (!filing && !receipt && !at) return null;
  return <section className="change-notice-section" aria-label="담당자 공시 검토 기록">
    <h3>공시 검토 기록</h3>
    {choices.length > 0 && <label className="revision-select" htmlFor={inputId}>검토할 접수
      <select id={inputId} value={filing?.receipt ?? ""} onChange={event => {
        window.location.hash = publicCaseReviewHref(route,asOf,event.target.value,at);
      }}>
        {!filing && <option value="" disabled>공개된 접수를 선택하세요</option>}
        {choices.map(item => <option key={item.receipt} value={item.receipt}>{caseRecordLabel(item)}</option>)}
      </select>
    </label>}
    <p>조회 기준일 <time dateTime={asOf}>{asOf}</time>{at && ` ${at} (한국시간) · 그 시각까지 공개된 KIND 원문`} · 검토 메모는 접수와 조회일 기준으로 이 브라우저에 저장</p>
    {counterpart && <p><a href={publicCaseReviewHref(route,asOf,counterpart.receipt)}>
      {caseRecordAuthority(counterpart)} 대응 접수 {counterpart.receipt} 열기</a></p>}
    {filing ? <SelectedFilingReview key={`${filing.receipt}:${asOf}:${at ?? ""}`} filing={filing} asOf={asOf} route={route} at={at}/>
      : <p role="status">조회 범위에서 {receipt ? `지정 접수 ${receipt}의 ` : ""}원문은 미확인입니다.</p>}
  </section>;
}
