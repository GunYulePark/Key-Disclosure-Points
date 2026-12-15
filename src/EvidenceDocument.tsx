import {createElement, useEffect, useRef, useState, type ReactNode} from 'react';
import {RotateCw} from 'lucide-react';
import type {PDFDocumentProxy} from 'pdfjs-dist';
import './evidence-document.css';

export type InertNode = {text: string; marked?: boolean} |
  {tag: string; id?: string; children: InertNode[]; rowspan?: number; colspan?: number};
type Meta = {source_id: string; version_id: string; anchor_id: string; title: string; sha256: string;
  version_label: string; source_url: string; raw_url: string; bytes: number; format: string; text?: string;
  location_check?: 'db_matched' | 'source_verified'};
export type Evidence = Meta & (
  {kind: 'html' | 'text'; nodes: InertNode[]; section_id?: string; table_id?: string; row_id?: string; cell_id?: string} |
  {kind: 'pdf'; boxes: number[][]; page_index: number; page_count: number; page_label: string | null;
    intrinsic_rotation: number; width: number; height: number} |
  {kind: 'image'; location_note: string}
);

const allowed = new Set('article section div p blockquote h1 h2 h3 h4 h5 h6 ul ol li table caption thead tbody tfoot tr th td strong b em i small sup sub pre br'.split(' '));
function inert(node: InertNode, key: number): ReactNode {
  if ('text' in node) return node.marked ? <mark key={key}>{node.text}</mark> : node.text;
  // Never insert source HTML. Construct only explicit inert elements and attributes.
  if (!allowed.has(node.tag)) return null;
  const props = {key, id: node.id, rowSpan: node.rowspan, colSpan: node.colspan};
  return node.tag === 'br'
    ? createElement('br', props)
    : createElement(node.tag, props, node.children.map(inert));
}

export function centerInside(container: HTMLElement | null, child: Element | null) {
  if (!container || !child) return;
  const frame = container.getBoundingClientRect(), target = child.getBoundingClientRect();
  if (target.top < frame.top || target.bottom > frame.bottom) {
    container.scrollTop += target.top - frame.top - (container.clientHeight - target.height) / 2;
  }
  if (target.left < frame.left || target.right > frame.right) {
    container.scrollLeft += target.left - frame.left - (container.clientWidth - target.width) / 2;
  }
}

export function HtmlDocument({data}: {data: Pick<Extract<Evidence, {nodes: InertNode[]}>, 'kind' | 'nodes'>}) {
  const documentBody = useRef<HTMLDivElement>(null);
  useEffect(() => {
    centerInside(documentBody.current, documentBody.current?.querySelector('mark') || null);
  }, [data]);
  return <div className={data.kind === 'text' ? 'ev-html ev-text' : 'ev-html'} ref={documentBody} tabIndex={0}
    aria-label="원문 및 강조 표시">
    {data.nodes.map(inert)}
  </div>;
}

