import {useEffect,useState} from "react";

type Edition = {id:string;number?:string;publishedOn:string;effectiveOn:string|null;noticeUrl:string};
type Proof = {id:string;sha256:string;title:string;text:string;page?:number;article?:string;paragraph?:number;xpath?:string;url:string;format?:string};
type RuleRow = {
  id:string;title:string;unit:string;sourceThrough:string|null;sourceAt?:string|null;failedAt?:string|null;indexThrough:string|null;editionCount:number;
  topicCount:number;chunkCount:number;pendingCount:number;headingCount?:number;activeArticleCount?:number;
  state:string;active?:Edition;next?:Edition;proof?:Proof;
};
type RuleReference = {
  id:string;title:string;checkedThrough:string|null;checkedAt?:string|null;state:string;noticeUrl:string;originalUrl?:string;
  publishedOn?:string;lawEffectiveOn?:string;indexThrough?:string|null;chunkCount:number;sha256?:string;proof?:Proof;
  followup?:{kind:string;publishedOn:string;url:string};followupUnverified?:boolean;
};
type Inventory = {today:string;bytes:number;dimensions:number|null;rows:RuleRow[];references?:RuleReference[]};
const stateLabels:Record<string,string> = {
  indexed:"검색 반영",last_checked:"당일 재확인 필요",source_failed:"공식 조회 미확인",pending:"신규 원문 검증 대기",
  index_unavailable:"검색 인덱스 미확인",index_outdated:"검색 갱신 필요",
};

function checkedAt(timestamp:string,through:string|null) {
  const date = timestamp.slice(0,10);
  return <time dateTime={timestamp} title={timestamp}>{date !== through && date+" "}{timestamp.slice(11,16)} KST</time>;
}

