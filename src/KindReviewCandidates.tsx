import {useEffect, useState} from "react";
import {matchingKindRevisionRow, revisionCompanyNames, revisionReviewHref, type FilingRevision, type RevisionReviewLocation} from "./revision-review";

type Company = FilingRevision["company"];
type KindCandidate = {company: Company; kindReceipt: string; publishedOn: string; publishedAt: string; title: string; category?: string};
type CollectionRange = {start: string; through: string; checkedAt: string};
type KindCandidates = CollectionRange & {candidates: KindCandidate[]; checkedCompanies: Company[];
  failures: Company[]; refreshFailure?: CollectionRange & {companies: Company[]}};

const date = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const company = (value: unknown): value is Company => typeof value === "string" && Object.hasOwn(revisionCompanyNames, value);
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const checkedTime = new Intl.DateTimeFormat("ko-KR", {dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Seoul"});

function collectionRange(value: Record<string, unknown>): CollectionRange {
  const {start, through, checkedAt} = value;
  if (!date(start) || !date(through) || start > through || typeof checkedAt !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?\+09:00$/.test(checkedAt) ||
    !date(checkedAt.slice(0, 10)) || !Number.isFinite(Date.parse(checkedAt)) || checkedAt.slice(0, 10) < through) {
    throw new Error("invalid_kind_collection_range");
  }
  return {start, through, checkedAt};
}

export function parseKindCandidates(value: unknown): KindCandidates {
  if (!record(value) || value.schemaVersion !== 1 || value.kind !== "kind-review-candidates" ||
    !Array.isArray(value.candidates) || !Array.isArray(value.stats) || !Array.isArray(value.failures)) {
    throw new Error("invalid_kind_candidates");
  }
  const range = collectionRange(value);
  const {start, through} = range;
  const checkedCompanies = value.stats.map(row => row?.company);
  const failures = value.failures.map(row => row?.company);
  const statuses = [...checkedCompanies, ...failures];
  if (!statuses.length || !statuses.every(company) || new Set(statuses).size !== statuses.length ||
    !value.candidates.every(row => record(row) && checkedCompanies.includes(row.company) && date(row.publishedOn) &&
    row.publishedOn >= start && row.publishedOn <= through && typeof row.kindReceipt === "string" &&
    /^[0-9]{14}$/.test(row.kindReceipt) && row.kindReceipt.slice(0, 8) === row.publishedOn.replaceAll("-", "") &&
    typeof row.publishedAt === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(row.publishedAt) &&
    typeof row.title === "string" && row.title.trim() && row.title.length <= 300 &&
    (row.category === undefined || typeof row.category === "string")) ||
    new Set(value.candidates.map(row => row.kindReceipt)).size !== value.candidates.length) {
    throw new Error("invalid_kind_candidate_scope");
  }
  let refreshFailure: KindCandidates["refreshFailure"];
  if (value.refreshFailure !== undefined) {
    const attempt = value.refreshFailure;
    if (failures.length || !record(attempt) || !Array.isArray(attempt.companies) || !attempt.companies.length ||
      !attempt.companies.every(company) || new Set(attempt.companies).size !== attempt.companies.length) {
      throw new Error("invalid_kind_refresh_failure");
    }
    const attemptedRange = collectionRange(attempt);
    if (attemptedRange.checkedAt < range.checkedAt || attemptedRange.through < through ||
      attemptedRange.through === through && attemptedRange.start > start) throw new Error("invalid_kind_refresh_failure_scope");
    refreshFailure = {...attemptedRange, companies: attempt.companies};
  }
  return {...range, candidates: value.candidates, checkedCompanies, failures, refreshFailure};
}

export function KindCandidateList({list, location, revisions = []}: {
  list: KindCandidates; location: RevisionReviewLocation; revisions?: readonly FilingRevision[];
}) {
  if (location.receipt || location.asOf && location.asOf < list.start) return null;
  const inCompany = (issuer: Company) => !location.company || issuer === location.company;
  const rows = list.candidates.filter(row => inCompany(row.company) &&
    (!location.asOf || row.publishedOn <= location.asOf));
  const refresh = list.refreshFailure && (!location.asOf || list.refreshFailure.through <= location.asOf)
    ? list.refreshFailure : undefined;
  const failedCompanies = (refresh?.companies ?? list.failures).filter(inCompany);
  const coveredThrough = location.asOf && location.asOf < list.through ? location.asOf : list.through;
  const hasCoverage = list.checkedCompanies.some(inCompany);
  const missingScope = (Object.keys(revisionCompanyNames) as Company[]).some(issuer =>
    inCompany(issuer) && !list.checkedCompanies.includes(issuer) && !failedCompanies.includes(issuer));
  const afterCoverage = Boolean(location.asOf && location.asOf > list.through);
  const verified = revisions.flatMap(item => item.evidence.changes.flatMap(({table}) => {
    const original = matchingKindRevisionRow(table);
    return original?.dartReceipt === item.receipt ? [{item, original}] : [];
  }));
  return <details className="revision-kind-candidates">
    <summary>KIND에서 찾은 공시 후보{hasCoverage ? ` (${rows.length})` : ""}
      {failedCompanies.length ? " · 조회 실패" : missingScope || afterCoverage ? " · 조회 범위 확인" : ""}</summary>
    {hasCoverage && <p><time dateTime={list.start}>{list.start}</time> ~ <time dateTime={coveredThrough}>{coveredThrough}</time>
      {" · 확인한 목록 "}<time dateTime={list.checkedAt}>{checkedTime.format(new Date(list.checkedAt))}</time></p>}
    {failedCompanies.length > 0 && <p role="status">{failedCompanies.map(issuer => revisionCompanyNames[issuer]).join("·")}의 KIND 목록을 확인하지 못했습니다.
      {" 조회 기간 "}<time dateTime={refresh?.start ?? list.start}>{refresh?.start ?? list.start}</time> ~{" "}
      <time dateTime={refresh?.through ?? list.through}>{refresh?.through ?? list.through}</time>
      {" · 확인 시도 "}<time dateTime={refresh?.checkedAt ?? list.checkedAt}>{checkedTime.format(new Date(refresh?.checkedAt ?? list.checkedAt))}</time>
      {refresh && hasCoverage ? ". 마지막으로 확인한 목록을 표시합니다." : "."}</p>}
    {missingScope && <p>선택한 회사 중 이 조회에서 확인하지 않은 회사가 있습니다.</p>}
    {afterCoverage && <p>마지막으로 확인한 목록이 조회 기준일까지의 공시를 포함하지 않습니다.</p>}
    {rows.length > 0 ? <ul>{rows.map(row => {
      const match = verified.find(({item, original}) => original.kindReceipt === row.kindReceipt &&
        item.company === row.company && item.publishedOn === row.publishedOn &&
        (!original.kindPublishedAt || original.kindPublishedAt === row.publishedAt));
      const kindUrl = match?.original.kindUrl ??
        `https://kind.krx.co.kr/common/disclsviewer.do?method=search&acptno=${row.kindReceipt}&docno=`;
      return <li key={row.kindReceipt}>
        <a href={kindUrl} target="_blank" rel="noreferrer">{row.title}</a>
        <span>{revisionCompanyNames[row.company]} · <time dateTime={`${row.publishedOn}T${row.publishedAt}+09:00`}>
          {row.publishedOn} {row.publishedAt}</time> · KIND 접수 {row.kindReceipt}</span>
        {match ? <a href={revisionReviewHref({receipt: match.item.receipt, company: row.company, asOf: location.asOf})}>
          DART 정정 검토 {match.item.receipt} 열기</a> : row.category === "correction" && <span>DART 정정 검토 연결 대기</span>}
      </li>;
    })}</ul> : <p>{failedCompanies.length || missingScope || afterCoverage ? "선택 범위의 후보 건수는 미확인입니다."
      : "확인한 범위에서 찾은 검토 후보가 없습니다."}</p>}
  </details>;
}

export default function KindReviewCandidates({location, refresh, revisions}: {
  location: RevisionReviewLocation; refresh: number; revisions?: readonly FilingRevision[];
}) {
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
  return list ? <KindCandidateList list={list} location={location} revisions={revisions}/> : null;
}
