import {lazy,Suspense,useEffect,useState} from "react";
const PdfDocument = lazy(() => import("./EvidenceDocument").then(module => ({default:module.PdfDocument})));

type RuleEdition = {
  id: string; noticeUrl: string; publishedOn: string; effectiveOn: string | null; number?: string; future?: boolean;
  title?: string; originalUrl?: string; revisionUrl?: string;
  articles: {code: string; page?: number; endPage?: number; change?: "same" | "revised" | "introduced"; state?: "heading"; url: string; title?: string}[];
};
type RulePassage = {
  id: string; rank: number; selected: boolean; title: string; text: string; article?: string; draftChecklist?: string;
  page?: number; documentId: string; url: string; paragraph?: number; locationLevel?: "article" | "paragraph";
  kind?: "pdf-table" | "source-table";
  tableUnit?: string;
  tableLabel?: string;
  tableHeaders?: (string | null)[][];
  previewUrl?: string;
  retrievalContext?:string;
  pdf?: {pageCount: number; width: number; height: number; boxes: number[][]};
};
type RuleResult = {
  asOf: string; checkedThrough: string; state: string; refresh: "previous" | "current";
  editions: RuleEdition[]; passages: RulePassage[];
  missing?: {editionId:string;article:string;paragraph?:number|string;item?:number|string;subitem?:string;section?:string}[];
};

