import {useState} from 'react';
import {EvidencePreviewScope, EvidenceToggle} from './EvidencePreview';
import reviews from './rule-reviews.json';
import bioGuide from './bio-december-guide.json';
import FormRevisionReview from './FormRevisionReview';
import Ckd510FilingReview from './Ckd510FilingReview';

const companies = new Map(reviews.flatMap(review => review.companies.map(company => [company.id, company] as const)));

function KrxBioReview({company, compact}: {company: string; compact: boolean}) {
  const prefix = compact ? 'rules-bio-krx-compact' : 'rules-bio-krx';
  const visibleCompanies = bioGuide.companies.filter(item => company === 'all' || item.id === company);

  return <EvidencePreviewScope><article className="review-document krx-bio-review" id={prefix}>
    <div className="review-heading">
      <div>
        <h3>{bioGuide.title}</h3>
        <p>거래소 수시공시 · 2026년 12월 개정 · KIND 게시 {bioGuide.postedOn}</p>
      </div>
    </div>
    <p className="review-status">앞으로 나오는 수시공시의 사건 판단과 작성 양식에 반영한다. 기제출 공시는 사건과 당시 적용 기준, 중요 정보의 누락·오기 여부를 확인한 뒤 정정 검토 대상으로 판단한다.</p>
    <div className="krx-bio-links">
      <a href={bioGuide.noticeUrl} target="_blank" rel="noopener noreferrer">KIND 개정 안내 ↗</a>
      <a href={bioGuide.pdfUrl} target="_blank" rel="noopener noreferrer">가이드라인 PDF ↗</a>
    </div>
    <div className="company-review-grid" aria-label="수시공시 회사별 점검">
      {visibleCompanies.map(item => {
        const reference = companies.get(item.id);
        if (!reference) return null;
        return <article key={item.id}>
          <h4>{reference.name}</h4>
          <b>기제출 보고서</b><p>{item.observed}</p>
          <b>다음 수시공시 준비</b><p>{item.action}</p>
          <div className="krx-bio-links">
            <a href={reference.evidence.url} target="_blank" rel="noopener noreferrer">3분기보고서 원문 ↗</a>
            <a href={'#rules-bio-krx-' + item.priorityRuleId}>우선 점검 기준 ↓</a>
            {item.id === 'ckd' && <a href="#chat">CKD-510 공시 챗봇 →</a>}
          </div>
        </article>;
      })}
    </div>
    {(company === 'all' || company === 'ckd') && <Ckd510FilingReview/>}
    <details open={!compact}>
      <summary>12월 개정사항 {bioGuide.checks.length}개</summary>
      <div className="change-grid">
        {bioGuide.checks.map(check => <article className="change-card" id={prefix + '-' + check.id} key={check.id}>
          <div><span className={'priority ' + check.priority}>{check.priority}</span><span className="change-state">{check.kind}</span></div>
          <h4>{check.title}</h4>
          <dl><dt>개정 내용</dt><dd>{check.change}</dd><dt>실무 조치</dt><dd>{check.action}</dd></dl>
          <EvidenceToggle preview={{title: check.title, location: 'KIND 가이드라인 PDF ' + check.pages.join('·') + '쪽',
            links: check.pages.map(page => ({label: '공식 PDF ' + page + '쪽', url: bioGuide.pdfUrl + '#page=' + page}))}}/>
          <div className="krx-bio-links" aria-label="가이드라인 PDF 근거">
            {check.pages.map(page => <a key={page} href={bioGuide.pdfUrl + '#page=' + page} target="_blank" rel="noopener noreferrer">PDF {page}쪽 ↗</a>)}
          </div>
        </article>)}
      </div>
    </details>
  </article></EvidencePreviewScope>;
}

export default function RuleReviews({compact=false}:{compact?:boolean}) {
 const [company,setCompany]=useState('all');
 return <section className="review-library" id="rules-bio">
  <div className="section-heading"><div><h2>회사별 반영사항</h2><p>규정 원문과 회사 공시 대조</p></div></div>
  <div className="company-tabs" aria-label="규정 적용 회사">
   {[['all','전체'],...Array.from(companies.values(), item=>[item.id,item.name])].map(([id,name])=><button key={id} className={company===id?'selected':''} aria-pressed={company===id} onClick={()=>setCompany(id)}>{name}</button>)}
  </div>
  {!compact && <FormRevisionReview/>}
  <KrxBioReview company={company} compact={compact}/>
  {reviews.map(review=><article className="review-document" key={review.id}>
   <div className="review-heading"><span className="priority P1">P1</span><div><h3>{review.title}</h3><p>금융감독원 정기보고서 검토 · 배포 {review.distributed_date} · 보도 {review.release_date} · 후속 모범사례 게시 {review.guidance_posted_date}</p></div></div>
   <p className="review-status">{review.legal_status}</p>
   <div className="company-review-grid">{review.companies.filter(c=>company==='all'||c.id===company).map(c=><article key={c.id}>
    <h4>{c.name} </h4><b>현재 공시에서 확인</b><p>{c.observed}</p><b>작성자가 확인·보완할 부분</b><p>{c.action}</p><p className="hint">{c.limitation}</p><a href={c.evidence.url} target="_blank" rel="noopener noreferrer">{c.evidence.receipt_no} · {c.evidence.section} ↗</a>
   </article>)}</div>
   <details open={!compact}><summary>변경 기준 {review.rules.length}개 · 전후 내용과 조치 확인</summary><div className="change-grid">{review.rules.filter(r=>company==='all'||review.companies.find(c=>c.id===company)?.rule_ids.includes(r.id)||r.priority==='P2').map(r=><article className="change-card" key={r.id}>
    <div><span className={`priority ${r.priority}`}>{r.priority}</span><span className="change-state">{r.state}</span></div><h4>{r.title}</h4><dl><dt>종전 관행·확인할 위험</dt><dd>{r.before}</dd><dt>변경·구체화된 기준</dt><dd>{r.after}</dd><dt>실무 조치</dt><dd>{r.action}</dd></dl><p className="hint">근거: {r.location}</p>
   </article>)}</div></details>
   <p className="hint">확인 범위: {review.coverage}</p><a href={review.guidance_url} target="_blank" rel="noopener noreferrer">금융감독원 후속 모범사례 원문 ↗</a>
  </article>)}
 </section>;
}
