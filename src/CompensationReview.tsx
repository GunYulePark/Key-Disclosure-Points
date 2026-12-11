import {useState} from "react";
import {compensationCheckedThrough, compensationComparison, compensationOriginal, compensationReportName,
  compensationReports, compensationRules, compensationTitle, compensationTsrInputs} from "./compensation-review";
import {EvidencePreviewScope, EvidenceToggle} from "./EvidencePreview";
import {groupAssetCompanies} from "./group-assets";
import type {ChatCompany, ChatSource} from "./disclosure-library";

function OriginalLink({source, label, location = "VIII.2 임원의 보수 등"}: {source: ChatSource; label: string; location?: string}) {
  return <EvidenceToggle label={label} preview={{title: source.label, location,
    verifiedDartRow: true, note: {label: "원문 발췌", text: source.excerpt ?? ""}, links: [{label: "DART 원문 열기", url: source.url}]}}/>;
}

function TsrCalculation({company, asOf}: {company: ChatCompany; asOf: string}) {
  const details = compensationTsrInputs(company, asOf);
  return <details className="change-compensation-check change-tsr-calculation">
    <summary>2025년 총주주수익률(TSR) 재계산</summary>
    <dl>{details.map(({label, text, source, alternative}) => <div key={label}>
      <dt>{label}</dt><dd>{text}
        {(source || alternative) && <div className="change-conflict-links">
          {source?.excerpt && <OriginalLink label={label + " 원문 근거"} source={source} location={source.label}/>}
          {source && !source.excerpt && <a href={source.url} target="_blank" rel="noreferrer">{source.label}</a>}
          {alternative && <OriginalLink label={alternative.label} source={alternative} location={alternative.label}/>}
        </div>}
      </dd>
    </div>)}</dl>
  </details>;
}

const comparisons = {
  ckd: {left: "annual", right: "half", field: "total", label: "이사·감사 전체 보수총액", unit: "백만원"},
  hold: {left: "half", right: "quarter", field: "directorTotal", label: "성과 비교표의 이사 보수총액", unit: "백만원"},
  kb: {left: "half", right: "quarter", field: "tsr", label: "성과 비교표의 TSR", unit: ""},
} as const;

function PriorPeriodComparison({company, asOf}: {company: ChatCompany; asOf: string}) {
  const check = comparisons[company];
  const items = [check.left, check.right].flatMap(period => {
    const edition = compensationComparison(company, asOf, period, "2025", check.field === "total");
    if (!edition?.row) return [];
    const {report, row} = edition;
    const value = "total" in row ? row.total : check.field === "tsr" ? row.tsr : row.directorTotal;
    return [{name: compensationReportName(report), value, source: compensationOriginal(report, row, "2025년 " + check.label)}];
  });
  if (items.length !== 2) return null;
  return <section className="change-compensation-check" aria-labelledby="compensation-prior-label">
    <h4 id="compensation-prior-label">같은 2025년에 대한 {check.label} 대조</h4>
    <div className="change-compensation-values">{items.map(item => <div key={item.name}>
      <p>{item.name}</p><strong>{item.value}{check.unit}</strong>
      <OriginalLink label={`${item.name}의 2025년 근거`} source={item.source}/>
    </div>)}</div>
    <p>두 판본에서 값이 다릅니다. 공시가 달라진 이유와 확정값, 정정 필요 여부는 미확인입니다.</p>
  </section>;
}

export default function CompensationReview() {
  const [company, setCompany] = useState<ChatCompany>("ckd");
  const [asOf, setAsOf] = useState(compensationCheckedThrough);
  const reports = compensationReports(company, asOf);
  return <section className="change-conflict" aria-labelledby="compensation-filing-heading">
    <div className="change-conflict-heading"><h3 id="compensation-filing-heading">공개된 보수 서식과 원문 비교</h3></div>
    <div className="change-review-fields change-asset-fields">
      <label>제출회사<select value={company} onChange={event => setCompany(event.target.value as ChatCompany)}>
        {Object.entries(groupAssetCompanies).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
      </select></label>
      <label>공시 조회 기준일<input type="date" value={asOf} max={compensationCheckedThrough} onChange={event => setAsOf(event.target.value)}/></label>
    </div>
    <EvidencePreviewScope key={`${company}:${asOf}`}>
      <div className="change-conflict-table change-compensation-table" role="region" aria-label="사업·반기·3분기 임원보수 공시 대조" tabIndex={0}>
        <table><thead><tr><th scope="col">공시</th><th scope="col">이사·감사 전체 보수</th><th scope="col">이사 보수와 기업성과</th></tr></thead>
          <tbody>{Object.entries(compensationTitle).map(([role, title]) => {
            const report = reports.find(item => item.role === role);
            const year = report?.periodEnd.slice(0, 4) ?? "";
            const aggregate = report?.aggregate?.[year];
            const performance = report?.performance?.[year];
            return <tr key={role}><th scope="row">{title}{report && <small>{report.publishedOn} · {report.receipt}</small>}</th>
              {report?.omission ? <td colSpan={2}>공시에 기재 생략 명시 · 금액과 TSR 미확인
                <OriginalLink source={compensationOriginal(report, report.omission, "분기 보수 기재 생략")} label="DART 생략 문구"/>
                <div className="change-conflict-links"><a href={compensationRules.omission.url} target="_blank" rel="noreferrer">금감원 분기 생략 기준</a></div>
              </td> : <>
                <td>{report && aggregate ? <>
                  <strong>{aggregate.total}백만원</strong> · {aggregate.count}명
                  {aggregate.equity && <p>주식기준보상 지급액 ‘{aggregate.equity.payment}’</p>}
                  <OriginalLink source={compensationOriginal(report, aggregate, "이사·감사 전체 보수")} label="DART 이사·감사 보수 행"/>
                </> : "조회일 기준 미확인"}</td>
                <td>{report && performance ? <>
                  <p>이사 {performance.directorTotal}백만원 · 감사 {performance.auditorTotal}백만원</p>
                  <p>영업이익 {performance.operatingProfit}백만원 · TSR {performance.tsr}</p>
                  <OriginalLink source={compensationOriginal(report, performance, "보수와 성과")} label="DART 보수·성과 행"/>
                </> : report?.role === "annual" ? "해당 성과표 도입 전" : "조회일 기준 미확인"}</td>
              </>}
            </tr>;
          })}</tbody>
        </table>
      </div>
      <PriorPeriodComparison company={company} asOf={asOf}/>
      <TsrCalculation company={company} asOf={asOf}/>
    </EvidencePreviewScope>
  </section>;
}
