import {useState, type FormEvent} from "react";
import {ArrowUpRight, CircleAlert, Database, FileCheck, Search} from "lucide-react";
import "./agm-rag-trace.css";

type Evidence = {
  title: string; excerpt: string; url: string; xpath: string; sha256: string;
  version_id: string; passage_id?: string; rank?: number;
};
type Row = {
  key: string; label: string; authority: string; highlight: string; published_on: string;
  effective_on: string | null; receipt: string | null; central: Evidence | null; official?: Evidence;
  official_state: "skipped" | "verified" | "not_yet_public" | "unavailable" | "no_verified_row";
  db_state: "searchable" | "queued" | "not_indexed" | "unverified";
  can_queue?: boolean; intake?: {id: string; created_at: string} | null;
};
type Run = {
  state: "ready"; label: string; as_of: string; batch_id: string | null; checked_on: string | null;
  central_ms: number; official_ms: number; rows: Row[];
};
type Request = {question: string; as_of: string};

const examples = [
  {label: "감사위원 분리선출", question: "종근당 2027년 주총에서 감사위원 분리선출은 어떻게 바뀌나요? 한세실업 변경안과 가결도 보여줘."},
  {label: "감사위원 3% 제한", question: "감사위원 3% 의결권 제한 조문과 한세실업 정관 변경 사례를 찾아줘."},
  {label: "독립이사", question: "독립이사 구성 요건에 어떤 경과조치가 있고 종근당 이전 공시는 어땠어?"},
  {label: "집중투표", question: "집중투표 배제에 무슨 적용례가 있고 종근당이 기존에 어떻게 공시했어?"},
  {label: "전자주총", question: "전자주총 의무 시행일과 종근당 이전 소집공고에서 원문을 찾아줘."},
];
const officialStates = {
  not_yet_public: "이 판본은 조회 기준일 이후 공개됐습니다.",
  unavailable: "공식 포털 또는 원문 위치를 확인하지 못했습니다.",
  no_verified_row: "일치하는 공식 원문 위치를 확보하지 못했습니다.",
} as const;
const dbLabels = {searchable: "활성 색인 검색됨", queued: "중앙 DB 접수 · 색인 대기",
  not_indexed: "접수 전", unverified: "미확인"} as const;
const caseHref = "http://127.0.0.1:4174/Key-Disclosure-Points/#changes-ckd-agm-commercial-act";

function Source({row, evidence, asOf}: {row: Row; evidence: Evidence; asOf: string}) {
  const index = evidence.excerpt.indexOf(row.highlight);
  const start = Math.max(0, index - 64);
  const highlightEnd = index + row.highlight.length;
  const end = highlightEnd + 145;
  return <>
    <p className="agm-trace-meta">{row.authority} · {row.receipt || evidence.version_id} · 공개 {row.published_on}
      {row.effective_on && <> · {row.effective_on > asOf ? "시행 예정" : "시행"} {row.effective_on}</>}</p>
    <p className="agm-trace-excerpt">{index < 0 ? evidence.excerpt : <>
      {start > 0 && "…"}{evidence.excerpt.slice(start, index)}<mark>{row.highlight}</mark>
      {evidence.excerpt.slice(highlightEnd, end)}{end < evidence.excerpt.length && "…"}
    </>}</p>
    <a href={evidence.url} target="_blank" rel="noopener noreferrer">공식 원문 하이라이트 <ArrowUpRight size={14} aria-hidden /></a>
    <details><summary>원문 위치와 판본</summary>
      <dl>
        {evidence.passage_id && <><dt>청크 ID</dt><dd>{evidence.passage_id}</dd></>}
        <dt>판본 ID</dt><dd>{evidence.version_id}</dd>
        <dt>XPath</dt><dd>{evidence.xpath}</dd>
        <dt>원문 SHA-256</dt><dd>{evidence.sha256}</dd>
      </dl>
    </details>
  </>;
}

