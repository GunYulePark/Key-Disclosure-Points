import {lazy, Suspense, useEffect, useRef, useState, type FormEvent} from 'react';
import type {InertNode} from './EvidenceDocument';
import {centralSearchScope} from './central-rag-route';
import './central-rag-search.css';

const PdfDocument = lazy(() => import('./EvidenceDocument').then(module => ({default: module.PdfDocument})));
const HtmlDocument = lazy(() => import('./EvidenceDocument').then(module => ({default: module.HtmlDocument})));
const kinds = {regulation: '공시 규정·가이드', filing: '세 회사 공시', precedent: '등록된 타사 사례'} as const;
const companies = {ckd: '종근당', hold: '종근당홀딩스', kb: '경보제약'} as const;
const scopes = {'fss-form': '금감원 기업공시서식', 'fss-bio': '금감원 제약·바이오 모범사례',
  'ftc-cp': '공정위 CP 운영·평가 고시', 'fsc-insider': '금융위 단기매매차익·거래계획 고시',
  'krx-rule': 'KRX 유가증권시장 공시규정', 'krx-bylaw': 'KRX 공시규정 시행세칙', 'krx-listing': 'KRX 유가증권시장 상장규정',
  'krx-bio': 'KRX 제약·바이오 가이드', 'krx-governance': 'KRX 기업지배구조보고서 가이드',
  'capital-act': '자본시장법', 'capital-decree': '자본시장법 시행령', 'fsc-notice': '증권의 발행 및 공시 등에 관한 규정',
  'commercial-act': '상법', 'commercial-decree': '상법 시행령', 'commercial-addendum': '상법 부칙',
  'moj-electronic-agm': '법무부 전자주총 안내'} as const;

type Kind = keyof typeof kinds;
type Scope = '' | keyof typeof scopes;
type Company = keyof typeof companies;
type RowLink = {label?: string; field?: string; xpath?: string; url?: string; excerpt?: string; page?: number};
type ClinicalRegistry = {url: string; xpath: string; sha256: string; approved_on: string; observed_on: string;
  product: string; sponsor: string; entry: string};
type Location = {page?: number; format?: string; xpath?: string; period_end?: string; published_at?: string; statement_period?: string;
  source_checked_on?: string; article_sha256?: string;
  clinical_registry?: ClinicalRegistry; clinical_wording_conflict?: boolean;
  unit?: string; table_headers?: string[][]; coordinates?: {pageCount: number; width: number; height: number; boxes: number[][]};
  rows?: RowLink[]; section_url?: string; section?: string; role?: string; field?: string; precision?: string; book?: string; anchor?: string | number;
  paragraph?: string | number; item?: string | number; subitem?: string | number; line?: number | string};
export type Passage = {rank: number; passage_id: string; version_id: string; title: string; body: string;
  content_kind: keyof typeof textScopes; company_name: string | null; receipt: string | null;
  published_on: string; available_on: string; effective_on: string | null; checked_through: string;
  article: string | null; source_url: string; source_sha256: string | null; location: Location;
  document: {title: string; number?: string | number; notice_url?: string; original_url?: string;
    authority?: string; stock_code?: string; period_end?: string; published_at?: string; edition?: 'original' | 'amended';
    corrects_receipt?: string}};
type PdfCell = {text: string; rows: number; cols: number};
export type Result = {state: 'matched' | 'no_evidence' | 'outside_snapshot' | 'batch_changed' | 'no_batch' |
    'planned_before_snapshot' | 'no_scheduled_version';
  rows: Passage[]; batch_id?: string; checked_on?: string; observed_at?: string | null;
  focus?: {label: string; passage_id: string | null}[];
  mode?: 'hybrid' | 'keyword' | 'filter'; elapsed_ms?: number; planned?: boolean;
  official_state?: 'busy' | 'verified' | 'no_verified_row' | 'edition_unverified' | 'unavailable';
  official_rule?: {authority: string; title: string; number: string; published_on: string; effective_on: string;
    url: string; sha256: string; passage_id?: string; notice_url?: string; article_sha256?: string; version_id?: string | null;
    rows: {url: string; xpath?: string; excerpt: string; page?: number; coordinates?: Location['coordinates'];
      tables?: PdfCell[][][]}[]; unverified_rows: number};
};
const inventoryLabels = {regulation:'공시 규정·가이드', ...companies, precedent:'선별 타사 사례'};
type Coverage = {scope: keyof typeof inventoryLabels; version_count: number; passage_count: number;
  dart_count: number; kind_count: number; first_published: string; last_published: string};
