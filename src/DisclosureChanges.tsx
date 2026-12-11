import { lazy, Suspense, useState, useSyncExternalStore } from "react";
import { ArrowRight, ArrowUpRight, BookOpen, ChevronDown, CircleAlert, FileCheck, FileText } from "lucide-react";
import { disclosureChanges, featuredChanges, type ChangeEvidence, type FilingComparison } from "./disclosure-changes";
import { registeredCorrectionConflict } from "./correction-conflict";
import TreasuryCompanyReview from "./TreasuryCompanyReview";
import KyongboFilingPairs from "./KyongboFilingPairs";
import CkdAssetReview from "./CkdAssetReview";
import AgmVoteReview from "./AgmVoteReview";
import CompensationReview from "./CompensationReview";
import {ckdTreasuryCorrectionVersions} from "./treasury-correction-receipts";
import {revisionReviewHref, revisionReviewLocation} from "./revision-review";
import {charterEvidence} from "./agm-charter";
import {chatCompanies, type ChatCompany} from "./disclosure-library";
import snapshot from "./snapshot.json";
import "./disclosure-changes.css";

declare const __KDP_CENTRAL_PREVIEW__: boolean;
const FilingRevisionReview = __KDP_CENTRAL_PREVIEW__ ? lazy(() => import("./FilingRevisionReview")) : null;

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
      {source.alternative && <a className="change-source change-source-alternative" href={source.alternative.url}
        target="_blank" rel="noopener noreferrer">{source.alternative.label}<ArrowUpRight size={14} aria-hidden="true" /></a>}
    </figure>)}
  </details>;
}

function FeaturedChanges() {
  return <section className="change-featured" aria-labelledby="change-featured-title">
    <header className="change-featured-header">
      <h2 id="change-featured-title">세 회사 대표 공시 사례</h2>
      <a href="#changes-assets">자산 2조원 도달 시 준비<ArrowRight size={15} aria-hidden="true" /></a>
    </header>
    <div className="change-featured-grid">
      {featuredChanges.map(item => <article className="change-featured-case" key={item.company}>
        <header><p>{item.company}</p><h3>{item.title}</h3></header>
        <dl>
          <div><dt>{item.triggerLabel}</dt><dd>{item.trigger}</dd></div>
          <div><dt>기존 공시</dt><dd>{item.before}</dd></div>
          <div className="change-featured-after"><dt>변경 후 공시</dt><dd>{item.after}</dd></div>
          <div><dt>담당자 확인</dt><dd>{item.followUp}</dd></div>
        </dl>
        <div className="change-featured-actions">
          <ChangeEvidenceDetails context={item.company} sources={item.evidence}/>
          <a className="change-featured-link" href={item.href} aria-label={`${item.company} 사례 상세`}>사례 상세<ArrowRight size={15} aria-hidden="true" /></a>
        </div>
      </article>)}
    </div>
  </section>;
}

function FilingChangeTable({comparison}: {comparison: FilingComparison}) {
  return <section className="change-conflict change-comparison" aria-labelledby="changed-items-title">
    <div className="change-conflict-heading"><h3 id="changed-items-title">공시에서 달라진 항목</h3></div>
    <div className="change-conflict-table" role="region" aria-label="최초 또는 직전 공시와 정정 공시" tabIndex={0}>
      <table>
        <thead><tr><th scope="col">항목</th>{comparison.editions.map(edition => <th scope="col" key={edition}>{edition}</th>)}</tr></thead>
        <tbody>{comparison.rows.map(row => <tr key={row.label}>
          <th scope="row">{row.label}</th>
          {([row.before, row.after] as const).map((value, i) => <td key={comparison.editions[i]}>
            <p>{value.text}</p>
            <ChangeEvidenceDetails context={`${row.label} ${comparison.editions[i]}`} sources={value.evidence}/>
          </td>)}
        </tr>)}</tbody>
      </table>
    </div>
  </section>;
}

function CkdAgendaCheck() {
  const {proposals, results} = charterEvidence.companies.ckd;
  return <section className="change-conflict" aria-labelledby="ckd-agenda-title">
    <div className="change-conflict-heading">
      <h3 id="ckd-agenda-title">종근당 제1호 의안 제목에 제2호 문구 포함</h3>
      <p>소집공고에는 재무제표 승인과 정관 변경이 각각 표시됐다. 주총 결과에서 제2-1호와 제2-2호의 별도 가결 행을 확인했다. 결과 제목의 정정 필요 여부는 미확인이다.</p>
    </div>
    <ChangeEvidenceDetails context="종근당 소집공고와 주총 결과 대조" sources={[
      {label: "DART 주총 소집공고", location: "3월 11일 · 제1호 의안", ...proposals["1"]},
      {label: "DART 주총 결과", location: "3월 26일 · 제1호 의안", ...results["1"]},
      {label: "DART 주총 결과", location: "3월 26일 · 제2-1호 의안", ...results["2-1"]},
      {label: "DART 주총 결과", location: "3월 26일 · 제2-2호 의안", ...results["2-2"]},
    ]}/>
  </section>;
}

