import {lazy, Suspense, useEffect, useState} from 'react';
import type {CentralFilingReviewPlan} from './central-rag-route';
import './central-rag-search.css';

const FilingOriginal = lazy(() => import('./CentralRagSearch').then(module => ({default: module.FilingOriginal})));
const companies = {ckd: '종근당', hold: '종근당홀딩스', kb: '경보제약'};
type Filing = {authority: 'DART' | 'KIND'; company: keyof typeof companies; receipt: string; title: string;
  published_on: string; published_at?: string; period_end?: string; url: string; edition: 'original' | 'amended';
  subject?: 'ckd' | 'kb'};
type Proof = {excerpt: string; xpath: string; url: string; preview?: string; label?: string; context?: string; not_reported?: boolean};
type Item = {id: string; label: string; status: 'central' | 'official' | 'unverified'; evidence: Proof[];
  finding?: string; reason?: 'conflicting_rows' | 'statement_scope_unverified' | 'outside_report_period'};
type Review = {state: 'choose' | 'complete' | 'partial' | 'unverified' | 'batch_changed'; items: Item[];
  selected?: Filing; choices?: Filing[]; as_of: string; period_end?: string; central_checked_on?: string;
  official?: 'not_needed' | 'busy' | 'not_found' | 'ambiguous' | 'verified' | 'verified_with_gaps' | 'no_verified_row' |
    'unavailable' | 'scope_conflict' | 'publication_unverified';
  central_ms: number; official_ms: number; elapsed_ms: number};

const officialStatus = {
  not_needed: '중앙 색인에서 확인했습니다.', verified: '빠진 항목은 공식 사이트에서 같은 접수의 원문을 대조했습니다.',
  not_found: '공식 목록에서 조회 조건에 맞는 접수를 확인하지 못했습니다.',
  no_verified_row: '공식 원문을 열었지만 남은 항목을 입증하는 행을 확인하지 못했습니다.',
  unavailable: '공식 목록 또는 본문을 검증하지 못했습니다. 확인된 항목만 표시합니다.',
  verified_with_gaps: '공식 원문 일부를 검증했습니다. 조회가 실패한 원문의 항목은 미확인으로 표시합니다.',
  busy: '다른 공식 원문 확인이 진행 중입니다. 잠시 후 다시 검토할 수 있습니다.',
  ambiguous: '공식 목록에서 후보가 여러 건 확인됐습니다. 확인할 접수를 선택해 주세요.',
  scope_conflict: '지정한 접수의 공개일 또는 기관이 조회 조건과 일치하지 않습니다.',
  publication_unverified: '중앙 색인에서 접수를 확인하지 못했습니다. 공식 목록 조회에는 공개일 또는 접수번호가 필요합니다.',
};

function publicLink(value: string) {
  try {
    const parsed = new URL(value);
    if (parsed.protocol === 'https:' && ['dart.fss.or.kr', 'kind.krx.co.kr'].includes(parsed.hostname) &&
        !parsed.username && !parsed.password && (!parsed.port || parsed.port === '443')) return parsed.href;
  } catch { /* An invalid source URL never becomes a link. */ }
}

function filingLabel(filing: Filing) {
  const publication = filing.published_on + (filing.published_at ? ` ${filing.published_at} KST` : '');
  return `${filing.authority} · ${publication} · 접수 ${filing.receipt}`;
}

function RowProof({proof, authority, onAuthRequired}: {proof: Proof; authority: Filing['authority']; onAuthRequired: () => void}) {
  const [opened, setOpened] = useState(false);
  const url = publicLink(proof.url);
  return <div className="filing-review-proof">
    {proof.context && <p className="rag-meta">{proof.context}</p>}
    <p>{proof.label && <strong>{proof.label} · </strong>}{proof.excerpt}</p>
    <div className="rag-result-links">
      {url && <a href={url} target="_blank" rel="noreferrer">{authority} 원문 행 ↗</a>}
      {proof.preview && <button type="button" className="secondary" aria-expanded={opened} onClick={() => setOpened(!opened)}>
        {opened ? '원문 미리보기 닫기' : '강조된 원문 미리보기'}</button>}
    </div>
    {opened && proof.preview && <Suspense fallback={<p role="status">원문 행을 여는 중입니다.</p>}>
      <FilingOriginal url={proof.preview} authority={authority} onAuthRequired={onAuthRequired}/>
    </Suspense>}
  </div>;
}

