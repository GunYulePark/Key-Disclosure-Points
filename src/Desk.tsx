import {EvidencePreviewScope, EvidenceToggle} from "./EvidencePreview";
import { lazy, Suspense, useEffect, useState } from "react";
import { ArrowUpRight, Search, LayoutDashboard, Library, BookOpen, Radio, ChevronRight, X, Download, Check, ShieldCheck, FileText, CircleAlert, RotateCw, Menu, ClipboardList, MessagesSquare, FileDiff } from "lucide-react";
import data from "./snapshot.json";
import TreasuryReview from "./TreasuryReview";
import PeriodReview from "./PeriodReview";
import RuleReviews from "./RuleReviews";
import PdfIntake from "./PdfIntake";
import DisclosureCases from "./DisclosureCases";
import DisclosureChanges from "./DisclosureChanges";
import CompanyPreparation from "./CompanyPreparation";
import CommonRuleGuide, {commonRuleCount} from "./CommonRuleGuide";
import DisclosureChat from "./DisclosureChat";
import CommercialActReview from "./CommercialActReview";
import disclosureCases from "./disclosure-cases.json";
import companyPreparation from "./company-preparation.json";
import commonRuleGuide from "./common-rule-guide.json";
import ruleReviews from "./rule-reviews.json";
import {parseOperations,type OperationState} from "./operations-types";

declare const __KDP_CENTRAL_PREVIEW__: boolean;
declare const __KDP_MERGER_RAG_PREVIEW__: boolean;
const MergerRagPilot = __KDP_MERGER_RAG_PREVIEW__ ? lazy(() => import("./MergerRagPilot")) : null;

type Finding = typeof data.findings[number] | typeof data.historicalFindings[number];
const companies: Record<string,string> = { all: "전체 회사", ckd: "종근당", hold: "종근당홀딩스", kb: "경보제약" };
const tabs = {
  issues: { label: "우선 점검", title: "공시 점검", icon: LayoutDashboard },
  chat: { label: "공시 챗봇", title: "공시 챗봇", icon: MessagesSquare },
  changes: { label: "공시 변경 사례", title: "공시 변경 사례", icon: FileDiff },
  archive: { label: "공시 보관함", title: "공시 목록", icon: Library },
  rules: { label: "공통 기준", title: "공통 기준", icon: BookOpen },
  "commercial-act": { label: "상법 개정 검토", title: "상법 개정 검토", icon: FileText },
  cases: { label: "공시 반영 사례", title: "공시 반영 사례", icon: ClipboardList },
  prepare: { label: "회사별 준비사항", title: "회사별 준비사항", icon: ShieldCheck },
  files: { label: "규정 자료 접수", title: "규정 자료 접수", icon: FileText },
  sources: { label: "출처 현황", title: "출처", icon: Radio },
};
type Tab = keyof typeof tabs;
const relatedCaseByFinding: Record<string, string | undefined> = {
  "CKD-Q3-TREASURY": "treasury",
  "HOLD-Q3-TREASURY": "treasury",
  "CKD-TREASURY-EXEMPTION": "treasury",
  "CKD-Q3-BIO-REVIEW": "bio",
  "HOLD-Q3-BIO-REVIEW": "bio",
  "KB-Q3-BIO-REVIEW": "bio",
};

const evidenceRegionLabels: Record<string, string> = {
  attachment_image: "추가 첨부 이미지",
  correction_summary: "정정 요약",
  rule_document: "규정·첨부 문서",
  rule_pdf: "규정·서식 PDF",
};