function ChangeConflictSummary({receipt}: {receipt: string}) {
  const filing = registeredCorrectionConflict(receipt);
  const conflicts = filing?.correctionComparisons ?? [];
  if (!filing || !conflicts.length) return null;
  return <section className="change-conflict" aria-labelledby="change-conflict-title">
    <div className="change-conflict-heading">
      <h3 id="change-conflict-title">본문 수정 검토</h3>
      <span>정정 접수 <time dateTime={filing.date}>{filing.date}</time> · {filing.id}</span>
    </div>
    <div className="change-conflict-table" role="region" aria-label="정정사항과 본문 및 확인값" tabIndex={0}>
      <table>
        <thead><tr><th scope="col">항목</th><th scope="col">정정사항</th><th scope="col">본문</th><th scope="col">공식 근거 확인값</th></tr></thead>
        <tbody>{conflicts.map(item => <tr key={item.field}>
          <th scope="row">{item.field}</th>
          {(["correction", "body"] as const).map(side => {
            const row = item[side];
            return <td key={side}>{row ? <>
              <strong>{row.value}</strong>
              <div className="change-conflict-links">
                <a href={row.source.url} target="_blank" rel="noreferrer" aria-label={row.source.label + " DART 원문 열기"}>DART 원문</a>
                {row.alternative && <a href={row.alternative.url} target="_blank" rel="noreferrer" aria-label={row.alternative.label + " 열기"}>KIND</a>}
              </div>
            </> : <strong>미확인</strong>}</td>;
          })}
          <td className="change-conflict-value">
            <strong>{item.confirmedValue ?? "미확인"}</strong>
            <div className="change-conflict-links">
              {item.corroboration.filter(entry => entry.scope === "same-period").map(entry =>
                <a key={entry.source.url} href={entry.source.url} target="_blank" rel="noreferrer"
                  aria-label={entry.source.label + " " + entry.location + " 열기"}>{entry.source.label}</a>)}
            </div>
          </td>
        </tr>)}</tbody>
      </table>
    </div>
  </section>;
}

function CkdTreasuryCorrectionList() {
  return <section className="change-conflict" aria-labelledby="ckd-correction-list">
    <div className="change-conflict-heading"><h3 id="ckd-correction-list">2026.10.22 정정본 3건</h3></div>
    <div className="change-conflict-table" role="region" aria-label="종근당 10월 22일 정정본 원문" tabIndex={0}>
      <table><thead><tr><th scope="col">DART 접수번호</th><th scope="col">KIND 공시 시각</th><th scope="col">선택 판본의 원문</th></tr></thead>
        <tbody>{ckdTreasuryCorrectionVersions().map(row => <tr key={row.receipt}>
          <th scope="row">{row.receipt}</th><td><time dateTime={`2026-10-22T${row.kindTime}:00+09:00`}>{row.kindTime}</time></td>
          <td><div className="change-conflict-links">
            <a href={row.correction} target="_blank" rel="noreferrer">정정표 첨부 행</a>
            <a href={row.body} target="_blank" rel="noreferrer">본문 I.4</a>
            {__KDP_CENTRAL_PREVIEW__ && <a href={revisionReviewHref({receipt: row.receipt, company: "ckd"})}>이 접수 검토</a>}
          </div></td>
        </tr>)}</tbody>
      </table>
    </div>
    <p className="change-asset-note">목록에서 자기주식보고서가 10월 22일에 추가된 것을 확인했습니다. 그날의 세 정정 접수 중 처음 첨부된 접수는 미확인입니다.</p>
  </section>;
}

export function ChangeCaseLinks({issuer, onIssuer, current, companyReview, revisionReceipt, referenceActive}:
  {issuer?: ChatCompany; onIssuer: (company?: ChatCompany) => void; current?: string; companyReview?: boolean;
    revisionReceipt?: string | true; referenceActive?: boolean}) {
  const topicLink = (change: (typeof disclosureChanges)[number]) => <a key={change.id} href={`#changes-${change.id}`}
    aria-current={current === change.id ? "page" : undefined}>{change.topic}</a>;
  return <>
    <div className="change-case-companies" role="group" aria-label="공시 사례 회사 선택">
      <button type="button" aria-pressed={issuer === undefined} onClick={() => onIssuer()}>전체</button>
      {(Object.keys(chatCompanies) as ChatCompany[]).map(company => <button key={company} type="button"
        aria-pressed={issuer === company} onClick={() => onIssuer(company)}>{chatCompanies[company]}</button>)}
    </div>
    <nav className="change-topics" aria-label="선택한 회사의 공시 사례">
      <a href="#changes-treasury-three" aria-current={companyReview ? "page" : undefined}>세 회사 자기주식 비교</a>
      {disclosureChanges.filter(change => !change.reference && (!issuer || change.companies.includes(issuer))).map(topicLink)}
      {__KDP_CENTRAL_PREVIEW__ && (!issuer || issuer === "kb") && <a
        href={revisionReviewHref({company: "kb", receipt: "20240729800789"})}
        aria-current={revisionReceipt === "20240729800789" ? "page" : undefined}>경보제약 관련 공시일 정정</a>}
      {__KDP_CENTRAL_PREVIEW__ && <a href={revisionReviewHref({company: issuer})}
        aria-current={revisionReceipt === true ? "page" : undefined}>최근 정정 검토</a>}
    </nav>
    <details className="change-reference" open={referenceActive || undefined}>
      <summary>타사 참고 사례</summary>
      <nav className="change-topics" aria-label="타사 참고 사례 선택">
        {disclosureChanges.filter(change => change.reference).map(topicLink)}
      </nav>
    </details>
  </>;
}

