import {useEffect, useState} from "react";
import {ckdCpFilings} from "./ckd-cp-query.mjs";
import {ckdCpPreviousCertificateSha256, ckdCpSources} from "./ckd-cp-review";

type Candidate = {id: string; title: string; publishedOn: string; url: string};
type Source = {observedAt?: string; candidates?: Candidate[]; periodicCandidates?: Candidate[]; imageSha256?: string};
const hosts = {DART:"dart.fss.or.kr", KIND:"kind.krx.co.kr", 공정위:"www.ftc.go.kr", 조정원:"www.kofair.or.kr", 종근당:"www.ckdpharm.com"};
type Authority = keyof typeof hosts;
type Sources = Partial<Record<Authority, Source>>;
type Collection = {scope: string; checkedAt: string; sources: Sources; lastGoodSources: Sources; failures: Partial<Record<Authority,string>>};

const agencies = Object.keys(hosts) as Authority[];
const stamp = (value: string) => value.slice(0,16).replace("T"," ");
const reviewedReceipt = new Set(Object.values(ckdCpFilings).flatMap(filing => [filing.dart.receipt,filing.kind.receipt]));

function officialLink(value: string, authority: Authority) {
  try {
    const url = new URL(value);
    return url.origin === "https://" + hosts[authority] && !url.username && !url.password;
  } catch {
    return false;
  }
}

function candidatesFor(authority: Authority, source: Source) {
  if (authority === "종근당") {
    return source.imageSha256 && source.imageSha256 !== ckdCpPreviousCertificateSha256
      ? [{id:"company-certificate", title:"인증 페이지의 CP 평가증 이미지 변경", publishedOn:"", url:ckdCpSources.companyCertificates}] : [];
  }
  const standalone = (source.candidates ?? []).filter(row => row.publishedOn >= "2026-01-01" && !reviewedReceipt.has(row.id));
  const laterReports = (source.periodicCandidates ?? []).filter(row => row.publishedOn > ckdCpFilings.correctedQuarter.publishedOn);
  return [...standalone,...laterReports].filter(row => officialLink(row.url,authority));
}

export default function CkdCpFollowUp() {
  const [collection, setCollection] = useState<Collection | "unavailable">();
  useEffect(() => {
    const abort = new AbortController();
    async function load() {
      try {
        const url = new URL("data/ckd-cp-followup.json",window.location.href);
        const response = await fetch(url,{signal:abort.signal,cache:"no-store"});
        if (!response.ok) throw new Error("cp_collection_unavailable");
        const value: Collection = await response.json();
        if (value.scope !== "ckd-cp-2026-public-candidates" || !value.sources || !value.failures ||
            !/^20\d{2}-\d\d-\d\dT\d\d:\d\d:\d\d\+09:00$/u.test(value.checkedAt)) {
          throw new Error("cp_collection_unavailable");
        }
        if (!abort.signal.aborted) setCollection(value);
      } catch {
        if (!abort.signal.aborted) setCollection("unavailable");
      }
    }
    void load();
    return () => abort.abort();
  },[]);
  if (!collection) return <p role="status">로컬 조회 기록을 읽는 중입니다.</p>;
  if (collection === "unavailable") return <p>이 환경의 로컬 조회 기록은 미확인입니다. 위의 공식 원문을 직접 열 수 있습니다.</p>;

  const hits = agencies.flatMap(authority => {
    const source = collection.sources[authority] ?? collection.lastGoodSources?.[authority];
    return source ? candidatesFor(authority,source).map(row => ({authority,row,previous:!collection.sources[authority]})) : [];
  });
  return <>
    <p>최근 조회 <time dateTime={collection.checkedAt}>{stamp(collection.checkedAt)} 한국시간</time></p>
    <ul className="change-cp-sources">
      {agencies.map(name => {
        const lastGood = collection.lastGoodSources?.[name]?.observedAt;
        return <li key={name}>
          <strong>{name}</strong> {collection.sources[name] ? "조회 완료" : "조회 실패"}
          {lastGood && ` · 마지막 정상 조회 ${stamp(lastGood)}`}
        </li>;
      })}
    </ul>
    {hits.length ? <ul>{hits.map(({authority,row,previous}) => <li key={authority + row.id}>
      <a href={row.url} target="_blank" rel="noreferrer">{authority} · {row.title}</a>
      {row.publishedOn && ` · ${row.publishedOn}`}{previous && " · 이전 조회"}
    </li>)}</ul> : <p>조회 목록에서 추가 확인할 후속 후보는 미확인입니다.</p>}
    {hits.length > 0 && <p>후보 원문에서 평가연도, 지정 회사, 등급과 유효기간을 확인한 뒤 초안에 반영합니다.</p>}
  </>;
}
