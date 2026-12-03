import { ArrowUpRight } from "lucide-react";
import reports from "./dividend-evidence.json";
import data from "./governance-indicators.json";
import "./governance-indicators.css";

function valueFor(row: (typeof data.rows)[number], companyId: string) {
  const values: Record<string, string> = row.values;
  return values[companyId] ?? "—";
}

export default function GovernanceIndicators({ companyId }: { companyId?: string }) {
  const companies = reports.filter(company => !companyId || company.id === companyId);
  const Heading = companyId ? "h2" : "h3";
  const table = <div className="table-scroll governance-indicator-table">
    <table aria-label={`${data.submissionYear}년 제출본 지배구조핵심지표`}>
      <thead><tr>
        <th scope="col">핵심지표</th>
        {companies.map(company => <th scope="col" key={company.id}>
          {company.id === "hold" ? <>종근당<wbr/>홀딩스</> : company.company}
        </th>)}
      </tr></thead>
      <tbody>{data.rows.map(row => <tr key={row.label}>
        <th scope="row">{row.label}</th>
        {companies.map(company => {
          const value = valueFor(row, company.id);
          const status = value === "O" ? "O 준수" : value === "X" ? "X 미준수" : "확인 필요";
          return <td aria-label={status} key={company.id}>
            <span className={`governance-mark governance-mark-${value}`}>{value}</span>
          </td>;
        })}
      </tr>)}</tbody>
    </table>
  </div>;

  return <section className="governance-indicators" aria-labelledby="governance-indicators-heading">
    <Heading id="governance-indicators-heading">지배구조핵심지표 준수 현황표</Heading>
    <p className="governance-indicator-period">{data.submissionYear}년 제출본 · 공시대상기간 준수 여부</p>
    <ul className="governance-score-list">
      {companies.map(company => {
        const compliant = data.rows.filter(row => valueFor(row, company.id) === "O").length;
        const uncompliant = data.rows.filter(row => valueFor(row, company.id) === "X").length;
        return <li key={company.id}>
          <a href={company.governance.url} target="_blank" rel="noopener noreferrer"
            aria-label={`${company.company} 기업지배구조보고서 원문`}>
            {company.company} <ArrowUpRight size={13} aria-hidden="true"/>
          </a>
          <span><strong>O {compliant}</strong><span>X {uncompliant}</span></span>
        </li>;
      })}
    </ul>
    {companyId ? <details><summary>15개 핵심지표 보기</summary>{table}</details> : table}
  </section>;
}
