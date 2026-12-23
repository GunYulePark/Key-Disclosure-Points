import { useEffect, useState } from "react";
import { ArrowUpRight, Search, LayoutDashboard, Library, BookOpen, Radio, ChevronRight, X, Download, ShieldCheck, FileText, CircleAlert, RotateCw, Menu, History, Scale } from "lucide-react";
import data from "./snapshot.json";
import additionalFindings from "./additional-findings.json";
import FindingEvidence from "./FindingEvidence";
import CaseFollowups, { isCaseFinding } from "./CaseFollowups";
import legalCases from "./legal-cases.json";
import { contextById, currentFindings, findIssue, historicalFindings, searchableFinding, type Finding } from "./finding-evidence";
import TreasuryReview from "./TreasuryReview";
import PeriodReview from "./PeriodReview";
import RuleReviews from "./RuleReviews";
import PdfIntake from "./PdfIntake";
import CommercialActReview from "./CommercialActReview";
import {parseOperations,type OperationState} from "./operations-types";

const titles: Record<string, [string, string]> = {
  issues: ["우선 점검", "공시 점검"], history: ["과거 점검", "과거 점검 이력"], archive: ["공시 보관함", "공시 목록"],
  followups: ["사건 추적", "사건 추적"], rules: ["공통 기준", "공통 기준"],
  "commercial-act": ["상법 개정 검토", "상법 개정 검토"], files: ["규정 파일 추가", "규정 파일"], sources: ["출처 현황", "출처"],
};
const companies: Record<string,string> = { all: "전체 회사", ckd: "종근당", hold: "종근당홀딩스", kb: "경보제약" };
const ruleNotes: Record<string,string> = {
  FORMAT_CURRENT: "현행 편집본으로 보관합니다. 9월 개정의 공모펀드 항목을 세 회사의 필수 수정으로 일괄 적용하지 않습니다.",
  FORMAT_PREVIOUS: "종속회사 등 중복상장 관련 항목입니다. 해당 상장·신고 사건이 있을 때 적용조건을 검토합니다.",
  TREASURY_ATTACHMENT: "종근당 3분기 본문은 자기주식 626,712주·4.54%와 EB 주석을 반영했습니다. 종전 반기 예외 지적과 분기 첨부 조건을 구분하세요. PDF 본문·신구조문·별지서식과 실제 공시를 대조한 회사별 적용사항을 확인합니다.",
  INDEPENDENT_DIRECTOR_LABEL: "작성 서식 버전과 독립이사 관련 용어를 점검합니다. 회사별 적용과 규정 원문 대조가 남아 있습니다.",
  BIO_GUIDANCE: "규정 근거는 기존 PDF·8월 모범사례 대조 기록입니다. 2026년 3분기 회사별 표·ID 반영을 재확인했습니다. 이력관리 3년·고유 ID·1년 이상 지연·목표시장·계약 조건을 회사별로 확인합니다.",
};
function download(name: string, value: unknown) {
  const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:"application/json;charset=utf-8"}));
  const a=document.createElement("a");a.href=url;a.download=name;a.click();URL.revokeObjectURL(url);
}
function FactView({ f }: { f: Finding }) {
  if(f.id === "CKD-OWNERSHIP") { const fact=f.facts as any;return <><div className="comparison"><div><small>직전 · 합산 보유</small><b>5,542,063주</b><span>40.15%</span></div><ChevronRight size={20}/><div><small>이번 · 합산 보유</small><b>5,542,063주</b><span>40.15% · 합계 불변</span></div></div><div className="table-scroll"><table><thead><tr><th>성명</th><th>변경 전</th><th>증감</th><th>변경 후</th></tr></thead><tbody>{fact.changes.map((c:any)=><tr key={c.name}><td>{c.name}</td><td>{c.before.toLocaleString()}</td><td className={c.delta<0?"red":"teal"}>{c.delta>0?"+":""}{c.delta.toLocaleString()}</td><td>{c.after.toLocaleString()}</td></tr>)}</tbody></table></div><p className="hint">거래일 2026.10.02 · 6월 말·9월 말 이후의 변동입니다.</p></>; }
  return null;
}