function tabFromHash(hash: string): Tab | undefined {
  if (hash === "#history") return "archive";
  if (hash.startsWith("#rules")) return "rules";
  if (hash === "#cases" || hash.startsWith("#cases-")) return "cases";
  if (hash.startsWith("#changes-")) return "changes";
  const name = hash.slice(1);
  return Object.hasOwn(tabs, name) ? name as Tab : undefined;
}
const ruleNotes: Record<string,string> = {
  FORMAT_CURRENT: "합병 등 조직개편의 가액과 비율, 외부평가, 이사회 의견서와 이해관계 기재 방식이 개정됐습니다. 실제 적용 판본과 로컬 검색 범위는 위 적재 현황에서 확인합니다.",
  FORMAT_0930: "9월 개정은 공모펀드 간이투자설명서의 핵심위험 안내에 관한 판본입니다. 해당 서식 검토 이력에서 사용합니다.",
  FORMAT_PREVIOUS: "종속회사 등 중복상장 관련 항목입니다. 해당 상장·신고 사건이 있을 때 적용조건을 검토합니다.",
  TREASURY_ATTACHMENT: "종근당 3분기 본문은 자기주식 626,712주·4.54%와 EB 주석을 반영했습니다. 종전 반기 예외 지적과 분기 첨부 조건을 구분하세요. PDF 본문·신구조문·별지서식과 실제 공시를 대조한 회사별 적용사항을 확인합니다.",
  INDEPENDENT_DIRECTOR_LABEL: "2026년 7월 23일 시행된 상법 개정에 따라 작성 서식 용어를 확인합니다. 일반 상장회사의 독립이사는 원칙적으로 이사 총수의 3분의 1 이상이며, 인원 요건의 유예와 회사별 예외를 대조합니다.",
  BIO_GUIDANCE: "12월 거래소 수시공시 가이드라인은 임상 결과 수령, 중대한 보완 요구, 기술계약과 마일스톤을 다룹니다. 금융감독원 정기보고서 모범사례에서는 3년 이력·고유 ID·지연·목표시장·계약 조건을 확인합니다.",
};
function download(name: string, value: unknown) {
  const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:"application/json;charset=utf-8"}));
  const a=document.createElement("a");a.href=url;a.download=name;a.click();URL.revokeObjectURL(url);
}
function FactView({ f }: { f: Finding }) {
  if(f.id.endsWith("-BIO-REVIEW"))return <RuleReviews compact/>;
  if(f.id === "CKD-OWNERSHIP") { const fact=f.facts as any;return <><div className="comparison"><div><small>직전 · 합산 보유</small><b>5,542,063주</b><span>40.15%</span></div><ChevronRight size={20}/><div><small>이번 · 합산 보유</small><b>5,542,063주</b><span>40.15% · 합계 불변</span></div></div><div className="table-scroll"><table><thead><tr><th>성명</th><th>변경 전</th><th>증감</th><th>변경 후</th></tr></thead><tbody>{fact.changes.map((c:any)=><tr key={c.name}><td>{c.name}</td><td>{c.before.toLocaleString()}</td><td className={c.delta<0?"red":"teal"}>{c.delta>0?"+":""}{c.delta.toLocaleString()}</td><td>{c.after.toLocaleString()}</td></tr>)}</tbody></table></div><p className="hint">거래일 2026.10.02 · 6월 말·9월 말 이후의 변동입니다.</p></>; }
  const pairs: Record<string,string[]> = {
    "CKD-TREASURY-EXEMPTION":["종근당 반기보고서의 생략 근거","현행 서식의 작성 조건","EB 처분간주 0% · 1% 미만","미교환 EB 주식도 별도 행 포함"],
    "HOLD-BASELINE":["2026.08.14 최초본","2026.10.12 정정본","최초 첨부 미확인","정정표에 미첨부 → 첨부 기재"],
    "HOLD-TOTAL":["요약표 보통주","상세표 합계 행","249,303주","보통주 ‘-’ / 우선주 249,303주"],
    "HOLD-DATE":["권리행사 기간 · 추가 첨부","본문 계속보유 사유","2030.09.23","2030.09.30"],
    "HOLD-YEAR":["확인한 표기 ①","확인한 표기 ②","202년 10월","202년 12월"],
    "KB-FOLLOWUP":["2026.08.31","2026.09.30","항소 · 집행정지 신청 예정","집행정지 인용 · 본안 추적"],
    "HOLD-KB-FOLLOWUP":["2026.08.31","2026.09.30","항소 · 집행정지 신청 예정","집행정지 인용 · 본안 추적"],
  };
  const p=pairs[f.id];if(!p)return <p className="hint">아래 원문 근거와 작성자 점검사항을 확인합니다.</p>;return <><div className="comparison"><div><small>{p[0]}</small><b>{p[2]}</b></div><ChevronRight size={20}/><div><small>{p[1]}</small><b>{p[3]}</b></div></div>{f.id.includes("FOLLOWUP")&&<p className="hint">종료 조건: 항소심 본안 판결 선고일 + 30일. 판결일·종료일은 미확인입니다.</p>}{f.id==="HOLD-BASELINE"&&<p className="hint">요약표 보통주 249,303주는 전후 동일합니다. 새로운 거래 발생으로 해석하지 않습니다.</p>}{f.id==="CKD-TREASURY-EXEMPTION"&&<><p className="hint">종근당 626,712주(표상 4.54%)의 기준일별 미교환 잔량을 대조합니다. 반기·사업보고서 작성 대상과 분기 첨부 생략은 별도입니다.</p><TreasuryReview/></>}</>;
}

