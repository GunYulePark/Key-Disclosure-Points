import {useEffect, useState} from "react";
import {EvidenceToggle} from "./EvidencePreview";
import {annualDividendCandidateSource, annualDividendKindCandidateSource} from "./dividend-review";
import {publicEventCandidateSource, publicEventKindCandidateSource} from "./public-event-sources";
import {publicCaseReviewHref} from "./public-case-record";
import {publicCaseRoutes} from "./public-case-catalog";
import {publicEventCheckedThrough} from "./public-event-review";
import {matchesReceiptPublication} from "./disclosure-query-base.mjs";
import {matchingKindRevisionRow, revisionCompanyNames, revisionReviewHref, type FilingRevision, type RevisionReviewLocation} from "./revision-review";

type Company = FilingRevision["company"];
type Source = "DART" | "KIND";
type FilingCandidate = {company: Company; receipt: string; publishedOn: string; publishedAt?: string; title: string; category?: string};
type CollectionRange = {start: string; through: string; checkedAt: string};
type CheckedList = CollectionRange & {candidates: FilingCandidate[]};
type FilingCandidates = CollectionRange & {source: Source; candidates: FilingCandidate[]; checkedCompanies: Company[];
  failures: Company[]; serviceNoticeCompanies: Company[];
  companySnapshots: Partial<Record<Company,CheckedList>>;
  refreshFailure?: CollectionRange & {companies: Company[]; serviceNoticeCompanies: Company[]}};
const sourceConfig = {DART:{kind:"dart-review-candidates", receipt:"dartReceipt"}, KIND:{kind:"kind-review-candidates", receipt:"kindReceipt"}};