type FilingAudit = {start_on: string; through_on: string; observed_at: string; portal_groups: {
  authority: 'DART' | 'KIND'; company: Company; listed: number; candidates: number; indexed: number; excluded: number;
}[]};
type Inventory = {state: 'ready'; checked_on: string; rules_checked_on: string; rules_observed_at?: string | null;
  version_count: number; passage_count: number; coverage: Coverage[]; filing_audits?: FilingAudit[]} |
  {state: 'no_batch' | 'batch_changed'};

const textScopes = {official_text: '공식 원문', excerpt: '원문 발췌', table_fields: '표 구조 발췌',
  summary: '검토 요약', location_only: '본문 미확인 · 위치만 등록'};
const modes = {hybrid: '키워드 + 의미 검색', keyword: '키워드 검색', filter: '접수·조문 필터'};
const states = {no_evidence: '미확인 · 지정한 조건의 근거가 중앙 색인에 없습니다.',
  outside_snapshot: '미확인 · 조회 기준일이 중앙 색인의 공식 확인일보다 늦습니다.',
  batch_changed: '조회 중 중앙 색인이 갱신되었습니다. 다시 검색해 주세요.',
  planned_before_snapshot: '예정판 검색의 적용 예정일은 중앙 색인 확인일 이후로 입력해 주세요.',
  no_scheduled_version: '미확인 · 지정한 적용 예정일까지 해당 규정의 공표된 시행 예정판이 등록되어 있지 않습니다.',
  no_batch: '중앙 색인이 아직 게시되지 않았습니다.'};

function auditTotals(audit: FilingAudit) {
  return audit.portal_groups.reduce((sum,row) => ({listed:sum.listed + row.listed, candidates:sum.candidates + row.candidates,
    indexed:sum.indexed + row.indexed, excluded:sum.excluded + row.excluded}), {listed:0,candidates:0,indexed:0,excluded:0});
}

function FilingAuditSummary({audits}: {audits: FilingAudit[]}) {
  const [latest, ...history] = audits;
  if (!latest) return null;
  const totals = auditTotals(latest);
  return <details className="rag-audit">
    <summary>공식 목록 대비 공시 적재 · {totals.indexed}/{totals.candidates - totals.excluded}접수</summary>
    <p>{latest.start_on} ~ {latest.through_on} · DART·KIND 목록 {totals.listed}접수 · 업무 범위 밖 {totals.excluded}접수</p>
    <p>포털별 접수번호를 각각 세며, 원문 위치가 확인된 접수를 집계합니다. 목록 확인 기준 {koreanToday(new Date(latest.observed_at))}{sourceClock(latest.observed_at)}</p>
    <div className="rag-coverage-table"><table>
      <thead><tr><th scope="col">회사</th><th scope="col">포털</th><th scope="col">검토 대상</th><th scope="col">원문 근거 등록</th>
        <th scope="col">미확인</th><th scope="col">범위 밖</th></tr></thead>
      <tbody>{latest.portal_groups.map(row => <tr key={`${row.authority}:${row.company}`}>
        <th scope="row">{companies[row.company]}</th><td>{row.authority}</td><td>{row.candidates - row.excluded}</td>
        <td>{row.indexed}</td><td>{row.candidates - row.excluded - row.indexed}</td><td>{row.excluded}</td>
      </tr>)}</tbody>
    </table></div>
    {history.length > 0 && <details><summary>다른 기간의 적재 범위</summary><ul>{history.map(audit => {
      const sum = auditTotals(audit);
      return <li key={`${audit.start_on}:${audit.through_on}`}>{audit.start_on} ~ {audit.through_on} · {sum.indexed}/{sum.candidates - sum.excluded}접수</li>;
    })}</ul></details>}
  </details>;
}