export default function Desk() {
  const [tab,setTab]=useState("issues"),[company,setCompany]=useState("all"),[q,setQ]=useState(""),[priority,setPriority]=useState("all"),[onlyCandidates,setOnlyCandidates]=useState(false),[from,setFrom]=useState(""),[to,setTo]=useState(""),[page,setPage]=useState(1);
  const [selected,setSelected]=useState<Finding|null>(null),[navOpen,setNavOpen]=useState(false);
  const [operations,setOperations]=useState<OperationState|null>(null);
  async function loadOperations(){try{const r=await fetch(new URL('./data/operations.json',document.baseURI),{cache:'no-store'});if(!r.ok)throw Error();setOperations(parseOperations(await r.json()));}catch{/* Keep the reviewed snapshot and last loaded filing list. */}}
  useEffect(()=>{void loadOperations();},[]);

  useEffect(()=>{
    const followHash=()=>{
      const hash=window.location.hash;
      if(hash.startsWith('#finding=')){
        let id: string;
        try{id=decodeURIComponent(hash.slice(9));}catch{return;}
        const finding=findIssue(id);
        if(finding){setTab(currentFindings.includes(finding)?'issues':'history');setSelected(finding);}
        return;
      }
      if(hash.toLowerCase().startsWith('#operations'))window.history.replaceState(null,'','#issues');
      const next=window.location.hash.slice(1);
      setTab(next.startsWith('rules-')?'rules':Object.hasOwn(titles,next)?next:'issues');
      setSelected(null);
      reset();
    };
    followHash();window.addEventListener('hashchange',followHash);
    return()=>window.removeEventListener('hashchange',followHash);
  },[]);
  useEffect(()=>{if(tab==='rules'&&window.location.hash.startsWith('#rules-'))document.getElementById(window.location.hash.slice(1))?.scrollIntoView({block:'start'});},[tab]);
  useEffect(()=>{setPage(1);},[company,q,from,to]);
  useEffect(()=>{
    if(!selected)return;
    const before=document.body.style.overflow,focused=document.activeElement as HTMLElement|null;
    document.body.style.overflow="hidden";
    const listener=(e:KeyboardEvent)=>{
      if(e.key==="Escape")closeDetail();
      if(e.key==="Tab"){
        const items=Array.from(document.querySelectorAll<HTMLElement>('.detail-panel button, .detail-panel a, .detail-panel summary')).filter(el=>el.getClientRects().length);
        const first=items[0],last=items[items.length-1];
        if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}
        else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}
      }
    };
    document.addEventListener("keydown",listener);
    return()=>{document.body.style.overflow=before;document.removeEventListener("keydown",listener);focused?.focus();};
  },[selected]);
  function openDetail(finding:Finding){
    if(tab!=="followups")setTab(currentFindings.includes(finding)?"issues":"history");
    setSelected(finding);
    window.history.replaceState(null,"",`#finding=${encodeURIComponent(finding.id)}`);
  }
  function closeDetail(){
    setSelected(null);
    window.history.replaceState(null,"","#"+tab);
  }
  const text=q.trim().toLowerCase();
  const issuePool=tab==="history"?historicalFindings:currentFindings;
  const issues=issuePool.filter(f=>(company==="all"||f.company_id===company)&&(priority==="all"||f.priority===priority)&&(!onlyCandidates||f.candidate)&&(!from||f.date>=from)&&(!to||f.date<=to)&&(!text||`${companies[f.company_id]} ${searchableFinding(f)}`.includes(text)));
  const allFilings=[...new Map([...data.filings,...(operations?.filings||[])].map(f=>[f.receipt_no,f])).values()];
  const filings=allFilings.filter(f=>(company==="all"||f.company_id===company)&&(!from||f.received_date>=from)&&(!to||f.received_date<=to)&&(!text||[f.title,f.receipt_no,f.filer,companies[f.company_id]].join(" ").toLowerCase().includes(text))).sort((a,b)=>b.received_date.localeCompare(a.received_date)||b.receipt_no.localeCompare(a.receipt_no));
  const scopeIssues=data.findings.filter(f=>company==="all"||f.company_id===company);
  function reset(){setQ("");setPriority("all");setOnlyCandidates(false);setFrom("");setTo("");}
  const nav=(t:string)=>{setTab(t);setSelected(null);reset();setNavOpen(false);window.history.replaceState(null,"","#"+t);if(t==="commercial-act")window.scrollTo(0,0);};
  return <div className="app-shell">
    <aside className={`sidebar ${navOpen?"is-open":""}`}>
      <a className="brand" href="./" aria-label="공시 검토실 홈"><span className="brand-symbol"><FileText size={22}/></span><span>공시 검토실</span></a>
      <div className="workspace"><span className="workspace-icon">CK</span><div>종근당 계열 공시</div><ShieldCheck size={15}/></div>
      <p className="nav-label">메뉴</p>
      <nav aria-label="주 메뉴">{[{id:"issues",icon:LayoutDashboard,count:currentFindings.length},{id:"history",icon:History,count:historicalFindings.length},{id:"followups",icon:Scale,count:legalCases.length},{id:"archive",icon:Library,count:allFilings.length},{id:"rules",icon:BookOpen,count:data.rules.length},{id:"commercial-act",icon:FileText,count:undefined},{id:"files",icon:FileText,count:undefined},{id:"sources",icon:Radio,count:data.sources.length}].map(n=><button key={n.id} className={`nav-item ${n.id==="commercial-act"?"commercial-act-menu":""} ${tab===n.id?"active":""}`} onClick={()=>nav(n.id)} aria-current={tab===n.id?"page":undefined}><n.icon size={18}/><span>{titles[n.id][0]}</span><em>{n.count}</em></button>)}</nav>
      <p className="nav-label">대상 회사</p><div className="company-list">{Object.entries(companies).filter(([id])=>id!=="all").map(([id,name])=><button key={id} onClick={()=>{setCompany(id);nav(tab==="history"?"history":"issues");}}><i className={`company-dot ${id}`}/>{name}<ChevronRight size={14}/></button>)}</div>
    </aside>
    <div className="main-shell"><header className="topbar"><div><button className="mobile-menu icon-btn" onClick={()=>setNavOpen(!navOpen)} aria-label="메뉴 열기"><Menu size={20}/></button><b>{titles[tab][0]}</b></div></header>
    <main><div className="page-heading"><div><h1>{titles[tab][1]}</h1></div>{tab!=="commercial-act"&&<button className="secondary" onClick={()=>download(`공시검토실_${data.asOf}.json`,{snapshot:data,additionalFindings,findingContext:contextById,legalCases,caseFollowups:operations?.caseFollowups,exportedAt:new Date().toISOString()})}><Download size={16}/>자료 내보내기</button>}</div>
    {tab==="commercial-act"&&<CommercialActReview/>}
    {(tab==="issues"||tab==="history"||tab==="archive")&&<div className="company-tabs" aria-label="회사 필터">{Object.entries(companies).map(([id,name])=><button key={id} onClick={()=>setCompany(id)} className={company===id?"selected":""}>{name}<span>{(tab==="archive"?allFilings:issuePool).filter(f=>id==="all"||f.company_id===id).length}</span></button>)}</div>}
    {(tab==="issues"||tab==="rules")&&<PeriodReview operations={operations}/>}
    {tab==="issues"&&<div className="metrics"><div><span>우선 점검 <i className="metric-dot"/></span><b>{scopeIssues.filter(f=>f.priority==="P1").length}<small>건</small></b><p>P1 · 제출본 확정 전 확인</p></div><div><span>정정 검토 후보</span><b>{scopeIssues.filter(f=>f.candidate).length}<small>건</small></b><p>추가 정정 필요는 미확정</p></div><div><span>공시 보관함</span><b>{allFilings.filter(f=>company==="all"||f.company_id===company).length}<small>건</small></b><p>정정 포함 · 공식 검색 목록</p></div></div>}
    {(tab==="issues"||tab==="history")&&<>
      <div className="section-heading"><div><h2>{tab==="history"?"선정 과거 사례":"회사별 점검 목록"} <span>{issues.length}</span></h2><p>{tab==="history"?"공시 시점의 사실과 당시 검토 범위를 확인합니다.":"P1 우선 점검 · P2 일반 점검 / 중요도와 정정 필요성은 별도 판단합니다."}</p></div><button className={`candidate-toggle ${onlyCandidates?"on":""}`} onClick={()=>setOnlyCandidates(!onlyCandidates)} aria-pressed={onlyCandidates}><CircleAlert size={15}/>정정 검토 후보만</button></div>
      <div className="filterbar">
        <label className="search"><Search size={17}/><input aria-label="점검 항목 검색" value={q} onChange={e=>setQ(e.target.value)} placeholder="제목, 원문 근거, 접수번호 검색"/></label>
        {tab==="history"&&<>
          <label className="date-label">시작<input aria-label="점검 시작일" type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label>
          <label className="date-label">종료<input aria-label="점검 종료일" type="date" value={to} onChange={e=>setTo(e.target.value)}/></label>
        </>}
        <select aria-label="중요도" value={priority} onChange={e=>setPriority(e.target.value)}><option value="all">모든 중요도</option><option value="P1">P1 우선 점검</option><option value="P2">P2 일반 점검</option></select>
        <button className="icon-btn" onClick={reset} aria-label="필터 초기화"><RotateCw size={16}/></button>
      </div>
      <div className="issue-list">{issues.map(f=><button className="issue-row" key={f.id} onClick={()=>openDetail(f)}><span className={`priority ${f.priority}`}>{f.priority}</span><div className="issue-main"><div className="issue-meta"><span className="company-name">{companies[f.company_id]}</span><span>{f.date.replaceAll("-",".")}</span>{f.candidate&&<span className="correction-chip">정정 검토 후보</span>}</div><h3>{f.title}</h3><p>{contextById[f.id]?.conclusion??f.instructions}</p><div className="issue-foot"><span><FileText size={12}/>{f.evidence.length}개 근거</span><span>{f.action_type||"검토"}</span></div></div><div className="issue-side"><ChevronRight size={19}/></div></button>)}{issues.length===0&&<div className="empty"><Search size={28}/><h3>조건에 맞는 점검 항목이 없습니다.</h3><button className="secondary" onClick={reset}>필터 초기화</button></div>}</div></>}
    {tab==="archive"&&<><div className="archive-summary"><Library size={24}/><div><b>공식 공시 누적 목록</b><p>2026.01.01부터 정정 포함 {allFilings.length}건 · 목록 수집과 전체 본문 검토는 별개입니다.</p></div><span>{filings.length}건 표시</span></div><div className="filterbar"><label className="search"><Search size={17}/><input aria-label="공시 검색" value={q} onChange={e=>setQ(e.target.value)} placeholder="보고서명, 접수번호 검색"/></label><label className="date-label">시작<input aria-label="시작일" type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label><label className="date-label">종료<input aria-label="종료일" type="date" value={to} onChange={e=>setTo(e.target.value)}/></label><button className="icon-btn" onClick={reset} aria-label="검색 초기화"><RotateCw size={16}/></button></div><div className="table-scroll archive-table"><table><thead><tr><th>접수일</th><th>회사</th><th>공시명</th><th>접수번호</th><th>원문</th></tr></thead><tbody>{filings.slice((page-1)*15,page*15).map(f=><tr key={f.receipt_no}><td>{f.received_date.replaceAll("-",".")}</td><td>{companies[f.company_id]}</td><td><b>{f.title}</b></td><td className="mono">{f.receipt_no}</td><td><a href={f.url} target="_blank" rel="noopener noreferrer" aria-label={`${f.title} DART 원문 열기`}><ArrowUpRight size={18}/></a></td></tr>)}</tbody></table>{!filings.length&&<div className="empty">조건에 맞는 공시가 없습니다.</div>}</div><div className="pagination"><span>{filings.length}건 중 {filings.length?((page-1)*15+1):0}–{Math.min(page*15,filings.length)}</span><div><button disabled={page===1} onClick={()=>setPage(p=>p-1)}>이전</button><span>{page} / {Math.max(1,Math.ceil(filings.length/15))}</span><button disabled={page*15>=filings.length} onClick={()=>setPage(p=>p+1)}>다음</button></div></div></>}
    {tab==="files"&&<PdfIntake/>}
    {tab==="followups"&&<CaseFollowups operations={operations} onSelect={openDetail}/>}
    {tab==="rules"&&<><RuleReviews/><div className="section-heading"><div><h2>보편 · 공통 적용 검토</h2><p>법령·공시서식과 회사별 적용사항</p></div></div><div className="rule-grid">{data.rules.map((r,i)=><article className={`rule-card ${r.id==="TREASURY_ATTACHMENT"?"treasury-featured":""}`} id={r.id==="TREASURY_ATTACHMENT"?"rules-treasury":"rules-"+r.id.toLowerCase()} key={r.id}><div className="rule-top"><span>0{i+1}</span><BookOpen size={21}/></div><h3>{r.title}</h3><p>{ruleNotes[r.id]}</p>{r.id==="TREASURY_ATTACHMENT"&&<TreasuryReview/>}<div className="rule-card-foot"><span>{(r as any).effective_date?`시행 ${(r as any).effective_date}`:"선정 자료 확인"}</span><a href={r.notice_url} target="_blank" rel="noopener noreferrer">공식 안내 <ArrowUpRight size={15}/></a></div></article>)}</div></>}
    {tab==="sources"&&<><div className="section-heading"><div><h2>공식 출처 12개 경로</h2><p>기준일 당시 접근 결과입니다. 운영 수집기의 실시간 정상 상태를 나타내지 않습니다.</p></div></div><div className="source-grid">{data.sources.map(s=><article className="source-card" key={s.id}><div><Radio size={18}/><span className={/timeout|login_required|not_validated|not_configured/.test(s.verification_status)?"source-limited":"source-checked"}>{s.id==="OPENDART"?"API 미연결":s.id==="KRX_RULES"?"접근 시간초과":s.id==="KLCA_LAWS"?"상세 로그인 필요":s.id==="LAW_CENTER"?"본문 미검증":"선정 범위 확인"}</span></div><h3>{s.name}</h3><p>{s.note}</p><a href={s.url} target="_blank" rel="noopener noreferrer">공식 사이트 <ArrowUpRight size={15}/></a></article>)}</div></>}
    </main></div>
    {selected&&<div className="detail-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)closeDetail();}}>
      <section key={selected.id} className="detail-panel" role="dialog" aria-modal="true" aria-labelledby="detail-title">
        <div className="detail-top"><span>점검 상세 <ChevronRight size={14}/><span className="mono">{selected.id}</span></span><button onClick={closeDetail} className="icon-btn" aria-label="상세 닫기" autoFocus><X size={22}/></button></div>
        <div className="detail-content">
          <div className="detail-badges"><span className={`priority ${selected.priority}`}>{selected.priority}</span><span>{companies[selected.company_id]}</span>{tab==="history"&&<span>과거 점검</span>}</div>
          <h2 id="detail-title">{selected.title}</h2>
          <p className="detail-date">공시 근거일 <time dateTime={selected.date}>{selected.date}</time></p>
          {isCaseFinding(selected.id)&&<a className="case-finding-link" href="#followups">사건 추적에서 전체 경과 보기 <ArrowUpRight size={13}/></a>}
          <FindingEvidence finding={selected} onSelect={openDetail}/>
          <div className="action-box finding-action"><span>작성자가 확인할 내용</span><p>{selected.instructions}</p></div>
          {selected.id==="CKD-OWNERSHIP"&&<FactView f={selected}/>}
          <div className="decision-note"><CircleAlert size={16}/><div><b>{selected.correction_status}</b></div></div>
        </div>
      </section>
    </div>}
  </div>;
}