export default function CentralFilingReview({plan, csrf, onAuthRequired}: {
  plan: CentralFilingReviewPlan; csrf: string; onAuthRequired: () => void;
}) {
  const [choice, setChoice] = useState<Filing>();
  const [attempt, setAttempt] = useState(0);
  const [outcome, setOutcome] = useState<{request: string; data?: Review; failed?: boolean}>();
  const request = JSON.stringify({...plan, ...(choice && {receipt: choice.receipt, authority: choice.authority,
    published_on: choice.published_on})});
  const active = `${attempt}:${request}`;
  useEffect(() => {
    const abort = new AbortController();
    async function load() {
      try {
        const response = await fetch('/api/rag/filing-review', {method: 'POST', signal: abort.signal, body: request,
          headers: {'Content-Type': 'application/json', 'X-KDP-CSRF': csrf}});
        if (abort.signal.aborted) return;
        if (response.status === 401) {onAuthRequired(); return;}
        if (!response.ok) throw new Error('filing_review_unavailable');
        const data: Review = await response.json();
        if (!abort.signal.aborted) setOutcome({request: active, data});
      } catch {
        if (!abort.signal.aborted) setOutcome({request: active, failed: true});
      }
    }
    void load();
    return () => abort.abort();
  }, [active, csrf, onAuthRequired, request]);
  const result = outcome?.request === active ? outcome : undefined;
  if (!result) return <p className="rag-notice" role="status">중앙 근거를 항목별로 확인하고 있습니다. 빠진 항목은 공식 목록과 원문을 확인합니다.</p>;
  if (result.failed || result.data?.state === 'batch_changed') return <div className="rag-notice" role="status">
    <p>중앙 색인 조회를 완료하지 못했습니다.</p>
    <button type="button" className="secondary" onClick={() => setAttempt(attempt + 1)}>다시 검토</button>
  </div>;
  if (!result.data) return null;
  const {selected, choices, items, official, as_of, period_end} = result.data;
  if (result.data.state === 'choose' && choices?.length) return <section className="filing-review" aria-label="접수 선택">
    <h3>확인할 공시 접수</h3>
    <ul className="filing-review-choices">{choices.map(filing => <li key={`${filing.authority}:${filing.receipt}`}>
      <button type="button" className="secondary" onClick={() => setChoice(filing)}>
        {filing.title} · {filing.edition === 'amended' ? '정정본' : '최초본'} · {filingLabel(filing)}
      </button>
    </li>)}</ul>
  </section>;
  const count = items.filter(item => item.status !== 'unverified').length;
  const source = selected && publicLink(selected.url);
  return <section className="filing-review" aria-label="공시 항목별 근거">
    <h3>{selected ? `${companies[selected.company]} · ${selected.title}${selected.subject ? ` · 실적 대상 ${companies[selected.subject]}` : ''}` :
      '공시 접수 미확인'}</h3>
    {selected && <p className="rag-meta">{filingLabel(selected)} · {selected.edition === 'amended' ? '정정본' : '최초본'}
      {source && <> · <a href={source} target="_blank" rel="noreferrer">접수 원문 ↗</a></>}</p>}
    <p className="rag-meta">조회 기준일 {as_of}{(period_end || selected?.period_end) && ` · 결산기 ${period_end || selected?.period_end}`}
      {` · ${count}/${items.length}개 항목 원문 확인`}</p>
    {official && <p className="rag-meta">{officialStatus[official]}</p>}
    {choice && <button className="secondary" type="button" onClick={() => setChoice(undefined)}>접수 다시 선택</button>}
    {(official === 'busy' || official === 'unavailable' || official === 'verified_with_gaps') &&
      <button className="secondary" type="button" onClick={() => setAttempt(attempt + 1)}>다시 검토</button>}
    <ul className="filing-review-items">{items.map(item => <li key={item.id}>
      <h4>{item.label} <span className="rag-meta">· {item.status === 'central' ? '중앙 RAG' : item.status === 'official' ? '공식 원문 추가 확인' : '미확인'}</span></h4>
      {item.reason === 'conflicting_rows' ? <p>값이 다른 후보 행이 있어 판단을 보류했습니다.</p> :
        item.reason === 'statement_scope_unverified' ? <p>이 접수에서 요청한 재무제표 범위의 수치를 확인하지 못했습니다.</p> :
        item.reason === 'outside_report_period' ? <p>이 보고서의 재무제표 기준일 이후 수치는 미확인입니다.</p> :
        item.status === 'unverified' ? <p>해당 접수에서 이 항목을 입증하는 원문 행을 확인하지 못했습니다.</p> :
        item.evidence.some(proof => proof.not_reported) && <p>금액 미확인 · 이 공시의 연결재무제표는 해당사항 없음으로 기재되어 있습니다.</p>}
      {item.finding && <p>{item.finding}</p>}
      {selected && item.evidence.map(proof => <RowProof key={`${proof.url}:${proof.xpath}`} proof={proof}
        authority={selected.authority} onAuthRequired={onAuthRequired}/>)}
    </li>)}</ul>
  </section>;
}