export async function requestCentralRag(csrf: string, body: Record<string, string | boolean>, signal: AbortSignal,
  onAuthRequired: () => void, route: '/api/rag/search' | '/api/rag/rule-review' = '/api/rag/search'): Promise<Result | undefined> {
  const response = await fetch(route, {method: 'POST', signal, body: JSON.stringify(body),
    headers: {'Content-Type': 'application/json', 'X-KDP-CSRF': csrf}});
  if (response.status === 401) {onAuthRequired(); return;}
  if (response.status === 400) throw new Error('조회일과 검색 조건의 형식을 확인해 주세요.');
  if (!response.ok) throw new Error('중앙 검색에 연결하지 못했습니다. 다시 시도해 주세요.');
  return response.json() as Promise<Result>;
}

function linkFor(value?: string) {
  if (!value) return undefined;
  try {
    const link = new URL(value);
    if (link.protocol === 'https:' && !link.username && !link.password && !link.port &&
        (/^(?:(?:www\.)?law\.go\.kr|www\.(?:fss|fsc|ftc|moj|immigration)\.go\.kr|dart\.fss\.or\.kr|(?:kind|engkind|rule)\.krx\.co\.kr|eiec\.kdi\.re\.kr)$/u.test(link.hostname) ||
          link.hostname === 'www.fss.or.kr' && link.pathname === '/fss/cmmn/file/fileDown.do' ||
          link.hostname === 'nedrug.mfds.go.kr' && link.pathname === '/searchClinic')) return link.href;
  } catch { /* Leave an invalid link inert. */ }
  return undefined;
}

function citationFor({page, coordinates}: Location) {
  if (!coordinates || !page || !Number.isSafeInteger(page) || !Number.isSafeInteger(coordinates.pageCount) ||
      page < 1 || page > coordinates.pageCount || ![coordinates.height, coordinates.width].every(n => Number.isFinite(n) && n > 0) ||
      !Array.isArray(coordinates.boxes) || !coordinates.boxes.length || !coordinates.boxes.every(box =>
        Array.isArray(box) && box.length === 4 && box.every(Number.isFinite) && box[0] >= 0 && box[1] >= 0 &&
        box[2] > box[0] && box[3] > box[1] && box[2] <= coordinates.width + 1 && box[3] <= coordinates.height + 1)) return undefined;
  return {page_index: page - 1, page_count: coordinates.pageCount, width: coordinates.width,
    height: coordinates.height, boxes: coordinates.boxes};
}

export function OfficialPdfExcerpt({row, passageId, sha256, onAuthRequired}: {
  row: NonNullable<Result['official_rule']>['rows'][number]; passageId: string; sha256: string; onAuthRequired: () => void;
}) {
  const [open, setOpen] = useState(false);
  const citation = citationFor(row);
  if (!citation || !/^[a-zA-Z0-9:_-]+$/u.test(passageId) || !/^[a-f0-9]{64}$/u.test(sha256)) return null;
  const endpoint = '/api/rag/pdf/' + encodeURIComponent(passageId) + '?sha256=' + sha256;
  return <>
    <button type="button" aria-expanded={open} onClick={() => setOpen(active => !active)}>
      {open ? '원문 강조 닫기' : '원문 강조 보기'}
    </button>
    {open && <Suspense fallback={<p role="status">공식 PDF를 확인하는 중입니다.</p>}>
      <PdfDocument rawUrl={endpoint} citation={citation} fitWidth onAuthRequired={onAuthRequired}/>
    </Suspense>}
  </>;
}

