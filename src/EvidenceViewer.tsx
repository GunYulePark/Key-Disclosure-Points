import {useCallback, useEffect, useRef, useState, type FormEvent} from 'react';
import {createRoot} from 'react-dom/client';
import {ArrowDownToLine, ExternalLink, FileSearch, Search} from 'lucide-react';
import EvidenceDocument, {centerInside, type Evidence} from './EvidenceDocument';
import CentralIntake from './CentralIntake';
import AgmRagTrace from './AgmRagTrace';
import CentralRagSearch from './CentralRagSearch';
import DisclosureChat from './DisclosureChat';
import './evidence-viewer.css';

type Anchor = {id: string; label: string; page?: number; kind: 'visual' | 'text'};
type Source = {id: string; version_id: string; title: string; version_label: string; format: string; anchors: Anchor[]};
type ViewerSession = {mode: 'cache'; signed_in: true} | {mode: 'supabase'; signed_in: boolean; csrf: string; gemini_ready?: boolean; shared_gemini?: boolean};
const formatName: Record<string, string> = {pdf: 'PDF', html: 'HTML', hwp: 'HWP', jpg: '이미지'};
const message: Record<string, string> = {
  original_unavailable: '이 원본이 이 PC에 없습니다. 복원한 뒤 다시 열어주세요.',
  version_or_anchor_not_found: '이 문서 버전에 해당 근거가 없습니다.',
  original_or_anchor_verification_failed: '원본의 해시 또는 인용 위치가 일치하지 않습니다.',
  cloud_request_failed: 'Supabase에 연결하지 못했습니다. 잠시 뒤 다시 시도하세요.',
  workspace_access_denied: '이 계정에는 개발 작업공간 접근 권한이 없습니다.',
  auth_signin_failed: '개발 프로젝트 Auth 이메일과 비밀번호를 확인하세요.',
  invalid_login_form: '이메일과 비밀번호를 입력하세요.',
  local_origin_required: '브라우저에서 이 페이지를 다시 연 뒤 시도하세요.',
};

function readRoute() {
  const parts = window.location.hash.split('/');
  if (parts[0] !== '#viewer' || parts.length !== 3) return null;
  try {
    return {version: decodeURIComponent(parts[1]), anchor: decodeURIComponent(parts[2])};
  } catch {return null;}
}

function linkTo(version: string, anchor: string) {
  return '#viewer/' + encodeURIComponent(version) + '/' + encodeURIComponent(anchor);
}

async function json<T>(path: string, options: RequestInit): Promise<T> {
  const response = await fetch(path, options);
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || 'request_failed');
  return body as T;
}

