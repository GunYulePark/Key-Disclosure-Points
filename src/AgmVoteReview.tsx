import {useState} from "react";
import {agmVoteCheckedThrough, agmVoteConsistency, agmVoteCountFormatting, agmVoteCountsMatch, agmVoteMeeting,
  originalVoteCount, originalVoteResult} from "./agm-vote";
import {groupAssetCompanies} from "./group-assets";
import {EvidencePreviewScope, EvidenceToggle} from "./EvidencePreview";
import type {ChatCompany, ChatSource} from "./disclosure-library";

function VoteEvidence({title, source}: {title: string; source: ChatSource}) {
  return <EvidenceToggle label={title} preview={{title: source.label, location: "정기주주총회 표결", verifiedDartRow: source.url.includes(":~:text="),
    note: {label: "공시 원문", text: source.excerpt ?? ""}, links: [{label: "공식 원문 열기", url: source.url}]}}/>;
}

export default function AgmVoteReview({query}: {query?: string}) {
  const params = new URLSearchParams(query);
  const requestedCompany = params.get("company");
  const initialCompany = requestedCompany === "hold" || requestedCompany === "kb" ? requestedCompany : "ckd";
  const requestedAgenda = params.get("agenda") ?? "1";
  const initialMeeting = agmVoteMeeting(initialCompany, "2025", agmVoteCheckedThrough);
  const [company, setCompany] = useState<ChatCompany>(initialCompany);
  const [asOf, setAsOf] = useState(agmVoteCheckedThrough);
  const [agenda, setAgenda] = useState(Object.hasOwn(initialMeeting?.rows ?? {}, requestedAgenda) ? requestedAgenda : "1");
  const previous = agmVoteMeeting(company, "2024", asOf);
  const current = agmVoteMeeting(company, "2025", asOf);
  const ratio = current?.rows[agenda];
  const quarter = current?.quarterCounts[agenda];
  const governance = current?.counts[agenda];
  const consistency = agmVoteConsistency(ratio, quarter ?? governance);
  return <section className="change-conflict" aria-labelledby="agm-vote-heading">
    <div className="change-conflict-heading"><h3 id="agm-vote-heading">주총 결과 공시 전후와 표결 근거</h3></div>
    <div className="change-review-fields">
      <label>제출회사<select value={company} onChange={event => {setCompany(event.target.value as ChatCompany); setAgenda("1");}}>
        {Object.entries(groupAssetCompanies).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
      </select></label>
      <label>공시 조회 기준일<input type="date" value={asOf} max={agmVoteCheckedThrough} onChange={event => setAsOf(event.target.value)}/></label>
      {current && <label className="agm-vote-agenda">2026년 주총 의안<select value={agenda} onChange={event => setAgenda(event.target.value)}>
        {Object.entries(current.rows).sort(([a], [b]) => a.localeCompare(b, "ko-KR", {numeric: true}))
          .map(([id, row]) => <option key={id} value={id}>제{id}호 · {row.title.length > 34 ? row.title.slice(0, 34) + "…" : row.title}</option>)}
      </select></label>}
    </div>
    <EvidencePreviewScope key={`${company}:${agenda}:${asOf}`}>
    <div className="change-conflict-table" role="region" aria-label="주총 결과 형식과 표결 주식수" tabIndex={0}>
      <table><thead><tr><th scope="col">공시</th><th scope="col">당시 기록</th><th scope="col">원문 근거</th></tr></thead><tbody>
        <tr><th scope="row">2025.03.26 주총 당일</th><td>{previous?.legacy ? "의안별 승인 결과" : "미확인"}</td>
          <td>{previous?.legacy && <VoteEvidence title="기존 공시 기타 결의내용" source={originalVoteResult(previous.legacy)}/>}</td></tr>
        <tr><th scope="row">2026.03.26 주총 당일</th><td>{ratio ? <>
          <strong>{ratio.state} · 제{agenda}호</strong>
          <p>{ratio.title}</p>
          <p>의결권 있는 발행주식 총수 기준 찬성 {ratio.forOfEligible}%</p>
          <p>행사 주식수 기준 찬성 {ratio.forOfExercised}% · 반대·기권 등 {ratio.otherOfExercised}%</p>
        </> : "미확인"}</td><td>{ratio && <VoteEvidence title="개정 후 DART 표결 비율 행" source={originalVoteResult(ratio)}/>}</td></tr>
        <tr><th scope="row">2026.05.15 1분기보고서</th><td>{quarter ? <>
          <p>의결권 있는 발행주식 {quarter.eligible}주 · 행사 {quarter.exercised}주</p>
          <p>찬성 {quarter.approved}주 · 반대·기권 등 {quarter.other}주</p>
          <p>행사 기준 찬성 {quarter.forOfExercised}% · 반대·기권 등 {quarter.otherOfExercised}%</p>
          {agmVoteCountFormatting(quarter) && <p>{agmVoteCountFormatting(quarter)}</p>}
          {consistency === "review" && <p>비율과 주식수가 달라 확정값 미확인</p>}
        </> : "조회일의 주식수 미확인"}</td><td>{quarter && <VoteEvidence title="DART 정기보고서 표결 주식수" source={originalVoteCount(quarter)}/>}</td></tr>
        <tr><th scope="row">2026.06.01 기업지배구조보고서</th><td>{governance ? <>
          <p>찬성 {governance.approved}주 · 반대·기권 등 {governance.other}주</p>
          <p>행사 기준 찬성 {governance.forOfExercised}% · 반대·기권 등 {governance.otherOfExercised}%</p>
          {quarter && <p>{agmVoteCountsMatch(quarter, governance) ? "분기보고서와 주식수 일치" : "분기보고서와 주식수 차이 · 확정값 미확인"}</p>}
        </> : "조회일의 주식수 미확인"}</td><td>{governance && <VoteEvidence title="KIND 표결 주식수 원문" source={originalVoteCount(governance)}/>}</td></tr>
      </tbody></table>
    </div>
    </EvidencePreviewScope>
  </section>;
}
