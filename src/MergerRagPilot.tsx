import {useState, type FormEvent} from "react";
import {GitBranch, Search} from "lucide-react";
import {EvidencePreviewScope, EvidenceToggle} from "./EvidencePreview";
import filingCases from "./merger-filing-cases.json";
import "./merger-rag.css";

type Fact = "yes" | "no" | "unknown";
type Question = {question: string; eventDate: string; affiliated: Fact; whollyOwnedNoShares: Fact; draft: boolean};
type Card = {id: string; title: string; kind: string; body: string; location: string; source_label: string; source_url: string};
type Checked = {
  status: "review"; date: string; era: "new" | "old"; model: string; fingerprint: string; cards: Card[];
  checks: {title: string; detail: string; evidence: string[]}[];
  search: {keyword: string[]; semantic: string[]; hybrid: string[]; related: string[];
    paths: {head: string; head_title: string; predicate: string; tail: string; tail_title: string; reason: string}[]};
  labels: Record<string, string>;
  draft?: {status: "unconfigured"} | {status: "rules_only"} | {status: "unavailable"; reason: string; model: string} |
    {status: "generated"; model: string; items: {title: string; text: string; citations: string[]; source?: "rule"}[]};
};
type Result = Checked | {status: "missing_date" | "unsupported" | "outside_snapshot" | "facts_conflict" | "date_conflict"; message: string};

const sample: Question = {question: "계열사 합병의 외부평가기관은 누가 선정하고, 어떤 자료를 공시해야 하나요?",
  eventDate: "", affiliated: "yes", whollyOwnedNoShares: "unknown", draft: false};
const labels = {condition: "적용 조건", rule: "공포 규정", filing: "공시 항목", guidance: "개정예고", case: "종전 공시 사례"};
const relation = {triggers: "적용", requires: "연결 의무", excepts: "예외", documents: "공시·서식", illustrated_by: "실제 사례"};
const errors: Record<string, string> = {
  pilot_busy: "다른 검토가 진행 중입니다. 잠시 뒤 다시 시도하세요.",
  invalid_pilot_input: "질문과 이사회 결의일을 확인하세요.",
  local_request_required: "개발 미리보기 주소에서 다시 열어주세요.",
  pilot_unavailable: "로컬 검색 모델 또는 데이터베이스를 열 수 없습니다. 개발 서버 상태를 확인하세요.",
};
const draftFailures: Record<string, string> = {
  quota: "Gemini 프로젝트의 호출 한도에 도달했습니다.",
  access_denied: "Gemini API 키 또는 프로젝트의 접근 권한을 확인하세요.",
  model_unavailable: "이 프로젝트에서 요청한 Gemini 모델을 사용할 수 없습니다.",
  provider_unavailable: "Gemini 서버가 일시적으로 응답할 수 없습니다.",
  truncated: "Gemini 응답이 길이 제한으로 잘렸습니다.",
  blocked: "Gemini가 초안 생성을 완료하지 않았습니다.",
  invalid_output: "Gemini 초안의 점검 항목이나 근거가 일치하지 않습니다.",
  timeout: "Gemini가 제한 시간 안에 응답하지 않았습니다.",
};

function EvidenceCard({card}: {card: Card}) {
  return <article className="merger-rag-card">
    <span>{labels[card.kind as keyof typeof labels] ?? "참고 근거"}</span>
    <h4>{card.title}</h4><p>{card.body}</p>
    <EvidenceToggle preview={{title: card.title, location: card.location, note: {label: "공식 자료 대조 요약", text: card.body},
      links: [{label: card.source_label, url: card.source_url}]}}/>
  </article>;
}