type PdfCitation = Pick<Extract<Evidence,{kind:'pdf'}>,'page_index'|'page_count'|'width'|'height'|'boxes'>;
export function PdfDocument({rawUrl, citation, onAuthRequired, fitWidth = false, assetBase = '/vendor/'}: {
  rawUrl: string; citation?: PdfCitation; onAuthRequired?: () => void; fitWidth?: boolean; assetBase?: string;
}) {
  const citedPage = citation?.page_index;
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [pageIndex, setPage] = useState(citedPage ?? 0);
  const [zoom, setZoom] = useState<number | 'fit'>(fitWidth ? 'fit' : 1);
  const [availableWidth, setAvailableWidth] = useState(0);
  const [rotation, setRotation] = useState(0);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const [size, setSize] = useState({width: 0, height: 0});
  const [boxes, setBoxes] = useState<{x: number; y: number; width: number; height: number}[]>([]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const firstHighlight = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const holder = scroll.current;
    if (zoom !== 'fit' || !holder) return;
    const observer = new ResizeObserver(([entry]) => setAvailableWidth(Math.floor(entry.contentRect.width)));
    observer.observe(holder);
    return () => observer.disconnect();
  }, [zoom]);

  useEffect(() => {
    const abort = new AbortController();
    let dispose: (() => Promise<void>) | undefined;
    let cancelled = false;
    load().catch(() => {if (!cancelled) setError('PDF 파일을 열 수 없습니다.');});
    async function load() {
      const pdfjs = await import('pdfjs-dist');
      const response = await fetch(rawUrl, {signal: abort.signal, credentials: "same-origin"});
      if (response.status === 401 && !cancelled) onAuthRequired?.();
      if (!response.ok) throw new Error('original_unavailable');
      const bytes = await response.arrayBuffer();
      if (cancelled) return;
      pdfjs.GlobalWorkerOptions.workerSrc = assetBase + (assetBase === '/vendor/' ? 'pdf.worker.min.mjs' : 'pdf.worker.min.js');
      const task = pdfjs.getDocument({data: bytes, cMapUrl: assetBase + 'cmaps/', cMapPacked: true,
        standardFontDataUrl: assetBase + 'standard_fonts/', wasmUrl: assetBase + 'wasm/'});
      dispose = () => task.destroy();
      const result = await task.promise;
      if (!cancelled) setDoc(result);
    }
    return () => {cancelled = true; abort.abort(); void dispose?.();};
  }, [rawUrl, onAuthRequired, assetBase]);

  useEffect(() => {
    if (!doc) return;
    let cancelled = false;
    let cancelRender: (() => void) | undefined;
    setReady(false);
    setError('');
    setBoxes([]);
    render().catch(() => {if (!cancelled) setError('PDF 페이지를 표시할 수 없습니다.');});
    async function render() {
      const target = canvas.current;
      if (!doc || !target) return;
      const page = await doc.getPage(pageIndex + 1);
      if (cancelled) return;
      const angle = (page.rotate + rotation) % 360;
      const baseViewport = page.getViewport({scale: 1, rotation: angle});
      const scale = zoom === 'fit' ? (availableWidth ? Math.min(1, availableWidth / baseViewport.width) : 1) : zoom;
      const viewport = page.getViewport({scale, rotation: angle});
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      target.width = Math.ceil(viewport.width * ratio);
      target.height = Math.ceil(viewport.height * ratio);
      setSize({width: viewport.width, height: viewport.height});
      const task = page.render({canvas: target, viewport,
        transform: ratio === 1 ? undefined : [ratio, 0, 0, ratio, 0, 0]});
      cancelRender = () => task.cancel();
      await task.promise;
      if (cancelled) return;
      if (citation && pageIndex === citedPage) {
        const [left, bottom, right, top] = page.view;
        if (Math.abs((right - left) - citation.width) > .5 || Math.abs((top - bottom) - citation.height) > .5) {
          setError('PDF 좌표계가 원본과 일치하지 않아 강조 표시를 숨겼습니다.');
        } else {
          const [a, b, c, d, e, f] = viewport.transform;
          const point = (x: number, y: number) => {
            const px = left + x, py = top - y;
            return [a * px + c * py + e, b * px + d * py + f];
          };
          setBoxes(citation.boxes.map(([x1, y1, x2, y2]) => {
            const p = point(x1, y1), q = point(x2, y2);
            return {x: Math.min(p[0], q[0]), y: Math.min(p[1], q[1]),
              width: Math.abs(p[0] - q[0]), height: Math.abs(p[1] - q[1])};
          }));
        }
      }
      setReady(true);
    }
    return () => {cancelled = true; cancelRender?.();};
  }, [doc, pageIndex, zoom, rotation, citation, citedPage, availableWidth]);

  useEffect(() => {centerInside(scroll.current, firstHighlight.current);}, [boxes]);
  return <div className="ev-pdf">
    <div className="ev-pdf-tools" aria-label="PDF 도구">
      <button disabled={pageIndex === 0} onClick={() => setPage(pageIndex - 1)}>이전</button>
      <span>{pageIndex + 1} / {doc?.numPages ?? citation?.page_count ?? "–"}쪽</span>
      <button disabled={!doc || pageIndex + 1 >= doc.numPages} onClick={() => setPage(pageIndex + 1)}>다음</button>
      {citedPage !== undefined && <button disabled={pageIndex === citedPage} onClick={() => setPage(citedPage)}>인용 쪽</button>}
      <label>배율 <select value={zoom} onChange={e => setZoom(e.target.value === 'fit' ? 'fit' : Number(e.target.value))}>
        <option value="fit">너비 맞춤</option>
        <option value={.75}>75%</option><option value={1}>100%</option><option value={1.25}>125%</option>
        <option value={1.5}>150%</option><option value={2}>200%</option>
      </select></label>
      <button onClick={() => setRotation((rotation + 90) % 360)} aria-label="오른쪽으로 90도 회전">
        <RotateCw size={15} aria-hidden/> 회전
      </button>
    </div>
    {error && <p className="ev-notice" role="alert">{error}</p>}
    {(!ready && !error) && <p className="ev-notice" role="status">PDF 페이지 여는 중…</p>}
    <div className="ev-pdf-scroll" ref={scroll} tabIndex={0} aria-label="PDF 원본 페이지">
      <div className="ev-paper" style={size} aria-hidden={!ready}>
        <canvas ref={canvas} style={size} aria-label={`PDF ${pageIndex + 1}쪽`}/>
        {boxes.map((b, i) => <span ref={i === 0 ? firstHighlight : undefined} className="ev-pdf-box" key={i}
          style={{left: b.x, top: b.y, width: b.width, height: b.height}} aria-hidden/>)}
      </div>
    </div>
  </div>;
}

export default function EvidenceDocument({data, onAuthRequired, fitWidth}: {
  data: Evidence; onAuthRequired?: () => void; fitWidth?: boolean;
}) {
  if (data.kind === 'pdf') return <PdfDocument rawUrl={data.raw_url} citation={data} onAuthRequired={onAuthRequired} fitWidth={fitWidth}/>;
  if (data.kind === 'image') return <img className="ev-image" src={data.raw_url} alt={data.location_note}/>;
  return <HtmlDocument data={data}/>;
}