function EvidenceApp({cloud, onAuthRequired, onLogout}: {
  cloud: boolean; onAuthRequired: () => void; onLogout: () => Promise<void>;
}) {
  const [sources, setSources] = useState<Source[]>([]);
  const [route, setRoute] = useState(readRoute);
  const [data, setData] = useState<Evidence | null>(null);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [catalogError, setCatalogError] = useState(false);
  const [catalogReady, setCatalogReady] = useState(false);
  const [logoutPending, setLogoutPending] = useState(false);
  const [logoutError, setLogoutError] = useState(false);
  const navigation = useRef<HTMLElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    const onHash = () => setRoute(readRoute());
    window.addEventListener('hashchange', onHash);
    json<{sources: Source[]}>('/api/catalog', {signal: controller.signal}).then(result => {
      setSources(result.sources);
      setCatalogReady(true);
      const initial = result.sources.find(s => s.id === 'commercial-decree-33') || result.sources[0];
      if (initial && !window.location.hash) {
        const anchor = initial.anchors.find(item => item.id === 'commercial-decree-33:2') || initial.anchors[0];
        history.replaceState(null, '', linkTo(initial.version_id, anchor.id));
        onHash();
      }
    }).catch((error: Error) => {
      if (controller.signal.aborted) return;
      if (cloud && error.message === 'auth_required') onAuthRequired();
      else setCatalogError(true);
    });
    return () => {controller.abort(); window.removeEventListener('hashchange', onHash);};
  }, [cloud, onAuthRequired]);

  useEffect(() => {
    const controller = new AbortController();
    setData(null);
    setError('');
    if (route) {
      json<Evidence>('/api/evidence/' + encodeURIComponent(route.version) + '/' + encodeURIComponent(route.anchor),
        {signal: controller.signal}).then(setData).catch((error: Error) => {
          if (controller.signal.aborted) return;
          if (cloud && error.message === 'auth_required') onAuthRequired();
          else if (cloud && error.message === 'original_unavailable') setError('이 원본은 비공개 저장소에서 열 수 없습니다.');
          else setError(message[error.message] || '원문을 여는 중 오류가 발생했습니다.');
        });
    }
    return () => controller.abort();
  }, [route, cloud, onAuthRequired]);

  const selected = sources.find(s => s.version_id === route?.version);
  useEffect(() => {
    centerInside(navigation.current,
      navigation.current?.querySelector('[aria-current=location]') || null);
  }, [sources, route, query]);
  const filtered = sources.filter(s => `${s.title} ${s.version_label} ${s.id}`.toLowerCase().includes(query.trim().toLowerCase()));
  async function signOut() {
    setLogoutPending(true);
    setLogoutError(false);
    try {await onLogout();}
    catch {setLogoutError(true);}
    finally {setLogoutPending(false);}
  }
  return <main className="ev-app">
    <header className="ev-top"><div className="ev-brand"><FileSearch size={23} aria-hidden/><span>공시 검토실</span></div>
      <h1>원문 검토</h1><span className="ev-mode">{cloud ? 'Supabase 원본' : '개발 미리보기'}</span>
      {cloud && <a className="ci-nav-link" href="#intake">중앙 자료 접수</a>}
      {cloud && <a className="ci-nav-link" href="#chat">공시 챗봇</a>}
      {cloud && <a className="ci-nav-link" href="#search">중앙 근거 검색</a>}
      {cloud && <button className="ev-session-button" disabled={logoutPending} onClick={() => void signOut()}>로그아웃</button>}
    </header>
    {logoutError && <p className="ev-notice" role="alert">로그아웃하지 못했습니다. 다시 시도하세요.</p>}
    <div className="ev-layout">
      <aside className="ev-sidebar" aria-label="문서와 근거">
        <div className="ev-side-head"><h2>문서</h2><span>{sources.length}개</span></div>
        <label className="ev-search"><Search size={17} aria-hidden/>
          <input value={query} onChange={e => setQuery(e.target.value)} placeholder="문서 제목 검색" aria-label="문서 제목 검색"/>
        </label>
        {catalogError && <p role="alert">문서 목록을 열 수 없습니다.</p>}
        <nav className="ev-sources" ref={navigation} aria-label="문서 목록">
          {filtered.map(source => <div key={source.version_id}>
            <a className="ev-source" data-active={source === selected}
              href={linkTo(source.version_id, source.anchors[0].id)} aria-current={source === selected ? 'true' : undefined}>
              <span className="ev-format">{formatName[source.format]}</span>
              <span><b>{source.title}</b><small>{source.version_label}</small></span>
            </a>
            {source === selected && <ul className="ev-anchors">{source.anchors.map(anchor =>
              <li key={anchor.id}><a href={linkTo(source.version_id, anchor.id)}
                aria-current={route?.anchor === anchor.id ? 'location' : undefined}>
                {anchor.page && <span>{anchor.page}쪽</span>}{anchor.label}
              </a></li>)}</ul>}
          </div>)}
          {!filtered.length && !catalogError && <p>{
            !catalogReady ? '목록을 읽는 중…' : sources.length ? '검색 결과가 없습니다.' : '열 수 있는 원본이 없습니다.'
          }</p>}
        </nav>
      </aside>
      <section className="ev-document" aria-label="선택한 원문">
        <div className="ev-document-head">
          <div className="ev-title"><p>{selected?.version_label || '문서와 버전을 선택하세요'}</p>
            <h2>{selected?.title || (route ? '원문 찾는 중' : '문서 선택')}</h2></div>
          {data && <div className="ev-links"><a href={data.source_url} target="_blank" rel="noreferrer">
            <ExternalLink size={16} aria-hidden/> 공식 출처</a>
            <a href={data.raw_url} download><ArrowDownToLine size={16} aria-hidden/> 원본 저장</a></div>}
        </div>
        {data && <div className="ev-citation">
          <p><strong>{data.kind === 'image' ? '수동 확인 위치' : '선택한 인용'}</strong>
            {data.kind === 'pdf' && <span>PDF {data.page_index + 1}쪽{data.page_label && ` · 인쇄 쪽 ${data.page_label}`}</span>}
            {data.kind === 'html' && data.table_id && <span>{data.cell_id ? '표 셀' : '표'}</span>}
            <span className="ev-verified">원본 SHA-256 일치</span></p>
          <blockquote>{data.kind === 'image' ? data.location_note : data.text}</blockquote>
        </div>}
        {error && <p className="ev-notice" role="alert">{error}</p>}
        {!error && !data && <p className="ev-notice" role="status">
          {route ? '원본과 근거 위치 확인 중…' : '문서 목록에서 근거를 선택하세요.'}</p>}
        {data && <EvidenceDocument key={data.anchor_id} data={data} onAuthRequired={cloud ? onAuthRequired : undefined}/>}
        {data && <details className="ev-meta"><summary>원본 버전과 식별값</summary><dl>
          <dt>문서 버전</dt><dd>{data.version_label}</dd><dt>버전 ID</dt><dd>{data.version_id}</dd>
          <dt>근거 ID</dt><dd>{data.anchor_id}</dd><dt>SHA-256</dt><dd>{data.sha256}</dd>
          {data.location_check && <><dt>위치 확인</dt><dd>{data.location_check === 'db_matched' ? 'DB 위치 기록 일치' : '원본에서 위치 확인'}</dd></>}
          <dt>파일 크기</dt><dd>{data.bytes.toLocaleString('ko-KR')} bytes</dd>
        </dl></details>}
      </section>
    </div>
  </main>;
}

