import {useState} from "react";
import {treasuryCheckedThrough, treasuryCompanyReview, treasuryReviewPeriods, type TreasuryReviewPeriod} from "./treasury-filing-versions";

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
    <div className="change-review-case-links">
      <a href="#changes-treasury">종근당 정정 검토</a>
      <a href="#changes-treasury-holdings">종근당홀딩스 정정 검토</a>
      <a href="#rules-treasury">자기주식 공시 기준</a>
    </div>
  </section>;
}
