import {useEffect, useState} from "react";
import {revisionCompanyNames, type FilingRevision, type RevisionReviewLocation} from "./revision-review";

type Company = FilingRevision["company"];
type KindCandidate = {company: Company; kindReceipt: string; publishedOn: string; publishedAt: string; title: string};
type KindCandidates = {start: string; through: string; candidates: KindCandidate[]; failures: {company: Company}[]};

const date = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const company = (value: unknown): value is Company => typeof value === "string" && Object.hasOwn(revisionCompanyNames, value);
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);

export function parseKindCandidates(value: unknown): KindCandidates {
  if (!record(value) || value.schemaVersion !== 1 || value.kind !== "kind-review-candidates" ||
    !date(value.start) || !date(value.through) || value.start > value.through ||
    !Array.isArray(value.candidates) || !Array.isArray(value.failures)) throw new Error("invalid_kind_candidates");
  const {start, through} = value;
  if (!value.candidates.every(row => record(row) && company(row.company) && date(row.publishedOn) &&
    row.publishedOn >= start && row.publishedOn <= through && typeof row.kindReceipt === "string" &&
    /^[0-9]{14}$/.test(row.kindReceipt) && row.kindReceipt.slice(0, 8) === row.publishedOn.replaceAll("-", "") &&
    typeof row.publishedAt === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(row.publishedAt) &&
    typeof row.title === "string" && row.title.trim() && row.title.length <= 300) ||
    new Set(value.candidates.map(row => row.kindReceipt)).size !== value.candidates.length ||
    !value.failures.every(row => record(row) && company(row.company))) throw new Error("invalid_kind_candidate_scope");
  return {start, through, candidates: value.candidates, failures: value.failures};
}

export function KindCandidateList({list, location}: {list: KindCandidates; location: RevisionReviewLocation}) {
  if (location.receipt || location.asOf && location.asOf < list.start) return null;
  const rows = list.candidates.filter(row => (!location.company || row.company === location.company) &&
    (!location.asOf || row.publishedOn <= location.asOf));
  const hasFailures = list.failures.some(row => !location.company || row.company === location.company);
  return <details className="revision-kind-candidates">
    <summary>KIND에서 찾은 공시 후보 ({rows.length})</summary>
    <p><time dateTime={list.start}>{list.start}</time> ~ <time dateTime={list.through}>{list.through}</time> · DART 판본 대조용</p>
    {hasFailures && <p role="status">일부 회사의 KIND 공시 목록을 확인하지 못했습니다.</p>}
    {rows.length > 0 ? <><p>KIND 열람 화면에서 접수에 해당하는 문서를 선택하세요.</p><ul>{rows.map(row => <li key={row.kindReceipt}>
      <a href={`https://kind.krx.co.kr/common/disclsviewer.do?method=search&acptno=${row.kindReceipt}&docno=`}
        target="_blank" rel="noreferrer">{row.title}</a>
      <span>{revisionCompanyNames[row.company]} · <time dateTime={`${row.publishedOn}T${row.publishedAt}+09:00`}>
        {row.publishedOn} {row.publishedAt}</time> · KIND 접수 {row.kindReceipt}</span>
    </li>)}</ul></> : <p>선택 범위에서 찾은 검토 후보가 없습니다.</p>}
  </details>;
}

export default function KindReviewCandidates({location, refresh}: {location: RevisionReviewLocation; refresh: number}) {
  const [list, setList] = useState<KindCandidates>();
  useEffect(() => {
    const control = new AbortController();
    const url = new URL("./data/kind-review-candidates.json", document.baseURI);
    fetch(url, {signal: control.signal, cache: "no-store"}).then(async response => {
      if (!response.ok) return;
      const data = parseKindCandidates(await response.json());
      if (!control.signal.aborted) setList(data);
    }).catch(() => {});
    return () => control.abort();
  }, [refresh]);
  return list ? <KindCandidateList list={list} location={location}/> : null;
}