function SignIn({csrf, completed}: {csrf: string; completed: (value: ViewerSession) => void}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setPending(true);
    setError('');
    try {
      const session = await json<ViewerSession>('/api/session', {
        method: 'POST', headers: {'Content-Type': 'application/json', 'X-KDP-CSRF': csrf},
        body: JSON.stringify({identifier: fields.get('identifier'), password: fields.get('password')}),
      });
      form.reset();
      completed(session);
    } catch (cause) {
      const password = form.elements.namedItem('password');
      if (password instanceof HTMLInputElement) password.value = '';
      setError(message[(cause as Error).message] || '로그인하지 못했습니다.');
    } finally {setPending(false);}
  }
  return <main className="ev-app">
    <header className="ev-top"><div className="ev-brand"><FileSearch size={23} aria-hidden/><span>공시 검토실</span></div>
      <h1>원문 검토</h1><span className="ev-mode">Supabase 원본</span></header>
    <section className="ev-signin" aria-labelledby="ev-signin-title">
      <h2 id="ev-signin-title">프로젝트 Auth 로그인</h2>
      <p>개발 프로젝트에 등록한 계정으로 중앙 근거와 비공개 원본을 엽니다.</p>
      <form onSubmit={e => void submit(e)}>
        <label>회사 아이디 또는 이메일<input name="identifier" type="text" required autoComplete="username" autoCapitalize="none" spellCheck={false}/></label>
        <label>비밀번호<input name="password" type="password" required autoComplete="current-password"/></label>
        <button className="ev-session-button" type="submit" disabled={pending}>{pending ? '확인 중…' : '로그인'}</button>
      </form>
      {error && <p className="ev-signin-error" role="alert">{error}</p>}
    </section>
  </main>;
}

function ViewerRoot() {
  const [session, setSession] = useState<ViewerSession | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [route, setRoute] = useState(() => window.location.hash);
  const [logoutError, setLogoutError] = useState(false);
  useEffect(() => {
    const follow = () => setRoute(window.location.hash);
    window.addEventListener('hashchange', follow);
    return () => window.removeEventListener('hashchange', follow);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    json<ViewerSession>('/api/session', {signal: controller.signal}).then(setSession)
      .catch(() => {if (!controller.signal.aborted) setUnavailable(true);});
    return () => controller.abort();
  }, []);
  const requireLogin = useCallback(() => {
    setSession(current => current?.mode === 'supabase' ? {...current, signed_in: false} : current);
  }, []);
  async function logout() {
    if (session?.mode === 'supabase') {
      setSession(await json<ViewerSession>('/api/session/logout', {
        method: 'POST', headers: {'X-KDP-CSRF': session.csrf},
      }));
    }
  }
  if (!session) return <p className="ev-notice" role={unavailable ? 'alert' : 'status'}>
    {unavailable ? '원문 검토 서버에 연결하지 못했습니다.' : '원문 검토 여는 중…'}</p>;
  if (session.mode === 'supabase' && !session.signed_in) {
    return <SignIn csrf={session.csrf} completed={setSession}/>;
  }
  if (session.mode === 'supabase' && route === '#chat') {
    return <main className="ev-app ci-app">
      <header className="ev-top">
        <div className="ev-brand">공시 검토실</div><h1>공시 챗봇</h1>
        <a href="#search" className="ci-nav-link">중앙 근거 검색</a>
        <a href="#intake" className="ci-nav-link">중앙 자료 접수</a>
        <a href="#agm-rag" className="ci-nav-link">상법 개정 근거 추적</a>
        <button className="ev-session-button" onClick={() => {void logout().catch(() => setLogoutError(true));}}>로그아웃</button>
      </header>
      {logoutError && <p className="ev-notice" role="alert">로그아웃하지 못했습니다.</p>}
      <DisclosureChat central={{csrf: session.csrf, publicBase: 'http://127.0.0.1:4175/Key-Disclosure-Points/', onAuthRequired: requireLogin,
        geminiReady: session.gemini_ready === true,
        sharedGemini: session.shared_gemini === true,
        onGeminiReady: () => setSession(current => current?.mode === 'supabase' ? {...current, gemini_ready: true} : current)}}/>
    </main>;
  }
  if (session.mode === 'supabase' && (route === '#search' || route.startsWith('#search?'))) {
    return <CentralRagSearch key={route} route={route} csrf={session.csrf} onAuthRequired={requireLogin} onLogout={logout}/>;
  }
  if (session.mode === 'supabase' && route === '#agm-rag') {
    return <AgmRagTrace csrf={session.csrf} onAuthRequired={requireLogin} onLogout={logout}/>;
  }
  if (session.mode === 'supabase' && (route === '#intake' || /^#intake\/[0-9a-f-]{36}$/i.test(route))) {
    return <CentralIntake csrf={session.csrf} entryId={route.split('/')[1]} onAuthRequired={requireLogin} onLogout={logout}/>;
  }
  return <EvidenceApp cloud={session.mode === 'supabase'} onAuthRequired={requireLogin} onLogout={logout}/>;
}

createRoot(document.getElementById('evidence-root')!).render(<ViewerRoot/>);
