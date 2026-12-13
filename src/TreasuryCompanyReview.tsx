import {useState} from "react";
import {treasuryCheckedThrough, treasuryCompanyReview, treasuryReviewPeriods, type TreasuryReviewPeriod} from "./treasury-filing-versions";
import {treasuryTransitionReview, treasuryTransitionRule, treasuryTransitionSources} from "./treasury-transition";
import {treasuryProcedureDetails} from "./treasury-procedure";
import {treasuryApprovalDetails} from "./treasury-approval";
import {EvidencePreviewScope, EvidenceToggle} from "./EvidencePreview";
import {groupAssetCompanies} from "./group-assets";
import type {ChatCompany, ChatDetail} from "./disclosure-library";

const formatShares = new Intl.NumberFormat("ko-KR");

type ReviewProps = {period: TreasuryReviewPeriod; through: string; companies?: string[]};

export function TreasuryCompanyTable({period, through, companies}: ReviewProps) {
  const rows = treasuryCompanyReview(period, through, companies);
  return <>
    <p className="change-review-basis">보유 기준일 <time dateTime={period}>{period}</time> · 공시 조회 기준일 <time dateTime={through}>{through}</time></p>
    {through > treasuryCheckedThrough && <p className="change-review-basis">저장된 공시 이력 확인일 {treasuryCheckedThrough}</p>}
    <div className="change-conflict-table change-review-table" role="region" aria-label="같은 기준일의 회사별 자기주식과 첨부" tabIndex={0}>
      <table>
        <thead><tr><th scope="col">회사·접수</th><th scope="col">기준일 자기주식</th><th scope="col">보고서 첨부</th><th scope="col">담당자 확인</th></tr></thead>
        <tbody>{rows.map(row => <tr key={row.company}>
          <th scope="row">{row.company}{row.receipt && <small><time dateTime={row.date}>{row.date}</time> · {row.receipt}</small>}</th>
          <td>{row.shares == null ? "미확인" : `${formatShares.format(row.shares)}주`}</td>
          <td><strong>{row.attachment}</strong>{row.published && <small>첨부 게시일 {row.published}</small>}</td>
          <td>{row.followUp}{row.sources.length > 0 && <div className="change-conflict-links">
            {row.sources.map(source => <a href={source.url} key={source.url} target="_blank" rel="noreferrer">{source.label}</a>)}
          </div>}</td>
        </tr>)}</tbody>
      </table>
    </div>
    {rows.some(row => row.company === "종근당" && row.published) &&
      <p className="change-review-basis">종근당이 한 날에 제출한 정정 여러 건 중 자기주식보고서가 최초 첨부된 접수는 미확인입니다.</p>}
  </>;
}

function TransitionDetails({details}: {details: ChatDetail[]}) {
  return <dl className="treasury-transition-rows">{details.map(({label, text, source, alternative}) => <div key={label}>
    <dt>{label}</dt><dd>{text}
      {(source || alternative) && <div className="change-conflict-links">
        {[source, alternative].flatMap(proof => {
          if (!proof) return [];
          const dart = proof.url.startsWith("https://dart.fss.or.kr/");
          const kind = Boolean(proof.xpath && proof.sha256 && proof.url.startsWith("https://kind.krx.co.kr/external/"));
          const location = dart ? "DART 공시 원문" : kind ? "KIND 공시 원문" : "법무부 공개 근거";
          const open = dart ? "DART 원문 열기" : kind ? "KIND 원문 열기" : "법무부 PDF 해당 쪽 열기";
          return [proof.excerpt ? <EvidenceToggle key={proof.url} label={proof.label} preview={{title:proof.label,
            location,verifiedDartRow:dart,verifiedKindRow:kind,
            note:{label:"원문 발췌",text:proof.excerpt},links:[{label:open,url:proof.url}]}}/>
            : <a key={proof.url} href={proof.url} target="_blank" rel="noreferrer">{proof.label}</a>];
        })}
      </div>}
    </dd>
  </div>)}</dl>;
}

function TreasuryTransitionPanel({period, through}: ReviewProps) {
  const [company, setCompany] = useState<ChatCompany>("ckd");
  const [receipt, setReceipt] = useState<string>();
  const review = treasuryTransitionReview(company, through, {periodEnd: period, receipt});
  const notices = through >= "2026-02-25" ? [{label: "기관 공지", text: "2026-02-25 법무부가 국회 본회의 의결을 알렸습니다.",
    source: treasuryTransitionSources.bill}] : [];
  return <details className="change-compensation-check treasury-transition-review">
    <summary>자기주식 소각기한과 교환사채 경과조치</summary>
    <TransitionDetails details={[...notices, ...treasuryTransitionRule(through)]}/>
    <details className="treasury-transition-guide">
      <summary>법무부 자기주식 실무 문답</summary>
      <EvidencePreviewScope><TransitionDetails details={treasuryProcedureDetails(through)}/></EvidencePreviewScope>
    </details>
    <div className="change-review-fields">
      <label>소각기한 검토 회사<select value={company} onChange={event => {
        setCompany(event.target.value as ChatCompany);
        setReceipt(undefined);
      }}>
        {Object.entries(groupAssetCompanies).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
    </div>
    {review.receiptChoices && <div className="change-review-case-links" role="group" aria-label="정정 접수 선택">
      {review.receiptChoices.map(row => <button type="button" className="secondary" key={row.receipt}
        onClick={() => setReceipt(row.receipt)}>{row.publishedOn} · {row.receipt}</button>)}
    </div>}
    {receipt && <button type="button" className="secondary" onClick={() => setReceipt(undefined)}>접수 목록 다시 보기</button>}
    <EvidencePreviewScope key={`${company}:${receipt ?? ""}`}>
      <TransitionDetails details={review.details}/>
    </EvidencePreviewScope>
  </details>;
}

export default function TreasuryCompanyReview() {
  const [period, setPeriod] = useState<TreasuryReviewPeriod>("2026-06-30");
  const [through, setThrough] = useState(treasuryCheckedThrough);
  return <section className="change-overview change-company-review" aria-labelledby="change-title">
    <header className="change-header"><div><h2 id="change-title">세 회사 자기주식보고서 비교</h2></div></header>
    <div className="change-review-fields">
      <label>보고서<select value={period} onChange={event => setPeriod(event.target.value as TreasuryReviewPeriod)}>
        {Object.entries(treasuryReviewPeriods).map(([date, label]) => <option key={date} value={date}>{label}</option>)}
      </select></label>
      <label>공시 조회 기준일<input type="date" value={through} onChange={event => setThrough(event.target.value)}/></label>
    </div>
    {through ? <TreasuryCompanyTable period={period} through={through}/> : <p className="change-review-basis">공시 조회 기준일을 입력하세요.</p>}
    {through && <details className="change-compensation-check treasury-transition-review">
      <summary>보유·처분계획 승인 근거 · 세 회사 정기주총</summary>
      <EvidencePreviewScope><TransitionDetails details={treasuryApprovalDetails("",["ckd","hold","kb"],through,[])}/></EvidencePreviewScope>
    </details>}
    {through && <TreasuryTransitionPanel key={`${period}:${through}`} period={period} through={through}/>}
    <div className="change-review-case-links">
      <a href="#changes-treasury">종근당 정정 검토</a>
      <a href="#changes-treasury-holdings">종근당홀딩스 정정 검토</a>
      <a href="#rules-treasury">자기주식 공시 기준</a>
    </div>
  </section>;
}
