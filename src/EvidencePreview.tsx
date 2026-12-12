import {createContext, lazy, Suspense, useContext, useEffect, useId, useRef, useState, useSyncExternalStore,
  type ReactNode} from "react";
import {ArrowUpRight, FileSearch, X} from "lucide-react";
import type {Evidence} from "./EvidenceDocument";
import "./evidence-preview.css";

const EvidenceDocument = lazy(() => import("./EvidenceDocument"));
const PdfDocument = lazy(() => import("./EvidenceDocument").then(module => ({default: module.PdfDocument})));
const desktopQuery = "(min-width: 900px)";

type Preview = {
  title: string;
  location?: string;
  note?: {label: string; text: string};
  links: {label: string; url: string}[];
  verifiedDartRow?: boolean;
  verifiedKindRow?: boolean;
  verifiedHref?: string;
  intakePdfUrl?: string;
};
type Selection = {id: string; preview: Preview; button: HTMLButtonElement};
type PreviewContext = {
  selected: Selection | null;
  desktop: boolean;
  panelId: string;
  onAuthRequired?: () => void;
  toggle: (selection: Selection) => void;
  close: () => void;
};
const Context = createContext<PreviewContext | null>(null);

function watchDesktop(notify: () => void) {
  const media = window.matchMedia(desktopQuery);
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
}

function isDesktop() {
  return window.matchMedia(desktopQuery).matches;
}

