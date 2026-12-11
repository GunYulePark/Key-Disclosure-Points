import type {ChatEvidence} from "./disclosure-library";
import {buildDividendVersionComparison} from "./dividend-version-comparison";

export function DividendVersionTable({versions}: {versions: ChatEvidence[]}) {
  const {columns, rows} = buildDividendVersionComparison(versions);
  return <div className="chat-dividend-comparison" tabIndex={0} role="region" aria-label="배당 공시 판본 비교">
    <table>
      <thead><tr><th scope="col">항목</th>{columns.map(column => <th key={column.id} scope="col">
        <span>{column.text} · <time dateTime={column.date}>{column.date}</time></span>
        <a href={column.links[0].url} target="_blank" rel="noreferrer">{column.id}</a>
      </th>)}</tr></thead>
      <tbody>{rows.map(row => <tr key={row.label}>
        <th scope="row">{row.label}</th>
        {row.cells.map(({receipt, current, change}) => <td key={receipt}>
          <strong>{change?.state === "changed" ? change.text : current?.value ?? "미확인"}</strong>
          {change?.state === "same" && <small>직전 판본과 동일</small>}
          {change?.state === "unconfirmed" && current && <small>전후 변경 미확인</small>}
          {(current || change?.state === "changed") && <div className="chat-dividend-links">
            {current && <a href={current.source.url} target="_blank" rel="noreferrer" aria-label={`${receipt} ${current.source.label}`}>본문 행</a>}
            {change?.state === "changed" && <a href={change.source.url} target="_blank" rel="noreferrer" aria-label={`${receipt} ${row.label} 정정표 행`}>정정표 행</a>}
          </div>}
        </td>)}
      </tr>)}</tbody>
    </table>
  </div>;
}
