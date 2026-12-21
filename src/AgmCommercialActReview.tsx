import {useState} from "react";
import {ArrowUpRight, BookOpen, CircleAlert, FileCheck, FileText, ScrollText} from "lucide-react";
import {agmEvidenceHref, agmPeerEvidence, agmReviewTopics, type AgmReviewEvidence, type AgmReviewTopic} from "./agm-commercial-act-review";
import "./agm-commercial-act-review.css";

function EvidenceLink({source, text = source.label}: {source: AgmReviewEvidence; text?: string}) {
  return <a className="agm-review-source" href={agmEvidenceHref(source)} title={source.label} target="_blank" rel="noopener noreferrer">
    {text}<ArrowUpRight size={14} aria-hidden="true" />
  </a>;
}

function EvidenceSnippet({text}: {text: string}) {
  return <p className="agm-review-snippet"><mark>{text}</mark></p>;
}

function FilingDate({date, receipt}: {date: string; receipt: string}) {
  return <p className="agm-review-filing-meta"><time dateTime={date}>{date.replaceAll("-", ".")}</time>
    <span>KIND {receipt}</span></p>;
}

export default function AgmCommercialActReview({centralPreview}: {centralPreview: boolean}) {
  const [topic, setTopic] = useState<AgmReviewTopic>("audit-separate-election");
  const {rule, prior, draft, unverified, effectiveOn} = agmReviewTopics[topic];

  return <article className="agm-review" aria-labelledby="agm-review-title">
    <nav className="change-case-return" aria-label="관련 공시 사례">
      <a href="#changes">공시 사례 목록</a>
      {centralPreview && <a className="agm-review-source" href="http://127.0.0.1:8770/#agm-rag" target="_blank" rel="noopener noreferrer">
        근거 검색·DB 반영 <ArrowUpRight size={14} aria-hidden />
      </a>}
    </nav>
    <header className="agm-review-header">
      <h2 id="agm-review-title">개정 상법과 종근당 2027년 정기주총</h2>
      <div className="agm-review-topics" role="group" aria-label="검토 항목">
        {(Object.keys(agmReviewTopics) as AgmReviewTopic[]).map(key =>
          <button type="button" key={key} aria-pressed={topic === key} onClick={() => setTopic(key)}>
            {agmReviewTopics[key].label}
          </button>)}
      </div>
    </header>

    <div className="agm-review-grid">
      <section className="agm-review-card" aria-labelledby="agm-review-rule">
        <h3 id="agm-review-rule"><BookOpen size={18} aria-hidden="true" />시행일·조문</h3>
        <p className="agm-review-date"><time dateTime={effectiveOn}>{effectiveOn.replaceAll("-", ".")}</time> 시행</p>
        <p className="agm-review-title">{rule.clause}</p>
        <p>{rule.change}</p>
        {rule.sources[0].anchor && <EvidenceSnippet text={rule.sources[0].anchor} />}
        <ul className="agm-review-links">
          {rule.sources.map(source => <li key={source.label}><EvidenceLink source={source} /></li>)}
        </ul>
      </section>

      <section className="agm-review-card" aria-labelledby="agm-review-prior">
        <h3 id="agm-review-prior"><FileText size={18} aria-hidden="true" />종근당 이전 공시</h3>
        <p className="agm-review-title">{prior.title}</p>
        <FilingDate date={prior.publishedOn} receipt={prior.receipt} />
        <p>{prior.detail}</p>
        <EvidenceSnippet text={prior.source.anchor} />
        <EvidenceLink source={prior.source} />
      </section>

      <section className="agm-review-card" aria-labelledby="agm-review-peer">
        <h3 id="agm-review-peer"><ScrollText size={18} aria-hidden="true" />한세실업 변경안·가결</h3>
        <ol className="agm-review-peer">
          {agmPeerEvidence(topic).map(row => <li key={row.receipt}>
            <p className="agm-review-title">{row.role === "proposed_amendment" ? "정정 소집공고 · 변경안" : "주총 결과 · 가결"} <span>제{row.agenda}호</span></p>
            <FilingDate date={row.publishedOn} receipt={row.receipt} />
            {row.role === "proposed_amendment" && <p>{row.summary}</p>}
            <EvidenceLink source={row.source} text={row.role === "proposed_amendment" ? "정관 변경안 원문" : "가결 행 원문"} />
          </li>)}
        </ol>
      </section>

      <section className="agm-review-card agm-review-draft" aria-labelledby="agm-review-draft">
        <h3 id="agm-review-draft"><FileCheck size={18} aria-hidden="true" />종근당 수정 위치와 문구 초안</h3>
        <div className="agm-review-draft-content">
          <div>
            <p className="agm-review-title">수정 위치</p>
            <p>{draft.location}</p>
            <p className="agm-review-condition">{draft.condition}</p>
            <blockquote>{draft.text}</blockquote>
          </div>
          <aside className="agm-review-unverified" aria-labelledby="agm-review-unverified-title">
            <h4 id="agm-review-unverified-title"><CircleAlert size={16} aria-hidden="true" />미확인</h4>
            <ul>{unverified.map(item => <li key={item}>{item}</li>)}</ul>
          </aside>
        </div>
      </section>
    </div>
  </article>;
}