export function FilingOriginal({url, authority, onAuthRequired}: {url: string; authority: 'DART' | 'KIND'; onAuthRequired: () => void}) {
  const [data, setData] = useState<{kind: 'html'; nodes: InertNode[]}>();
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => {
    const abort = new AbortController();
    fetch(url, {signal: abort.signal}).then(async response => {
      if (response.status === 401 && !abort.signal.aborted) onAuthRequired();
      if (!response.ok) throw new Error('original_unavailable');
      return response.json();
    }).then(setData).catch(() => {if (!abort.signal.aborted) setUnavailable(true);});
    return () => abort.abort();
  }, [url, onAuthRequired]);
  if (unavailable) return <p className="rag-notice" role="status">미확인 · {authority} 원문과 저장된 강조 위치를 다시 대조하지 못했습니다.</p>;
  if (!data) return <p role="status">{authority} 원문을 대조하는 중입니다.</p>;
  return <Suspense fallback={<p role="status">{authority} 원문을 여는 중입니다.</p>}><HtmlDocument data={data}/></Suspense>;
}

export function EvidenceResult({row, active, onOpen, onAuthRequired, onSelect}: {row: Passage; active: boolean;
  onOpen: () => void; onAuthRequired: () => void; onSelect?: (id: string) => void}) {
  const [selectedRow, setSelectedRow] = useState('');
  const loc = row.location;
  const official = linkFor(row.source_url);
  const registry = loc.clinical_registry;
  const notice = linkFor(row.document.notice_url);
  const original = linkFor(row.document.original_url);
  const citation = loc.format === 'PDF' ? citationFor(loc) : undefined;
  const canBind = row.source_sha256 && /^[a-f0-9]{64}$/u.test(row.source_sha256) && /^[A-Za-z0-9:_-]+$/u.test(row.passage_id);
  const endpoint = encodeURIComponent(row.passage_id) + '?sha256=' + row.source_sha256;
  const pdf = citation && canBind ? '/api/rag/pdf/' + endpoint : undefined;
  const authority = official?.startsWith('https://dart.fss.or.kr/report/viewer.do?') ? 'DART' :
    official?.startsWith('https://kind.krx.co.kr/external/') && /\.htm(?:#|$)/u.test(official) ? 'KIND' : undefined;
  const filing = authority && canBind && loc.xpath ? '/api/rag/' + authority.toLowerCase() + '/' + endpoint : undefined;
  const direct = filing && selectedRow !== '' ? linkFor(loc.rows?.[Number(selectedRow)]?.url) : undefined;
  const originalPath = filing && (selectedRow === '' ? filing : filing + '&row=' + selectedRow);
  const end = loc.period_end || row.document.period_end;
  const time = loc.published_at || row.document.published_at;
  const edition = row.document.edition === 'original' ? '최초본' : row.document.edition === 'amended' ? '정정본' : '';
  const dateRows = [['공개일', row.published_on + (time ? ` ${time} KST` : '')],
    ['검색 가능일', row.available_on !== row.published_on ? row.available_on : null], ['시행일', row.effective_on],
    ['결산기 종료일', end], ['출처 확인일', loc.source_checked_on || row.checked_through]];
  const position = [loc.page && `${loc.format === 'HWP' ? '인쇄 ' : 'PDF '}${loc.page}쪽`,
    loc.paragraph && `제${loc.paragraph}항`, loc.item && `${loc.item}호`, loc.subitem && `${loc.subitem}목`, loc.section].filter(Boolean).join(' · ');
  return <article className="rag-result">
    <p className="rag-origin">{[row.company_name, row.document.title, row.document.number && `제${row.document.number}호`].filter(Boolean).join(' · ')}</p>
    <h3>{row.title}</h3>
    <dl className="rag-dates">{dateRows.map(([label, value]) => value && <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    {row.receipt && <p className="rag-identity"><span>{row.document.authority ?? '접수'} {row.receipt}{edition && ` · ${edition}`}</span>
      {onSelect && <button type="button" onClick={() => onSelect(row.receipt!)}>이 접수만 검색</button>}</p>}
    <p className="rag-scope">{textScopes[row.content_kind]}{position && ` · ${position}`}</p>
    {row.content_kind !== 'location_only' && <blockquote>{row.body}</blockquote>}
    {registry && <p className="rag-locator">식약처 공개 목록의 승인일 · {registry.approved_on} · {registry.sponsor} · {registry.product}
      <br/>공식 목록 확인일 {registry.observed_on}</p>}
    {loc.statement_period && <p className="rag-locator">표 기준일 · {loc.statement_period}</p>}
    {loc.unit && <p className="rag-locator">표 단위 · {loc.unit}</p>}
    {loc.table_headers?.map((line, index) => <p className="rag-locator" key={index}>{line.filter(Boolean).join(' · ')}</p>)}
    <div className="rag-links">
      {notice && <a href={notice} target="_blank" rel="noopener noreferrer">기관 공지 ↗</a>}
      {official && <a href={official} target="_blank" rel="noopener noreferrer">{loc.page ? `공식 원문 ${loc.page}쪽 ↗` : '공식 원문 ↗'}</a>}
      {registry && <a href={linkFor(registry.url)} target="_blank" rel="noopener noreferrer">식약처 승인 행 ↗</a>}
      {original && original !== official && <a href={original} target="_blank" rel="noopener noreferrer">문서 전체 ↗</a>}
      {(pdf || filing) && <button type="button" aria-expanded={active} onClick={onOpen}>{active ? '원문 강조 닫기' : '원문 강조 보기'}</button>}
    </div>
    {active && pdf && <Suspense fallback={<p role="status">공식 PDF를 확인하는 중입니다.</p>}>
      <PdfDocument rawUrl={pdf} citation={citation} fitWidth onAuthRequired={onAuthRequired}/>
    </Suspense>}
    {active && authority && originalPath && <>
      {!!loc.rows?.some(hit => hit.xpath && hit.xpath !== loc.xpath) && <div className="rag-original-target">
        <label>강조할 원문 행 <select value={selectedRow} onChange={event => setSelectedRow(event.target.value)}>
          <option value="">{loc.rows?.find(hit => hit.xpath === loc.xpath)?.label ?? '검색된 대표 위치'}</option>
          {loc.rows.map((hit, index) => hit.xpath && hit.xpath !== loc.xpath &&
            <option value={index} key={index}>{hit.label ?? hit.field ?? `${index + 1}번째 위치`}</option>)}
        </select></label>
        {direct && <a href={direct} target="_blank" rel="noopener noreferrer">선택 행의 공식 원문 ↗</a>}
      </div>}
      <FilingOriginal key={originalPath} url={originalPath} authority={authority} onAuthRequired={onAuthRequired}/>
    </>}
    <details className="rag-locator">
      <summary>판본과 원문 위치</summary>
      <p>판본 ID · {row.version_id}</p>
      {row.document.stock_code && <p>종목코드 · {row.document.stock_code}</p>}
      {row.article && <p>조문·항목 · {row.article}</p>}
      {loc.xpath && <p>XPath · <code>{loc.xpath}</code></p>}
      {loc.book && <p>거래소 규정집 · {loc.book}{loc.anchor && ` · ${loc.anchor}`}</p>}
      {loc.line != null && <p>문서 내 줄 · {loc.line}</p>}
      {loc.rows?.map((hit, index) => {
        const link = linkFor(hit.url);
        return <div className="rag-row-link" key={index}>
          <p>{hit.label ?? hit.field ?? `${index + 1}번째 위치`}{hit.page ? ` · ${hit.page}쪽` : ''}</p>
          {hit.excerpt && <p>{hit.excerpt}</p>}
          {hit.xpath && <code>{hit.xpath}</code>}
          {link && <p><a href={link} target="_blank" rel="noopener noreferrer">해당 구간 원문 ↗</a></p>}
        </div>;
      })}
      <p>청크 ID · <code>{row.passage_id}</code></p>
      {row.source_sha256 && <p>원본 SHA-256 · <code>{row.source_sha256}</code></p>}
    </details>
  </article>;
}

export function koreanToday(day = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en', {timeZone: 'Asia/Seoul', year: 'numeric',
    month: '2-digit', day: '2-digit'}).formatToParts(day).map(part => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

const koreanClock = new Intl.DateTimeFormat('ko-KR', {timeZone:'Asia/Seoul', hour:'2-digit', minute:'2-digit', hour12:false});
function sourceClock(value?: string | null) {
  if (value && Number.isFinite(Date.parse(value))) return ` ${koreanClock.format(new Date(value))} KST`;
  return '';
}

export default function CentralRagSearch({csrf, onAuthRequired, onLogout, route}: {
  csrf: string; onAuthRequired: () => void; onLogout: () => Promise<void>; route: string;
}) {
  const starting = centralSearchScope(route);
  const [kind, setKind] = useState<Kind>(starting?.kind ?? 'regulation');
  const [company, setCompany] = useState<Company>(starting?.kind === 'filing' ? starting.company : 'ckd');
  const [other, setOther] = useState('');
  const [series, setSeries] = useState<Scope>(starting?.kind === 'regulation' && Object.hasOwn(scopes,starting.series) ? starting.series as Scope : '');
  const [article, setArticle] = useState(starting?.kind === 'regulation' ? starting.article : '');
  const [receipt, setReceipt] = useState(starting?.kind === 'filing' ? starting.receipt : '');
  const [asOf, setAsOf] = useState(() => starting?.asOf ?? koreanToday());
  const [periodEnd, setPeriodEnd] = useState(starting?.kind === 'filing' ? starting.periodEnd ?? '' : '');
  const [kindClock, setKindClock] = useState(starting?.kind === 'filing' ? starting.kindClock ?? '' : '');
  const [query, setQuery] = useState('');
  const [keywordOnly, setKeywordOnly] = useState(false);
  const [planned, setPlanned] = useState(false);
  const [result, setResult] = useState<Result>();
  const [label, setLabel] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [inventory, setInventory] = useState<Inventory>();
  const [preview, setPreview] = useState('');
  const task = useRef<AbortController | undefined>(undefined);
  useEffect(() => () => task.current?.abort(), []);
  useEffect(() => {
    const abort = new AbortController();
    fetch('/api/rag/status', {signal:abort.signal}).then(async response => {
      if (response.status === 401) onAuthRequired();
      if (response.ok) setInventory(await response.json() as Inventory);
    }).catch(() => {/* The search route reports connection errors when a query is submitted. */});
    return () => abort.abort();
  }, [onAuthRequired]);

  async function search(pinned?: string) {
    if (kind === 'regulation' && !query.trim() && !article.trim() ||
        kind !== 'regulation' && !query.trim() && !(pinned ?? receipt).trim()) {
      setError('검색어 또는 정확한 조문 번호·접수번호를 입력해 주세요.');
      return;
    }
    task.current?.abort();
    const abort = new AbortController();
    task.current = abort;
    setLoading(true);
    setResult(undefined);
    setError('');
    setPreview('');
    const wantedCompany = kind === 'filing' ? companies[company] : kind === 'precedent' ? other.trim() : '';
    const exact = kind !== 'regulation' ? pinned ?? receipt.trim() : '';
    const topic = kind === 'regulation' ? [series && scopes[series], article && `조문 ${article}`].filter(Boolean).join(' · ') : exact;
    const scheduled = kind === 'regulation' && planned;
    const period = kind === 'filing' ? periodEnd : '';
    const clock = kind === 'filing' ? kindClock : '';
    const cutoff = [asOf, clock && `KIND ${clock} KST`, scheduled ? '적용 예정일' : '기준'].filter(Boolean).join(' ');
    setLabel([kinds[kind], wantedCompany, topic, period && `${period} 결산기`, cutoff].filter(Boolean).join(' · '));
    try {
      setResult(await requestCentralRag(csrf, {query: pinned ? '' : query.trim(), kind, as_of: asOf, keyword_only: keywordOnly, planned: scheduled,
          company: kind === 'filing' ? company : kind === 'precedent' ? other.trim() : '', receipt: exact,
          series: kind === 'regulation' ? series : '', article: kind === 'regulation' ? article.trim() : '',
          period_end: period, kind_clock: clock}, abort.signal, onAuthRequired));
    } catch (cause) {
      if (!abort.signal.aborted) setError(cause instanceof Error ? cause.message : '중앙 검색에 연결하지 못했습니다.');
    } finally {
      if (!abort.signal.aborted) setLoading(false);
    }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void search();
  }
  function pin(id: string) {
    setReceipt(id);
    setQuery('');
    void search(id);
  }

  return <main className="ev-app ci-app rag-app">
    <header className="ev-top">
      <div className="ev-brand">공시 검토실</div><h1>중앙 공시 근거 검색</h1>
      <nav aria-label="검토실 화면"><a href="#chat" className="ci-nav-link">공시 챗봇</a>
        <a href="#intake" className="ci-nav-link">중앙 자료 접수</a>
        <a href="#agm-rag" className="ci-nav-link">상법 개정 근거 추적</a></nav>
      <button type="button" className="ev-session-button" onClick={() => void onLogout().catch(() => setError('로그아웃하지 못했습니다.'))}>로그아웃</button>
    </header>
    {inventory?.state === 'ready' && <section className="rag-inventory" aria-label="중앙 색인의 적재 범위">
      <p>중앙 활성 색인 {inventory.version_count.toLocaleString('ko-KR')}판본·접수, {inventory.passage_count.toLocaleString('ko-KR')}항목
        <span>규정 확인 {inventory.rules_checked_on}{sourceClock(inventory.rules_observed_at)} · 배치 기준일 {inventory.checked_on}</span></p>
      {inventory.filing_audits && <FilingAuditSummary audits={inventory.filing_audits}/>}
      <details><summary>회사별 접수 수와 첫·최근 등록 공개일</summary>
        <p>공시 검토에 쓰는 근거 구간을 등록한 접수입니다. DART와 KIND 양쪽에 등록한 판본은 각 접수에 집계합니다.</p>
        <div className="rag-coverage-table"><table>
          <thead><tr><th scope="col">범위</th><th scope="col">판본·접수</th><th scope="col">근거 항목</th><th scope="col">등록된 첫·최근 공개일</th></tr></thead>
          <tbody>{Object.entries(inventoryLabels).map(([scope,label]) => {
            const row = inventory.coverage?.find(entry => entry.scope === scope);
            return <tr key={scope}><th scope="row">{label}</th><td>{row?.version_count.toLocaleString('ko-KR') ?? '0'}
              {row && Object.hasOwn(companies,scope) && <small>DART {row.dart_count} · KIND {row.kind_count}</small>}</td>
              <td>{row?.passage_count.toLocaleString('ko-KR') ?? '0'}</td>
              <td>{row ? `${row.first_published} ~ ${row.last_published}` : '등록 없음'}</td></tr>;
          })}</tbody>
        </table></div>
      </details>
    </section>}
    <form className="rag-form" onSubmit={submit} onChange={() => {setResult(undefined); setError('');}} aria-label="공시 근거 검색 조건">
      <fieldset disabled={loading}>
        <label><span id="rag-kind-label">검색 범위</span><select aria-labelledby="rag-kind-label" value={kind}
          onChange={event => setKind(event.target.value as Kind)}>
          {Object.entries(kinds).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select></label>
        <label>{kind === 'regulation' && planned ? '적용 예정일 (KST)' : '조회 기준일 (KST)'}<input type="date" value={asOf} required
          onChange={event => setAsOf(event.target.value)}/></label>
        {kind === 'filing' && <label><span id="rag-company-label">회사</span><select aria-labelledby="rag-company-label"
          value={company} onChange={event => setCompany(event.target.value as Company)}>
          {Object.entries(companies).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select></label>}
        {kind === 'precedent' && <label>사례의 회사명<input value={other} maxLength={64} onChange={event => setOther(event.target.value)}/></label>}
        {kind !== 'regulation' && <label>접수번호<input value={receipt} inputMode="numeric" pattern="[0-9]{14}" maxLength={14}
          placeholder="14자리" onChange={event => setReceipt(event.target.value)}/></label>}
        {kind === 'regulation' && <><label><span id="rag-series-label">규정</span><select aria-labelledby="rag-series-label" value={series} required={planned}
          onChange={event => setSeries(event.target.value as Scope)}>
          <option value="">{planned ? '규정을 선택하세요' : '등록된 전체 규정'}</option>
          {Object.entries(scopes).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select></label><label>정확한 조문 번호<input value={article} maxLength={120} placeholder="예: 12-2-6"
          onChange={event => setArticle(event.target.value)}/></label></>}
        <label className="rag-query">검색어<input type="search" value={query} maxLength={480} onChange={event => setQuery(event.target.value)}
          placeholder={kind === 'regulation' ? '예: 자기주식 보유현황' : '예: 감사위원회, 연결 자산총계'}/></label>
        {kind === 'filing' && <details className="rag-advanced" open={Boolean(periodEnd || kindClock) || undefined}>
          <summary>결산기와 당일 공개 시각</summary>
          <div><label>결산기 종료일<input type="date" value={periodEnd} onChange={event => setPeriodEnd(event.target.value)}/></label>
            <label>KIND 공개 기준 시각 (KST)<input type="time" value={kindClock} onChange={event => setKindClock(event.target.value)}/></label></div>
          {kindClock && <p>조회 당일은 공개 시각이 확인된 KIND 판본을 보여줍니다.</p>}
        </details>}
        <div className="rag-submit"><div className="rag-options"><label className="rag-checkbox"><input type="checkbox" checked={keywordOnly}
          onChange={event => setKeywordOnly(event.target.checked)}/> 키워드만 검색</label>
          {kind === 'regulation' && <label className="rag-checkbox"><input type="checkbox" checked={planned}
            onChange={event => setPlanned(event.target.checked)}/> 공표된 시행 예정판</label>}</div>
          <button type="submit" className="ev-session-button">{loading ? '검색 중…' : '근거 찾기'}</button></div>
      </fieldset>
    </form>
    {error && <p className="rag-notice" role="alert">{error}</p>}
    {loading && <p className="rag-notice" role="status">중앙 색인의 적용 판본과 원문 위치를 조회합니다.</p>}
    {result && <section className="rag-results" aria-label="검색 결과">
      <div className="rag-results-head">
        <h2>{result.state === 'matched' ? `근거 후보 ${result.rows.length}건` : '검색 결과'}</h2>
        <p>{label}</p>
        {result.checked_on && <p>공식 확인 {result.checked_on}{sourceClock(result.observed_at)}{result.mode && ` · ${modes[result.mode]}`}
          {result.elapsed_ms != null && ` · ${(result.elapsed_ms / 1000).toFixed(2)}초`}</p>}
      </div>
      {result.state !== 'matched' && <p className="rag-notice" role="status">{states[result.state]}</p>}
      {result.planned && <p className="rag-notice">중앙 색인 확인일까지 공표된 시행 예정판입니다. 예정 거래일이나 공시일에 적용 여부를 다시 확인해야 합니다.</p>}
      {result.state === 'matched' && result.rows.every(row => row.content_kind === 'location_only') &&
        <p className="rag-notice" role="status">미확인 · 검색된 조문의 본문을 검증한 근거가 없습니다.</p>}
      {result.rows.map(row => <EvidenceResult key={row.passage_id} row={row} active={preview === row.passage_id}
        onOpen={() => setPreview(active => active === row.passage_id ? '' : row.passage_id)} onSelect={pin} onAuthRequired={onAuthRequired}/>)}
    </section>}
  </main>;
}