function FilingCases() {
  return <details className="merger-rag-trace">
    <summary>실제 합병 공시와 정정 사례</summary>
    <EvidencePreviewScope>
      {filingCases.map(filing => <article key={filing.company} className="merger-rag-card">
        <span>{filing.status} · 결의 {filing.decisionDate}</span>
        <h3>{filing.company}</h3>
        <p>{filing.summary}</p>
        <p><strong>{filing.impact}</strong> · {filing.action}</p>
        <div className="merger-rag-evidence">
          {filing.evidence.map(source => <EvidenceToggle key={source.url} label={source.label} preview={{
            title: `${filing.company} · ${source.label}`, location: source.location,
            links: [{label: "DART 원문", url: source.url}],
          }}/>)}
        </div>
      </article>)}
      <div className="merger-rag-evidence">
        <EvidenceToggle label="사례 적용 당시 작성기준" preview={{title: "기업공시서식 작성기준(2026.11.13. 시행)",
          location: "제12-2-2조 · PDF 269쪽(인쇄 263쪽) / 별지 제38-44호 목록 · PDF 392쪽(인쇄 386쪽)",
          links: [
            {label: "외부평가 기재 기준", url: "https://www.fss.or.kr/fss/cmmn/file/fileDown.do?atchFileId=ec1655e433d04a708565d4faa646b394&fileSn=4#page=269"},
            {label: "회사합병 결정 서식 목록", url: "https://www.fss.or.kr/fss/cmmn/file/fileDown.do?atchFileId=ec1655e433d04a708565d4faa646b394&fileSn=4#page=392"},
          ],
        }}/>
        <EvidenceToggle label="12월 9일 개정 서식" preview={{title: "기업공시서식 작성기준(2026.12.9. 시행)",
          location: "회사합병 결정 제38-44호 · 별지 PDF 558–562쪽 / 선정 의견서 제1-4호 · 별지 PDF 51–52쪽",
          links: [
            {label: "회사합병 결정 제38-44호", url: "https://www.fss.or.kr/fss/cmmn/file/fileDown.do?atchFileId=a3df6e23f8f1439690258d8165baf444&fileSn=5#page=558"},
            {label: "감사·감사위원회 선정 의견서", url: "https://www.fss.or.kr/fss/cmmn/file/fileDown.do?atchFileId=a3df6e23f8f1439690258d8165baf444&fileSn=5#page=51"},
          ],
        }}/>
      </div>
    </EvidencePreviewScope>
  </details>;
}

function Checklist({result}: {result: Checked}) {
  const byId = new Map(result.cards.map(card => [card.id, card]));
  function evidenceControls(ids: string[]) {
    return ids.map(id => {
      const card = byId.get(id);
      if (!card) return null;
      return <EvidenceToggle key={id} label={card.title} preview={{title: card.title, location: card.location,
        note: {label: "공식 자료 대조 요약", text: card.body}, links: [{label: card.source_label, url: card.source_url}]}}/>;
    });
  }
  return <EvidencePreviewScope>
    <div className="merger-rag-results">
      <div className="merger-rag-version">
        <strong>{result.era === "old" ? "종전 규정 검토" : "개정 규정 검토"}</strong>
        <span>이사회 결의일 {result.date} · 담당자 확인 전</span>
      </div>
      <ol className="merger-rag-checks">
        {result.checks.map(check => <li key={check.title}>
          <h3>{check.title}</h3><p>{check.detail}</p>
          <div className="merger-rag-evidence">{evidenceControls(check.evidence)}</div>
        </li>)}
      </ol>
      {result.draft?.status === "generated" && <div className="merger-rag-draft">
        <h3>Gemini 검토 초안</h3><p className="merger-rag-hint">{result.draft.model} · 담당자 검토 전</p>
        <ol className="merger-rag-checks">{result.draft.items.map(item => <li key={item.title}>
          <h4>{item.title}</h4><p>{item.text}</p>
          {item.source === "rule" && <span className="merger-rag-hint">규정 점검표</span>}
          <div className="merger-rag-evidence">{evidenceControls(item.citations)}</div>
        </li>)}</ol>
      </div>}
      {result.draft?.status === "rules_only" && <p className="merger-rag-hint">규정 점검표에서 전체 항목을 확인할 수 있습니다.</p>}
      {(result.draft?.status === "unconfigured" || result.draft?.status === "unavailable") && <p className="merger-rag-hint">
        {result.draft.status === "unconfigured" ? "Gemini 연결 설정이 필요합니다." :
          draftFailures[result.draft.reason] ?? "Gemini 초안을 확인하지 못했습니다."} 기본 점검 결과를 표시합니다.
      </p>}
      <details className="merger-rag-trace">
        <summary>검색 결과와 규정 관계</summary>
        <dl>
          {([["keyword", "키워드"], ["semantic", "벡터"], ["hybrid", "결합 순위"], ["related", "관계로 추가"]] as const).map(([key, name]) =>
            <div key={key}><dt>{name}</dt><dd>{result.search[key].map(id => result.labels[id]).join(" · ") || "없음"}</dd></div>)}
        </dl>
        {!!result.search.paths.length && <ul className="merger-rag-paths">
          {result.search.paths.map(path => <li key={path.head + path.predicate + path.tail}>
            <b>{path.head_title}</b> <span>{relation[path.predicate as keyof typeof relation]} →</span> <b>{path.tail_title}</b>
            <p>{path.reason}</p>
          </li>)}
        </ul>}
        <p className="merger-rag-hint">{result.model} · 자료 판본 {result.fingerprint}</p>
      </details>
      <details className="merger-rag-trace"><summary>찾은 근거 {result.cards.length}건</summary>
        <div className="merger-rag-cards">{result.cards.map(card => <EvidenceCard key={card.id} card={card}/>)}</div>
      </details>
    </div>
  </EvidencePreviewScope>;
}