export default function DisclosureChanges() {
  const hash = useSyncExternalStore(subscribeToHash, readHash);
  const [issuer, setIssuer] = useState<ChatCompany>();
  const [route, query] = hash.split("?");
  const featured = route === "#changes" || route === "#changes-overview";
  const companyReview = hash === "#changes-treasury-three";
  const revisionLocation = __KDP_CENTRAL_PREVIEW__ ? revisionReviewLocation(hash) : undefined;
  const selected = disclosureChanges.find(change => route === `#changes-${change.id}`) ?? disclosureChanges[0];
  const stepCards = <ol className="change-steps">
    {selected.steps.map((step, index) => {
      const {label: stepLabel, icon: Icon} = steps[index];
      const label = selected.stepLabels?.[index] ?? (selected.event && index === 1 ? "발생한 변경" : stepLabel);
      return <li key={label} className="change-step">
        <div className="change-step-label"><Icon size={17} aria-hidden="true" />{label}</div>
        <h3>{step.title}</h3>
        <p>{step.detail}</p>
        {step.evidence && <ChangeEvidenceDetails context={label} sources={step.evidence} />}
      </li>;
    })}
  </ol>;
  const revisionReceipt = revisionLocation && (revisionLocation === "invalid" || !revisionLocation.receipt ? true : revisionLocation.receipt);
  const topics = <ChangeCaseLinks issuer={issuer} onIssuer={setIssuer} companyReview={companyReview}
    current={!featured && !companyReview && !revisionLocation ? selected.id : undefined}
    revisionReceipt={revisionReceipt} referenceActive={selected.reference}/>;

  if (featured) return <div className="disclosure-changes"><FeaturedChanges/>
    <section className="change-case-browser" aria-labelledby="change-case-browser-title">
      <h2 id="change-case-browser-title">회사별 공시 사례</h2>{topics}
    </section>
  </div>;

  return <div className="disclosure-changes">
    <div className="change-case-return">
      <a href="#changes">대표 사례</a>
      <details key={route} className="change-case-switcher" open={selected.reference || undefined}>
        <summary>다른 공시 사례</summary>{topics}
      </details>
    </div>
    {revisionLocation && FilingRevisionReview ? <Suspense fallback={<p role="status">정정 검토 화면을 여는 중입니다.</p>}>
      <FilingRevisionReview location={revisionLocation}/>
    </Suspense> : companyReview ? <TreasuryCompanyReview/> : <article className="change-overview" key={selected.id} aria-labelledby="change-title">
      <header className="change-header">
        <div>
          <p>{selected.company}</p>
          <h2 id="change-title">{selected.title}</h2>
        </div>
        <span className="change-status">{selected.status}</span>
      </header>

      {selected.comparison && <p className="change-issue">{selected.steps[0].detail}</p>}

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

      {selected.comparison ? <>
        <FilingChangeTable comparison={selected.comparison}/>
        <details className="change-case-details"><summary>공시 검토 상세</summary>{stepCards}</details>
      </> : stepCards}

      {selected.conflictReceipt && <ChangeConflictSummary receipt={selected.conflictReceipt}/>}

      {selected.id === "treasury" && <CkdTreasuryCorrectionList/>}

      {selected.id === "assets" && <CkdAssetReview/>}

      {selected.id === "agm-charter" && <CkdAgendaCheck/>}

      {selected.id === "agm-vote" && <AgmVoteReview key={hash} query={query}/>}
      {selected.id === "compensation" && <>
        <CompensationReview/>
        {__KDP_CENTRAL_PREVIEW__ && <p className="change-asset-note">
          <a href={revisionReviewHref({receipt: "20230316000376", company: "ckd"})}>
            종근당 2022년 사업보고서 보수총액 정정 원문 대조
          </a>
        </p>}
      </>}

      {selected.kyongboEvent && <section className="change-conflict" aria-label="같은 사건의 두 제출회사">
        <KyongboFilingPairs event={selected.kyongboEvent} through={snapshot.asOf}/>
      </section>}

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
        {__KDP_CENTRAL_PREVIEW__ && selected.reviewReceipt && <a href={revisionReviewHref({receipt: selected.reviewReceipt})}>
          이 정정 접수 검토<ArrowRight size={16} aria-hidden="true" />
        </a>}
        <a href={selected.detailHref}>상세 검토 보기<ArrowRight size={16} aria-hidden="true" /></a>
      </footer>
    </article>}
  </div>;
}
