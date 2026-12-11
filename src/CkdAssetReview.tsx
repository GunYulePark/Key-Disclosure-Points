import {useState} from "react";
import {assetGapToElectronicMeetingThreshold, ckdAssetReview, ckdElectronicMeetingScenario} from "./ckd-asset-review";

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
  const {annual, quarter, approval, reviewedOn} = ckdAssetReview;
  const rows = [
    {name: "2025년 사업연도 말", ...annual, use: "결산 자산 · 승인일 확인"},
    {name: "2026년 3분기 말", ...quarter, use: "준비 일정 참고"},
  ];
  return <section className="change-conflict" aria-labelledby="ckd-asset-review-title">
    <div className="change-conflict-heading">
      <h3 id="ckd-asset-review-title">종근당 별도 자산과 결산 승인 근거</h3>
      <span>확인 기준일 {reviewedOn}</span>
    </div>
    <div className="change-conflict-table change-asset-table" role="region" aria-label="결산과 분기의 별도 자산총액" tabIndex={0}>
      <table><thead><tr><th scope="col">보고기간</th><th scope="col">별도 자산총액</th><th scope="col">2조원까지 차이</th><th scope="col">적용과 원문</th></tr></thead>
        <tbody>{rows.map(row => <tr key={row.periodEnd}>
          <th scope="row">{row.name}<small>{row.periodEnd}</small></th>
          <td>{won(row.valueWon)}</td><td>{won(assetGapToElectronicMeetingThreshold(row.valueWon))}</td>
          <td>{row.use}<div className="change-conflict-links">
            <a href={row.url} target="_blank" rel="noreferrer">KIND 자산총계 행</a>
            {row.periodEnd === annual.periodEnd && <a href={approval.url} target="_blank" rel="noreferrer">{approval.date} 승인 공시</a>}
          </div></td>
        </tr>)}</tbody>
      </table>
    </div>
    <p className="change-asset-note">2026년 말 별도 자산총액과 그 결산의 승인일은 확인 범위에서 미확인입니다.</p>
    <MeetingScenario/>
  </section>;
}