export default function MergerRagPilot() {
  const [input, setInput] = useState<Question>(sample);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  function update(change: Partial<Question>) {
    setInput(current => ({...current, ...change}));
    setResult(null);
    setError("");
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(""); setResult(null); setPending(true);
    try {
      const response = await fetch(new URL("./api/merger-rag", document.baseURI), {
        method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(input),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(errors[body.error] ?? errors.pilot_unavailable);
      setResult(body);
    } catch (cause) {
      setError(cause instanceof Error && Object.values(errors).includes(cause.message) ? cause.message : errors.pilot_unavailable);
    } finally {
      setPending(false);
    }
  }
  return <section className="merger-rag" aria-labelledby="merger-rag-title">
    <header><GitBranch size={20} aria-hidden/><div><h2 id="merger-rag-title">합병 공시 검토</h2>
      <p>개발 시범 · 일반 주권상장법인의 합병 · 2026.12.01–12.09 결의</p></div></header>
    <form onSubmit={submit}>
      <fieldset disabled={pending}>
        <div className="merger-rag-presets" aria-label="시행일 예시">
          <button type="button" className="secondary" onClick={() => update({...sample, eventDate: "2026-12-08"})}>12월 8일 결의</button>
          <button type="button" className="secondary" onClick={() => update({...sample, eventDate: "2026-12-09"})}>12월 9일 결의</button>
        </div>
        <label>검토할 질문<textarea required maxLength={320} rows={2} value={input.question}
          onChange={e => update({question: e.target.value})}/></label>
        <div className="merger-rag-facts">
          <label>이사회 결의일<input type="date" value={input.eventDate}
            onChange={e => update({eventDate: e.target.value})}/></label>
          <label>계열회사 간 거래<select value={input.affiliated} onChange={e => update({affiliated: e.target.value as Fact})}>
            <option value="unknown">미확인</option><option value="yes">계열</option><option value="no">비계열</option>
          </select></label>
          <label>전량 보유 및 신주 미발행<select value={input.whollyOwnedNoShares}
            onChange={e => update({whollyOwnedNoShares: e.target.value as Fact})}>
            <option value="unknown">미확인</option><option value="yes">두 요건 충족</option><option value="no">충족하지 않음</option>
          </select></label>
        </div>
        <div className="merger-rag-actions">
          <button type="submit" className="primary"><Search size={15} aria-hidden/>검토 실행</button>
          <label><input type="checkbox" checked={input.draft} onChange={e => update({draft: e.target.checked})}/>Gemini 초안 추가</label>
        </div>
      </fieldset>
    </form>
    {pending && <p role="status" className="merger-rag-hint">근거를 검색 중입니다. 최초 실행 시 모델을 불러옵니다.</p>}
    {error && <p role="alert" className="merger-rag-error">{error}</p>}
    {result && (result.status === "review" ? <Checklist result={result}/> :
      <p role="status" className="merger-rag-hint">{result.message}</p>)}
    <FilingCases/>
  </section>;
}
