import {useEffect, useState} from "react";
import {EvidencePreviewScope, EvidenceToggle} from "./EvidencePreview";
import {parseRevisionSnapshot, revisionCompanyNames, revisionNotes, saveRevisionNote,
  type FilingRevision, type ReviewNote, type RevisionSnapshot, type RevisionSource} from "./revision-review";
import "./filing-revision-review.css";

const reviewTimes = new Intl.DateTimeFormat("ko-KR", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Seoul",
});

function Original({title, original}: {title: string; original?: RevisionSource | null}) {
  if (!original) return <span>미확인</span>;
  return <EvidenceToggle label={title} preview={{
    title, location: original.xpath, verifiedDartRow: true,
    note: {label: "원문 발췌", text: original.excerpt},
    links: [{label: "DART 원문 열기", url: original.url}],
  }}/>;
}

function ReviewEntry({item, snapshot, stale}: {item: FilingRevision; snapshot: RevisionSnapshot; stale: boolean}) {
  const [notes, setNotes] = useState<ReviewNote[]>(() => readNotes(item.receipt));
  const current = notes.find(note => note.fingerprint === item.fingerprint);
  const [memo, setMemo] = useState(current?.memo ?? "");
  const [message, setMessage] = useState("");
  const needsSources = snapshot.failures.some(problem => problem.company === item.company &&
    (!problem.receipt || problem.receipt === item.receipt));
  const mayConfirm = item.state === "ready" && !needsSources && !stale;
  const label = current?.outcome === "confirmed" ? "원문 대조 완료"
    : current?.outcome === "follow_up" ? "추가 확인" : mayConfirm ? "검토 대기" : "원문 확인 필요";

  useEffect(() => {
    const refresh = () => setNotes(readNotes(item.receipt));
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, [item.receipt]);

  function store(outcome: ReviewNote["outcome"]) {
    if (outcome === "confirmed" && !mayConfirm) return;
    try {
      saveRevisionNote(localStorage, item, snapshot, outcome, memo, new Date().toISOString());
      setNotes(revisionNotes(localStorage, item.receipt));
      setMessage("이 브라우저에 기록했습니다.");
    } catch {
      setMessage("검토를 기록하지 못했습니다. 원문 상태와 브라우저 저장 설정을 확인하세요.");
    }
  }
  const currentId = "revision-" + item.receipt;
  return <article className="revision-entry" aria-labelledby={currentId}>
    <header className="change-header">
      <div>
        <p>{revisionCompanyNames[item.company]} · 보고 기준일 <time dateTime={item.periodEnd}>{item.periodEnd}</time></p>
        <h3 id={currentId}>{item.title}</h3>
      </div>
      <span className="change-status">{label}</span>
    </header>
    <div className="revision-filing-links">
      <a href={item.evidence.initial.url} target="_blank" rel="noreferrer">최초 접수 {item.evidence.initialReceipt}</a>
      <a href={item.evidence.updated.url} target="_blank" rel="noreferrer">정정 접수 {item.receipt}</a>
      <span>접수일 <time dateTime={item.publishedOn}>{item.publishedOn}</time></span>
    </div>
    <div className="change-conflict-table" role="region" aria-label="정정 전후 원문 비교" tabIndex={0}>
      <table>
        <thead><tr><th scope="col">정정 항목</th><th scope="col">최초 본문</th><th scope="col">정정 본문</th><th scope="col">정정표</th></tr></thead>
        <tbody>{item.evidence.changes.map(change => <tr key={change.table.xpath}>
          <th scope="row">{change.field}{change.state === "unconfirmed" && <p>변경 검증 미확인</p>}</th>
          <td>
            {change.initialBody && <p>{change.initialBody.hasBody ? "주석 본문 있음" : "주석 제목만 기재"}</p>}
            <Original title="최초 주석 원문" original={change.initialBody}/>
          </td>
          <td>
            {change.correctedBody && <p>{change.correctedBody.hasBody ? "주석 본문 확인" : "주석 제목만 기재"}</p>}
            <Original title="정정 주석 원문" original={change.correctedBody}/>
          </td>
          <td><p>{change.before} → {change.after}</p><p>{change.reason}</p>
            <Original title="공식 정정표 해당 행" original={change.table}/>
          </td>
        </tr>)}</tbody>
      </table>
    </div>
    <section className="revision-record" aria-label="담당자 확인 기록">
      <label htmlFor={currentId + "-memo"}>검토 메모</label>
      <textarea id={currentId + "-memo"} value={memo} maxLength={1000} rows={3}
        onChange={event => setMemo(event.target.value)}/>
      <div className="revision-actions">
        <button type="button" onClick={() => store("confirmed")} disabled={!mayConfirm}>원문 대조 완료 기록</button>
        <button type="button" className="secondary" onClick={() => store("follow_up")}>추가 확인으로 기록</button>
        {current && <span>최근 기록 {reviewTimes.format(new Date(current.savedAt))}</span>}
      </div>
      {!mayConfirm && <p className="chat-note">원문을 새로 확인한 뒤 완료를 기록할 수 있습니다.</p>}
      {message && <p role="status">{message}</p>}
      {notes.some(note => note.id !== current?.id) && <details>
        <summary>이전 검토 기록</summary>
        <ul>{notes.filter(note => note.id !== current?.id).map(note =>
          <li key={note.id}>{reviewTimes.format(new Date(note.savedAt))} ·
            {note.fingerprint !== item.fingerprint && "이전 근거 ·"}
            {note.outcome === "confirmed" ? " 원문 대조 완료" : " 추가 확인"}{note.memo && <p>{note.memo}</p>}</li>)}</ul>
      </details>}
    </section>
  </article>;
}

function readNotes(receipt: string) {
  try {
    return revisionNotes(localStorage, receipt);
  } catch {
    return [];
  }
}

export default function FilingRevisionReview() {
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState<{snapshot?: RevisionSnapshot; message?: string}>({});
  useEffect(() => {
    const stop = new AbortController();
    const url = new URL("./data/disclosure-revisions.json", document.baseURI);
    fetch(url, {signal: stop.signal, cache: "no-store"}).then(async response => {
      if (!response.ok) throw new Error("unavailable");
      const snapshot = parseRevisionSnapshot(await response.json());
      if (!stop.signal.aborted) setResult({snapshot});
    }).catch(() => {
      if (!stop.signal.aborted) setResult(previous => ({...previous, message: previous.snapshot
        ? "새 내역을 불러오지 못해 이전에 확인한 내역을 표시합니다."
        : "이 PC에서 읽을 수 있는 정정 검토 내역이 없습니다."}));
    });
    return () => stop.abort();
  }, [refresh]);
  const {snapshot, message} = result;
  return <EvidencePreviewScope key={snapshot?.items.map(item => item.fingerprint).join("|")}>
    <section className="change-overview revision-review" aria-labelledby="revision-review-title">
      <header className="change-header">
        <div><p>종근당 · 종근당홀딩스 · 경보제약</p><h2 id="revision-review-title">최근 정정 검토</h2></div>
        <button type="button" className="secondary" onClick={() => setRefresh(value => value + 1)}>새로 고침</button>
      </header>
      {message && <p role="status">{message}</p>}
      {!snapshot && !message && <p role="status">정정 검토 내역을 불러오는 중입니다.</p>}
      {snapshot && <>
        <p>공시 조회 <time dateTime={snapshot.start}>{snapshot.start}</time> ~ <time dateTime={snapshot.through}>{snapshot.through}</time>
          {" · 발견한 기재정정 "}{snapshot.listedCorrections}건</p>
        {!!snapshot.failures.length && <aside className="revision-unavailable" aria-label="원문을 확인하지 못한 공시">
          <p>일부 공시의 원문을 확인하지 못했습니다.</p>
          <ul>{snapshot.failures.map((problem, index) =>
            <li key={problem.receipt ?? problem.company + index}>
              {revisionCompanyNames[problem.company as keyof typeof revisionCompanyNames]}{" "}
              {problem.receipt ? `접수 ${problem.receipt}` : "공시 목록"}
            </li>)}</ul>
        </aside>}
        {snapshot.items.map(item => <ReviewEntry key={item.receipt + item.fingerprint}
          item={item} snapshot={snapshot} stale={Boolean(message)}/>)}
        {!snapshot.items.length && !snapshot.failures.length && <p>조회 범위에서 발견한 기재정정이 없습니다.</p>}
      </>}
    </section>
  </EvidencePreviewScope>;
}
