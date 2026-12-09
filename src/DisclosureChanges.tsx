import { useSyncExternalStore } from "react";
import { ArrowRight, ArrowUpRight, BookOpen, ChevronDown, CircleAlert, FileCheck, FileText } from "lucide-react";
import { disclosureChanges, type ChangeEvidence } from "./disclosure-changes";
import "./disclosure-changes.css";

const steps = [
  { label: "이슈", icon: CircleAlert },
  { label: "바뀐 기준", icon: BookOpen },
  { label: "기존 공시", icon: FileText },
  { label: "바꿀 내용", icon: FileCheck },
];

function subscribeToHash(notify: () => void) {
  window.addEventListener("hashchange", notify);
  return () => window.removeEventListener("hashchange", notify);
}

function readHash() {
  return window.location.hash;
}

function ChangeEvidenceDetails({ sources, context }: { sources: ChangeEvidence[]; context: string }) {
  return <details className="change-evidence">
    <summary aria-label={`${context} 근거 보기`}><ChevronDown size={15} aria-hidden="true" />근거 보기</summary>
    {sources.map(source => <figure className="change-quotation" key={`${source.url}-${source.location}`}>
      <figcaption><strong>{source.label}</strong><span>{source.location}</span></figcaption>
      <blockquote>{source.excerpt}</blockquote>
      <a className="change-source" href={source.url} target="_blank" rel="noopener noreferrer"
        aria-label={`${source.label} 원문 열기`}>원문 열기<ArrowUpRight size={14} aria-hidden="true" /></a>
    </figure>)}
  </details>;
}

export default function DisclosureChanges() {
  const hash = useSyncExternalStore(subscribeToHash, readHash);
  const selected = disclosureChanges.find(change => hash === `#changes-${change.id}`) ?? disclosureChanges[0];

  return <div className="disclosure-changes">
    <nav className="change-topics" aria-label="공시 변경 사례 선택">
      {disclosureChanges.map(change => <a
        key={change.id}
        href={`#changes-${change.id}`}
        aria-current={selected.id === change.id ? "page" : undefined}
      >{change.topic}</a>)}
    </nav>

    <article className="change-overview" key={selected.id} aria-labelledby="change-title">
      <header className="change-header">
        <div>
          <p>{selected.company}</p>
          <h2 id="change-title">{selected.title}</h2>
        </div>
        <span className="change-status">{selected.status}</span>
      </header>

      {selected.notices && <section className="change-notice-section" aria-labelledby="change-notice-title">
        <h3 id="change-notice-title">기관 안내와 시행</h3>
        <ol className="change-notices">
          {selected.notices.map(notice => <li key={notice.date}>
            <time dateTime={notice.date}>{notice.date.replaceAll("-", ".")}</time>
            <h4>{notice.title}</h4>
            <p>{notice.detail}</p>
            <ChangeEvidenceDetails context={notice.title} sources={notice.evidence} />
          </li>)}
        </ol>
      </section>}

      <ol className="change-steps">
        {selected.steps.map((step, index) => {
          const { label, icon: Icon } = steps[index];
          return <li key={label} className="change-step">
            <div className="change-step-label"><Icon size={17} aria-hidden="true" />{label}</div>
            <h3>{step.title}</h3>
            <p>{step.detail}</p>
            {step.evidence && <ChangeEvidenceDetails context={label} sources={step.evidence} />}
          </li>;
        })}
      </ol>

      {selected.tasks && <section className="change-task-section" aria-labelledby="change-task-title">
        <h3 id="change-task-title">2조원 도달 시 준비사항</h3>
        <ul className="change-tasks">
          {selected.tasks.map(task => <li key={task.title}>
            <h4>{task.title}</h4>
            <p>{task.detail}</p>
            {task.evidence && <ChangeEvidenceDetails context={task.title} sources={task.evidence} />}
          </li>)}
        </ul>
      </section>}

      <footer className="change-follow-up">
        <div><h3>담당자 확인</h3><p>{selected.followUp}</p></div>
        <a href={selected.detailHref}>상세 검토 보기<ArrowRight size={16} aria-hidden="true" /></a>
      </footer>
    </article>
  </div>;
}
