import type {ChatEvidence} from "./disclosure-library";

export default function CorrectionConflictReview({filing}: {filing?: ChatEvidence}) {
  const conflicts = filing?.correctionComparisons ?? [];
  if (!filing || !conflicts.length) return null;
  const later = conflicts.flatMap(item => item.corroboration.filter(entry => entry.scope === "later-period"));
  return <section className="change-conflict" aria-labelledby="change-conflict-title">
    <div className="change-conflict-heading">
      <h3 id="change-conflict-title">정정표와 본문이 다른 항목</h3>
      <span>정정 접수 <time dateTime={filing.date}>{filing.date}</time> · {filing.id}</span>
    </div>
    <div className="change-conflict-table" role="region" aria-label="정정사항과 본문 및 확인값" tabIndex={0}>
      <table>
        <thead><tr><th scope="col">항목</th><th scope="col">정정표</th><th scope="col">정정 본문</th><th scope="col">공식 근거 확인값</th></tr></thead>
        <tbody>{conflicts.map(item => <tr key={item.field}>
          <th scope="row">{item.field}</th>
          {(["correction", "body"] as const).map(side => {
            const row = item[side];
            return <td key={side}>{row ? <>
              <strong>{row.value}</strong>
              {row.source.excerpt && <details className="change-conflict-excerpt">
                <summary>원문 발췌</summary><blockquote>{row.source.excerpt}</blockquote>
              </details>}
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
    {later.length > 0 && <details className="change-conflict-excerpt">
      <summary>후속 분기보고서 확인</summary>
      <ul>{later.map(entry => <li key={entry.source.url}>
        <p><strong>{entry.value}</strong>{" · "}{entry.location}{" · "}<time dateTime={entry.publishedOn}>{entry.publishedOn}</time> 공개</p>
        <blockquote>{entry.source.excerpt}</blockquote>
        <a href={entry.source.url} target="_blank" rel="noreferrer">{entry.source.label} DART 원문</a>
      </li>)}</ul>
    </details>}
  </section>;
}