export default function AgmRagTrace({csrf, onAuthRequired, onLogout}: {
  csrf: string; onAuthRequired: () => void; onLogout: () => Promise<void>;
}) {
  const [question, setQuestion] = useState("");
  const [date, setDate] = useState("");
  const [request, setRequest] = useState<Request>();
  const [run, setRun] = useState<Run>();
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");

  async function execute(input: Request, queue?: string) {
    setBusy(queue ? "공식 원문 재확인 및 중앙 접수 중…" : "중앙 RAG를 검색하고 비어 있는 항목의 공식 원문을 확인하는 중…");
    setMessage("");
    if (!queue) {
      setRun(undefined);
      setRequest(input);
    }
    try {
      const response = await fetch("/api/rag/agm-trace", {
        method: "POST", headers: {"Content-Type": "application/json", "X-KDP-CSRF": csrf},
        body: JSON.stringify({...input, ...(queue && {queue})}),
      });
      if (response.status === 401) {
        onAuthRequired();
        return;
      }
      if (!response.ok) throw new Error(response.status === 400 ? "invalid" : "unavailable");
      const result = await response.json() as Run | {state: "scope_required" | "scope_company" | "batch_changed"};
      if (result.state === "scope_required") {
        setMessage("감사위원 분리선출, 3% 제한, 독립이사, 집중투표, 전자주총 중 한 가지를 질문해 주세요.");
        return;
      }
      if (result.state === "scope_company") {
        setMessage("이 화면에서 확인할 수 있는 공시는 종근당 이전 공시와 한세실업 비교 사례입니다.");
        return;
      }
      if (result.state !== "ready") {
        setRun(undefined);
        setMessage("조회 중 중앙 활성 배치가 바뀌었습니다. 질문을 다시 실행해 주세요.");
        return;
      }
      if (queue && run?.batch_id === result.batch_id) {
        const updated = result.rows[0];
        const next = run.rows.map(row => row.key === queue ? updated : row);
        setRun({...run, rows: next});
        setMessage(updated.db_state === "queued" ? "중앙 DB에서 접수 기록을 다시 읽어 확인했습니다." :
          updated.db_state === "searchable" ? "이 근거가 중앙 색인에서 검색됩니다." :
            "접수를 확인하지 못했습니다. 해당 근거와 접수 권한을 확인해 주세요.");
        return;
      }
      if (queue) {
        setRun(undefined);
        setMessage("중앙 배치가 바뀌었습니다. 질문을 다시 실행해 근거와 접수 상태를 확인해 주세요.");
        return;
      }
      setRun(result);
    } catch (error) {
      setMessage(error instanceof Error && error.message === "invalid" ?
        "질문 길이와 조회 기준일을 확인해 주세요." : "중앙 개발 서버의 응답을 확인하지 못했습니다. 다시 실행해 주세요.");
    } finally {
      setBusy("");
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!busy && question.trim()) void execute({question: question.trim().replace(/\s+/gu, " "), as_of: date});
  }

  return <main className="ev-app ci-app agm-trace">
    <header className="ev-top">
      <div className="ev-brand">공시 검토실</div><h1>상법 개정 근거 추적</h1>
      <nav aria-label="검토실 화면">
        <a className="ci-nav-link" href={caseHref}>상법 개정 사례</a>
        <a className="ci-nav-link" href="#search">중앙 근거 검색</a>
        <a className="ci-nav-link" href="#intake">중앙 자료 접수</a>
      </nav>
      <button className="ev-session-button" type="button" onClick={() => void onLogout().catch(() => setMessage("로그아웃하지 못했습니다."))}>로그아웃</button>
    </header>

    <form className="ci-form agm-trace-form" onSubmit={submit}>
      <label htmlFor="agm-trace-question">상법 개정 관련 질문</label>
      <textarea id="agm-trace-question" value={question} rows={2} maxLength={300} required disabled={!!busy}
        onChange={event => setQuestion(event.target.value)} placeholder="예: 종근당 기존 공시에서 집중투표가 어떻게 기재됐어?" />
      <div className="agm-trace-examples" aria-label="예시 질문">
        {examples.map(example => <button type="button" key={example.label} disabled={!!busy}
          onClick={() => setQuestion(example.question)}>{example.label}</button>)}
      </div>
      <div className="agm-trace-controls">
        <label>공개자료 조회 기준일<input type="date" value={date} disabled={!!busy} onChange={event => setDate(event.target.value)} /></label>
        <button type="submit" className="ev-session-button" disabled={!!busy || !question.trim()}>근거 흐름 보기</button>
        <small>기준일이 없으면 오늘까지 공개된 자료를 확인합니다. 종근당과 한세실업 사례에서 한 가지 개정 주제를 검토합니다.</small>
      </div>
    </form>
    <p className="agm-trace-status" role="status">{busy || message}</p>

    {run && <>
      <div className="agm-trace-run">
        <h2>{run.label}</h2><span>공개자료 {run.as_of} 기준 · 중앙 배치 기준일 {run.checked_on || "미확인"}</span>
        {run.batch_id && <details><summary>활성 배치 ID</summary><code>{run.batch_id}</code></details>}
      </div>
      <div className="agm-trace-grid">
        <section className="agm-trace-card">
          <h3><Search size={18} aria-hidden />중앙 RAG 검색</h3>
          <p>{run.rows.filter(row => row.central).length}/{run.rows.length}개 근거 · {run.central_ms.toLocaleString("ko-KR")}ms</p>
          <ul>{run.rows.map(row => <li key={row.key}>
            <h4>{row.label}</h4>
            {row.central ? <Source row={row} evidence={row.central} asOf={run.as_of} /> :
              <span className="agm-trace-pill missing">일치하는 근거 없음</span>}
          </li>)}</ul>
        </section>
        <section className="agm-trace-card">
          <h3><FileCheck size={18} aria-hidden />공식 원문 추가 검증</h3>
          <p>{run.rows.filter(row => row.official).length}개 추가 확인 · {run.official_ms.toLocaleString("ko-KR")}ms</p>
          <ul>{run.rows.filter(row => row.official_state !== "skipped").map(row => <li key={row.key}>
            <h4>{row.label}</h4>
            {row.official ? <Source row={row} evidence={row.official} asOf={run.as_of} /> : <>
              <span className="agm-trace-pill missing"><CircleAlert size={14} aria-hidden />미확인</span>
              <p>{officialStates[row.official_state as keyof typeof officialStates]}</p>
            </>}
          </li>)}</ul>
          {run.rows.every(row => row.central) && <p>필요한 근거를 모두 중앙 색인에서 찾았습니다.</p>}
        </section>
        <section className="agm-trace-card">
          <h3><Database size={18} aria-hidden />중앙 DB 반영</h3>
          <p>공식 링크와 검증 위치를 중앙에 접수합니다. 활성 색인에서 조회되어야 검색 완료로 표시됩니다.</p>
          <ul>{run.rows.map(row => <li key={row.key}>
            <h4>{row.label}</h4>
            <span className={"agm-trace-pill " + (row.db_state === "searchable" ? "ready" : "missing")}>{dbLabels[row.db_state]}</span>
            {row.intake && <p><a href={"#intake/" + row.intake.id}>중앙 접수 기록 열기</a></p>}
            {row.db_state === "not_indexed" && (row.can_queue ?
              <button className="agm-trace-queue" type="button" disabled={!!busy || !request} onClick={() => {
                if (request) void execute(request, row.key);
              }}>검토용으로 중앙 접수</button> : <p>편집자 계정으로 접수할 수 있습니다.</p>)}
          </li>)}</ul>
        </section>
      </div>
      <aside className="agm-trace-unverified">
        <strong>미확인</strong> 종근당의 2027년 안건 확정, 후보·임기 및 의결 결과는 별도 공식 공시에서 확인해야 합니다.
      </aside>
    </>}
  </main>;
}