export default function Desk() {
  const [tab,setTab]=useState<Tab>(()=>tabFromHash(window.location.hash)??"issues"),[company,setCompany]=useState("all"),[q,setQ]=useState(""),[priority,setPriority]=useState("all"),[onlyCandidates,setOnlyCandidates]=useState(false),[from,setFrom]=useState(""),[to,setTo]=useState(""),[page,setPage]=useState(1);
  const [selected,setSelected]=useState<Finding|null>(null),[navOpen,setNavOpen]=useState(false);
  const [operations,setOperations]=useState<OperationState|null>(null);
  async function loadOperations(){try{const r=await fetch(new URL('./data/operations.json',document.baseURI),{cache:'no-store'});if(!r.ok)throw Error();setOperations(parseOperations(await r.json()));}catch{/* Keep the reviewed snapshot and last loaded filing list. */}}
  useEffect(()=>{void loadOperations();},[]);

  useEffect(()=>{
    const followHash=()=>{
      const hash=window.location.hash;
      if(hash.toLowerCase().startsWith('#operations')){
        window.history.replaceState(null,'','#issues');
        setTab('issues');
        return;
      }
      const nextTab=tabFromHash(hash);
      if(nextTab)setTab(nextTab);
    };
    followHash();window.addEventListener('hashchange',followHash);
    return()=>window.removeEventListener('hashchange',followHash);
  },[]);
  useEffect(()=>{
    const hash=window.location.hash;
    if((tab==="rules"||tab==="cases")&&hash.startsWith("#"+tab+"-")){
      document.getElementById(hash.slice(1))?.scrollIntoView({block:"start"});
    }
  },[tab]);
  useEffect(()=>{
    const followFinding=()=>{const h=window.location.hash;if(!h.startsWith('#finding='))return;let id='';try{id=decodeURIComponent(h.slice(9));}catch{return;}const f=[...data.findings,...data.historicalFindings].find(x=>x.id===id);if(f){setTab('issues');setSelected(f);}};
    followFinding();window.addEventListener('hashchange',followFinding);return()=>window.removeEventListener('hashchange',followFinding);
  },[]);
  useEffect(()=>{setPage(1);},[company,q,from,to]);
  useEffect(()=>{
    if(!selected)return;
    const before=document.body.style.overflow,focused=document.activeElement as HTMLElement|null;
    document.body.style.overflow="hidden";
    const listener=(e:KeyboardEvent)=>{
      if(e.key==="Escape")setSelected(null);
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
  function openDetail(f:Finding){setSelected(f);}
  function closeDetail(){setSelected(null);}
  const text=q.trim().toLowerCase();
  const issues=data.findings.filter(f=>(company==="all"||f.company_id===company)&&(priority==="all"||f.priority===priority)&&(!onlyCandidates||f.candidate)&&(!from||f.date>=from)&&(!to||f.date<=to)&&(!text||[f.title,f.instructions,f.id,companies[f.company_id],...f.evidence.map(e=>e.excerpt)].join(" ").toLowerCase().includes(text)));
  const allFilings=[...new Map([...data.filings,...(operations?.filings||[])].map(f=>[f.receipt_no,f])).values()];
  const filings=allFilings.filter(f=>(company==="all"||f.company_id===company)&&(!from||f.received_date>=from)&&(!to||f.received_date<=to)&&(!text||[f.title,f.receipt_no,f.filer,companies[f.company_id]].join(" ").toLowerCase().includes(text))).sort((a,b)=>b.received_date.localeCompare(a.received_date)||b.receipt_no.localeCompare(a.receipt_no));
  const scopeIssues=data.findings.filter(f=>company==="all"||f.company_id===company);
  const reset=()=>{setQ("");setPriority("all");setOnlyCandidates(false);setFrom("");setTo("");};
  const nav=(t:Tab)=>{setTab(t);reset();setNavOpen(false);if(t==="changes")window.location.hash=t;else window.history.replaceState(null,"","#"+t);if(t==="commercial-act")window.scrollTo(0,0);};
  const navCounts: Partial<Record<Tab,number>> = { issues:data.findings.length, archive:allFilings.length, rules:data.rules.length + commonRuleCount, cases:disclosureCases.length, sources:12 };
  return <div className="app-shell">
    <aside className={`sidebar ${navOpen?"is-open":""}`}>
      <a className="brand" href="./" aria-label="공시 검토실 홈"><span className="brand-symbol"><FileText size={22}/></span><span>공시 검토실</span></a>
      <div className="workspace"><span className="workspace-icon">CK</span><div>종근당 계열 공시</div><ShieldCheck size={15}/></div>
      <p className="nav-label">메뉴</p>
      <nav aria-label="주 메뉴">{(Object.keys(tabs) as Tab[]).map(id=>{
        const {label, icon: Icon} = tabs[id];
        return <button key={id} className={`nav-item ${id==="commercial-act"?"commercial-act-menu":""} ${tab===id?"active":""}`} onClick={()=>nav(id)} aria-current={tab===id?"page":undefined}><Icon size={18}/><span>{label}</span><em>{navCounts[id]}</em></button>;
      })}</nav>
      <p className="nav-label">대상 회사</p><div className="company-list">{Object.entries(companies).filter(([id])=>id!=="all").map(([id,name])=><button key={id} onClick={()=>{setCompany(id);nav("issues");}}><i className={`company-dot ${id}`}/>{name}<ChevronRight size={14}/></button>)}</div>
    </aside>
    <div className="main-shell"><header className="topbar"><div><button className="mobile-menu icon-btn" onClick={()=>setNavOpen(!navOpen)} aria-label="메뉴 열기"><Menu size={20}/></button><b>{tabs[tab].label}</b></div></header>
    <main><div className="page-heading"><div><h1>{tabs[tab].title}</h1></div>{tab!=="chat"&&tab!=="changes"&&tab!=="commercial-act"&&<button className="secondary" onClick={()=>{
      const exportedAt=new Date().toISOString();
      if(tab==="cases")download("공시_반영_사례.json",{cases:disclosureCases,exportedAt});
      else if(tab==="prepare")download("회사별_준비사항.json",{...companyPreparation,exportedAt});
      else download(`공시검토실_${data.asOf}.json`,{snapshot:data,...(tab==="rules" ? {commonRuleGuide,ruleReviews} : {}),exportedAt});
    }}><Download size={16}/>자료 내보내기</button>}</div>
    {tab==="commercial-act"&&<CommercialActReview/>}
    {tab==="chat"&&<>
      {MergerRagPilot && <Suspense fallback={<p role="status">합병 검토 화면을 여는 중입니다.</p>}><MergerRagPilot/></Suspense>}
      <DisclosureChat filings={operations?.filings}
        centralHref={__KDP_CENTRAL_PREVIEW__ ? "http://127.0.0.1:8770/#search" : undefined}/>
    </>}
    {(tab==="issues"||tab==="archive")&&<div className="company-tabs" aria-label="회사 필터">{Object.entries(companies).map(([id,name])=><button key={id} onClick={()=>setCompany(id)} className={company===id?"selected":""}>{name}<span>{tab==="archive"?allFilings.filter(f=>id==="all"||f.company_id===id).length:data.findings.filter(f=>id==="all"||f.company_id===id).length}</span></button>)}</div>}
    {tab==="rules"&&<CommonRuleGuide/>}
    {(tab==="issues"||tab==="rules")&&<PeriodReview operations={operations}/>}
    {tab==="issues"&&<><div className="metrics"><div><span>우선 점검 <i className="metric-dot"/></span><b>{scopeIssues.filter(f=>f.priority==="P1").length}<small>건</small></b><p>P1 · 제출본 확정 전 확인</p></div><div><span>정정 검토 후보</span><b>{scopeIssues.filter(f=>f.candidate).length}<small>건</small></b><p>추가 정정 필요는 미확정</p></div><div><span>공시 보관함</span><b>{allFilings.filter(f=>company==="all"||f.company_id===company).length}<small>건</small></b><p>정정 포함 · 공식 검색 목록</p></div></div>
      <div className="section-heading"><div><h2>회사별 점검 목록 <span>{issues.length}</span></h2><p>P1 우선 점검 · P2 일반 점검 / 중요도와 정정 필요성은 별도 판단합니다.</p></div><button className={`candidate-toggle ${onlyCandidates?"on":""}`} onClick={()=>setOnlyCandidates(!onlyCandidates)} aria-pressed={onlyCandidates}><CircleAlert size={15}/>정정 검토 후보만</button></div>
      <div className="filterbar"><label className="search"><Search size={17}/><input aria-label="점검 항목 검색" value={q} onChange={e=>setQ(e.target.value)} placeholder="제목, 내용, 근거로 검색"/></label><select aria-label="중요도" value={priority} onChange={e=>setPriority(e.target.value)}><option value="all">모든 중요도</option><option value="P1">P1 우선 점검</option><option value="P2">P2 일반 점검</option></select><button className="icon-btn" onClick={reset} aria-label="필터 초기화"><RotateCw size={16}/></button></div>
      <div className="issue-list">{issues.map(f=><button className="issue-row" key={f.id} onClick={()=>openDetail(f)}><span className={`priority ${f.priority}`}>{f.priority}</span><div className="issue-main"><div className="issue-meta"><span className="company-name">{companies[f.company_id]}</span><span>{f.date.replaceAll("-",".")}</span>{f.candidate&&<span className="correction-chip">정정 검토 후보</span>}</div><h3>{f.title}</h3><p>{f.instructions}</p><div className="issue-foot"><span><FileText size={12}/>{f.evidence.length}개 근거</span><span>{f.action_type||"검토"}</span></div></div><div className="issue-side"><ChevronRight size={19}/></div></button>)}{issues.length===0&&<div className="empty"><Search size={28}/><h3>조건에 맞는 점검 항목이 없습니다.</h3><button className="secondary" onClick={reset}>필터 초기화</button></div>}</div></>}
    {tab==="archive"&&<><div className="archive-summary"><Library size={24}/><div><b>공식 공시 누적 목록</b><p>2026.01.01부터 정정 포함 {allFilings.length}건 · 목록 수집과 전체 본문 검토는 별개입니다.</p></div><span>{filings.length}건 표시</span></div><div className="filterbar"><label className="search"><Search size={17}/><input aria-label="공시 검색" value={q} onChange={e=>setQ(e.target.value)} placeholder="보고서명, 접수번호 검색"/></label><label className="date-label">시작<input aria-label="시작일" type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label><label className="date-label">종료<input aria-label="종료일" type="date" value={to} onChange={e=>setTo(e.target.value)}/></label><button className="icon-btn" onClick={reset} aria-label="검색 초기화"><RotateCw size={16}/></button></div><div className="table-scroll archive-table"><table><thead><tr><th>접수일</th><th>회사</th><th>공시명</th><th>접수번호</th><th>원문</th></tr></thead><tbody>{filings.slice((page-1)*15,page*15).map(f=><tr key={f.receipt_no}><td>{f.received_date.replaceAll("-",".")}</td><td>{companies[f.company_id]}</td><td><b>{f.title}</b></td><td className="mono">{f.receipt_no}</td><td><a href={f.url} target="_blank" rel="noopener noreferrer" aria-label={`${f.title} DART 원문 열기`}><ArrowUpRight size={18}/></a></td></tr>)}</tbody></table>{!filings.length&&<div className="empty">조건에 맞는 공시가 없습니다.</div>}</div><div className="pagination"><span>{filings.length}건 중 {filings.length?((page-1)*15+1):0}–{Math.min(page*15,filings.length)}</span><div><button disabled={page===1} onClick={()=>setPage(p=>p-1)}>이전</button><span>{page} / {Math.max(1,Math.ceil(filings.length/15))}</span><button disabled={page*15>=filings.length} onClick={()=>setPage(p=>p+1)}>다음</button></div></div></>}
    {tab==="cases"&&<DisclosureCases/>}
    {tab==="changes"&&<DisclosureChanges/>}
    {tab==="prepare"&&<CompanyPreparation/>}
    {tab==="files"&&<PdfIntake candidates={operations?.queue}
      centralHref={__KDP_CENTRAL_PREVIEW__ ? "http://127.0.0.1:8770/#intake" : undefined}/>}
    {tab==="rules"&&<><RuleReviews/><div className="section-heading"><div><h2>보편 · 공통 적용 검토</h2><p>법령·공시서식과 회사별 적용사항</p></div></div><div className="rule-grid">{data.rules.map((r,i)=><article className={`rule-card ${r.id==="TREASURY_ATTACHMENT"?"treasury-featured":""}`} id={r.id==="TREASURY_ATTACHMENT"?"rules-treasury":"rules-"+r.id.toLowerCase()} key={r.id}><div className="rule-top"><span>0{i+1}</span><BookOpen size={21}/></div><h3>{r.title}</h3><p>{ruleNotes[r.id]}</p>{r.id==="TREASURY_ATTACHMENT"&&<TreasuryReview showPilot/>}<div className="rule-card-foot"><span>{(r as any).effective_date?`시행 ${(r as any).effective_date}`:"선정 자료 확인"}</span><a href={r.notice_url} target="_blank" rel="noopener noreferrer">공식 안내 <ArrowUpRight size={15}/></a></div></article>)}</div></>}
    {tab==="sources"&&<><div className="section-heading"><div><h2>공식 출처 12개 경로</h2><p>기준일 당시 접근 결과입니다. 운영 수집기의 실시간 정상 상태를 나타내지 않습니다.</p></div></div><div className="source-grid">{data.sources.map(s=><article className="source-card" key={s.id}><div><Radio size={18}/><span className={/timeout|login_required|not_validated|not_configured/.test(s.verification_status)?"source-limited":"source-checked"}>{s.id==="OPENDART"?"API 미연결":s.id==="KRX_RULES"?"접근 시간초과":s.id==="KLCA_LAWS"?"상세 로그인 필요":s.id==="LAW_CENTER"?"본문 미검증":"선정 범위 확인"}</span></div><h3>{s.name}</h3><p>{s.note}</p><a href={s.url} target="_blank" rel="noopener noreferrer">공식 사이트 <ArrowUpRight size={15}/></a></article>)}</div></>}
    </main></div>
    {selected && <div className="detail-overlay" onMouseDown={event => {
      if (event.target === event.currentTarget) closeDetail();
    }}>
      <section className="detail-panel" role="dialog" aria-modal="true" aria-labelledby="detail-title">
        <div className="detail-top">
          <span>점검 상세 <ChevronRight size={14}/><span className="mono">{selected.id}</span></span>
          <button className="icon-btn" onClick={closeDetail} aria-label="상세 닫기" autoFocus><X size={22}/></button>
        </div>
        <div className="detail-content">
          <EvidencePreviewScope>
            <div className="detail-badges">
              <span className={`priority ${selected.priority}`}>{selected.priority}</span>
              <span>{companies[selected.company_id]}</span>
            </div>
            <h2 id="detail-title">{selected.title}</h2>
            <p className="detail-date">공시 근거일 {selected.date}</p>
            <div className="action-box">
              <span>작성자가 확인할 내용</span><p>{selected.instructions}</p>
              {relatedCaseByFinding[selected.id] && <a className="case-common-link"
                href={"#cases-" + relatedCaseByFinding[selected.id]} onClick={closeDetail}>관련 공시 반영 사례</a>}
            </div>
            {data.historicalFindings.some(f => f.id === selected.id) && <FactView f={selected}/>}
            <div className="decision-note">
              <CircleAlert size={16}/><div><b>{selected.correction_status}</b><p>정정 여부는 담당자 확인이 필요합니다.</p></div>
            </div>
            <h3 className="detail-label">원문 근거 <span>{selected.evidence.length}</span></h3>
            <div className="evidence-list">{selected.evidence.map((entry, index) => {
              const location = [entry.receipt_no, entry.location].filter(Boolean).join(" · ");
              const title = evidenceRegionLabels[entry.region] ?? "공시 본문";
              return <article key={index}>
                <div className="evidence-header"><b>{title}</b></div>
                <p className="location">{location}</p>
                <EvidenceToggle preview={{title, location, note: {label: "기록된 발췌", text: entry.excerpt},
                  links: [{label: "공식 원문 열기", url: entry.url}]}}/>
                <blockquote>{entry.excerpt}</blockquote>
                {entry.region === "attachment_image" &&
                  <p className="hint">AI가 선정 필드를 시각 확인했습니다. 담당자 승인·날인 진위 검증은 미완료입니다.</p>}
                <details><summary>증거 식별값</summary><code>{entry.sha256}</code></details>
              </article>;
            })}</div>
          </EvidencePreviewScope>
        </div>
      </section>
    </div>}
  </div>;
}