function EvidenceLink({href,children}: {href:string;children:React.ReactNode}) {
  if (/^api\/krx-rule-text\/(?:rule|bylaw|listing(?:-2523)?)\/\d+(?:%EC%9D%98\d+)?#line-\d+$/u.test(href))
    return <a href={href} target="_blank" rel="noreferrer">{children} ↗</a>;
  if (/^api\/fss-bio-proof\/[a-f0-9]{24}$/u.test(href)) return <a href={href} target="_blank" rel="noreferrer">{children} ↗</a>;
  try {
    const {origin} = new URL(href);
    if (["https://dart.fss.or.kr","https://www.fss.or.kr","https://kind.krx.co.kr","https://www.law.go.kr","https://www.fsc.go.kr",
      "https://rule.krx.co.kr","https://www.moj.go.kr","https://www.immigration.go.kr"].includes(origin))
      return <a href={href} target="_blank" rel="noreferrer">{children} ↗</a>;
  } catch { return null; }
  return null;
}

function SupplementarySources({references}: {references:RuleReference[]}) {
  return <section aria-label="기관 참고자료의 원문과 검색 상태">
    <h4>기관 참고자료</h4>
    <ul>{references.map(row=><li key={row.id}>
      <p><strong>{row.title}</strong>{row.publishedOn && ` · ${row.publishedOn} 게시`}</p>
      <p>공식 확인일 {row.checkedThrough ?? "미확인"}{row.checkedAt && <> · {checkedAt(row.checkedAt,row.checkedThrough)}</>} · {
        row.state === "original_verified" ? row.chunkCount ? `업무 공시 검색 ${row.chunkCount}개 · 인덱스 기준 ${row.indexThrough}` : "원문 확인 · 검색 미적재" :
          row.state === "pending" ? "새 판본 원문 검토 대기" : "공식 원문 미확인"}
        {row.lawEffectiveOn && ` · 관련 법령 ${row.lawEffectiveOn} 시행`}</p>
      <p><EvidenceLink href={row.noticeUrl}>기관 공지</EvidenceLink>
        {row.originalUrl && <> · <EvidenceLink href={row.originalUrl}>공식 원문</EvidenceLink></>}
        {row.sha256 && <> · SHA-256 <code>{row.sha256.slice(0,12)}…</code></>}
        {row.followup && <> · <EvidenceLink href={row.followup.url}>{row.followup.publishedOn} {row.followup.kind}</EvidenceLink></>}
        {row.followupUnverified && " · 후속 안내 미확인"}</p>
      {row.proof && <StoredProof value={row.proof} bio={false}/>}
    </li>)}</ul>
  </section>;
}

function StoredProof({value,bio}: {value:Proof;bio:boolean}) {
  return <details className="chat-library-more">
    <summary>저장 예시</summary>
    <p>{value.title}{value.page && ` · ${value.format ?? "PDF"} ${value.page}쪽`}{value.paragraph && ` · 제${value.paragraph}항`}</p>
    <p>{bio ? "검증 요약" : "원문 발췌"} · {value.text}</p>
    <p><code>{value.id}</code> · SHA-256 <code>{value.sha256.slice(0,12)}…</code></p>
    {value.xpath && <p><code>{value.xpath}</code></p>}
    <p><EvidenceLink href={value.url}>{value.url.startsWith("api/") ? "검증한 원문 발췌 위치" : "공식 원문 위치"}</EvidenceLink></p>
  </details>;
}

export default function RuleSearchStatus() {
  const [status,setStatus] = useState<Inventory>();
  const [failed,setFailed] = useState(false);
  useEffect(()=>{
    const controller = new AbortController();
    const endpoint = new URL("api/rule-search-status",new URL("./",document.baseURI));
    fetch(endpoint,{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(12_000)])})
      .then(async response=>{
        if (!response.ok) throw new Error("rule_status_unavailable");
        const data = await response.json() as Inventory;
        if (!Array.isArray(data?.rows) || !Number.isFinite(data.bytes)) throw new Error("invalid_rule_status");
        if (!controller.signal.aborted) setStatus(data);
      }).catch(()=>{ if (!controller.signal.aborted) setFailed(true); });
    return ()=>controller.abort();
  },[]);

  return <article className="review-document form-revision-review rule-search-status" id="rules-search-status">
    <header className="review-heading"><div><h3>공시 규정 RAG 적재 현황</h3>
      {status && <p>개발 PC · 규정 검색 청크 {status.rows.reduce((sum,row)=>sum+row.chunkCount,0).toLocaleString("ko-KR")}개 ·
        검색 파일 {(status.bytes/1_000_000).toFixed(2)} MB{status.dimensions && ` · ${status.dimensions}차원`}</p>}</div></header>
    {failed ? <p role="status">로컬 검색 인덱스 상태를 확인하지 못했습니다.</p> : !status ?
      <p role="status">공식 확인일과 검색 파일을 확인하고 있습니다.</p> : <>
        <div className="change-conflict-table" role="region" aria-label="규정별 공식 확인일과 로컬 검색 인덱스" tabIndex={0}>
          <table>
            <thead><tr><th scope="col">자료 및 최신 확인 판본</th><th scope="col">공식 확인일</th><th scope="col">인덱스 확인 범위</th><th scope="col">검색 범위와 원문</th></tr></thead>
            <tbody>{status.rows.map(row=><tr key={row.id}>
              <th scope="row">{row.title}
                {row.active && <small><EvidenceLink href={row.active.noticeUrl}>
                  {row.active.effectiveOn ? row.active.effectiveOn+" 시행" : row.active.publishedOn+" 게시"}</EvidenceLink></small>}
                {row.next && <small><EvidenceLink href={row.next.noticeUrl}>{row.next.effectiveOn} 시행 예정</EvidenceLink></small>}
              </th>
              <td><span className="rule-status-mobile-label" aria-hidden="true">공식 확인일</span>{row.sourceThrough ?? "미확인"}
                {row.sourceAt && <><br/>{checkedAt(row.sourceAt,row.sourceThrough)}</>}
                {row.failedAt && <><br/>조회 실패 {checkedAt(row.failedAt,null)}</>}</td>
              <td><span className="rule-status-mobile-label" aria-hidden="true">인덱스 확인 범위</span>{row.indexThrough ?? "미확인"}<br/>{stateLabels[row.state] ?? "미확인"}
                {row.pendingCount>0 && ` ${row.pendingCount}건`}</td>
              <td>{row.editionCount}개 판본 · {row.topicCount}개 {row.unit} · {row.chunkCount.toLocaleString("ko-KR")}개 청크
                {row.headingCount !== undefined && <><br/>최신판 본문 검색 {row.activeArticleCount ?? 0}개 / 조항 제목 {row.headingCount}개</>}
                {row.proof && <StoredProof value={row.proof} bio={row.id==="bio"}/>}</td>
            </tr>)}</tbody>
          </table>
        </div>
        {status.references?.length ? <SupplementarySources references={status.references}/> : null}
        <p><a href="#chat">공시 질문에서 검색하기</a></p>
      </>}
  </article>;
}