const statuses: Record<string,string> = {
  invalid_date:"조회 기준일 또는 시행본 날짜를 확인해 주세요.",
  article_unverified:"요청한 조항을 검증된 검색 인덱스에서 확인하지 못했습니다.",
  edition_unverified:"이 조회일에 적용되는 요청 판본을 확인하지 못했습니다.",
  pending_new_edition:"검증 대기 중인 최신 시행본이 있습니다. 조문 판단을 보류했습니다.",
  source_unverified:"마지막 공식 조회를 확인하지 못했습니다. 최신 시행본 조회를 보류했습니다.",
  outside_snapshot:"요청한 날짜까지 공식 원문을 검증하지 못했습니다.",
  other_market:"현재 검증한 가이드라인의 적용 시장은 유가증권시장입니다.",
  multiple_instruments:"법령이나 고시를 한 종류씩 지정하면 해당 판본과 조문을 확인할 수 있습니다.",
  addendum_number_required:"상법 부칙은 법률 번호를 지정해 주세요.",
  unsupported:"등록된 공시 규정의 조회 범위를 확인해 주세요.",
};
const pdf = /^https:\/\/www\.fss\.or\.kr\/fss\/cmmn\/file\/fileDown\.do\?atchFileId=[a-f0-9]{32}&fileSn=4#page=[1-9]\d*$/u;
const notice = /^https:\/\/dart\.fss\.or\.kr\/info\/selectGuide\.do\?seqno=\d+$/u;
const kindPdf = /^https:\/\/kind\.krx\.co\.kr\/external\/dst\/reference\/\d+\/[^?#]+\.pdf#page=[1-9]\d*$/u;
const kindNotice = /^https:\/\/kind\.krx\.co\.kr\/disclosureinfo\/searchmaterials\.do\?method=searchMaterialsSubDetail&forward=searchmaterials_detail&contnId=\d+$/u;
const fssBioNotice = "https://dart.fss.or.kr/info/selectGuide1.do?seqno=449";
const fssHwp = /^https:\/\/www\.fss\.or\.kr\/fss\/cmmn\/file\/fileDown\.do\?atchFileId=[a-f0-9]{32}&fileSn=1$/u;
const fssHwpPreview = /^api\/fss-bio-proof\/[a-f0-9]{24}$/u;
const lawSource = /^https:\/\/www\.law\.go\.kr\/LSW\/(?:admRulLsInfoR|lsInfoR|lsRvsDocInfoR)\.do\?/u;
const fscNotice = /^https:\/\/www\.fsc\.go\.kr\/po040200\/\d+$/u;
const krxPortal = "https://rule.krx.co.kr/out/index.do";
const krxArticle = /^api\/krx-rule-text\/(?:rule|bylaw|listing(?:-2523)?)\/\d+(?:%EC%9D%98\d+)?(?:#line-\d+)?$/u;
const krxOriginal = /^api\/krx-rule-original\/(?:rule|bylaw|listing(?:-2523)?)$/u;
type RuleKind = "form-rule" | "bio-rule" | "fss-bio-rule" | "governance-rule" | "statutory-rule" | "krx-rule";

function RuleExcerpt({passage,kind,open,onToggle}: {passage:RulePassage;kind:RuleKind;open:boolean;onToggle:()=>void}) {
  if (kind === "fss-bio-rule") return <details className="chat-library-more">
    <summary>{passage.title} · HWP {passage.page}쪽</summary>
    {passage.tableUnit && <p>원문 표 단위 · {passage.tableUnit}</p>}
    {passage.tableHeaders?.map((row,index)=><p key={index}>{row.filter(Boolean).join(" · ")}</p>)}
    {!passage.tableHeaders && <blockquote className="chat-rule-excerpt">{passage.text}</blockquote>}
    {passage.previewUrl && fssHwpPreview.test(passage.previewUrl) &&
      <a href={passage.previewUrl} target="_blank" rel="noopener noreferrer">HWP {passage.page}쪽 강조 보기 ↗</a>}
  </details>;
  if (kind === "statutory-rule") return <div className="chat-rule-topic">
    <strong>{passage.paragraph ? "제" + passage.paragraph + "항" : passage.title}</strong>
    <blockquote className="chat-rule-excerpt">{passage.text}</blockquote>
    {lawSource.test(passage.url) && <a href={passage.url} target="_blank" rel="noopener noreferrer">
      {passage.locationLevel === "paragraph" ? "원문 문단 열기 ↗" : "원문 조문 열기 ↗"}</a>}
  </div>;
  if (kind === "krx-rule") return <div className="chat-rule-topic">
    {passage.retrievalContext && <strong>{passage.retrievalContext}</strong>}
    <blockquote className="chat-rule-excerpt">{passage.text}</blockquote>
    {krxArticle.test(passage.url) && <a href={passage.url} target="_blank" rel="noopener noreferrer">해당 원문 행 보기 ↗</a>}
  </div>;
  const root = new URL("./",document.baseURI);
  const bio = kind === "bio-rule";
  const exchangePdf = bio || kind === "governance-rule";
  const canPreview = Number.isSafeInteger(passage.page) && (exchangePdf ? /^\d+$/u : /^general-\d+$/u).test(passage.documentId) && passage.pdf;
  const label = passage.kind === "pdf-table" ? passage.tableLabel ?? "표 원문" : kind === "governance-rule" ? passage.title : undefined;
  return <details className="chat-library-more">
    <summary>{passage.article && "제"+passage.article+"조 · "}{label && label+" · "}PDF {passage.page}쪽</summary>
    {!bio && (passage.kind === "pdf-table" ? <>
      {passage.tableUnit !== undefined && <p>원문 표 단위 · {passage.tableUnit || "원문 입력란"}</p>}
      {passage.tableHeaders?.map((row,index) => <p key={index}>{row.filter(Boolean).join(" · ")}</p>)}
    </> :
      <blockquote className="chat-rule-excerpt">{passage.text}</blockquote>)}
    {(exchangePdf ? kindPdf : pdf).test(passage.url) &&
      <a href={passage.url} target="_blank" rel="noopener noreferrer">공식 PDF {passage.page}쪽 열기 ↗</a>}
    {canPreview && <div className="chat-sources">
      <button type="button" className="secondary" aria-expanded={open} onClick={onToggle}>
        {open ? "원문 미리보기 닫기" : "원문 " + passage.page + "쪽 미리보기"}
      </button>
    </div>}
    {canPreview && open && <Suspense fallback={<p role="status">검증한 PDF를 여는 중입니다.</p>}>
      <PdfDocument rawUrl={new URL("api/" + kind + "-pdf/" + passage.documentId,root).href}
        assetBase={new URL("vendor/",root).href} fitWidth
        citation={{page_index:passage.page!-1,page_count:canPreview.pageCount,width:canPreview.width,
          height:canPreview.height,boxes:canPreview.boxes}}/>
    </Suspense>}
  </details>;
}

function BioPassages({passages,preview,setPreview}: {
  passages:RulePassage[]; preview?:string; setPreview:(id:string | undefined)=>void;
}) {
  const groups = new Map<string,RulePassage[]>();
  for (const passage of passages) {
    const rows = groups.get(passage.title) ?? [];
    rows.push(passage);
    groups.set(passage.title,rows);
  }
  return [...groups].map(([title,rows]) => <div className="chat-rule-topic" key={title}>
    <h4>{title}</h4><p>{rows[0].text}</p>
    {rows[0].draftChecklist && <p><strong>작성 점검</strong> · {rows[0].draftChecklist}</p>}
    {[...rows].sort((a,b) => (a.page ?? 0) - (b.page ?? 0)).map(passage => <RuleExcerpt passage={passage} kind="bio-rule" key={passage.id}
      open={preview===passage.id} onToggle={() => setPreview(preview===passage.id ? undefined : passage.id)}/>)}
  </div>);
}

export default function FormRuleAnswer({question,kind}: {question:string;kind:RuleKind}) {
  const [result,setResult] = useState<RuleResult>();
  const [failed,setFailed] = useState(false);
  const [preview,setPreview] = useState<string>();
  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal,AbortSignal.timeout(15_000)]);
    const endpoint = new URL("api/" + kind + "-search",new URL("./",document.baseURI));
    fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({question}),signal})
      .then(async response => {
        if (!response.ok) throw new Error("form_rule_search_unavailable");
        const data = await response.json() as RuleResult;
        if (!Array.isArray(data?.editions) || !Array.isArray(data.passages) || data.passages.length > 20)
          throw new Error("form_rule_result_invalid");
        if (!controller.signal.aborted) setResult(data);
      }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  },[question,kind]);
  const bio = kind === "bio-rule";
  const fssBio = kind === "fss-bio-rule";
  const governance = kind === "governance-rule";
  const law = kind === "statutory-rule";
  const exchange = kind === "krx-rule";

  return <div className="chat-turn">
    <p className="chat-question" aria-label="입력한 질문">{question}</p>
    <article className="chat-answer" aria-labelledby="chat-library-title">
      <div className="chat-decision chat-rule-answer" data-level="review">
        <h2 id="chat-library-title">{exchange ? "KRX 공시규정·시행세칙" : law ? "법령·고시 원문" : bio ? "KRX 제약·바이오 포괄공시 가이드라인" : fssBio ? "금감원 제약·바이오 정기보고서 공시 모범사례" : governance ? "KRX 기업지배구조보고서 가이드라인" : "금감원 기업공시서식 작성기준"}</h2>
        {failed ? <p>미확인 · 규정 검색을 완료하지 못했습니다. {!law && !exchange &&
          <a href={bio ? "#rules-bio-krx" : fssBio ? "#rules-bio" : governance ? "#rules-governance" : "#rules-form-revisions"}>확인된 판본 열기</a>}</p>
          : !result ? <p role="status">조회일에 적용되는 자료와 원문 위치를 검색하고 있습니다.</p> : <>
            <p>조회 기준일 {result.asOf} · 공식 자료 확인일 {result.checkedThrough}</p>
            {result.state !== "evidence" && result.state !== "headings_only" ?
              <p>미확인 · {statuses[result.state] ?? "적용 조항을 확인하지 못했습니다."}</p> : <>
              {result.refresh === "previous" && <p>검색 갱신이 지연되어 마지막 정상 인덱스를 조회했습니다.</p>}
              {result.editions.map(edition => <section key={edition.id} aria-label={edition.effectiveOn ? edition.effectiveOn + " 시행본" : (fssBio ? "금감원" : "KIND") + " 게시본"}>
                <h3>{edition.title && edition.title+" · "}{edition.effectiveOn ? edition.effectiveOn + (edition.future ? " 시행 예정" : " 시행본") : (fssBio ? "" : "KIND ") + edition.publishedOn + " 게시본"}</h3>
                <p>{edition.effectiveOn ? (law ? "공포·고시일 " : "기관 게시일 ") + edition.publishedOn : "별도 시행일 미확인"}
                  {edition.number && " · 제" + edition.number + "호"}
                  {(exchange ? edition.noticeUrl===krxPortal : law ? lawSource.test(edition.noticeUrl) || fscNotice.test(edition.noticeUrl) : fssBio ? edition.noticeUrl===fssBioNotice : (bio || governance ? kindNotice : notice).test(edition.noticeUrl)) &&
                    <> · <a href={edition.noticeUrl} target="_blank" rel="noopener noreferrer">{exchange ? "KRX 법무포털" : law ? "공식 판본" : bio || governance ? "KRX 공지" : "금감원 공지"} 열기 ↗</a></>}
                  {exchange && edition.originalUrl && krxOriginal.test(edition.originalUrl) &&
                    <> · <a href={edition.originalUrl}>검증한 공식 HWP 내려받기</a></>}
                  {governance && edition.revisionUrl && kindPdf.test(edition.revisionUrl+"#page=1") &&
                    <> · <a href={edition.revisionUrl} target="_blank" rel="noopener noreferrer">개정 내용 PDF ↗</a></>}
                  {fssBio && edition.originalUrl && fssHwp.test(edition.originalUrl) &&
                    <> · <a href={edition.originalUrl} target="_blank" rel="noopener noreferrer">금감원 공식 HWP 내려받기 ↗</a></>}</p>
                {governance && <p>시행일 이후 제출하는 유가증권시장 기업지배구조보고서에 적용합니다.</p>}
                {edition.articles.map(({code,page,endPage,change,url,title,state}) => <div key={code}>
                  <p><strong>{state === "heading" ? "제"+code+"조 · "+title : title ?? "제"+code+"조"}</strong>{page !== undefined && " · PDF " + (page === endPage ? page : page + "–" + endPage) + "쪽"}
                    {change === "introduced" && " · 이 판본에서 신설"}
                    {change === "revised" && " · 직전 검증판과 본문 변경"}
                    {change === "same" && " · 직전 검증판과 본문 동일"}
                    {state === "heading" && " · 제목과 원문 위치 확인 · 본문 검토 미확인"}
                    {(exchange ? krxArticle : law ? lawSource : pdf).test(url) && <> · <a href={url} target="_blank" rel="noopener noreferrer">해당 조항 열기 ↗</a></>}</p>
                </div>)}
                {result.missing?.filter(item => item.editionId === edition.id).map(item => <p key={JSON.stringify(item)}>
                  미확인 · 제{item.article}조{item.paragraph ? " 제"+item.paragraph+"항" : ""}{item.item ? " 제"+item.item+"호" : ""}
                  {item.subitem ? " "+item.subitem+"목" : ""}{item.section ? " ("+item.section+")" : ""}</p>)}
                {bio ? <BioPassages passages={result.passages.filter(item => item.documentId === edition.id && item.selected)}
                  preview={preview} setPreview={setPreview}/> : result.passages.filter(item => item.documentId === edition.id && item.selected).map(passage =>
                  <RuleExcerpt passage={passage} kind={kind} key={passage.id} open={preview === passage.id}
                    onToggle={() => setPreview(current => current === passage.id ? undefined : passage.id)}/>)}
              </section>)}
              {result.passages.length > 0 && <details className="chat-library-more treasury-workflow-trace">
                <summary>검색 후보 · {result.passages.length}개</summary>
                <ol>{result.passages.map(passage => <li key={passage.id}>
                  {passage.title}{passage.page !== undefined && (fssBio ? " · HWP " : " · PDF ") + passage.page + "쪽"} · {passage.selected ? "선택" : "후보"}
                </li>)}</ol>
              </details>}
            </>}
          </>}
      </div>
    </article>
  </div>;
}
