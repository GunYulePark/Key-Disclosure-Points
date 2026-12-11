import {useState} from "react";
import KrxMarketThresholdReview from "./KrxMarketThresholdReview";
import {assetGapToElectronicMeetingThreshold, ckdAssetReview, ckdElectronicMeetingScenario} from "./ckd-asset-review";
import {groupAssetCheckedThrough, groupAssetCompanies, groupAssetEvidence} from "./group-assets";
import type {ChatCompany} from "./disclosure-library";

const won = (value: bigint) => value.toLocaleString("ko-KR") + "원";

function MeetingScenario() {
  const [amount, setAmount] = useState("");
  const [approvedOn, setApprovedOn] = useState("");
  const result = ckdElectronicMeetingScenario(amount, approvedOn);
  const measures = {
    "missing-amount": "가정한 결산 별도 자산총액을 입력하세요.",
    "invalid-amount": "자산총액을 원 단위 숫자로 입력하세요. 쉼표를 넣을 수 있습니다.",
    below: "가정한 결산의 별도 자산총액은 2조원 미만입니다.",
    "missing-approval": "자산 기준을 충족하는 가정입니다. 최초 적용 시점을 보려면 그 결산을 승인하는 정기주총일을 입력하세요.",
    "invalid-approval": "2026년 말 결산 이후의 승인 정기주총일을 확인하세요.",
    "after-approval": `${approvedOn} 승인 정기주총 이후 첫 임시 또는 정기주총부터 전자주총을 준비합니다.`,
  };
  return <details className="change-asset-scenario">
    <summary>2026년 결산에서 처음 2조원에 도달하는 경우</summary>
    <div className="change-review-fields">
      <label>가정한 별도 자산총액(원)<input type="text" inputMode="numeric" maxLength={24} value={amount}
        onChange={event => setAmount(event.target.value)} placeholder="2,000,000,000,000"/></label>
      <label>그 결산을 승인하는 정기주총일<input type="date" min="2027-01-01" value={approvedOn}
        onChange={event => setApprovedOn(event.target.value)}/></label>
    </div>
    <p role="status">{measures[result.state]}</p>
    <a href={ckdAssetReview.guide} target="_blank" rel="noreferrer">법무부 가이드라인 적용 시점</a>
  </details>;
}

export default function CkdAssetReview() {
  const [company, setCompany] = useState<ChatCompany>("ckd");
  const [asOf, setAsOf] = useState(groupAssetCheckedThrough);
  const {annual, quarter, approval} = groupAssetEvidence(company, asOf);
  const rows = [
    {name: "2025년 사업연도 말", periodEnd: "2025-12-31", report: annual, annual: true},
    {name: "2026년 3분기 말", periodEnd: "2026-09-30", report: quarter, annual: false},
  ];
  return <section className="change-conflict" aria-labelledby="ckd-asset-review-title">
    <div className="change-conflict-heading">
      <h3 id="ckd-asset-review-title">회사별 자산총계와 결산 승인 근거</h3>
      <span>확인 기준일 {groupAssetCheckedThrough}</span>
    </div>
    <div className="change-review-fields change-asset-fields">
      <label>제출회사<select value={company} onChange={event => setCompany(event.target.value as ChatCompany)}>
        {Object.entries(groupAssetCompanies).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select></label>
      <label>공시 조회 기준일<input type="date" value={asOf} max={groupAssetCheckedThrough} onChange={event => setAsOf(event.target.value)}/></label>
    </div>
    <div className="change-conflict-table change-asset-table" role="region" aria-label="결산과 분기의 별도 및 연결 자산총액" tabIndex={0}>
      <table><thead><tr><th scope="col">보고기간</th><th scope="col">별도·개별 자산총계</th><th scope="col">연결 자산총계</th><th scope="col">결산 승인과 활용</th></tr></thead>
        <tbody>{rows.map(row => <tr key={row.periodEnd}>
          <th scope="row">{row.name}<small>{row.periodEnd}</small></th>
          <td>{row.report ? <>
            <strong>{won(row.report.separate.valueWon)}</strong>
            {row.annual && approval && <small>{assetGapToElectronicMeetingThreshold(row.report.separate.valueWon) > 0n
              ? `2조원까지 ${won(assetGapToElectronicMeetingThreshold(row.report.separate.valueWon))}` : "2조원 기준 충족"}</small>}
            <div className="change-conflict-links"><a href={row.report.separate.source.url} target="_blank" rel="noreferrer">DART 별도 자산총계</a></div>
          </> : "미확인"}</td>
          <td>{row.report?.consolidated ? <>
            {won(row.report.consolidated.valueWon)}
            <div className="change-conflict-links"><a href={row.report.consolidated.source.url} target="_blank" rel="noreferrer">DART 연결 자산총계</a></div>
          </> : row.report?.noConsolidated ? <>
            공시상 해당사항 없음
            <div className="change-conflict-links"><a href={row.report.noConsolidated.url} target="_blank" rel="noreferrer">DART 연결재무제표 절</a></div>
          </> : "미확인"}</td>
          <td>{row.annual ? approval ? <>
            {approval.date} 결산 승인
            <div className="change-conflict-links"><a href={approval.evidence.url} target="_blank" rel="noreferrer">DART 재무제표 승인 행</a></div>
          </> : "결산 승인 미확인" : row.report ? "결산 전 준비 자료" : "분기 원문 미확인"}</td>
        </tr>)}</tbody>
      </table>
    </div>
    <p className="change-asset-note">2026년 말 별도 자산총액과 그 결산의 승인일은 확인 범위에서 미확인입니다.</p>
    <MeetingScenario/>
    {asOf && <KrxMarketThresholdReview company={company} asOf={asOf}/>}
  </section>;
}
