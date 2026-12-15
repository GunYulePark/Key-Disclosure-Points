import {lazy,Suspense,useEffect,useState} from "react";
const PdfDocument = lazy(() => import("./EvidenceDocument").then(module => ({default:module.PdfDocument})));

type RuleEdition = {
  id: string; noticeUrl: string; publishedOn: string; effectiveOn: string;
  articles: {code: string; page: number; endPage: number; change?: "same" | "revised"; url: string}[];
};
type RulePassage = {
  id: string; rank: number; selected: boolean; title: string; text: string; article: string;
  page: number; documentId: string; url: string;
  pdf: {pageCount: number; width: number; height: number; boxes: number[][]};
};
type RuleResult = {
  asOf: string; checkedThrough: string; state: string; refresh: "previous" | "current";
  editions: RuleEdition[]; passages: RulePassage[];
};

const statuses: Record<string,string> = {
  invalid_date:"조회 기준일 또는 시행본 날짜를 확인해 주세요.",
  article_unverified:"요청한 조항을 검증된 공시서식 인덱스에서 확인하지 못했습니다.",
  edition_unverified:"이 조회일에 적용되는 요청 판본을 확인하지 못했습니다.",
  pending_new_edition:"검증 대기 중인 최신 시행본이 있습니다. 조문 판단을 보류했습니다.",
  source_unverified:"마지막 공식 조회를 확인하지 못했습니다. 최신 시행본 조회를 보류했습니다.",
  outside_snapshot:"요청한 날짜까지 공식 원문을 검증하지 못했습니다.",
  unsupported:"등록된 기업공시서식 조항의 조회 범위를 확인해 주세요.",
};
const pdf = /^https:\/\/www\.fss\.or\.kr\/fss\/cmmn\/file\/fileDown\.do\?atchFileId=[a-f0-9]{32}&fileSn=4#page=[1-9]\d*$/u;
const notice = /^https:\/\/dart\.fss\.or\.kr\/info\/selectGuide\.do\?seqno=\d+$/u;

function RuleExcerpt({passage,open,onToggle}: {passage:RulePassage;open:boolean;onToggle:()=>void}) {
  const root = new URL("./",document.baseURI);
  const canPreview = /^general-\d+$/u.test(passage.documentId) && passage.pdf;
  return <details className="chat-library-more">
    <summary>제{passage.article}조 · PDF {passage.page}쪽</summary>
    <blockquote className="chat-rule-excerpt">{passage.text}</blockquote>
    {pdf.test(passage.url) && <a href={passage.url} target="_blank" rel="noopener noreferrer">공식 PDF {passage.page}쪽 열기 ↗</a>}
    {canPreview && <div className="chat-sources">
      <button type="button" className="secondary" aria-expanded={open} onClick={onToggle}>
        {open ? "원문 미리보기 닫기" : "원문 " + passage.page + "쪽 미리보기"}
      </button>
    </div>}
    {canPreview && open && <Suspense fallback={<p role="status">검증한 PDF를 여는 중입니다.</p>}>
      <PdfDocument rawUrl={new URL("api/form-rule-pdf/" + passage.documentId,root).href}
        assetBase={new URL("vendor/",root).href} fitWidth
        citation={{page_index:passage.page-1,page_count:passage.pdf.pageCount,width:passage.pdf.width,
          height:passage.pdf.height,boxes:passage.pdf.boxes}}/>
    </Suspense>}
  </details>;
}

export default function FormRuleAnswer({question}: {question:string}) {
  const [result,setResult] = useState<RuleResult>();
  const [failed,setFailed] = useState(false);
  const [preview,setPreview] = useState<string>();
  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal,AbortSignal.timeout(15_000)]);
    const endpoint = new URL("api/form-rule-search",new URL("./",document.baseURI));
    fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({question}),signal})
      .then(async response => {
        if (!response.ok) throw new Error("form_rule_search_unavailable");
        const data = await response.json() as RuleResult;
        if (!Array.isArray(data?.editions) || !Array.isArray(data.passages) || data.passages.length > 20)
          throw new Error("form_rule_result_invalid");
        if (!controller.signal.aborted) setResult(data);
      }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  },[question]);

  return <div className="chat-turn">
    <p className="chat-question" aria-label="입력한 질문">{question}</p>
    <article className="chat-answer" aria-labelledby="chat-library-title">
      <div className="chat-decision treasury-workflow-answer" data-level="review">
        <h2 id="chat-library-title">금감원 기업공시서식 작성기준</h2>
        {failed ? <p>미확인 · 규정 검색을 완료하지 못했습니다. <a href="#rules-form-revisions">확인된 공시서식 판본 열기</a></p>
          : !result ? <p role="status">조회일에 적용되는 서식과 조항을 검색하고 있습니다.</p> : <>
            <p>조회 기준일 {result.asOf} · 공식 자료 확인일 {result.checkedThrough}</p>
            {result.state !== "evidence" ? <p>미확인 · {statuses[result.state] ?? "적용 조항을 확인하지 못했습니다."}</p> : <>
              {result.refresh === "previous" && <p>검색 갱신이 지연되어 마지막 정상 인덱스를 조회했습니다.</p>}
              {result.editions.map(edition => <section key={edition.id} aria-label={edition.effectiveOn + " 시행본"}>
                <h3>{edition.effectiveOn} 시행본</h3>
                <p>기관 게시일 {edition.publishedOn} · {notice.test(edition.noticeUrl) &&
                  <a href={edition.noticeUrl} target="_blank" rel="noopener noreferrer">금감원 공지 열기 ↗</a>}</p>
                {edition.articles.map(({code,page,endPage,change,url}) => <div key={code}>
                  <p><strong>제{code}조</strong> · PDF {page === endPage ? page : page + "–" + endPage}쪽
                    {change && (change === "revised" ? " · 직전 검증판과 본문 변경" : " · 직전 검증판과 본문 동일")}
                    {pdf.test(url) && <> · <a href={url} target="_blank" rel="noopener noreferrer">해당 조항 열기 ↗</a></>}</p>
                </div>)}
                {result.passages.filter(item => item.documentId === edition.id && item.selected).map(passage =>
                  <RuleExcerpt passage={passage} key={passage.id} open={preview === passage.id}
                    onToggle={() => setPreview(current => current === passage.id ? undefined : passage.id)}/>)}
              </section>)}
              <details className="chat-library-more treasury-workflow-trace">
                <summary>검색 후보 · {result.passages.length}개</summary>
                <ol>{result.passages.map(passage => <li key={passage.id}>
                  {passage.title} · PDF {passage.page}쪽 · {passage.selected ? "선택" : "후보"}
                </li>)}</ol>
              </details>
            </>}
          </>}
      </div>
    </article>
  </div>;
}
