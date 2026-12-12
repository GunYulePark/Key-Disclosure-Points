import catalog from "./public-disclosure-events.json";
import {annualNetIncomeReconciliation, compareAnnualAmounts, reconcileAnnualNetIncome, sameFiledWon} from "./filing-financial-comparison";
import {verifiedAnnualApproval} from "./dividend-review";

const stages = [
  {receipt:"20260202801559", net:"netIncome", pretax:"pretax", label:"감사 전 손익구조 변경", unit:"천원"},
  {receipt:"20260316800944", net:"separateNetIncome", pretax:"separatePretax", label:"감사보고서 제출", unit:"원"},
  {receipt:"20260318001475", net:"separateNetIncome", pretax:"separatePretax", label:"사업보고서", unit:"원"},
].map(stage => {
  const filing = catalog.filings.find(item => item.receipt === stage.receipt && item.issuer === "kb");
  const filed = (field: string) => {
    const row = filing?.rows.find(item => item.key === field);
    return row && {source:row.source,amount:row.value.split(" · ",1)[0]};
  };
  return {...stage,...filed(stage.net),publishedOn:filing?.publishedOn,pretaxRow:filed(stage.pretax),tax:filed("separateIncomeTax")};
});

export const annualAuditCheckedThrough = catalog.checkedThrough;
const annualAuditPath = "#changes-kb-annual-audit";
export const completeAnnualAuditDate = stages.at(-1)?.publishedOn;

export default function KyongboAnnualAuditCase({asOf}: {asOf: string | null}) {
  const selected = stages.map(stage => asOf && stage.publishedOn && stage.publishedOn <= asOf ? stage : undefined);
  const [before,audit,business] = selected;
  const difference = before?.amount && audit?.amount ? compareAnnualAmounts(before.amount,audit.amount) : undefined;
  const businessMatches = audit?.amount && business?.amount && sameFiledWon(audit.amount,business.amount);
  const beforePretax = before?.pretaxRow;
  const afterPretax = audit?.pretaxRow;
  const bridge = beforePretax && afterPretax && before.amount && audit.amount
    && reconcileAnnualNetIncome(beforePretax.amount,before.amount,afterPretax.amount,audit.amount);
  const explanation = bridge ? annualNetIncomeReconciliation(bridge) : undefined;
  const approval = asOf ? verifiedAnnualApproval("kb","2025",asOf) : undefined;
  return <section className="change-conflict" aria-labelledby="kb-annual-audit-heading">
    <div className="change-conflict-heading">
      <h3 id="kb-annual-audit-heading">2025년 결산 개별 당기순이익</h3>
      <label>조회 기준일 <input type="date" value={asOf ?? ""} max={annualAuditCheckedThrough} onChange={event => {
        const date = event.target.value;
        window.location.hash = date ? `${annualAuditPath}?asOf=${encodeURIComponent(date)}` : annualAuditPath;
      }}/></label>
    </div>
    {!asOf && <p role="status">확인 범위 안의 조회 기준일을 입력하세요. <a href={annualAuditPath}>최근 확인 범위 보기</a></p>}
    {asOf && <div className="change-conflict-table change-asset-table" role="region" aria-label="감사 전후와 사업보고서의 당기순이익" tabIndex={0}>
      <table>
        <thead><tr><th scope="col">공시 종류</th><th scope="col">공개일과 접수</th><th scope="col">공시의 당기순이익</th><th scope="col">공식 원문</th></tr></thead>
        <tbody>{stages.map(({receipt,label,unit},index) => {
          const stage = selected[index];
          return <tr key={receipt}>
            <th scope="row">{label}</th>
            <td>{stage?.publishedOn ? <><time dateTime={stage.publishedOn}>{stage.publishedOn}</time><small>{receipt}</small></> : "미확인"}</td>
            <td>{stage?.amount ? <strong>{stage.amount}{unit}</strong> : "미확인"}</td>
            <td>{stage?.source ? <details className="change-conflict-excerpt">
              <summary>{label} 원문 보기</summary>
              <blockquote>{stage.source.excerpt}</blockquote>
              <a className="change-source" href={stage.source.url} target="_blank" rel="noopener noreferrer">DART 당기순이익 행</a>
            </details> : "미확인"}</td>
          </tr>;
        })}</tbody>
      </table>
    </div>}
    <div className="change-asset-note" aria-live="polite">
      {difference && <p>{difference.sameAtThousandWon ? "두 공시의 수치는 천원 반올림 기준으로 일치합니다."
        : <>감사보고서 값에서 감사 전 공시 표시값을 원으로 환산해 빼면 <strong>{difference.displayedDifferenceWon.toLocaleString("ko-KR")}원</strong>입니다. 차이의 원인은 미확인입니다.</>}</p>}
      {businessMatches && <p>사업보고서의 원 단위 값은 감사보고서 제출 공시와 일치합니다.</p>}
      {approval && <p><time dateTime={approval.date}>{approval.date}</time> 정기주총 재무제표 승인 · <a className="change-source"
        href={approval.evidence.url} target="_blank" rel="noopener noreferrer">DART 재무제표 승인 행</a></p>}
    </div>
    {explanation && beforePretax && afterPretax && <details className="change-case-details">
      <summary>순이익 차액의 세전 근거</summary>
      <dl>
        <dt>감사 전 세전이익</dt>
        <dd>{beforePretax.amount}천원 · <a className="change-source" href={beforePretax.source.url} target="_blank" rel="noopener noreferrer">DART 감사 전 세전이익 행</a></dd>
        <dt>감사보고서 제출의 세전이익</dt>
        <dd>{afterPretax.amount}원 · <a className="change-source" href={afterPretax.source.url} target="_blank" rel="noopener noreferrer">DART 감사 후 세전이익 행</a></dd>
        {business?.tax && <>
          <dt>사업보고서 법인세비용</dt>
          <dd>{business.tax.amount}원 · <a className="change-source" href={business.tax.source.url} target="_blank" rel="noopener noreferrer">DART 법인세비용 행</a></dd>
        </>}
      </dl>
      <p>{explanation.gaps}</p>
      <p>{explanation.combined}</p>
      <p>{explanation.unconfirmed}</p>
    </details>}
  </section>;
}
