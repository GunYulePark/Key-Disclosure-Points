import {useEffect, useState} from "react";
import {bundledFormReview, formReviewAt, formReviewTopics, formRuleImpact, validFormReview} from "./form-revision-review";
import RuleSearchStatus from "./RuleSearchStatus";

declare const __KDP_CENTRAL_PREVIEW__: boolean;

export default function FormRevisionReview() {
  const [snapshot, setSnapshot] = useState(bundledFormReview);
  const [asOf, setAsOf] = useState(bundledFormReview.checkedThrough);
  const [id, setId] = useState<string>();
  const [local, setLocal] = useState(false);
  useEffect(() => {
    if (typeof __KDP_CENTRAL_PREVIEW__ === "undefined" || !__KDP_CENTRAL_PREVIEW__) return;
    const controller = new AbortController();
    fetch(new URL("./data/form-revision-review.json", document.baseURI), {signal: controller.signal})
      .then(response => response.ok ? response.json() : undefined).then(data => {
        if (!controller.signal.aborted && validFormReview(data) && data.checkedThrough >= bundledFormReview.checkedThrough) {
          setSnapshot(data);
          setAsOf(current => current === bundledFormReview.checkedThrough ? data.checkedThrough : current);
          setLocal(true);
        }
      }).catch(() => undefined);
    return () => controller.abort();
  }, []);
  const {visible, active, selected, prior, pending} = formReviewAt(snapshot, asOf, id);
  const pendingEffect = pending.some(version => version.effectiveOn <= asOf && (!active || version.effectiveOn >= active.effectiveOn));

  return <><article className="review-document form-revision-review" id="rules-form-revisions">
    <header className="review-heading"><div><h3>기업공시서식 판본과 변경 조문</h3>
      <p>{local ? "로컬 수집 확인일" : "저장된 원문 확인일"} <time dateTime={snapshot.checkedThrough}>{snapshot.checkedThrough}</time>
        {selected && ` · 선택 판본 ${Object.keys(selected.sections).length}개 조문 본문 대조`}</p></div></header>
    {snapshot.lastFailure && <p className="form-review-pending" role="status">
      <time dateTime={snapshot.lastFailure.attemptedAt}>{snapshot.lastFailure.attemptedAt.slice(0,16).replace("T"," ")}</time> (한국시간) 기준
      최신 조회 {snapshot.lastFailure.reason === "source_unavailable" ? "연결 실패" : "원문 대조 보류"} · {snapshot.checkedThrough}까지 확인한 판본을 표시합니다.
    </p>}
    <div className="change-review-fields">
      <label>공시 조회 기준일<input type="date" value={asOf} max={snapshot.checkedThrough}
        onChange={event => {setAsOf(event.target.value); setId(undefined);}}/></label>
      <label>금감원 공지<select value={selected?.id ?? ""} disabled={!visible.length} onChange={event => setId(event.target.value)}>
        {!visible.length && <option value="">조회일까지 공개된 검증 판본 없음</option>}
        {visible.map(version => <option key={version.id} value={version.id}>{version.publishedOn} 공지 · {version.effectiveOn} 시행</option>)}
      </select></label>
    </div>
    {pending.length > 0 && <section aria-label="원문 재검토 필요" className="form-review-pending">
      <strong>원문 대조가 필요한 공지</strong>
      <ul>{pending.map(item => <li key={item.id}><time dateTime={item.publishedOn}>{item.publishedOn}</time>{" "}
        <a href={item.url} target="_blank" rel="noreferrer">{item.title}</a> · 업무 영향 미확인</li>)}</ul>
    </section>}
    {selected ? <>
      <div className="form-revision-notice">
        <strong>{selected.topic}</strong>
        <p>공개 {selected.publishedOn} · 시행 {selected.effectiveOn}
          {selected.effectiveOn > asOf ? " · 조회일에는 시행 전"
            : active?.id === selected.id ? pendingEffect ? " · 최근 검증 판본, 후속 영향 미확인" : " · 확인한 적용 판본" : " · 당시 판본"}</p>
        <div className="change-conflict-links">
          <a href={selected.url} target="_blank" rel="noreferrer">금감원 공지</a>
          <a href={selected.files.summary.url + "#page=1"} target="_blank" rel="noreferrer">개정 요약 PDF</a>
          <a href={selected.files.redline.url + "#page=1"} target="_blank" rel="noreferrer">신구조문대비표 PDF</a>
        </div>
      </div>
      <div className="change-conflict-table" role="region" aria-label="기업공시서식 조문의 전후 판본과 연결 사례" tabIndex={0}>
        <table><thead><tr><th scope="col">검토 항목</th><th scope="col">직전 판본</th><th scope="col">선택 판본</th><th scope="col">조문 대조</th></tr></thead>
          <tbody>{formReviewTopics.map(item => {
            const impact = formRuleImpact(item.code, selected, prior);
            if (!impact) return null;
            return <tr key={item.code}><th scope="row">{item.label}<small>제{item.code}조</small></th>
              <td>{impact.older && impact.priorSource ? <a href={impact.priorSource} target="_blank" rel="noreferrer">{prior?.effectiveOn} · PDF {impact.older.page}쪽</a> : "미확인"}</td>
              <td><a href={impact.source} target="_blank" rel="noreferrer">{selected.effectiveOn} · PDF {impact.clause.page}쪽</a></td>
              <td><strong>{impact.state}</strong>{item.href && <div className="change-conflict-links">
                <a href={item.href} aria-label={item.label + " 관련 검토"}>관련 검토</a></div>}</td>
            </tr>;
          })}</tbody>
        </table>
      </div>
    </> : <p>조회일의 검증 판본은 미확인입니다.</p>}
  </article>
    {typeof __KDP_CENTRAL_PREVIEW__ !== "undefined" && __KDP_CENTRAL_PREVIEW__ && <RuleSearchStatus/>}
  </>;
}
