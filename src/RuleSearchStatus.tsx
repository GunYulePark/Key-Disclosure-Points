import {useEffect,useState} from "react";

type Edition = {id:string;number?:string;publishedOn:string;effectiveOn:string|null;noticeUrl:string};
type Proof = {id:string;sha256:string;title:string;text:string;page?:number;article?:string;paragraph?:number;xpath?:string;url:string};
type RuleRow = {
  id:string;title:string;unit:string;sourceThrough:string|null;indexThrough:string|null;editionCount:number;
  topicCount:number;chunkCount:number;pendingCount:number;headingCount?:number;activeArticleCount?:number;
  state:string;active?:Edition;next?:Edition;proof?:Proof;
};
type Inventory = {today:string;bytes:number;dimensions:number|null;rows:RuleRow[]};
const stateLabels:Record<string,string> = {
  indexed:"검색 반영",last_checked:"당일 재확인 필요",source_failed:"공식 조회 미확인",pending:"신규 원문 검증 대기",
  index_unavailable:"검색 인덱스 미확인",index_outdated:"검색 갱신 필요",
};

function EvidenceLink({href,children}: {href:string;children:React.ReactNode}) {
  if (/^api\/krx-rule-text\/(?:rule|bylaw)\/\d+(?:%EC%9D%98\d+)?#line-\d+$/u.test(href))
    return <a href={href} target="_blank" rel="noreferrer">{children} ↗</a>;
  try {
    const {origin} = new URL(href);
    if (["https://dart.fss.or.kr","https://www.fss.or.kr","https://kind.krx.co.kr","https://www.law.go.kr","https://www.fsc.go.kr","https://rule.krx.co.kr"].includes(origin))
      return <a href={href} target="_blank" rel="noreferrer">{children} ↗</a>;
  } catch { return null; }
  return null;
}

function StoredProof({value,bio}: {value:Proof;bio:boolean}) {
  return <details className="chat-library-more">
    <summary>저장 예시</summary>
    <p>{value.title}{value.page && ` · PDF ${value.page}쪽`}{value.paragraph && ` · 제${value.paragraph}항`}</p>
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
              <td><span className="rule-status-mobile-label" aria-hidden="true">공식 확인일</span>{row.sourceThrough ?? "미확인"}</td>
              <td><span className="rule-status-mobile-label" aria-hidden="true">인덱스 확인 범위</span>{row.indexThrough ?? "미확인"}<br/>{stateLabels[row.state] ?? "미확인"}
                {row.pendingCount>0 && ` ${row.pendingCount}건`}</td>
              <td>{row.editionCount}개 판본 · {row.topicCount}개 {row.unit} · {row.chunkCount.toLocaleString("ko-KR")}개 청크
                {row.headingCount !== undefined && <><br/>최신판 본문 검색 {row.activeArticleCount ?? 0}개 / 조항 제목 {row.headingCount}개</>}
                {row.proof && <StoredProof value={row.proof} bio={row.id==="bio"}/>}</td>
            </tr>)}</tbody>
          </table>
        </div>
        <p><a href="#chat">공시 질문에서 검색하기</a></p>
      </>}
  </article>;
}
