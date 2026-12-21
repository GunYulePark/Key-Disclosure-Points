import { lazy, Suspense, useState, useSyncExternalStore } from "react";
import { ArrowRight, ArrowUpRight, BookOpen, ChevronDown, CircleAlert, FileCheck, FileText } from "lucide-react";
import { disclosureChanges, facilityFundingComparison, featuredChanges, type ChangeEvidence, type FilingComparison } from "./disclosure-changes";
import { registeredCorrectionConflict } from "./correction-conflict";
import CorrectionConflictReview from "./CorrectionConflictReview";
import TreasuryCompanyReview from "./TreasuryCompanyReview";
import KyongboFilingPairs from "./KyongboFilingPairs";
import KyongboGazetteEvidence from "./KyongboGazetteEvidence";
import CkdAssetReview from "./CkdAssetReview";
import {assetReviewLocation} from "./ckd-asset-review";
import electronicGuide from "./electronic-agm-guide.json";
import AgmVoteReview from "./AgmVoteReview";
import CompensationReview from "./CompensationReview";
import KyongboAnnualAuditCase, {annualAuditCheckedThrough, completeAnnualAuditDate} from "./KyongboAnnualAuditCase";
import {annualAuditCutoff} from "./filing-financial-comparison";
import {publicEventCheckedThrough} from "./public-event-review";
import {ckdCpRecordRoute, publicCaseQueueHref, publicCaseReviewHref, publicCaseReviewLocation} from "./public-case-record";
import {ckdCpCheckedThrough, ckdCpFilings} from "./ckd-cp-query.mjs";
import {directorRecordReceipts, directorRecordRoute} from "./public-event-sources";
import {ckdTreasuryCorrectionVersions, ckdTreasuryKindDocument, ckdTreasuryPostedDocument} from "./treasury-correction-receipts";
import signedTreasuryAttachment from "./treasury-kind-attachment.json";
import {revisionReviewHref, revisionReviewLocation} from "./revision-review";
import {charterEvidence} from "./agm-charter";
import {chatCompanies, type ChatCompany} from "./disclosure-library";
import AgmCommercialActReview from "./AgmCommercialActReview";
import {agmCommercialActRoute} from "./agm-commercial-act-review";
import snapshot from "./snapshot.json";
import "./disclosure-changes.css";

declare const __KDP_CENTRAL_PREVIEW__: boolean;
const FilingRevisionReview = __KDP_CENTRAL_PREVIEW__ ? lazy(() => import("./FilingRevisionReview")) : null;
const PublicCaseReview = __KDP_CENTRAL_PREVIEW__ ? lazy(() => import("./PublicCaseReview")) : null;
const PublicCaseReviewQueue = __KDP_CENTRAL_PREVIEW__ ? lazy(() => import("./PublicCaseReviewQueue")) : null;
const PublicReviewHandoff = __KDP_CENTRAL_PREVIEW__ ? lazy(() => import("./PublicReviewHandoff")) : null;
const TreasuryInterviewDemo = __KDP_CENTRAL_PREVIEW__ ? lazy(() => import("./TreasuryInterviewDemo")) : null;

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
      <div className="change-case-return">
        <a href={agmCommercialActRoute}>개정 상법과 종근당 2027년 주총<ArrowRight size={15} aria-hidden="true" /></a>
        {TreasuryInterviewDemo && <a href="#changes-treasury-demo">종근당 자기주식보고서 면접 시연</a>}
        {PublicReviewHandoff && <a href="#changes-review-handoff">담당자 인수 검토</a>}
        <a href="#changes-assets">자산 2조원 도달 시 준비<ArrowRight size={15} aria-hidden="true" /></a>
      </div>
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