function evidenceEndpoint(href: string | undefined) {
  const match = href?.match(/^#viewer\/([a-f0-9-]{36})\/([^/]+)$/i);
  if (!match) return undefined;
  try {
    return "/api/evidence/" + match[1] + "/" + encodeURIComponent(decodeURIComponent(match[2]));
  } catch {
    return undefined;
  }
}

function safeLink(url: string | undefined) {
  if (!url) return undefined;
  if (url.startsWith("#")) return url;
  try {
    const parsed = new URL(url);
    return (parsed.protocol === "https:" || parsed.protocol === "http:") && !parsed.username && !parsed.password
      ? parsed.href : undefined;
  } catch {
    return undefined;
  }
}

export function EvidencePreviewScope({children, onAuthRequired}: {children: ReactNode; onAuthRequired?: () => void}) {
  const [selected, setSelected] = useState<Selection | null>(null);
  const desktop = useSyncExternalStore(watchDesktop, isDesktop, () => false);
  const panelId = useId();
  function close() {
    selected?.button.focus({preventScroll: true});
    setSelected(null);
  }
  function toggle(selection: Selection) {
    if (selected?.id === selection.id) close();
    else setSelected(selection);
  }
  return <Context.Provider value={{selected, desktop, panelId, onAuthRequired, toggle, close}}>
    <div className="evidence-split" data-active={!!selected && desktop} onKeyDown={event => {
      if (!selected || event.key !== "Escape") return;
      event.stopPropagation();
      close();
    }}>
      <div className="evidence-split-main">{children}</div>
      {selected && desktop && <EvidencePanel key={selected.id} preview={selected.preview}/>}
    </div>
  </Context.Provider>;
}

export function EvidenceToggle({preview, label = "근거 보기"}: {preview: Preview; label?: string}) {
  const context = useContext(Context);
  const id = useId();
  if (!context) return null;
  const expanded = context.selected?.id === id;
  return <>
    <button type="button" className="evidence-trigger" aria-expanded={expanded}
      aria-controls={expanded ? context.panelId : undefined} title={preview.location || preview.title}
      onClick={event => context.toggle({id, preview, button: event.currentTarget})}>
      <FileSearch size={14} aria-hidden/>{label}
    </button>
    {expanded && !context.desktop && <EvidencePanel preview={preview}/>}
  </>;
}

const failures: Record<string, string> = {
  original_or_anchor_verification_failed: "원본과 인용 위치가 일치하지 않습니다.",
  version_or_anchor_not_found: "이 문서 판본에서 인용 위치를 찾을 수 없습니다.",
  original_unavailable: "이 계정으로 열 수 있는 저장 원본이 없습니다.",
  workspace_access_denied: "이 계정에는 저장 원문 열람 권한이 없습니다.",
};

function EvidencePanel({preview}: {preview: Preview}) {
  const {desktop, panelId, onAuthRequired, close} = useContext(Context)!;
  const heading = useRef<HTMLHeadingElement>(null);
  const [data, setData] = useState<Evidence | null>(null);
  const [error, setError] = useState("");
  const endpoint = onAuthRequired ? evidenceEndpoint(preview.verifiedHref) : undefined;
  const intakePdf = onAuthRequired && /^\/api\/intake\/[a-f0-9-]{36}\/pdf$/i.test(preview.intakePdfUrl ?? "")
    ? preview.intakePdfUrl : undefined;

  useEffect(() => {
    heading.current?.focus({preventScroll: true});
    if (!desktop) heading.current?.scrollIntoView({block: "nearest"});
  }, [desktop]);

  useEffect(() => {
    if (!endpoint) return;
    const requestUrl = endpoint;
    const abort = new AbortController();
    async function load() {
      try {
        const response = await fetch(requestUrl, {signal: abort.signal, credentials: "same-origin"});
        if (abort.signal.aborted) return;
        if (response.status === 401) {
          onAuthRequired?.();
          return;
        }
        const body = await response.json();
        if (abort.signal.aborted) return;
        if (!response.ok) setError(failures[body.error] ?? "저장 원문을 열 수 없습니다.");
        else setData(body as Evidence);
      } catch {
        if (!abort.signal.aborted) setError("저장 원문을 열 수 없습니다.");
      }
    }
    void load();
    return () => abort.abort();
  }, [endpoint, onAuthRequired]);

  const links = data?.source_url && !preview.links.some(item => item.url === data.source_url)
    ? [{label: "공식 원문", url: data.source_url}, ...preview.links] : preview.links;
  const loading = <p className="evidence-message" role="status">저장 원문 여는 중…</p>;
  return <section className="evidence-preview" id={panelId} aria-labelledby={panelId + "-title"}>
    <header className="evidence-preview-head">
      <div><span>원문 근거</span><h2 id={panelId + "-title"} ref={heading} tabIndex={-1}>{data?.title || preview.title}</h2></div>
      <button type="button" className="evidence-preview-close" aria-label="근거 닫기" onClick={close}><X size={18} aria-hidden/></button>
    </header>
    <div className="evidence-preview-info">
      <p className="evidence-preview-state" data-verified={preview.verifiedDartRow || preview.verifiedKindRow || (!!data && data.kind !== "image")}>
        {data ? data.kind === "image" ? "수동 위치 확인" : "저장 원본 확인" :
          error ? "원문 위치 확인 불가" : endpoint ? "인용 위치 확인 중" :
          preview.verifiedDartRow ? "검증된 DART 원문 위치" :
          preview.verifiedKindRow ? "검증된 KIND 원문 위치" :
          preview.note?.label === "원문 발췌" ? "공시 원문 발췌" : "문장·셀 위치 미확인"}
      </p>
      {data?.version_label && <p>{data.version_label}</p>}
      {data?.kind === "pdf" && <p>PDF {data.page_index + 1}쪽{data.page_label && ` · 인쇄 쪽 ${data.page_label}`}</p>}
      {data?.kind === "html" && <p>{data.cell_id ? "표 셀 강조" : data.table_id ? "표 안의 인용 강조" : "문단 내 인용 강조"}</p>}
      {preview.location && <p>{preview.location}</p>}
      {error && <p role="alert" className="evidence-error">{error}</p>}
      {data?.text && <blockquote>{data.text}</blockquote>}
      {!data && preview.note && <div className="evidence-preview-note"><span>{preview.note.label}</span><p>{preview.note.text}</p></div>}
      {!!links.length && <ul className="evidence-preview-links">
        {links.map(({label, url}) => {
          const href = safeLink(url);
          if (!href) return null;
          return <li key={url}><a href={href} target={href.startsWith("#") ? undefined : "_blank"}
            rel="noopener noreferrer">{label}<ArrowUpRight size={13} aria-hidden/></a></li>;
        })}
      </ul>}
    </div>
    {endpoint && !data && !error && loading}
    {data && <Suspense fallback={loading}><EvidenceDocument data={data} onAuthRequired={onAuthRequired} fitWidth/></Suspense>}
    {intakePdf && <Suspense fallback={loading}><PdfDocument rawUrl={intakePdf} onAuthRequired={onAuthRequired} fitWidth/></Suspense>}
  </section>;
}