const date = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const company = (value: unknown): value is Company => typeof value === "string" && Object.hasOwn(revisionCompanyNames, value);
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const checkedTime = new Intl.DateTimeFormat("ko-KR", {dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Seoul"});

function collectionRange(value: Record<string, unknown>): CollectionRange {
  const {start, through, checkedAt} = value;
  if (!date(start) || !date(through) || start > through || typeof checkedAt !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?\+09:00$/.test(checkedAt) ||
    !date(checkedAt.slice(0, 10)) || !Number.isFinite(Date.parse(checkedAt)) || checkedAt.slice(0, 10) < through) {
    throw new Error("invalid_filing_collection_range");
  }
  return {start, through, checkedAt};
}

function parseCandidateRows(rows: unknown[], source: Source, range: CollectionRange, companies: Company[]) {
  const candidates = rows.map((row): FilingCandidate => {
    if (!record(row)) throw new Error("invalid_filing_candidate_scope");
    const receipt = row[sourceConfig[source].receipt];
    const publishedAt = typeof row.publishedAt === "string" ? row.publishedAt : undefined;
    if (!company(row.company) || !companies.includes(row.company) || !date(row.publishedOn) || row.publishedOn < range.start ||
        row.publishedOn > range.through || typeof receipt !== "string" || !/^[0-9]{14}$/.test(receipt) ||
        !matchesReceiptPublication(source,row.company,receipt,row.publishedOn,publishedAt) ||
        (source === "KIND" ? !publishedAt || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(publishedAt) : row.publishedAt !== undefined) ||
        typeof row.title !== "string" || !row.title.trim() || row.title.length > 300 ||
        row.category !== undefined && typeof row.category !== "string") throw new Error("invalid_filing_candidate_scope");
    return {company:row.company, receipt, publishedOn:row.publishedOn, publishedAt, title:row.title, category:row.category};
  });
  if (new Set(candidates.map(row => row.receipt)).size !== candidates.length) throw new Error("invalid_filing_candidate_scope");
  return candidates;
}

export function parseFilingCandidates(value: unknown, source: Source): FilingCandidates {
  if (!record(value) || value.schemaVersion !== 1 || value.kind !== sourceConfig[source].kind ||
      !Array.isArray(value.candidates) || !Array.isArray(value.stats) || !Array.isArray(value.failures)) {
    throw new Error("invalid_filing_candidates");
  }
  const range = collectionRange(value);
  const checkedCompanies = value.stats.map(row => row?.company);
  const failures = value.failures.map(row => row?.company);
  const serviceNoticeCompanies = source === "KIND" ? value.failures.filter(row => row?.error === "kind_service_notice").map(row => row.company) : [];
  const statuses = [...checkedCompanies, ...failures];
  if (!statuses.length || !statuses.every(company) || new Set(statuses).size !== statuses.length) {
    throw new Error("invalid_filing_candidate_scope");
  }
  const candidates = parseCandidateRows(value.candidates,source,range,checkedCompanies);
  let refreshFailure: FilingCandidates["refreshFailure"];
  if (value.refreshFailure !== undefined) {
    const attempt = value.refreshFailure;
    if (!record(attempt) || !Array.isArray(attempt.companies) || !attempt.companies.length ||
      !attempt.companies.every(company) || new Set(attempt.companies).size !== attempt.companies.length) {
      throw new Error("invalid_filing_refresh_failure");
    }
    const attemptedRange = collectionRange(attempt);
    if (attemptedRange.checkedAt < range.checkedAt || attemptedRange.through < range.through ||
        attemptedRange.through === range.through && attemptedRange.start > range.start) throw new Error("invalid_filing_refresh_failure_scope");
    const noticeCompanies = attempt.serviceNoticeCompanies ?? [];
    const failed = attempt.companies;
    if (!Array.isArray(noticeCompanies) || noticeCompanies.length && source !== "KIND" ||
        !noticeCompanies.every(issuer => failed.includes(issuer)) ||
        new Set(noticeCompanies).size !== noticeCompanies.length) throw new Error("invalid_filing_service_notice_scope");
    refreshFailure = {...attemptedRange, companies:failed, serviceNoticeCompanies:noticeCompanies};
  }
  const companySnapshots: FilingCandidates["companySnapshots"] = {};
  if (value.companySnapshots !== undefined) {
    if (!record(value.companySnapshots) || !refreshFailure) throw new Error("invalid_company_filing_snapshots");
    const receiptOwners = new Map(candidates.map(row => [row.receipt,row.company]));
    for (const [issuer, item] of Object.entries(value.companySnapshots)) {
      if (!company(issuer) || !record(item) || !record(item.stats) || item.stats.company !== issuer || !Array.isArray(item.candidates)) {
        throw new Error("invalid_company_filing_snapshot");
      }
      const coverage = collectionRange(item);
      if (coverage.checkedAt < range.checkedAt || coverage.checkedAt > refreshFailure.checkedAt ||
          coverage.through < range.through || coverage.through > refreshFailure.through) {
        throw new Error("invalid_company_filing_snapshot_range");
      }
      const rows = parseCandidateRows(item.candidates,source,coverage,[issuer]);
      for (const row of rows) {
        if ((receiptOwners.get(row.receipt) ?? issuer) !== issuer) throw new Error("conflicting_filing_candidate_company");
        receiptOwners.set(row.receipt,issuer);
      }
      companySnapshots[issuer] = {...coverage,candidates:rows};
    }
  }
  return {...range, source, candidates, checkedCompanies, failures, serviceNoticeCompanies, refreshFailure, companySnapshots};
}

export function FilingCandidateList({list, location, revisions = []}: {
  list: FilingCandidates; location: RevisionReviewLocation; revisions?: readonly FilingRevision[];
}) {
  if (location.receipt) return null;
  const issuers = location.company ? [location.company] : Object.keys(revisionCompanyNames) as Company[];
  const inCompany = (issuer: Company) => issuers.includes(issuer);
  const cutoff = location.asOf;
  if (cutoff && cutoff < list.start && issuers.every(issuer => cutoff < (list.companySnapshots[issuer]?.start ?? list.start))) return null;
  const checked = new Map<Company,CheckedList>();
  for (const issuer of issuers) {
    const latest = list.companySnapshots[issuer];
    if (latest && (!cutoff || cutoff >= latest.start)) checked.set(issuer,latest);
    else if (list.checkedCompanies.includes(issuer) && (!cutoff || cutoff >= list.start)) {
      checked.set(issuer,{...list,candidates:list.candidates.filter(row => row.company === issuer)});
    }
  }
  const firstRange = checked.values().next().value;
  const mixedCoverage = firstRange && [...checked.values()].some(entry =>
    entry.start !== firstRange.start || entry.through !== firstRange.through || entry.checkedAt !== firstRange.checkedAt);
  const rows = [...checked.values()].flatMap(item => item.candidates.filter(row => !cutoff || row.publishedOn <= cutoff))
    .sort((left,right) => right.publishedOn.localeCompare(left.publishedOn) || (right.publishedAt ?? "").localeCompare(left.publishedAt ?? "") ||
      right.receipt.localeCompare(left.receipt));
  const refresh = list.refreshFailure && (!location.asOf || list.refreshFailure.through <= location.asOf)
    ? list.refreshFailure : undefined;
  const failedCompanies = (refresh?.companies ?? list.failures).filter(inCompany);
  const noticeCompanies = (refresh?.serviceNoticeCompanies ?? list.serviceNoticeCompanies).filter(inCompany);
  const requestedThrough = cutoff ?? refresh?.through;
  const missingScope = issuers.some(issuer => !checked.has(issuer) && !failedCompanies.includes(issuer));
  const staleCompanies = requestedThrough ? [...checked].filter(([,entry]) => requestedThrough > entry.through).map(([issuer]) => issuer) : [];
  const afterCoverage = staleCompanies.length > 0;
  const showCount = rows.length > 0 || (checked.size > 0 && !failedCompanies.length && !missingScope && !afterCoverage);
  const verified = list.source === "KIND" ? revisions.flatMap(item => item.evidence.changes.flatMap(({table}) => {
    const original = matchingKindRevisionRow(table);
    return original?.dartReceipt === item.receipt ? [{item, original}] : [];
  })) : [];
  const coverageText = ({start,through,checkedAt}: CollectionRange) => <>
    <time dateTime={start}>{start}</time> ~ <time dateTime={cutoff && cutoff < through ? cutoff : through}>{cutoff && cutoff < through ? cutoff : through}</time>
    {" · 확인한 목록 "}<time dateTime={checkedAt}>{checkedTime.format(new Date(checkedAt))}</time></>;
  return <details className="revision-filing-candidates">
    <summary>{list.source}에서 찾은 공시 후보{showCount ? ` (${rows.length})` : ""}
      {failedCompanies.length ? " · 조회 실패" : missingScope || afterCoverage ? " · 조회 범위 확인" : ""}</summary>
    {firstRange && !mixedCoverage && <p>{coverageText(firstRange)}</p>}
    {mixedCoverage && <ul aria-label="회사별 공시 목록 확인 범위">{[...checked].map(([issuer,entry]) =>
      <li key={issuer}>{revisionCompanyNames[issuer]} · {coverageText(entry)}</li>)}</ul>}
    {failedCompanies.length > 0 && <p role="status">{failedCompanies.map(issuer => revisionCompanyNames[issuer]).join("·")}의 {list.source} 목록을 확인하지 못했습니다.
      {" 조회 기간 "}<time dateTime={refresh?.start ?? list.start}>{refresh?.start ?? list.start}</time> ~{" "}
      <time dateTime={refresh?.through ?? list.through}>{refresh?.through ?? list.through}</time>
      {" · 확인 시도 "}<time dateTime={refresh?.checkedAt ?? list.checkedAt}>{checkedTime.format(new Date(refresh?.checkedAt ?? list.checkedAt))}</time>
      {failedCompanies.some(issuer => checked.has(issuer)) ? ". 마지막으로 확인한 목록을 표시합니다." : "."}</p>}
    {noticeCompanies.length > 0 && <p>{noticeCompanies.map(issuer => revisionCompanyNames[issuer]).join("·")}의 조회가 거래소 서비스 안내 주소로 연결됐습니다.</p>}
    {missingScope && <p>선택한 회사 중 이 조회에서 확인하지 않은 회사가 있습니다.</p>}
    {afterCoverage && <p>{staleCompanies.map(issuer => revisionCompanyNames[issuer]).join("·")}은(는) 선택한 범위 끝까지의 공시 목록이 미확인입니다.</p>}
    {rows.length > 0 ? <ul>{rows.map(row => {
      const match = verified.find(({item, original}) => original.kindReceipt === row.receipt &&
        item.company === row.company && item.publishedOn === row.publishedOn &&
        (!original.kindPublishedAt || original.kindPublishedAt === row.publishedAt));
      const dart = list.source === "DART";
      const reviewed = dart ? revisions.find(item => item.receipt === row.receipt && item.company === row.company &&
        item.publishedOn === row.publishedOn) : match?.item;
      const annual = dart ? annualDividendCandidateSource(row.receipt, row.company, row.publishedOn) :
        annualDividendKindCandidateSource(row.receipt,row.company,row.publishedOn,row.publishedAt);
      const event = dart ? publicEventCandidateSource(row.receipt,row.company,row.publishedOn) :
        publicEventKindCandidateSource(row.receipt,row.company,row.publishedOn,row.publishedAt);
      const evidence = annual ?? event;
      const kindOriginal = evidence?.primaryAuthority === "KIND";
      const kindUrl = match?.original.kindUrl ?? (kindOriginal ? evidence?.url : undefined);
      const url = dart ? `https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${row.receipt}` : kindUrl ??
        `https://kind.krx.co.kr/common/disclsviewer.do?method=search&acptno=${row.receipt}&docno=`;
      const caseDate = cutoff ?? checked.get(row.company)!.through;
      const caseCutoff = caseDate <= publicEventCheckedThrough ? caseDate : publicEventCheckedThrough;
      const dividendCase = annual && publicCaseRoutes.get(row.receipt);
      const caseHref = dividendCase ? publicCaseReviewHref(dividendCase.route,caseCutoff,row.receipt) :
        event?.caseLink?.timeline ? publicCaseReviewHref(event.caseLink.href,caseCutoff,event.caseReceipt) : event?.caseLink?.href;
      return <li key={row.receipt}>
        <a href={url} target="_blank" rel="noreferrer">{row.title}</a>
        <span>{revisionCompanyNames[row.company]} · <time dateTime={row.publishedAt ? `${row.publishedOn}T${row.publishedAt}+09:00` : row.publishedOn}>
          {row.publishedOn}{row.publishedAt && ` ${row.publishedAt}`}</time> · {list.source} 접수 {row.receipt}</span>
        {reviewed && <a href={revisionReviewHref({receipt: reviewed.receipt, company: row.company, asOf: location.asOf})}>
          DART 정정 검토 {reviewed.receipt} 열기</a>}
        {evidence && <EvidenceToggle label={evidence.label} preview={{title:evidence.label, location:evidence.location,
          verifiedDartRow:!kindOriginal, verifiedKindRow:kindOriginal,
          note:{label:"원문 발췌",text:evidence.excerpt},links:[{label:`${kindOriginal ? "KIND" : "DART"} 원문 행 열기`,url:evidence.url},
            ...(evidence.alternative ? [{label:`${kindOriginal ? "DART" : "KIND"} 같은 공시의 원문 행 열기`,url:evidence.alternative.url}] : [])]}}/>}
        {caseHref && <a href={caseHref}>{dividendCase ? "배당과 의결권 기준일 비교·검토" : event?.caseLink?.label}</a>}
        {caseHref && (dividendCase || event?.caseLink?.timeline) && caseCutoff < caseDate && <span>사례 원문 확인 범위 {caseCutoff}까지</span>}
        {!reviewed && !evidence && <span>{row.category === "correction" ? "DART 정정 검토 연결 대기" : "원문 행 대조 대기"}</span>}
      </li>;
    })}</ul> : <p>{failedCompanies.length || missingScope || afterCoverage ? "선택 범위의 후보 건수는 미확인입니다."
      : "확인한 범위에서 찾은 검토 후보가 없습니다."}</p>}
  </details>;
}

export default function RecentFilingCandidates({source, location, refresh, revisions}: {
  source: Source; location: RevisionReviewLocation; refresh: number; revisions?: readonly FilingRevision[];
}) {
  const [list, setList] = useState<FilingCandidates>();
  const [unavailable, setUnavailable] = useState<"missing" | "failed">();
  useEffect(() => {
    const control = new AbortController();
    const url = new URL(`./data/${sourceConfig[source].kind}.json`, document.baseURI);
    fetch(url, {signal: control.signal, cache: "no-store"}).then(async response => {
      if (!response.ok) {
        if (!control.signal.aborted) setUnavailable(response.status === 404 ? "missing" : "failed");
        return;
      }
      const data = parseFilingCandidates(await response.json(), source);
      if (!control.signal.aborted) {
        setList(data);
        setUnavailable(undefined);
      }
    }).catch(() => {
      if (!control.signal.aborted) setUnavailable("failed");
    });
    return () => control.abort();
  }, [refresh, source]);
  if (list) return <>
    {unavailable && <p role="status">{source}의 새 저장 목록을 읽지 못했습니다. 앞서 읽은 목록을 표시합니다.</p>}
    <FilingCandidateList list={list} location={location} revisions={revisions}/>
  </>;
  return unavailable ? <details className="revision-filing-candidates">
    <summary>{source} 공시 후보 · {unavailable === "missing" ? "저장 목록 없음" : "목록 읽기 실패"}</summary>
    <p><code>./scripts/resume-dev.ps1 -Action RefreshRecentFilings</code>로 공식 목록을 확인한 뒤 새로 고침을 누릅니다.</p>
  </details> : null;
}
