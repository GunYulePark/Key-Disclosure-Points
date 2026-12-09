import { useSyncExternalStore } from "react";
import { ArrowRight, ArrowUpRight, BookOpen, CircleAlert, FileCheck, FileText } from "lucide-react";
import { disclosureChanges } from "./disclosure-changes";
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

    <article className="change-overview" aria-labelledby="change-title">
      <header className="change-header">
        <div>
          <p>{selected.company}</p>
          <h2 id="change-title">{selected.title}</h2>
        </div>
        <span className="change-status">{selected.status}</span>
      </header>

      <ol className="change-steps">
        {selected.steps.map((step, index) => {
          const { label, icon: Icon } = steps[index];
          return <li key={label} className="change-step">
            <div className="change-step-label"><Icon size={17} aria-hidden="true" />{label}</div>
            <h3>{step.title}</h3>
            <p>{step.detail}</p>
            {step.source && <a className="change-source" href={step.source.url} target="_blank" rel="noopener noreferrer">
              {step.source.label}<ArrowUpRight size={14} aria-hidden="true" />
            </a>}
          </li>;
        })}
      </ol>

      <footer className="change-follow-up">
        <div><h3>담당자 확인</h3><p>{selected.followUp}</p></div>
        <a href={selected.detailHref}>상세 검토 보기<ArrowRight size={16} aria-hidden="true" /></a>
      </footer>
    </article>
  </div>;
}
