import {kyongboEventPairs, kyongboFilingRows, kyongboKindRow, type KyongboEvent} from "./kyongbo-filings";

export default function KyongboFilingPairs({event, through, publications}: {
  event: KyongboEvent; through: string; publications?: string[] | null;
}) {
  const {title} = kyongboEventPairs[event];
  const visible = kyongboFilingRows(event, through, publications);
  if (!visible.length) return null;
  return <div className="change-conflict-table change-filing-pairs" role="region" aria-label={`${title} 제출회사별 원문`} tabIndex={0}>
    <table>
      <caption>{title}의 제출회사와 접수번호</caption>
      <thead><tr><th scope="col">공개일과 내용</th><th scope="col">경보제약 직접 제출</th><th scope="col">종근당홀딩스 자회사 공시</th></tr></thead>
      <tbody>{visible.map(row => <tr key={row.date}>
        <th scope="row"><time dateTime={row.date}>{row.date}</time><small>{row.detail}</small></th>
        {([row.direct, row.parent] as const).map(receipt => <td key={receipt}>
          <strong>{row.original ? "최초" : "정정"}</strong>
          <a href={kyongboKindRow(receipt, row.anchor)} target="_blank" rel="noreferrer">{receipt} · KIND 원문</a>
        </td>)}
      </tr>)}</tbody>
    </table>
  </div>;
}
