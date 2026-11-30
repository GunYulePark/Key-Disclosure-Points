import { ArrowUpRight } from "lucide-react";
import result from "./treasury-attachment-results.json";
import "./treasury-attachment-pilot.css";

type Version = (typeof result.cases)[number]["latest"];

const stateLabels: Record<string, string> = {
  attached: "첨부 확인",
  correction_candidate: "정정 검토",
  needs_evidence: "추가 확인 필요",
  no_holding: "기준일 보유 없음",
  quarter_exempt: "분기 첨부 예외",
  reflected: "이미 반영",
};

const dates = (value: string) => value.replaceAll("-", ".");

function FilingVersion({ label, version, historical }: { label: string; version: Version; historical?: boolean }) {
  const status = historical && version.state === "correction_candidate"
    ? "당시 첨부 누락"
    : stateLabels[version.state] ?? stateLabels.needs_evidence;

  return <div className="treasury-pilot-version">
    <dt>{label} · <time dateTime={version.date}>{dates(version.date)}</time></dt>
    <dd>
      <strong className={`treasury-pilot-state treasury-pilot-${version.state}`}>{status}</strong>
      <a href={version.url} target="_blank" rel="noopener noreferrer" aria-label={`${label} DART 접수 ${version.receipt}`}>
        {version.receipt} <ArrowUpRight size={13} aria-hidden="true" />
      </a>
      {version.attachment && <a href={version.attachment.url} target="_blank" rel="noopener noreferrer">
        자기주식보고서 원문 <ArrowUpRight size={13} aria-hidden="true" />
        <time dateTime={version.attachment.postedOn}>{dates(version.attachment.postedOn)} 게시</time>
      </a>}
    </dd>
  </div>;
}

export default function TreasuryAttachmentPilot() {
  return <section id="treasury-attachment-pilot" className="treasury-pilot" aria-labelledby="treasury-pilot-heading">
    <h4 id="treasury-pilot-heading">자기주식보고서 첨부 비교</h4>
    <p>최초 접수일과 최신 정정본을 DART 첨부 게시일에 대조했습니다.</p>
    <ul className="treasury-pilot-cases">
      {result.cases.map(item => {
        const revised = item.initial.receipt !== item.latest.receipt;
        return <li key={item.id}>
          <div className="treasury-pilot-case-title">
            <h5>{item.company}</h5>
            <span>{dates(item.periodEnd)} 기준 {item.report}</span>
          </div>
          <dl className={`treasury-pilot-versions${revised ? " has-revisions" : ""}`}>
            {revised && <FilingVersion label="최초 접수" version={item.initial} historical />}
            <FilingVersion label={revised ? "최신 정정본" : "확인한 접수"} version={item.latest} />
          </dl>
          {item.latest.state === "correction_candidate" && <p className="treasury-pilot-action">
            P1 우선 점검 · 기제출 보고서의 정정 필요 여부를 확인하세요.
          </p>}
          {item.holdingSource && item.holdingSource !== item.latest.attachment?.url &&
            <a href={item.holdingSource} target="_blank" rel="noopener noreferrer">
              기준일 보유 근거 <ArrowUpRight size={13} aria-hidden="true" />
            </a>}
          {item.versions.length > 2 && <details>
            <summary>전체 접수 이력 ({item.versions.length}건)</summary>
            <ul className="treasury-pilot-history">
              {item.versions.map(version => <li key={version.receipt}>
                <time dateTime={version.date}>{dates(version.date)}</time>
                <a href={version.url} target="_blank" rel="noopener noreferrer">
                  {version.receipt} <ArrowUpRight size={13} aria-hidden="true" />
                </a>
              </li>)}
            </ul>
          </details>}
        </li>;
      })}
    </ul>
    <p>분기보고서 본문의 자기주식 기재와 자기주식보유처분계획서의 제출 조건은 아래 ‘회사별 적용·필수 점검·PDF 근거’에서 확인할 수 있습니다.</p>
    <ul className="treasury-pilot-sources">
      {result.ruleSources.map(source => <li key={source.url}>
        <a href={source.url} target="_blank" rel="noopener noreferrer">
          {source.label} <ArrowUpRight size={13} aria-hidden="true" />
        </a>
      </li>)}
    </ul>
  </section>;
}