function FilingChangeTable({comparison,id = "changed-items-title"}: {comparison: FilingComparison; id?: string}) {
  return <section className="change-conflict change-comparison" aria-labelledby={id}>
    <div className="change-conflict-heading"><h3 id={id}>{comparison.title ?? "공시에서 달라진 항목"}</h3></div>
    <div className="change-conflict-table" role="region" aria-label="최초 또는 직전 공시와 정정 공시" tabIndex={0}>
      <table>
        <thead><tr><th scope="col">항목</th>{comparison.editions.map(edition => <th scope="col" key={edition}>{edition}</th>)}</tr></thead>
        <tbody>{comparison.rows.map(row => <tr key={row.label}>
          <th scope="row">{row.label}</th>
          {([row.before, row.after] as const).map((value, i) => <td key={comparison.editions[i]}>
            <p>{value.text}</p>
            {!!value.evidence.length && <ChangeEvidenceDetails context={`${row.label} ${comparison.editions[i]}`} sources={value.evidence}/>}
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

function CkdTreasuryCorrectionList() {
  const versions = ckdTreasuryCorrectionVersions();
  const first = versions[0];
  return <section className="change-conflict" aria-labelledby="ckd-correction-list">
    <div className="change-conflict-heading"><h3 id="ckd-correction-list">2026.10.22 정정본 3건</h3>
      <p>가장 이른 {first.kindTime} KIND 공개 판본의 정정표에 이미 ‘첨부’로 기재됐습니다. 실제 최초 첨부 접수와 시각은 미확인입니다.</p>
    </div>
    <div className="change-conflict-table" role="region" aria-label="종근당 10월 22일 정정본 원문" tabIndex={0}>
      <table><thead><tr><th scope="col">DART 접수번호</th><th scope="col">KIND 공시 시각</th><th scope="col">정정표 첨부 행</th><th scope="col">판본별 근거</th></tr></thead>
        <tbody>{versions.map(row => <tr key={row.receipt}>
          <th scope="row">{row.receipt}
            {__KDP_CENTRAL_PREVIEW__ && <a className="change-receipt-review" href={revisionReviewHref({receipt: row.receipt, company: "ckd"})}>이 접수 검토</a>}
          </th><td><time dateTime={`2026-10-22T${row.kindTime}:00+09:00`}>{row.kindTime}</time></td>
          <td>미첨부 → 첨부</td>
          <td><ChangeEvidenceDetails context={`${row.receipt} 정정표와 본문`} sources={[
            {...row.correction,location:"정정표 첨부 행",alternative:row.correctionKind},
            {...row.body,location:"본문 I.4 교환권 행사 가능기간",alternative:row.bodyKind},
          ]}/></td>
        </tr>)}</tbody>
      </table>
    </div>
    <p className="change-asset-note">DART 누적 첨부 목록에는 10월 22일 별도 게시가 표시됩니다.</p>
    <ChangeEvidenceDetails context="자기주식보고서 별도 게시" sources={[
      {...first.menu,location:"DART 첨부선택 목록"},
      {...ckdTreasuryPostedDocument,location:`DART 문서 ${signedTreasuryAttachment.dartDocument} · KIND 별도 첨부 접수 ${signedTreasuryAttachment.kindReceipt}`,
        alternative:ckdTreasuryKindDocument},
    ]}/>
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
      {PublicCaseReviewQueue && <a href={publicCaseQueueHref({company:issuer})}>사례 검토 목록</a>}
      {(!issuer || issuer === "ckd") && <a href={agmCommercialActRoute}>개정 상법과 종근당 2027년 주총</a>}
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
  const queue = route === "#changes-review-queue";
  const handoff = hash === "#changes-review-handoff";
  const cpReview = hash === "#changes-ckd-cp-review";
  const featured = route === "#changes" || route === "#changes-overview";
  const companyReview = hash === "#changes-treasury-three";
  const revisionLocation = __KDP_CENTRAL_PREVIEW__ ? revisionReviewLocation(hash) : undefined;
  const selected = disclosureChanges.find(change => route === `#changes-${change.id}`) ?? disclosureChanges[0];
  const assetView = selected.id === "assets";
  const assetScope = assetView ? assetReviewLocation(query) : null;
  const annualAudit = selected.id === "kb-annual-audit";
  const annualAuditAsOf = annualAudit ? annualAuditCutoff(
    route === hash ? undefined : hash.slice(route.length + 1), annualAuditCheckedThrough) : null;
  const showCompleteAudit = annualAuditAsOf && completeAnnualAuditDate && annualAuditAsOf >= completeAnnualAuditDate;
  const minuteSupported = selected.id === "ckd-subsidiary-note";
  const publicCaseLocation = selected.timeline ? publicCaseReviewLocation(query,publicEventCheckedThrough,minuteSupported) : null;
  const caseAsOf = publicCaseLocation?.asOf ?? null;
  const caseMinute = publicCaseLocation?.at;
  const datedTimeline = selected.timeline?.filter(entry => caseAsOf && entry.date <= caseAsOf);
  const timeline = datedTimeline?.filter(entry => !caseMinute || entry.date !== caseAsOf || entry.publishedAt && entry.publishedAt <= caseMinute);
  const revealedEvidence = (sources:ChangeEvidence[]) => caseMinute ? sources.flatMap(source =>
    source.alternative && new URL(source.alternative.url).hostname === "kind.krx.co.kr" ?
      [{...source,...source.alternative,location:source.alternative.label,alternative:undefined}] : []) : sources;
  const notices = selected.notices?.filter(notice => assetView ? Boolean(assetScope && notice.date <= assetScope.asOf) :
    !timeline || Boolean(caseAsOf && notice.date <= caseAsOf));
  const comparisonVisible = !timeline || Boolean(caseAsOf && selected.comparisonAvailableOn && caseAsOf >= selected.comparisonAvailableOn &&
    (!caseMinute || timeline.length === datedTimeline?.length));
  const registeredComparison = selected.id === "kb-facility-funding" && caseAsOf
    ? facilityFundingComparison(caseAsOf,publicCaseLocation?.receipt) : selected.comparison;
  const comparison = caseMinute && registeredComparison ? {...registeredComparison,rows:registeredComparison.rows.map(row => ({
    ...row,before:{...row.before,evidence:revealedEvidence(row.before.evidence)},after:{...row.after,evidence:revealedEvidence(row.after.evidence)},
  }))} : registeredComparison;
  const isCkdDividend = selected.id === "ckd-dividend";
  const briefHeading = annualAudit && !showCompleteAudit || isCkdDividend && !comparisonVisible;
  const filingHistory = timeline?.length ? <ol className="change-notices">
    {timeline.map(entry => <li key={entry.date + ":" + entry.title}>
      <time dateTime={entry.publishedAt ? `${entry.date}T${entry.publishedAt}+09:00` : entry.date}>
        {entry.date.replaceAll("-", ".")}{entry.publishedAt && " " + entry.publishedAt}</time>
      <h4>{entry.title}</h4><p>{entry.detail}</p>
      <ChangeEvidenceDetails context={entry.title} sources={revealedEvidence(entry.evidence)}/>
    </li>)}
  </ol> : <p role="status">조회 기준일까지 이 사례에서 확인한 공시 원문은 미확인입니다.</p>;
  const stepCards = <ol className="change-steps">
    {selected.steps.map((step, index) => {
      const {label: stepLabel, icon: Icon} = steps[index];
      const label = selected.stepLabels?.[index] ?? (selected.event && index === 1 ? "발생한 변경" : stepLabel);
      return <li key={label} className="change-step">
        <div className="change-step-label"><Icon size={17} aria-hidden="true" />{label}</div>
        <h3>{step.title}</h3>
        <p>{step.detail}</p>
        {step.evidence && <ChangeEvidenceDetails context={label} sources={revealedEvidence(step.evidence)} />}
      </li>;
    })}
  </ol>;
  const revisionReceipt = revisionLocation && (revisionLocation === "invalid" || !revisionLocation.receipt ? true : revisionLocation.receipt);
  const topics = <ChangeCaseLinks issuer={issuer} onIssuer={setIssuer} companyReview={companyReview}
    current={!featured && !companyReview && !revisionLocation ? selected.id : undefined}
    revisionReceipt={revisionReceipt} referenceActive={selected.reference}/>;

  if (route === agmCommercialActRoute) return <div className="disclosure-changes">
    <AgmCommercialActReview centralPreview={__KDP_CENTRAL_PREVIEW__}/>
  </div>;

  if (hash === "#changes-treasury-demo" && TreasuryInterviewDemo) return <div className="disclosure-changes">
    <Suspense fallback={<p role="status">면접 시연을 여는 중입니다.</p>}><TreasuryInterviewDemo/></Suspense>
  </div>;

  if (featured) return <div className="disclosure-changes"><FeaturedChanges/>
    <section className="change-case-browser" aria-labelledby="change-case-browser-title">
      <h2 id="change-case-browser-title">회사별 공시 사례</h2>{topics}
    </section>
  </div>;

  if ((handoff || cpReview) && PublicReviewHandoff) return <div className="disclosure-changes">
    <Suspense fallback={<p role="status">인수 검토를 여는 중입니다.</p>}><PublicReviewHandoff cpReview={cpReview}/></Suspense>
  </div>;

  if ((route === ckdCpRecordRoute || route === directorRecordRoute) && PublicCaseReview) {
    const director = route === directorRecordRoute;
    const location = publicCaseReviewLocation(query,director ? publicEventCheckedThrough : ckdCpCheckedThrough,director);
    return <div className="disclosure-changes">
      <div className="change-case-return">{director ? <a href={publicCaseQueueHref()}>사례 검토 목록</a> :
        <a href="#changes-ckd-cp-review">종근당 CP 안내공시 보완 사례</a>}</div>
      <article className="change-overview">
        <header className="change-header"><h2>{director ? "주총 의결과 독립이사 선임 신고 검토 기록" : "종근당 CP 안내공시의 검토 기록"}</h2></header>
        {location ? <Suspense fallback={<p role="status">검토 기록을 여는 중입니다.</p>}>
          <PublicCaseReview receipts={director ? directorRecordReceipts : [ckdCpFilings.summerNotice.dart.receipt]}
            asOf={location.asOf} at={location.at} route={route} receipt={location.receipt ?? (director ? undefined : ckdCpFilings.summerNotice.dart.receipt)}/>
        </Suspense> : <p className="change-notice-section" role="status">조회 기준일 또는 접수번호를 확인해 주세요.</p>}
      </article>
    </div>;
  }

  if (queue && PublicCaseReviewQueue) return <div className="disclosure-changes">
    <div className="change-case-return"><a href="#changes">대표 사례</a><a href={revisionReviewHref({company:issuer})}>최근 정정 검토</a>
      {PublicReviewHandoff && <a href="#changes-review-handoff">담당자 인수 검토</a>}
    </div>
    <Suspense fallback={<p role="status">검토 목록을 여는 중입니다.</p>}><PublicCaseReviewQueue initialIssuer={issuer} query={query}/></Suspense>
  </div>;

  return <div className="disclosure-changes">
    <div className="change-case-return">
      <a href="#changes">대표 사례</a>
      {PublicReviewHandoff && (revisionLocation || selected.id === "hold-bond-offering" || selected.id === "kb-facility-funding") &&
        <a href="#changes-review-handoff">담당자 인수 검토</a>}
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
          <h2 id="change-title">{briefHeading ? selected.topic : selected.title}</h2>
        </div>
        {(!annualAudit || showCompleteAudit) && comparisonVisible && <span className="change-status">{selected.status}</span>}
      </header>

      {comparison && !timeline && <p className="change-issue">{selected.steps[0].detail}</p>}

      {!!notices?.length && <section className="change-notice-section" aria-labelledby="change-notice-title">
        <h3 id="change-notice-title">기관 안내와 시행</h3>
        <ol className="change-notices">
          {notices.map(notice => <li key={notice.date}>
            <time dateTime={notice.date}>{notice.date.replaceAll("-", ".")}</time>
            <h4>{notice.title}</h4>
            <p>{notice.detail}</p>
            <ChangeEvidenceDetails context={notice.title} sources={notice.evidence} />
          </li>)}
        </ol>
      </section>}

      {timeline && <section className="change-notice-section" aria-labelledby="public-filing-history-title">
        <h3 id="public-filing-history-title">공시 진행 이력</h3>
        <p><label>조회 기준일 <input type="date" value={caseAsOf ?? ""} max={publicEventCheckedThrough} onChange={event => {
          const date = event.currentTarget.value;
          window.location.hash = date ? publicCaseReviewHref(route,date,publicCaseLocation?.receipt) : route;
        }}/></label></p>
        {minuteSupported && <div className="change-conflict-links" aria-label="당시 공개된 KIND 공시">
          {selected.timeline?.map(entry => entry.publishedAt && <a key={entry.title} aria-current={caseAsOf === entry.date && caseMinute === entry.publishedAt ? "true" : undefined}
            href={publicCaseReviewHref(route,entry.date,undefined,entry.publishedAt)}>{entry.publishedAt} 공개 범위</a>)}
        </div>}
        {!caseAsOf && <p role="status">조회 기준일과 접수번호를 확인하세요. <a href={route}>최근 확인 범위 보기</a></p>}
        {caseMinute && <p>KIND 조회 시각 {caseMinute} (한국시간)</p>}
        {caseAsOf && (isCkdDividend && comparisonVisible && timeline.length ? <details>
          <summary>정관 변경과 공시 이력 {timeline.length}건</summary>
          {filingHistory}
        </details> : filingHistory)}
      </section>}

      {selected.id === "kb-appeal-notices" && caseAsOf && <KyongboGazetteEvidence asOf={caseAsOf}/>}

      {assetView ? <CkdAssetReview scope={assetScope}/> : annualAudit ? <>
        <KyongboAnnualAuditCase asOf={annualAuditAsOf}/>
        {showCompleteAudit && <details className="change-case-details"><summary>공시 검토 상세</summary>{stepCards}</details>}
      </> : !comparisonVisible ? caseAsOf && timeline?.length && selected.comparisonPendingText
        ? <p className="change-issue">{selected.comparisonPendingText}</p> : null : comparison ? <>
        <FilingChangeTable comparison={comparison}/>
        {caseAsOf && selected.followUpComparison && caseAsOf >= selected.followUpComparison.availableOn &&
          <FilingChangeTable comparison={selected.followUpComparison.table} id="follow-up-changed-items-title"/>}
        {selected.equityComparison && <FilingChangeTable comparison={selected.equityComparison} id="equity-changed-items-title"/>}
        {selected.noteComparison && <details className="change-case-details">
          <summary>재무제표 주석 비교 · {selected.noteComparison.rows.length}개 항목</summary>
          <FilingChangeTable comparison={selected.noteComparison} id="note-changed-items-title"/>
        </details>}
        <details className="change-case-details"><summary>공시 검토 상세</summary>{stepCards}</details>
      </> : stepCards}

      {selected.conflictReceipt && <CorrectionConflictReview filing={registeredCorrectionConflict(selected.conflictReceipt)}/>}

      {selected.id === "treasury" && <>
        <CkdTreasuryCorrectionList/>
        <p className="change-asset-note"><a href="#changes-ckd-treasury-trust?asOf=2025-01-24">
          반기보고서에 인용된 자기주식 신탁의 체결·해지 원문 보기
        </a></p>
      </>}

      {selected.id === "kb-suspension" && <p className="change-asset-note">
        <a href="#changes-kb-appeal-notices?asOf=2026-10-12">집행정지 결정일과 보험급여 기관 안내 대조</a>
      </p>}
      {selected.id === "kb-investment" && <p className="change-asset-note">
        <a href="#changes-kb-facility-funding?asOf=2026-11-16">후속 분기보고서와 금융위 정책자금 대조</a>
      </p>}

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

      {selected.tasks && (!assetView || assetScope && assetScope.asOf >= electronicGuide.announcedOn) &&
        <section className="change-task-section" aria-labelledby="change-task-title">
        <h3 id="change-task-title">2조원 도달 시 준비사항</h3>
        <ul className="change-tasks">
          {selected.tasks.map(task => <li key={task.title}>
            <h4>{task.title}</h4>
            <p>{task.detail}</p>
            {task.evidence && <ChangeEvidenceDetails context={task.title} sources={task.evidence} />}
          </li>)}
        </ul>
      </section>}

      {PublicCaseReview && caseAsOf && timeline && <Suspense fallback={<p role="status">검토 기록을 여는 중입니다.</p>}>
        <PublicCaseReview key={selected.id + caseAsOf} asOf={caseAsOf} at={caseMinute} route={route} receipt={publicCaseLocation?.receipt}
          receipts={timeline.flatMap(entry => entry.evidence.flatMap(source => source.receipt ?? []))}/>
      </Suspense>}

      {(comparisonVisible || !timeline) && (!assetView || assetScope) && <footer className="change-follow-up">
        <div><h3>담당자 확인</h3><p>{selected.followUp}</p></div>
        {__KDP_CENTRAL_PREVIEW__ && selected.reviewReceipt && <a href={revisionReviewHref({receipt: selected.reviewReceipt})}>
          이 정정 접수 검토<ArrowRight size={16} aria-hidden="true" />
        </a>}
        <a href={selected.detailHref}>상세 검토 보기<ArrowRight size={16} aria-hidden="true" /></a>
      </footer>}
    </article>}
  </div>;
}
