import { lazy, Suspense, useEffect, useMemo, useRef, useState, type FormEvent, type Ref } from "react";
import { Copy, Send } from "lucide-react";
import bioGuide from "./bio-december-guide.json";
import {EvidencePreviewScope, EvidenceToggle} from "./EvidencePreview";
import { chatCompanies, chatQuery, correctionReceiptEvidence, searchDisclosureLibrary, type ChatCompany, type ChatDetail, type ChatEvidence, type ChatFiling, type ChatSource, type TreasuryComparison } from "./disclosure-library";
import { referenceCorrectionDecision, reviewDisclosureDecision } from "./disclosure-decisions";
import { asksForLaterCorrectionEvidence, correctionComparisonStatus } from "./correction-conflict";
import { compareRegisteredCorrectionBody } from "./correction-body-comparison";
import { dartRowBelongsTo } from "./correction-reference-cases";
import { DividendVersionTable } from "./DividendVersionTable";
import { TreasuryCompanyTable } from "./TreasuryCompanyReview";
import KyongboFilingPairs from "./KyongboFilingPairs";
import {collectedRevisionQuery, revisionReviewHref} from "./revision-review";
import {assetStatementAmendment,groupAssetCheckedThrough,type AssetEditionComparison} from "./group-assets";
import {assetReviewHref} from "./ckd-asset-review";
import {isPublicEventAmendment} from "./public-event-query.mjs";
import {treasuryProcedureQuestion} from "./treasury-procedure-query.mjs";
import {ckdCpCheckedThrough} from "./ckd-cp-query.mjs";
import {publicEventCheckedThrough} from "./public-event-review";
import {ownershipCitationId, ownershipReviewThrough, type OwnershipCaseReview} from "./ownership-review";
import {ruleCitationId, useOwnershipCitationReview, type OwnershipCitationResult} from "./ownership-citation-review";
import OwnershipScenarioAnswer from "./OwnershipScenarioAnswer";
import {ownershipReviewReport} from "./ownership-review-report";
import {bioRuleQuery,formRuleQuery,fssBioBestPracticeQuery,governanceRuleQuery} from "./form-rule-query.mjs";
import {statutoryRuleQuery} from "./statutory-rule-query.mjs";
import {krxRuleQuery} from "./krx-rule-query.mjs";
import {centralAnnualPeriodPlan, centralFilingComparisonPlan, centralFilingPlan, centralFilingReviewPlan, centralRuleHref} from "./central-rag-route";
import {agmApplicationQuery} from "./agm-application-query";
import {runTreasuryWorkflow, treasuryWorkflowQuestion, treasuryWorkflowSearchTargets, type TreasuryWorkflowObservation,
  type TreasuryWorkflowQuery,type TreasuryWorkflowStep} from "./treasury-review-workflow";
import { assessMilestone, ckd510, parseMilestoneQuestion, receiptLabels, stageLabels, startingFacts, type MilestoneFacts, type MilestoneStage, type ReceiptStatus } from "./milestone-review";
import "./disclosure-chat.css";

declare const __KDP_CENTRAL_PREVIEW__: boolean;
const DisclosureSearchTrace = typeof __KDP_CENTRAL_PREVIEW__ !== "undefined" && __KDP_CENTRAL_PREVIEW__
  ? lazy(() => import("./DisclosureSearchTrace")) : null;
const RevisionChatAnswer = typeof __KDP_CENTRAL_PREVIEW__ !== "undefined" && __KDP_CENTRAL_PREVIEW__
  ? lazy(() => import("./RevisionChatAnswer")) : null;
const PublicCaseAnswerLinks = typeof __KDP_CENTRAL_PREVIEW__ !== "undefined" && __KDP_CENTRAL_PREVIEW__
  ? lazy(() => import("./PublicCaseAnswerLinks")) : null;
const FormRuleAnswer = typeof __KDP_CENTRAL_PREVIEW__ !== "undefined" && __KDP_CENTRAL_PREVIEW__
  ? lazy(() => import("./FormRuleAnswer")) : null;
const OwnershipPlanCheck = lazy(() => import("./OwnershipPlanCheck"));
const CentralRuleAnswer = lazy(() => import("./CentralRuleAnswer"));
const CentralAgmApplication = lazy(() => import("./CentralAgmApplication"));
const CentralFilingAnswer = lazy(() => import("./CentralFilingAnswer"));
const CentralFilingReview = lazy(() => import("./CentralFilingReview"));
const CentralFilingOriginal = lazy(() => import("./CentralRagSearch").then(module => ({default: module.FilingOriginal})));
const CentralEditionComparison = lazy(() => import("./CentralFilingAnswer").then(module => ({default:module.CentralEditionComparison})));
const CentralAnnualPeriodComparison = lazy(() => import("./CentralFilingAnswer").then(module => ({default:module.CentralAnnualPeriodComparison})));
const centralReviewExamples = [
  "경보제약이 2024년 2월 26일 KIND에 낸 주주총회소집결의에서 예정 일시, 장소, 현금배당안과 실제 배당 가결 여부를 알려줘.",
  "2026년 3월 18일 DART에 제출한 종근당의 2025년 사업보고서에서 연결 자산총계와 부채총계는?",
];
const centralPreview = typeof __KDP_CENTRAL_PREVIEW__ !== "undefined" && __KDP_CENTRAL_PREVIEW__;

const sourceLinks = {
  assets:"https://dart.fss.or.kr/report/viewer.do?rcpNo=20260318001376&dcmNo=11142292&eleId=20&offset=425596&length=58608&dtd=dart4.xsd",
  sales:"https://dart.fss.or.kr/report/viewer.do?rcpNo=20260318001376&dcmNo=11142292&eleId=21&offset=484204&length=20759&dtd=dart4.xsd",
  initial:"https://dart.fss.or.kr/report/viewer.do?rcpNo=20231106800224&dcmNo=9483150&eleId=0&offset=0&length=0&dtd=HTML",
  previous:"https://dart.fss.or.kr/report/viewer.do?rcpNo=20250522800261&dcmNo=10655815&eleId=0&offset=0&length=0&dtd=HTML",
  quarter:"https://dart.fss.or.kr/report/viewer.do?rcpNo=20261116002243&dcmNo=11662807&eleId=17&offset=274968&length=163242&dtd=dart4.xsd",
};
const example = "CKD-510 마일스톤 300억 원을 받으면 공시해야 하나요?";
const questions = ["종근당 3분기 자기주식보고서를 첨부해야 하나요?", "2026년 8월 14일 기준으로 종근당홀딩스 반기 자기주식보고서가 첨부됐나요?", "종근당홀딩스 배당기준일을 바꿔야 하나요?", "경보제약 지배구조 핵심지표 O/X는?", example,
  "2025년 5월 22일 기준 종근당 CKD-510 마일스톤의 실제 입금일을 확인할 수 있나요?",
  "2026-09-30 기준 경보제약 영업정지 정정 이력을 보여줘",
  "경보제약 20260202800827 정정표와 본문 투자금액을 대조해줘",
  "2026-10-12 기준 세 회사의 2026년 반기 자기주식보고서 첨부를 비교해줘",
  "종근당홀딩스 반기보고서에서 정정표와 본문 값이 다른 항목을 보여줘",
  "종근당홀딩스 2025년 결산배당 기준일과 주총 의결권 기준일을 알려줘",
  "상장사 임원이 보통주를 장외매도할 때 매도인과 매수인 공시, 작성 예시를 알려줘.",
  ...(FormRuleAnswer ? [treasuryWorkflowQuestion,"금감원 기업공시서식 작성기준 제12-2-1조의 적용 판본과 원문 쪽수를 확인해줘.",
    "유가증권시장 제약·바이오 포괄공시 가이드라인의 임상시험 결과와 기술이전 원문을 확인해줘.",
    "자본시장법 시행령 제176조의2 제6항의 유효 판본과 자기주식보고서 원문을 보여줘.",
    "유가증권시장 공시규정 제48조 제2항 영문공시 원문을 보여줘."] : [])];
const previousDisclosureDate = "2025-05-22";
const decimal = new Intl.NumberFormat("ko-KR", {maximumFractionDigits:2});
const integer = new Intl.NumberFormat("ko-KR");
const eok = (won:bigint) => decimal.format(Number(won) / 100_000_000) + "억 원";
const pdfPage = (page:number) => bioGuide.pdfUrl + "#page=" + page;

function SourceLink({href, children, verifiedDartRow, verifiedKindRow, excerpt, location, alternative}: {
  href: string; children: string; verifiedDartRow?: boolean; verifiedKindRow?: boolean; excerpt?: string; location?: string; alternative?: ChatSource;
}) {
  const page = href.match(/#page=(\d+)$/)?.[1];
  return <EvidenceToggle label={children} preview={{title: children, location: page ? "PDF " + page + "쪽" : location ?? children, verifiedDartRow, verifiedKindRow,
    note: excerpt ? {label: "원문 발췌", text: excerpt} : undefined,
    links: [{url: href, label: "공식 원문 열기"}, ...(alternative ? [alternative] : [])]}}/>;
}

function buildDraft(amount: bigint, facts: MilestoneFacts) {
  const status = facts.receipt === "unknown" ? "[수령 예정·확정·수령 완료 중 확인]" : receiptLabels[facts.receipt];
  const stage = facts.stage === "unknown" ? "[계약상 달성 조건과 단계별 최종 여부 확인]" : stageLabels[facts.stage] + " · [계약상 달성 조건 기재]";
  const dateLabel = facts.receipt === "received" ? "실제 수령일" : facts.receipt === "confirmed" ? "확정일" : facts.receipt === "expected" ? "수령 예정일" : "확정일 및 실제 수령일";
  const disclosures = "최초 " + sourceLinks.initial + "\n직전 확인 " + sourceLinks.previous;

  return [
    "제목  CKD-510 기술수출 관련 마일스톤 " + (facts.receipt === "received" ? "수령" : "수령 관련"),
    "계약 개요  종근당은 " + ckd510.contractDate + " " + ckd510.counterparty + "와 " + ckd510.code + " 기술수출 계약을 체결했습니다.",
    "이번 건  " + stage + ". 금액 " + integer.format(amount) + "원 · " + status + ". " + dateLabel + " [증빙 확인 후 기재]. 외화 계약인 경우 [원통화·금액, 환율·적용일 및 출처] 기재.",
    "계약 경과  최초 계약 총액 USD " + integer.format(ckd510.contractUsd) + ", 계약금 USD " + integer.format(ckd510.upfrontUsd) + ". 최근 확인한 3분기보고서의 기수취 개발 마일스톤 USD " + integer.format(ckd510.knownMilestoneUsd) + ".",
    "누적액·잔액  [재무 대사 후 계약금, 개발, 허가·판매, 로열티 및 기타 항목별 기수취·잔액과 이번 건 반영 여부 기재].",
    "투자 유의사항  조건부 금액은 계약상 조건 달성에 따라 달라질 수 있습니다. [해제·반환·위약금 등 공개할 중요 조건 확인].",
    "개발 이력  정기보고서 II. 사업의 내용 – 6. 주요계약 및 연구개발활동 참조.",
    "관련공시  [제출 직전 추가 공시 확인]\n" + disclosures,
  ].join("\n\n");
}

function MilestoneAnswer({question, amount, facts, setFacts}: {question:string; amount:bigint|null; facts:MilestoneFacts; setFacts:(facts:MilestoneFacts)=>void}) {
  const [copyMessage,setCopyMessage] = useState("");
  const result = assessMilestone(amount, facts);
  const showPrecedent = !facts.eventDate || facts.eventDate >= previousDisclosureDate;
  const draft = amount === null || result.dateState === "before" ? "" : buildDraft(amount, facts);
  async function copyDraft() {
    try {
      await navigator.clipboard.writeText(draft);
      setCopyMessage("초안을 복사했습니다.");
    } catch {
      setCopyMessage("초안에서 문안을 선택해 복사할 수 있습니다.");
    }
  }

  return <div className="chat-turn">
    <p className="chat-question" aria-label="입력한 질문">{question}</p>
    <article className="chat-answer" aria-labelledby="chat-decision">
      <div className="chat-decision" aria-live="polite" data-level={result.level}>
        <h2 id="chat-decision">{result.headline}</h2>
        <p>{result.conclusion}</p>
      </div>
      <div className="chat-answer-body">
        <fieldset className="chat-facts" onChange={() => setCopyMessage("")}>
          <legend>이번 건의 사실관계</legend>
          <label>마일스톤 단계
            <select value={facts.stage} onChange={event=>setFacts({...facts,stage:event.target.value as MilestoneStage})}>
              {Object.entries(stageLabels).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
          <label>수령 상태
            <select value={facts.receipt} onChange={event=>setFacts({...facts,receipt:event.target.value as ReceiptStatus})}>
              {Object.entries(receiptLabels).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
          <label>판단 기준일
            <input type="date" value={facts.eventDate} onChange={event=>setFacts({...facts,eventDate:event.target.value})}/>
          </label>
        </fieldset>
        {result.dateState !== "before" && <section className="chat-answer-section">
          <h3>정량 기준 계산</h3>
          <p>{ckd510.financialYear}년 말 연결 기준 자기자본 {eok(ckd510.consolidatedEquity)}, 연결 매출액 {eok(ckd510.consolidatedSales)} 중 작은 값으로 계산합니다. 같은 결산의 자산총액은 {eok(ckd510.consolidatedAssets)}으로 {decimal.format(Number(ckd510.largeCompanyAssets) / 1_000_000_000_000)}조 원 미만입니다.</p>
          {amount !== null && <p className="chat-equation">{eok(amount)} ÷ {eok(result.regular.base)} = 약 {decimal.format(result.regular.ratio!)}%</p>}
          <dl className="chat-thresholds">
            <div><dt>일반법인 5%</dt><dd>{decimal.format(result.regular.thresholdEok)}억 원{result.regular.meets === null ? "" : result.regular.meets ? " · 기준 충족" : " · 기준 미달"}</dd></div>
            <div><dt>대규모법인 2.5% 가정</dt><dd>{decimal.format(result.large.thresholdEok)}억 원{result.large.meets === null ? "" : result.large.meets ? " · 가정 시 충족" : " · 가정 시 미달"}</dd></div>
          </dl>
          <p className="chat-note">2026년 12월 3일은 개정본 게시일입니다. 사건일에 적용되는 판본, 재무제표, 자본금·자본잉여금 변동 및 대규모법인 해당 여부를 확인하세요. 자기자본이나 매출액 중 하나가 0 이하면 자본금으로 대체합니다.</p>
          <div className="chat-sources">
            <SourceLink href={sourceLinks.assets}>연결 재무상태표</SourceLink>
            <SourceLink href={sourceLinks.sales}>연결 손익계산서</SourceLink>
            <SourceLink href={pdfPage(18)}>KIND 마일스톤 기준 · PDF 18쪽</SourceLink>
          </div>
        </section>}
        <section className="chat-answer-section">
          <h3>공시 유형과 시점</h3>
          {showPrecedent && <p>종근당은 2025년 5월 22일 같은 계약의 약 69억 원 개발 마일스톤을 <strong>기타경영사항(자율공시)</strong>으로 공개했습니다. 당시 결정·확인일은 청구서 발행일이었고 본문은 수령 예정으로 작성했습니다.</p>}
          {result.level === "priority" && <p><strong>검토할 공시 유형</strong> · 투자판단 관련 주요경영사항(포괄공시). 사건의 중요성과 거래소 제출 서식을 확인하세요.</p>}
          <p>{result.dateState === "before" ? "사건일에 적용되는 판본과 그때까지 발표된 사례를 확인하세요." : "정량 기준 미달의 중간 건은 중요성과 기타경영사항(자율공시) 선례를 검토하세요. 포괄공시에 해당하면 사유 발생 당일 신고가 원칙입니다. 확정 통지일과 실제 입금일을 구분해 공시 유형과 시점을 확인하세요."}</p>
          <div className="chat-sources">
            {showPrecedent && <SourceLink href={sourceLinks.previous}>2025년 마일스톤 자율공시</SourceLink>}
            {(!facts.eventDate || facts.eventDate >= ckd510.contractDate) && <SourceLink href={sourceLinks.initial}>2023년 최초 기술이전 공시</SourceLink>}
            {result.dateState !== "before" && <SourceLink href={pdfPage(4)}>KIND 포괄공시 원칙 · PDF 4쪽</SourceLink>}
          </div>
        </section>
        {draft && <section className="chat-answer-section chat-draft">
          <div className="chat-draft-heading"><h3>공시 문안 초안</h3><button type="button" className="secondary" onClick={copyDraft}><Copy size={15}/>초안 복사</button></div>
          <p className="chat-note">질문에서 가정한 금액을 넣었습니다. 실제 공시에는 계약 조건과 수령 근거를 확인한 확정값을 사용하세요.</p>
          <pre>{draft}</pre>
          <div className="chat-sources">
            <SourceLink href={pdfPage(22)}>KIND 작성 예시 · PDF 22쪽</SourceLink>
            <SourceLink href={sourceLinks.quarter}>종근당 2026년 3분기보고서 · 주요계약</SourceLink>
          </div>
          <p className="chat-copy-feedback" role="status">{copyMessage}</p>
        </section>}
      </div>
    </article>
  </div>;
}

type CentralChat = {csrf: string; publicBase: string; onAuthRequired: () => void; geminiReady: boolean; sharedGemini: boolean; onGeminiReady: () => void};
type ChatProps = {filings?: ChatFiling[]; centralHref?: string; central?: CentralChat};
type GeminiPlan = {ids: string[]; insufficient: boolean};
type GeminiResult = {revision: number; plan?: GeminiPlan; unavailable?: boolean};
const geminiErrors: Record<string, string> = {
  gemini_key_rejected: "Google에서 키 또는 API 접근을 확인하지 못했습니다. AI Studio에서 키의 프로젝트를 확인하세요.",
  invalid_chat_query: "Gemini API 키를 다시 확인하세요.",
  gemini_busy_or_limited: "Gemini 호출 한도에 도달했거나 다른 검토가 진행 중입니다.",
};
const sourceKind: Record<ChatEvidence["kind"], string> = {
  rule: "공시 기준", fact: "회사 공시 대조", example: "실제 공시 사례",
  listing: "공시 접수 목록", central: "중앙 DB 확인 근거", intake: "중앙 DB 접수 자료",
};

function LibrarySource({item, publicBase}: {item: ChatEvidence; publicBase: string}) {
  const officialLinks = item.links.filter(source => /^https?:\/\//.test(source.url));
  const verifiedHref = item.kind === "central" ? item.links.find(source => source.url.startsWith("#viewer/"))?.url : undefined;
  const pdfLocation = officialLinks.find(source => /#page=\d+$/.test(source.url))?.label;
  const showEvidence = !!(officialLinks.length || verifiedHref || item.intakePdfUrl);
  return <article className="chat-library-source">
    <span>{item.upcoming ? "시행 예정 규정" : sourceKind[item.kind]}{item.company ? " · " + item.company : ""}
      {item.date ? " · " + item.date : ""}{item.kind === "rule" && item.effectiveOn ? " · 시행 " + item.effectiveOn : ""}</span>
    <h3>{item.title}</h3>
    <p>{item.text}</p>
    {item.action && <p className="chat-source-action">{item.action}</p>}
    <div className="chat-sources">
      {showEvidence && <EvidenceToggle preview={{title: item.title, location: item.location ?? pdfLocation,
        note: {label: item.kind === "central" ? "저장 인용의 일부" : "저장된 검토 내용", text: item.text},
        links: officialLinks, verifiedHref, intakePdfUrl: item.intakePdfUrl}}/>}
      {item.links.filter(source => source.url.startsWith("#") && source.url !== verifiedHref).map(source =>
        <a key={source.url} href={(source.url.startsWith("#rules-") || source.url.startsWith("#cases-") ? publicBase : "") + source.url}>{source.label} →</a>)}
    </div>
  </article>;
}

function GeminiConnection({central}: {central: CentralChat}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function connect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const body = JSON.stringify({key: new FormData(form).get("key")});
    form.reset();
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/chat/gemini-key", {method: "POST",
        headers: {"Content-Type": "application/json", "X-KDP-CSRF": central.csrf}, body});
      if (response.status === 401) { central.onAuthRequired(); return; }
      const result = await response.json();
      if (!response.ok || !result.gemini_ready) throw new Error(geminiErrors[result.error] || "Gemini 응답을 확인하지 못했습니다. 잠시 뒤 다시 시도하세요.");
      central.onGeminiReady();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Gemini 연결을 확인하지 못했습니다.");
    } finally {
      setBusy(false);
    }
  }
  if (central.geminiReady) return <p className="chat-engine-status">{central.sharedGemini ? "서버 Gemini 연결" : "Gemini 연결"} · 공개 근거 정리</p>;
  if (central.sharedGemini) return <p className="chat-engine-status">서버 Gemini 연결 대기 · 저장 근거 검색 사용 가능</p>;
  return <details className="chat-engine">
    <summary>Gemini 연결</summary>
    <form className="chat-key-form" onSubmit={connect} autoComplete="off">
      <label htmlFor="chat-gemini-key">Gemini API 키</label>
      <input id="chat-gemini-key" name="key" type="password" minLength={24} maxLength={160} required autoComplete="off" spellCheck={false}/>
      <button type="submit" className="primary" disabled={busy}>{busy ? "Google 응답 확인 중…" : "연결 확인"}</button>
      <p className="chat-note">키는 이 로그인 세션에서 사용합니다.</p>
      {message && <p className="chat-note" role="alert">{message}</p>}
    </form>
  </details>;
}

function classifyIntent(question: string) {
  if (/초안|문안|문구|작성/.test(question)) return "draft";
  if (/정정|수정/.test(question)) return "correction";
  if (/사례|선례|타사|비교/.test(question)) return "examples";
  if (/언제|기한|시점|시행일/.test(question)) return "timing";
  if (/해야|의무|대상|첨부|예외/.test(question)) return "requirements";
  return "facts";
}

function TreasuryVersionComparison({comparison, cutoff}: {comparison: TreasuryComparison; cutoff?: string}) {
  const {initial, corrected, correctionTable, attachmentNote, checkedThrough} = comparison;
  return <section className="chat-filing-comparison" aria-label="자기주식보고서 판본 비교">
    {(!cutoff || cutoff > checkedThrough) && <p className="chat-note">DART 판본 이력 확인일 {checkedThrough}</p>}
    <div className="chat-filing-versions">
      <article>
        <h3>최초본</h3>
        <p>{initial.date} · 접수번호 {initial.receipt}</p>
        <p><strong>{initial.attachment}</strong></p>
        <p>{initial.body ?? "상세 본문 근거 미확인"}</p>
        <div className="chat-sources">{initial.sources.map(source =>
          <SourceLink key={source.url} href={source.url} excerpt={source.excerpt}
            verifiedDartRow={!!source.excerpt}>{source.label}</SourceLink>)}</div>
      </article>
      <article>
        <h3>{corrected ? "조회 범위의 마지막 정정본" : "정정본"}</h3>
        {corrected ? <>
          <p>{corrected.date} · 접수번호 {corrected.receipt}</p>
          <p><strong>{corrected.attachment}</strong></p>
          <p>{corrected.body ?? "상세 본문 근거 미확인"}</p>
          <div className="chat-sources">{corrected.sources.map(source =>
            <SourceLink key={source.url} href={source.url} excerpt={source.excerpt}
              verifiedDartRow={!!source.excerpt}>{source.label}</SourceLink>)}</div>
        </> : <p>확인 범위에서 정정본 미확인</p>}
      </article>
    </div>
    {attachmentNote && <p className="chat-note">{attachmentNote}</p>}
    {corrected && <div className="chat-filing-correction">
      <h3>정정표에 적힌 변경</h3>
      <p>{correctionTable?.text ?? "정정표의 세부 변경 내용 미확인"}</p>
      {correctionTable && <div className="chat-sources">
        <SourceLink href={correctionTable.source.url}>{correctionTable.source.label}</SourceLink>
      </div>}
    </div>}
  </section>;
}

function OwnershipCentralOriginals({sources, result, onAuthRequired}: {sources: ChatSource[];
  result: OwnershipCitationResult; onAuthRequired: () => void}) {
  const [active, setActive] = useState<string>();
  const originals = sources.flatMap(source => {
    const id = ownershipCitationId(source);
    const proof = id && result.filings[id];
    return proof && proof.preview && proof.authority ? [{url: proof.preview, authority: proof.authority}] : [];
  });
  if (!originals.length) return null;
  const selected = originals.find(original => original.url === active);
  return <>
    <div className="chat-sources">{originals.map(original => <button key={original.url} type="button" className="secondary"
      aria-expanded={active === original.url} onClick={() => setActive(active === original.url ? undefined : original.url)}>
      중앙 DB {original.authority} 원문 강조
    </button>)}</div>
    {selected && <Suspense fallback={<p role="status">중앙 DB의 원문 위치를 여는 중입니다.</p>}>
      <CentralFilingOriginal key={selected.url} url={selected.url} authority={selected.authority} onAuthRequired={onAuthRequired}/>
    </Suspense>}
  </>;
}

type OwnershipCentralContext = {asOf: string; result: OwnershipCitationResult; onAuthRequired: () => void};
function DecisionDetails({details, verifiedDartRows, inlineOriginals, directKindRows, ownershipCentral}: {
  details: ChatDetail[]; verifiedDartRows?: boolean; inlineOriginals?: boolean; directKindRows?: boolean;
  ownershipCentral?: OwnershipCentralContext;
}) {
  return details.map(({label,text,source,alternative}) => {
    const sources = [source, alternative].filter((item): item is ChatSource => Boolean(item));
    const kindRow = Boolean(source?.xpath && source.sha256 &&
      /^https:\/\/(?:eng)?kind\.krx\.co\.kr\/external\//u.test(source.url) && /#[^#]*:~:text=/u.test(source.url));
    const jumpLabel = source?.xpath && (inlineOriginals || directKindRows && kindRow) &&
      (/#toc_\d+$/u.test(source.url) ? "원문 절 열기" : "원문 해당 행 바로 열기");
    return <div key={`${label}:${source?.url ?? text}`}>
      <p><strong>{label}</strong> · {text}</p>
      {source && <div className="chat-sources">
        <SourceLink href={source.url} excerpt={source.excerpt} location={source.xpath}
          alternative={alternative}
          verifiedKindRow={verifiedDartRows && kindRow}
          verifiedDartRow={verifiedDartRows && source.url.startsWith("https://dart.fss.or.kr/") && !source.url.endsWith("#att")}>
          {source.label}
        </SourceLink>
        {jumpLabel && <a href={source.url} target="_blank" rel="noopener noreferrer"
          aria-label={`${source.label} ${jumpLabel}`}>{jumpLabel} ↗</a>}
        {inlineOriginals && alternative?.xpath && alternative.url.includes("#:~:text=") &&
          <a href={alternative.url} target="_blank" rel="noopener noreferrer"
            aria-label={`${alternative.label} 원문 해당 행 바로 열기`}>DART 같은 행 ↗</a>}
        {ownershipCentral && sources.flatMap(proof => proof.centralArticles?.map(({series, article}) => {
          const [main, suffix] = article.split("의");
          const clause = `제${main}조${suffix ? "의" + suffix : ""}`;
          const result = ownershipCentral.result;
          const checked = result.batchChanged ? undefined : result.rules[ruleCitationId({series, article})];
          if (checked?.url) return <SourceLink key={`${series}:${article}`} href={checked.url} excerpt={checked.excerpt}>
            {`${checked.status === "central" ? "중앙 RAG" : "공식 원문"} ${clause}${checked.effectiveOn ? ` · 시행 ${checked.effectiveOn}` : ""}`}
          </SourceLink>;
          if (checked?.status === "unverified") return <span className="chat-note" key={`${series}:${article}`}>{clause} 원문 미확인</span>;
          return <a href={new URL(centralRuleHref({series, article, asOf: ownershipCentral.asOf})).hash}
            key={`${series}:${article}`} target="_blank" rel="noopener noreferrer"
            aria-label={`중앙 DB ${proof.label} ${clause}`}>중앙 규정 {clause} ↗</a>;
        }) ?? [])}
        {ownershipCentral && !ownershipCentral.result.batchChanged && sources.flatMap(proof => {
          const key = ownershipCitationId(proof);
          const checked = key && ownershipCentral.result.filings[key];
          if (!checked) return [];
          return <span key={key} className="chat-note">{checked.status === "central" ? `${checked.authority} 중앙 원문 위치 일치` :
            checked.status === "official" ? `${checked.authority} 공식 원문 재확인` : `${proof.label} · 이번 조회 원문 미확인`}</span>;
        })}
      </div>}
      {ownershipCentral && inlineOriginals && !ownershipCentral.result.batchChanged && <OwnershipCentralOriginals sources={sources}
        result={ownershipCentral.result} onAuthRequired={ownershipCentral.onAuthRequired}/>}
    </div>;
  });
}

function OwnershipCaseAnswer({review, csrf, onAuthRequired}: {review: OwnershipCaseReview; csrf?: string; onAuthRequired?: () => void}) {
  const citations = useOwnershipCitationReview(review, csrf, onAuthRequired);
  const ownershipCentral = onAuthRequired && citations ? {asOf: review.asOf, onAuthRequired, result: citations} : undefined;
  const [includeScenario, setIncludeScenario] = useState(false);
  function download() {
    const include = includeScenario && Boolean(review.scenario);
    const file = new Blob([ownershipReviewReport(review, include)], {type:"text/markdown;charset=utf-8"});
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = `종근당_지분양수도_검토_${review.asOf}${include ? "_가정포함" : ""}.md`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <div className="ownership-case-answer">
    <DecisionDetails details={review.scope}/>
    <div className="ownership-case-missing"><DecisionDetails details={[review.missing]}/></div>
    {citations?.pending && <p className="chat-note" role="status">중앙 색인에서 과거 공시와 적용 조문을 확인하고 있습니다.</p>}
    {citations?.batchChanged && <p className="chat-note" role="status">조회 중 중앙 색인이 갱신됐습니다. 같은 질문으로 다시 검토해 주세요.</p>}
    <div className="ownership-review-download">
      <button type="button" className="secondary" onClick={download}>공시 검토표 내려받기</button>
      {review.scenario && <label><input type="checkbox" checked={includeScenario} onChange={event => setIncludeScenario(event.target.checked)}/>
        검토표에 가정값 포함</label>}
    </div>
    <OwnershipScenarioAnswer scenario={review.scenario}/>
    <section aria-label="제출 주체·기한·적용 규정">
      <h3>제출 주체·기한·적용 규정</h3>
      <DecisionDetails details={review.procedures} ownershipCentral={ownershipCentral}/>
    </section>
    {!!review.publicFacts.length && <section aria-label="종근당과 종근당홀딩스의 과거 공시">
      <h3>종근당과 종근당홀딩스의 과거 공시</h3>
      <DecisionDetails details={review.publicFacts} verifiedDartRows inlineOriginals ownershipCentral={ownershipCentral}/>
    </section>}
    <section aria-label="제출 문구 초안">
      <h3>제출 문구 초안</h3>
      <p>의무에 해당하는 서식에만 사용합니다. 거래를 가정한 작성 예시이며, 대괄호 안은 확인 후 채울 항목입니다.</p>
      <DecisionDetails details={review.drafts} verifiedDartRows inlineOriginals ownershipCentral={ownershipCentral}/>
    </section>
  </div>;
}

const workflowStepStatus = {confirmed:"확인",partial:"일부 확인",withheld:"보류"};
function TreasuryWorkflowTrace({steps}: {steps: TreasuryWorkflowStep[]}) {
  if (!steps.length) return null;
  return <details className="chat-library-more treasury-workflow-trace">
    <summary>공시 검토 실행 기록 · {steps.length}단계</summary>
    <ol>{steps.map(step => <li key={step.tool}>
      <p><strong>{step.label}</strong> · {workflowStepStatus[step.state]}</p>
      <p>{step.reason} {step.result}</p>
      {!!step.sources.length && <ul>{step.sources.map(source => <li key={source.url}>
        <a href={source.url} target="_blank" rel="noopener noreferrer">{source.label}</a>
      </li>)}</ul>}
    </li>)}</ol>
  </details>;
}

function TreasuryWorkflowAnswer({question, query, central}: {question:string;query:TreasuryWorkflowQuery;central?:CentralChat}) {
  const targets = treasuryWorkflowSearchTargets(query);
  const [status,setStatus] = useState<"loading" | "ready" | "saved">(targets.length ? "loading" : "ready");
  const [observed,setObserved] = useState<TreasuryWorkflowObservation>();
  const csrf = central?.csrf;
  const onAuthRequired = central?.onAuthRequired;
  const centralEnabled = Boolean(csrf && onAuthRequired);
  useEffect(() => {
    if (!treasuryWorkflowSearchTargets(query).length) return;
    const controller = new AbortController();
    const signal = centralEnabled ? controller.signal : AbortSignal.any([controller.signal,AbortSignal.timeout(9000)]);
    import("./treasury-workflow-local").then(({collectTreasuryWorkflowEvidence}) =>
      collectTreasuryWorkflowEvidence(query,signal,new URL("./",document.baseURI),fetch,
        csrf && onAuthRequired ? {csrf,onAuthRequired} : undefined))
      .then(result => {
        if (controller.signal.aborted) return;
        setObserved(result);
        setStatus(result.searches.every(row => row.state === "unavailable") ? "saved" : "ready");
      }).catch(() => {
        if (!controller.signal.aborted) setStatus("saved");
      });
    return () => controller.abort();
  },[query,csrf,onAuthRequired,centralEnabled]);
  const workflow = useMemo(() => runTreasuryWorkflow(query,observed),[query,observed]);
  return <div className="chat-turn">
    <p className="chat-question" aria-label="입력한 질문">{question}</p>
    <article className="chat-answer" aria-labelledby="chat-library-title">
      <div className="chat-decision treasury-workflow-answer" data-level="review">
        <h2 id="chat-library-title">{workflow.title}</h2>
        {workflow.asOf && <p><strong>조회 기준일 {workflow.asOf}{workflow.minute && ` ${workflow.minute} (KIND, 한국시간)`}</strong></p>}
        {status === "loading" ? <p role="status">{central ? "중앙에서 판본과 근거를 찾고 빠진 서식 문구를 공식 원문에서 대조합니다." :
          "당시 공개된 판본과 원문 행을 검색하고 있습니다."}</p> : <>
          {status === "saved" && <p role="status">로컬 검색 확인이 지연되어 검증해 둔 원문 행으로 답했습니다.</p>}
          {workflow.sections ? <>
            <DecisionDetails details={workflow.details.filter(detail => detail.label === "원문 확인 범위")}/>
            {workflow.sections.map(section => section.id === "rows" ?
              <details className="chat-library-more" key={section.id}><summary>{section.label}</summary>
                <DecisionDetails details={section.details} verifiedDartRows inlineOriginals/>
              </details> : <section key={section.id} aria-label={section.label}>
                <h3>{section.label}</h3><DecisionDetails details={section.details} verifiedDartRows inlineOriginals/>
              </section>)}
          </> : <DecisionDetails details={workflow.details}/>}
          <TreasuryWorkflowTrace steps={workflow.trace}/>
        </>}
      </div>
    </article>
  </div>;
}

function AssetEditions({comparison}: {comparison:AssetEditionComparison}) {
  const {before,after,periodEnd,differences} = comparison;
  const columns = [{heading:"최초 공시",column:before},{heading:"정정 공시",column:after}];
  return <>
    {periodEnd && <p>보고기간 말 <time dateTime={periodEnd}>{periodEnd}</time></p>}
    <div className="change-conflict-table" role="region" aria-label="최초·정정 자산총계 대조" tabIndex={0}>
      <table><thead><tr>{columns.map(({heading,column}) => <th key={heading} scope="col">
        {heading}{column && <small>{column.publishedOn}{column.publishedAt && ` ${column.publishedAt}`} · {column.receipt}</small>}
      </th>)}</tr></thead>
        <tbody><tr>{columns.map(({heading,column}) => <td key={heading}>
          {column ? <DecisionDetails details={column.details} verifiedDartRows/> : "해당 판본 미확인"}
        </td>)}</tr></tbody>
      </table>
    </div>
    <DecisionDetails details={differences}/>
  </>;
}

function GovernanceEditions({details,before,after}: {details:ChatDetail[];before:string;after:string}) {
  return <div className="change-conflict-table" role="region" aria-label="최초·정정 지배구조 원문 대조" tabIndex={0}>
    <table><thead><tr><th scope="col">항목과 대조 결과</th><th scope="col">최초본<small>{before}</small></th>
      <th scope="col">정정본<small>{after}</small></th></tr></thead>
      <tbody>{details.map(row => <tr key={row.label}>
        <th scope="row">{row.label}<p>{row.text}</p></th>
        {([row.source,row.alternative] as const).map((source,index) => <td key={index}>
          {source ? <SourceLink href={source.url} excerpt={source.excerpt} location={source.xpath}
            verifiedKindRow={source.url.startsWith("https://kind.krx.co.kr/")}
            verifiedDartRow={source.url.startsWith("https://dart.fss.or.kr/")}>
            {source.label}
          </SourceLink> : "미확인"}
        </td>)}
      </tr>)}</tbody>
    </table>
  </div>;
}

function CorrectionComparisonTable({filing, headingRef, showLater}: {filing: ChatEvidence; headingRef?: Ref<HTMLHeadingElement>; showLater?: boolean}) {
  const comparisons = filing.correctionComparisons;
  if (!comparisons?.length) return null;
  return <section className="chat-answer-body chat-correction-conflict" aria-label="정정표와 본문 대조">
    <h3 ref={headingRef} tabIndex={headingRef ? -1 : undefined}>{filing.title}</h3>
    <p className="chat-note"><time dateTime={filing.date}>{filing.date}</time> · 접수번호 {filing.id}</p>
    {comparisons.map(item => <section key={item.field} className="chat-conflict-field" aria-label={item.field}>
      <div className="chat-dividend-comparison">
        <table>
          <caption>{item.field}</caption>
          <thead><tr><th scope="col">정정표의 정정 후</th><th scope="col">본문</th></tr></thead>
          <tbody><tr>
            {(["correction", "body"] as const).map(side => {
              const row = item[side];
              return <td key={side}>{row ? <>
                <strong>{row.value}</strong>
                <small>{row.source.label}</small>
                <div className="chat-dividend-links">
                  <a href={row.source.url} target="_blank" rel="noreferrer" aria-label={row.source.label + " 열기"}>
                    {dartRowBelongsTo(filing.id, row.source) ? "DART 원문" : "KIND 원문"}
                  </a>
                  {row.alternative && <a href={row.alternative.url} target="_blank" rel="noreferrer">{row.alternative.label}</a>}
                </div>
              </> : <strong>미확인</strong>}</td>;
            })}
          </tr></tbody>
        </table>
      </div>
      <p className="chat-conflict-result"><strong>{correctionComparisonStatus(item)}</strong></p>
      {!!item.corroboration.length && <ul className="chat-conflict-sources">
        {item.corroboration.map(({source, location, publishedOn, scope, value}) => <li key={source.url}>
          <a href={source.url} target="_blank" rel="noreferrer">{source.label}</a>
          <span> · <time dateTime={publishedOn}>{publishedOn}</time> 공개 · {location}</span>
          {scope === "related" && <small>거래 조건 참고</small>}
          {scope === "later-period" && <><small>후속 보고기간 · {value}</small><blockquote>{source.excerpt}</blockquote></>}
        </li>)}
      </ul>}
    </section>)}
    {showLater && !comparisons.some(item => item.corroboration.some(entry => entry.scope === "later-period")) &&
      <p className="chat-note">조회 기준일까지의 후속 보고서 근거는 미확인입니다.</p>}
    {comparisons.some(item => item.state === "conflict") &&
      <p className="chat-note">공식 근거 확인값과 공시의 정정 여부는 별도로 확인합니다. 담당자는 정정 필요성과 범위를 판단할 때 두 원문 행과 별도 근거를 함께 대조하세요.</p>}
  </section>;
}

function CorrectionHistory({scope, versions}: {scope: ReturnType<typeof chatQuery>; versions: ChatEvidence[]}) {
  const bodyComparison = scope.correctionConflictLookup;
  const [receipt, setReceipt] = useState<string>();
  const [comparing, setComparing] = useState(!bodyComparison && scope.dividendComparisonAvailable && scope.dividendComparisonRequested);
  const heading = useRef<HTMLHeadingElement>(null);
  const original = versions.find(item => item.correctionVersion === "original");
  const corrections = versions.filter(item => item.correctionVersion === "correction");
  const selected = bodyComparison && corrections.length === 1 ? corrections[0] : corrections.find(item => item.id === receipt);
  const bodyEvidence = bodyComparison && selected ? compareRegisteredCorrectionBody(scope, selected.id) : undefined;
  const decision = !bodyComparison && selected ? referenceCorrectionDecision(scope, selected.id, correctionReceiptEvidence(scope, selected.id)) : undefined;
  useEffect(() => { heading.current?.focus(); }, [receipt]);
  return <div className="chat-answer-body chat-correction-history">
    {!bodyComparison && scope.dividendComparisonAvailable && <div className="chat-composer-heading">
      <button type="button" className="secondary" aria-pressed={comparing} onClick={() => setComparing(!comparing)}>
        {comparing ? "판본 목록 보기" : "판본 비교"}
      </button>
    </div>}
    {comparing ? <DividendVersionTable versions={versions}/> : <>
      {original && <p className="chat-correction-original">
        <strong>최초 제출</strong> <time dateTime={original.date}>{original.date}</time> · 접수번호 {original.id}
        <a href={original.links[0].url} target="_blank" rel="noreferrer">{original.links[0].label}</a>
      </p>}
      {!!corrections.length && <ul className="chat-correction-versions" aria-label="기준일까지 공개된 정정본">
        {corrections.map(item => <li key={item.id}>
          <button type="button" className="secondary" aria-pressed={item.id === selected?.id}
            aria-controls="selected-correction" onClick={() => setReceipt(item.id)}>
            <span>접수일 <time dateTime={item.date}>{item.date}</time> · 접수번호 {item.id}</span>
            <strong>{bodyComparison ? "정정표·본문 대조" : "변경 항목 보기"}</strong>
          </button>
        </li>)}
      </ul>}
      <div id="selected-correction">
        {bodyEvidence && <CorrectionComparisonTable filing={bodyEvidence} headingRef={heading}/>}
        {bodyComparison && selected && !bodyEvidence && <section className="chat-answer-section">
          <h3 tabIndex={-1} ref={heading}>미확인 · 대조할 원문 근거 부족</h3>
          <p>선택한 접수의 정정표와 본문을 대조할 근거가 부족합니다.</p>
        </section>}
        {decision && <EvidencePreviewScope key={selected?.id}>
          <section className="chat-answer-section" aria-label="선택한 정정본의 변경 항목">
            <h3 tabIndex={-1} ref={heading}>{decision.title}</h3>
            <DecisionDetails details={decision.details} verifiedDartRows/>
          </section>
        </EvidencePreviewScope>}
        {DisclosureSearchTrace && selected && selected.company && Object.values(chatCompanies).includes(selected.company) &&
          scope.correctionFamily && !scope.dividendComparisonAvailable &&
          <Suspense fallback={<p role="status">검색 후보 화면을 여는 중입니다.</p>}>
            <DisclosureSearchTrace key={selected.id} question={scope.cutoff.text + " " + selected.id}
              issuer={selected.company} asOf={scope.correctionHistoryThrough} kind="revision"/>
          </Suspense>}
      </div>
    </>}
  </div>;
}

function LibraryAnswer({question, sources, scope, central, status, gemini, geminiPending, onSelectFiscalYear, onSelectReceipt}: {
  question: string; sources: ChatEvidence[]; scope: ReturnType<typeof chatQuery>;
  central?: CentralChat; status: "pending" | "ready" | "unavailable";
  gemini?: GeminiResult; geminiPending: boolean;
  onSelectFiscalYear: (year: string) => void;
  onSelectReceipt: (receipt: string) => void;
}) {
  const {cutoff, resolution, knowledgeDate} = scope;
  const ownershipAsOf = knowledgeDate ?? ownershipReviewThrough;
  if (scope.treasuryWorkflow) return <TreasuryWorkflowAnswer question={question} query={scope.treasuryWorkflow} central={central}/>;
  const decision = reviewDisclosureDecision(scope, sources);
  const revisionQuery = RevisionChatAnswer && !central && !scope.kindTreasury && !scope.ownershipTransfer ? collectedRevisionQuery(scope, decision) : undefined;
  if (RevisionChatAnswer && revisionQuery) {
    return <Suspense fallback={<p role="status">정정 원문을 여는 중입니다.</p>}><RevisionChatAnswer key={question} question={question} query={revisionQuery}/></Suspense>;
  }
  const comparison = decision?.treasuryComparison;
  const aiSources = (gemini?.plan?.ids ?? []).flatMap(id => {
    const match = sources.find(item => item.id === id && (item.kind === "rule" || item.kind === "fact" || item.kind === "example"));
    return match ? [match] : [];
  });
  const first = aiSources[0] ?? sources.find(item => item.kind === "fact" || item.kind === "rule")
    ?? sources.find(item => item.kind === "central") ?? sources[0];
  const companion = first?.kind === "fact" ? sources.find(item => item.kind === "rule")
    : first?.kind === "rule" ? sources.find(item => item.kind === "fact") : undefined;
  const selected = decision?.evidenceIds.flatMap(id => sources.filter(item => item.id === id)) ?? [];
  const main = selected.length ? selected : aiSources.length ? aiSources : [first, companion].filter(item => item !== undefined);
  const supplemental = sources.filter(item => !main.includes(item) &&
    (!comparison || (item.id !== comparison.initial.receipt && item.id !== comparison.corrected?.receipt)));
  const dated = cutoff.state === "dated";
  const publishedMinute = scope.kindTreasury?.minute ?? scope.publicEvent?.kindMinute ?? scope.annualDividendMinute ?? scope.governanceMinute;
  const cpThrough = scope.cpReview ? ckdCpCheckedThrough : undefined;
  const beyondEventCoverage = dated && scope.publicEvent && cutoff.date > publicEventCheckedThrough;
  const publishedThrough = scope.ownershipTransfer ? ownershipReviewThrough : cpThrough ?? scope.kindTreasury?.asOf ?? scope.correctionHistoryThrough ?? scope.annualDividendThrough ?? scope.agmCharterThrough ??
    scope.exerciseThrough ?? knowledgeDate;
  const dateError = cutoff.state === "invalid" || cutoff.state === "ambiguous" || resolution === null;
  const treasuryGroup = !scope.treasuryTransition && scope.treasuryGroupPeriod && scope.treasuryGroupThrough && !dateError;
  const treasuryTrace = !scope.treasuryTransition && !scope.ckdTreasuryAttachment && !scope.ckdTreasuryInitial && !scope.externalCompanies.length && (scope.companies.length > 0 || scope.treasuryGroupLookup) &&
    (scope.topics.has("treasury") || scope.topics.has("treasury-disposal") || /교환권|교환\s*사채/u.test(question));
  const guideTrace = scope.treasuryTransition && !scope.receipts.length && !scope.externalCompanies.length && treasuryProcedureQuestion(cutoff.text).length > 0;
  const institutionTrace = scope.kyongboCourt === "institutions";
  const eventTrace = scope.cpReview || scope.publicEvent || scope.kyongboFunding || scope.assetStatement || scope.electronicAgm || scope.englishAgm || scope.krxMarketReview === "english" || institutionTrace || guideTrace || scope.governancePreparation ||
    scope.treasuryApproval && !scope.externalCompanies.length;
  const revisionTrace = scope.kindTreasury || !scope.externalCompanies.length && scope.receipts.length === 1 &&
    !scope.treasuryExercise && !scope.treasuryRatio && !scope.treasuryTransition && !scope.annualDividend && !scope.ckd510Filing &&
    /정정표|정정\s*(?:내역|항목|공시|전후)|정정본/u.test(question);
  const traceIssuer = scope.kyongboSuspension && scope.suspensionIssuer ? chatCompanies[scope.suspensionIssuer]
    : scope.companies.length === 1 ? chatCompanies[scope.companies[0]] : undefined;
  const requestedRevision = decision?.editionComparison?.after?.receipt ?? (scope.receipts.length === 1 ? scope.receipts[0] : undefined);
  const assetAmendment = scope.assetStatement && requestedRevision && decision?.details.some(detail => detail.source)
    ? assetStatementAmendment(requestedRevision) : undefined;
  const revisionReceipt = assetAmendment?.dartReceipt ?? requestedRevision;
  const assetGuideHref = !dateError && !scope.governanceMinute && !scope.externalCompanies.length && !scope.receipts.length && scope.companies.length === 1 &&
    (scope.electronicAgm && scope.electronicAgm.actual || scope.assetStatement || scope.governancePreparation && scope.governancePreparation.completePlan) &&
    decision?.details.some(detail => detail.source?.xpath)
    ? assetReviewHref({company:scope.companies[0],asOf:dated ? cutoff.date : groupAssetCheckedThrough}) : undefined;
  const dividendCaseHref = !dateError && !scope.annualDividendMinute && scope.annualDividendThrough && scope.companies.length === 1 && scope.companies[0] === "ckd" &&
    !scope.receipts.length && scope.annualDividend?.recordDate && scope.annualDividend.fiscalYears.some(year => year === "2025" || year === "2026")
    ? `#changes-ckd-dividend?asOf=${scope.annualDividendThrough}` : undefined;
  const limited = !decision && (gemini?.plan?.insufficient || (first && (first.kind === "intake" || first.kind === "listing" ||
    first.kind === "example" || (dated && first.kind === "rule"))));
  const heading = dateError ? resolution === null ? "이사회 결의일 확인" : "판단 기준일 확인" : decision?.title ?? (first
    ? limited ? "자료 확인 · 공시 판단 보류" : first.decision?.title ?? "저장된 공시 근거로 확인한 내용"
    : status === "pending" ? "중앙 DB에서 근거 찾는 중"
    : status === "unavailable" ? "중앙 DB 조회를 완료하지 못했습니다"
    : dated ? "판단 보류 · 기준일의 근거 부족" : "이 질문에 답할 저장 근거가 부족합니다");
  return <div className="chat-turn">
    <p className="chat-question" aria-label="입력한 질문">{question}</p>
    <article className="chat-answer" aria-labelledby="chat-library-title">
      <div className="chat-decision" data-level={decision?.level ?? (first && !limited ? first.decision?.level ?? "priority" : "review")} aria-live="polite">
        <h2 id="chat-library-title">{heading}</h2>
        {dated && <p><strong>{scope.correctionHistoryLookup ? "조회" : "판단"} 기준일 {cutoff.date}{publishedMinute && ` ${publishedMinute} (한국시간)`}</strong>
          {beyondEventCoverage ? " · 등록한 원문 확인 범위에서 답합니다." :
            publishedMinute ? " · 그 시각까지 공개를 확인한 KIND 판본을 표시합니다." : " · 그날까지 공개된 자료를 표시합니다."}</p>}
        {!dated && publishedThrough && <p><strong>공개 자료 확인 범위 {publishedThrough}</strong></p>}
        {resolution && !decision && <p><strong>합병 적용 기준 · 이사회 결의일 {resolution}</strong></p>}
        {resolution === null && <p>이사회 결의일의 연도·월·일을 확인하고 한 날짜씩 질문해 주세요.</p>}
        {cutoff.state === "invalid" && <p>{cutoff.reason === "intraday"
          ? "이 질문에는 공개 시각을 적용할 수 없습니다. 날짜 또는 접수번호로 조회하세요."
          : "판단 기준일의 연도·월·일을 확인하세요. 예시 2026-08-14."}</p>}
        {cutoff.state === "ambiguous" && <p>질문에 기준일이 여러 개 있습니다. 날짜별로 한 번씩 질문해 주세요.</p>}
        {!first && !decision && !dateError && status === "ready" && <p>{dated
          ? "기준일까지 공개된 공시 접수번호나 당시 시행된 규정 판본을 확인하세요."
          : "회사명, 공시 제목, 접수번호 또는 찾으려는 조항을 추가해 보세요."}</p>}
        {limited && <p>관련 자료를 찾았습니다. 적용 여부를 판단하려면 해당 회사의 공시 원문과 사건일 기준을 확인해야 합니다.</p>}
        {decision?.editionComparison && <AssetEditions comparison={decision.editionComparison}/>}
        {decision?.governanceComparison && <GovernanceEditions details={decision.details} {...decision.governanceComparison}/>}
        {decision?.ownershipCase && <OwnershipCaseAnswer key={question} review={decision.ownershipCase}
          csrf={central?.csrf} onAuthRequired={central?.onAuthRequired}/>}
        {decision && !decision.ownershipCase && !decision.editionComparison && !decision.governanceComparison && !decision.receiptChoices && (scope.ownershipTransfer || !treasuryGroup && !scope.pairedKyongboEvent && !(scope.correctionConflictLookup && !scope.correctionHistoryLookup && selected.length)) &&
          <DecisionDetails details={decision.details}
            inlineOriginals={scope.ownershipTransfer}
            directKindRows={scope.publicEvent?.authority === "KIND"}
            verifiedDartRows={scope.ownershipTransfer || scope.cpReview || scope.referenceCorrectionLookup || scope.treasuryReceiptLookup || Boolean(scope.kindTreasury || scope.annualDividend || scope.agmCharter || scope.meetingNotice || scope.electronicAgm || scope.englishAgm || scope.treasuryExercise || scope.treasuryRatio || scope.treasuryTransition || scope.ckdTreasuryInitial || scope.krxMarketReview || scope.agmVotes || scope.governancePreparation || scope.assetStatement || scope.publicEvent || scope.compensation || scope.ckd510Filing || scope.kyongboSuspension || scope.kyongboTrading || scope.kyongboCourt || scope.kyongboFunding)}/>}
        {decision?.receiptChoices && <div className="chat-sources" role="group" aria-label="조회할 정정 접수">
          {decision.receiptChoices.map(row => <button key={row.receipt} type="button" className="secondary"
            onClick={() => onSelectReceipt(row.compareTo ? `${row.compareTo}, ${row.receipt}` : row.receipt)}>
            {row.title && `${row.title} · `}{row.publishedOn}{row.publishedAt && ` ${row.publishedAt}`} · {row.receipt}
            {row.compareTo && ` · 최초 ${row.compareTo}와 대조`}</button>)}
        </div>}
        {dated && scope.correctionHistory?.state === "choose" && <div className="chat-sources" role="group" aria-label="조회할 결산기">
          {scope.correctionHistory.fiscalYears.map(year => <button key={year} type="button" className="secondary"
            onClick={() => onSelectFiscalYear(year)}>{year}년 결산</button>)}
        </div>}
        {!!decision?.ruleSources?.length && <div className="chat-sources">
          {decision.ruleSources.map(source => <SourceLink key={source.url} href={source.url}>{source.label}</SourceLink>)}
        </div>}
        {!!aiSources.length && <p>Gemini가 질문에 맞는 공개 근거를 골랐습니다.</p>}
      </div>
      {scope.correctionConflictLookup && !scope.correctionHistoryLookup && selected[0] &&
        <CorrectionComparisonTable filing={selected[0]} showLater={asksForLaterCorrectionEvidence(scope.cutoff.text)}/>}
      {scope.correctionHistoryLookup && sources.length > 0 && <CorrectionHistory scope={scope} versions={sources}/>}
      {(central || centralPreview) && scope.ownershipTransfer && !dateError && !scope.externalCompanies.length &&
        scope.companies.includes("ckd") && !scope.companies.includes("kb") && ownershipAsOf >= "2026-12-09" &&
        <Suspense fallback={null}><OwnershipPlanCheck key={question} asOf={ownershipAsOf} showCentralLink/></Suspense>}
      {assetGuideHref && <p className="chat-note"><a href={assetGuideHref}>같은 회사·조회일의 자산 2조원 검토 열기</a></p>}
      {dividendCaseHref && <p className="chat-note"><a href={dividendCaseHref}>같은 조회일의 종근당 배당 사례 열기</a></p>}
      {PublicCaseAnswerLinks && !dateError && !scope.annualDividendMinute && decision && (scope.cpReview || scope.publicEvent || scope.kyongboFunding || scope.annualDividend && scope.receipts.length === 1) &&
        <Suspense fallback={null}><PublicCaseAnswerLinks details={decision.details} asOf={dated ? cutoff.date : cpThrough}
          at={scope.publicEvent?.topic === "director_change" || scope.publicEvent?.topic === "separate_investment_note" ? scope.publicEvent.kindMinute : undefined}/></Suspense>}
      {typeof __KDP_CENTRAL_PREVIEW__ !== "undefined" && __KDP_CENTRAL_PREVIEW__ && !dateError &&
        !scope.externalCompanies.length && !scope.kindTreasury && revisionReceipt && (scope.assetStatement ? assetAmendment :
          /정정|누락|첨부/u.test(question) || scope.publicEvent && isPublicEventAmendment(revisionReceipt)) &&
        <p className="chat-note"><a href={revisionReviewHref({receipt: revisionReceipt,
          ...(dated && {asOf: cutoff.date}), ...(scope.companies.length === 1 && {company: scope.companies[0]})})}>
          {assetAmendment?.kindReceipt ? `KIND ${assetAmendment.kindReceipt}의 DART 대응 정정 검토 ${revisionReceipt} 열기`
            : `접수 ${revisionReceipt}의 정정 원문과 검토 기록 열기`}</a></p>}
      {treasuryGroup && scope.treasuryGroupPeriod && scope.treasuryGroupThrough && <section className="chat-answer-body" aria-label="회사별 자기주식과 첨부 비교">
        <TreasuryCompanyTable period={scope.treasuryGroupPeriod} through={scope.treasuryGroupThrough}
          companies={scope.companies.map(id => chatCompanies[id])}/>
      </section>}
      {scope.pairedKyongboEvent && sources.length > 0 && <section className="chat-answer-body" aria-label="같은 사건의 두 제출회사">
        <KyongboFilingPairs event={scope.pairedKyongboEvent} through={scope.pairedKyongboThrough} publications={scope.pairedKyongboPublications}/>
      </section>}
      {DisclosureSearchTrace && !scope.ownershipTransfer && (!scope.kyongboCourt || institutionTrace) && (eventTrace || scope.annualDividend || treasuryTrace || revisionTrace || scope.kyongboSuspension) && !dateError &&
        <Suspense fallback={<p role="status">검색 후보 화면을 여는 중입니다.</p>}>
          <DisclosureSearchTrace question={question} asOf={scope.kindTreasury?.asOf ?? scope.annualDividendThrough ?? (dated ? cutoff.date : undefined)} asOfMinute={publishedMinute}
            issuer={traceIssuer} kind={scope.kindTreasury ? "revision" : eventTrace ? "event" : revisionTrace || scope.kyongboSuspension ? "revision" : scope.annualDividend ? "dividend" : "treasury"}/>
        </Suspense>}
      {!scope.treasuryExercise && !scope.treasuryTransition && !scope.ckdTreasuryInitial && !scope.agmCharter && !scope.pairedKyongboEvent && !scope.treasuryGroupLookup && !scope.correctionConflictLookup && !scope.correctionHistoryLookup && !scope.referenceCorrectionLookup && (!scope.treasuryReceiptLookup || scope.externalCompanies.length > 0) && (first || status !== "ready") && <div className="chat-answer-body">
        {comparison ? <TreasuryVersionComparison comparison={comparison} cutoff={knowledgeDate}/> :
          main.map(item => <LibrarySource key={item.id} item={item} publicBase={central?.publicBase ?? ""}/>)}
        {supplemental.length > 0 && <details className="chat-library-more" open>
          <summary>관련 자료 {supplemental.length}건</summary>
          {supplemental.map(item => <LibrarySource key={item.id} item={item} publicBase={central?.publicBase ?? ""}/>)}
        </details>}
        {status === "pending" && first && <p className="chat-note" role="status">중앙 DB 자료를 조회하고 있습니다.</p>}
        {status === "unavailable" && first && <p className="chat-note" role="status">중앙 DB를 조회하지 못해 사이트에 저장된 공개 근거를 표시합니다.</p>}
        {geminiPending && <p className="chat-note" role="status">Gemini가 공개 근거를 정리하고 있습니다.</p>}
        {gemini?.unavailable && <p className="chat-note" role="status">Gemini 응답을 받지 못해 저장된 공시 근거를 표시합니다.</p>}
      </div>}
    </article>
  </div>;
}

export default function DisclosureChat({filings, centralHref, central}: ChatProps = {}) {
  const [question,setQuestion] = useState("");
  const [company,setCompany] = useState<ChatCompany | "all">("all");
  const [submitted,setSubmitted] = useState<{question: string; company: ChatCompany | "all"; revision: number} | null>(null);
  const [facts,setFacts] = useState<MilestoneFacts>(startingFacts);
  const [privateResult,setPrivateResult] = useState<{revision: number; status: "ready" | "unavailable"; sources: ChatEvidence[]} | null>(null);
  const [geminiResult,setGeminiResult] = useState<GeminiResult | null>(null);
  const parsed = parseMilestoneQuestion(submitted?.question ?? "");
  const scope = useMemo(() => submitted ? chatQuery(submitted.question, submitted.company) : null, [submitted]);
  const hasCentral = Boolean(central);
  const agmApplication = useMemo(() => hasCentral && scope && agmApplicationQuery(scope), [hasCentral, scope]);
  const useCentralRule = central && submitted && !agmApplication && !scope?.treasuryWorkflow && !scope?.ownershipTransfer &&
    (statutoryRuleQuery(submitted.question) || formRuleQuery(submitted.question));
  const useFormRule = FormRuleAnswer && !central && submitted && !scope?.treasuryWorkflow &&
    (formRuleQuery(submitted.question) ? "form-rule" : bioRuleQuery(submitted.question) ? "bio-rule" :
      fssBioBestPracticeQuery(submitted.question) ? "fss-bio-rule" :
      statutoryRuleQuery(submitted.question)?.requested.length ? "statutory-rule" :
        krxRuleQuery(submitted.question)?.requested.length ? "krx-rule" :
          governanceRuleQuery(submitted.question) ? "governance-rule" : undefined);
  const hasDedicatedReview = Boolean(agmApplication || useFormRule || useCentralRule || scope?.externalCompanies.length || scope?.kindTreasury || scope?.treasuryReceiptLookup || scope?.referenceCorrectionLookup ||
    scope?.correctionConflictLookup || scope?.correctionHistoryLookup || scope?.treasuryGroupLookup || scope?.pairedKyongboEvent ||
    scope?.annualDividend || scope?.agmCharter || scope?.treasuryExercise || scope?.treasuryRatio || scope?.treasuryTransition || scope?.ckdTreasuryAttachment || scope?.ckdTreasuryInitial || scope?.kyongboSuspension || scope?.kyongboTrading || scope?.kyongboCourt || scope?.kyongboFunding ||
    scope?.krxMarketReview || scope?.agmVotes || scope?.governancePreparation || scope?.assetStatement || scope?.electronicAgm ||
    scope?.publicEvent || scope?.compensation || scope?.ckd510Filing || scope?.cpReview || scope?.ownershipTransfer || scope?.treasuryWorkflow);
  const explicitCentralFiling = submitted && /중앙\s*(?:db|색인|검색|(?:공시\s*)?근거)/iu.test(submitted.question);
  const centralScope = central && scope && !agmApplication && !useCentralRule && !scope.ownershipTransfer && !scope.treasuryWorkflow ? scope : undefined;
  const receiptPlan = centralScope && centralFilingPlan(centralScope);
  const annualChanges = centralScope && /사업\s*보고서/u.test(centralScope.cutoff.text) &&
    /최초|정정/u.test(centralScope.cutoff.text) &&
    /자산\s*(?:총계|합계)|(?:정정|수정)\s*(?:항목|내용|사유|표)/u.test(centralScope.cutoff.text);
  const editionScope = explicitCentralFiling || annualChanges ? centralScope : undefined;
  const comparisonPlan = editionScope && centralFilingComparisonPlan(editionScope);
  const annualPlan = editionScope && centralAnnualPeriodPlan(editionScope);
  const filingReviewPlan = centralScope && !comparisonPlan && !annualPlan && centralFilingReviewPlan(centralScope);
  const unresolvedCentralFiling = Boolean(central && explicitCentralFiling && scope?.receipts.length &&
    !receiptPlan && !comparisonPlan && !useCentralRule && !scope.ownershipTransfer && !scope.treasuryWorkflow);
  const scopedPublicOnly = hasDedicatedReview || Boolean(filingReviewPlan || receiptPlan || comparisonPlan || annualPlan) || unresolvedCentralFiling;
  const useMilestone = parsed.supported && scope && !scopedPublicOnly &&
    (scope.cutoff.state === "none" || scope.cutoff.state === "dated") && !scope.companies.some(id => id !== "ckd");
  const csrf = central?.csrf;
  const requireAuth = central?.onAuthRequired;
  const publicMatches = useMemo(() => submitted && !useMilestone && !useFormRule
    ? searchDisclosureLibrary(submitted.question, submitted.company, filings) : [], [filings, submitted, useMilestone, useFormRule]);
  const treasuryAttachmentScope = scope?.kindTreasury || scope?.ckdTreasuryAttachment || scope?.ckdTreasuryInitial ||
    scope?.treasuryReceiptLookup && /첨부|별도\s*제출|날인본|누락/u.test(scope.cutoff.text);
  const dedicatedEvidence = receiptPlan && scope && hasDedicatedReview && !explicitCentralFiling && !treasuryAttachmentScope
    ? reviewDisclosureDecision(scope, publicMatches) : undefined;
  const filingPlan = receiptPlan && (explicitCentralFiling || !hasDedicatedReview || !treasuryAttachmentScope &&
    !dedicatedEvidence?.details.some(detail => detail.source) && !dedicatedEvidence?.ruleSources?.length) ? receiptPlan : undefined;
  const geminiCandidates = useMemo(() => publicMatches
    .filter(item => item.kind === "rule" || item.kind === "fact" || item.kind === "example")
    .slice(0, 8).map(item => item.id), [publicMatches]);
  const useGemini = Boolean(central?.geminiReady && scope && !scopedPublicOnly && !scope.historical && geminiCandidates.length);
  useEffect(() => {
    if (!csrf || !submitted || useMilestone) return;
    const active = submitted;
    const search = chatQuery(active.question, active.company);
    if (!search.terms.length || search.historical || scopedPublicOnly) return;
    const abort = new AbortController();
    const searchCompany = search.companies.length === 1 ? search.companies[0] : "all";
    async function lookup() {
      try {
        const response = await fetch("/api/chat/sources", {method: "POST", signal: abort.signal,
          headers: {"Content-Type": "application/json", "X-KDP-CSRF": csrf!},
          body: JSON.stringify({terms: search.terms, company: searchCompany})});
        if (abort.signal.aborted) return;
        if (response.status === 401) { requireAuth?.(); return; }
        if (!response.ok) throw new Error("chat_sources_unavailable");
        const result: {sources: ChatEvidence[]} = await response.json();
        if (!abort.signal.aborted) setPrivateResult({revision: active.revision, status: "ready", sources: result.sources});
      } catch {
        if (!abort.signal.aborted) setPrivateResult({revision: active.revision, status: "unavailable", sources: []});
      }
    }
    void lookup();
    return () => abort.abort();
  }, [csrf, requireAuth, scopedPublicOnly, submitted, useMilestone]);

  useEffect(() => {
    if (!csrf || !submitted || !useGemini) return;
    const active = submitted;
    const selected = chatQuery(active.question, active.company).companies;
    const company = selected.length === 1 ? selected[0] : "all";
    const abort = new AbortController();
    async function organize() {
      try {
        const response = await fetch("/api/chat/gemini", {method: "POST", signal: abort.signal,
          headers: {"Content-Type": "application/json", "X-KDP-CSRF": csrf!},
          body: JSON.stringify({company, intent: classifyIntent(active.question), ids: geminiCandidates})});
        if (abort.signal.aborted) return;
        if (response.status === 401) { requireAuth?.(); return; }
        if (!response.ok) throw new Error("gemini_unavailable");
        const plan: GeminiPlan = await response.json();
        if (!abort.signal.aborted) setGeminiResult({revision: active.revision, plan});
      } catch {
        if (!abort.signal.aborted) setGeminiResult({revision: active.revision, unavailable: true});
      }
    }
    void organize();
    return () => abort.abort();
  }, [csrf, geminiCandidates, requireAuth, submitted, useGemini]);

  function submitQuestion(text: string, requested: ChatCompany | "all") {
    const {cutoff} = chatQuery(text, requested);
    setSubmitted(previous => ({question: text, company: requested, revision: (previous?.revision ?? 0) + 1}));
    setFacts(cutoff.state === "dated" ? {...startingFacts, eventDate: cutoff.date} : startingFacts);
  }
  function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = question.trim();
    if (text) submitQuestion(text, company);
  }
  const privateMatches = privateResult?.revision === submitted?.revision ? privateResult : null;
  const plan = geminiResult?.revision === submitted?.revision ? geminiResult ?? undefined : undefined;
  const status = privateMatches?.status ?? (central && scope?.terms.length && !scope.historical && !useMilestone && !scopedPublicOnly ? "pending" : "ready");

  return <section className="disclosure-chat" aria-label="공시 질의">
    {central && <GeminiConnection central={central}/>}
    <form className="chat-composer" onSubmit={ask}>
      <div className="chat-composer-heading">
        <label>대상 회사
          <select value={company} onChange={event => setCompany(event.target.value as ChatCompany | "all")}>
            <option value="all">전체 회사</option>
            {Object.entries(chatCompanies).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        {centralHref && <a className="secondary" href={centralHref}>로그인하여 중앙 DB 검색 →</a>}
      </div>
      <label htmlFor="disclosure-question">공시 질문</label>
      <textarea id="disclosure-question" rows={2} maxLength={450} value={question} onChange={event=>setQuestion(event.target.value)} placeholder={questions[0]} required/>
      <div className="chat-actions">
        <details className="chat-examples"><summary>예시 질문</summary>
          <div>{(central ? [...centralReviewExamples, ...questions] : questions).map(item =>
            <button type="button" className="secondary" key={item} onClick={() => setQuestion(item)}>{item}</button>)}</div>
        </details>
        <button className="primary" type="submit" disabled={!question.trim()}><Send size={15}/>검토하기</button>
      </div>
      <p className="chat-note">{central ? "중앙 DB에서 근거를 찾고, 추가 확인이 필요한 공시와 조문은 지원되는 공식 원문에서 대조합니다." :
        "공시 검토실에 등록된 공개 자료를 확인합니다."}</p>
    </form>
    {submitted && <EvidencePreviewScope key={submitted.revision} onAuthRequired={requireAuth}>{central && agmApplication
      ? <Suspense fallback={<p role="status">상법 개정 공시 근거를 찾고 있습니다.</p>}>
        <CentralAgmApplication plan={agmApplication} question={submitted.question} csrf={central.csrf} onAuthRequired={central.onAuthRequired}/></Suspense>
      : central && useCentralRule
      ? <Suspense fallback={<p role="status">중앙 규정 근거를 여는 중입니다.</p>}>
        <CentralRuleAnswer question={submitted.question} csrf={central.csrf} onAuthRequired={central.onAuthRequired}/></Suspense>
      : central && comparisonPlan
      ? <Suspense fallback={<p role="status">두 판본의 중앙 근거를 여는 중입니다.</p>}>
        <CentralEditionComparison plans={comparisonPlan} csrf={central.csrf} onAuthRequired={central.onAuthRequired}/></Suspense>
      : central && annualPlan
      ? <Suspense fallback={<p role="status">결산기의 최초본과 정정본을 찾고 있습니다.</p>}>
        <CentralAnnualPeriodComparison plan={annualPlan} csrf={central.csrf} onAuthRequired={central.onAuthRequired}/></Suspense>
      : central && filingReviewPlan && !treasuryAttachmentScope
      ? <Suspense fallback={<p role="status">공시 항목별 근거를 여는 중입니다.</p>}>
        <CentralFilingReview plan={filingReviewPlan} csrf={central.csrf} onAuthRequired={central.onAuthRequired}/></Suspense>
      : central && filingPlan
      ? <Suspense fallback={<p role="status">지정 접수의 중앙 근거를 여는 중입니다.</p>}>
        <CentralFilingAnswer plan={filingPlan} csrf={central.csrf} onAuthRequired={central.onAuthRequired}/></Suspense>
      : unresolvedCentralFiling
      ? <p className="chat-answer-body" role="status">미확인 · 중앙 공시의 대상 회사와 접수번호 한 건, 조회 기준을 확인해 주세요.</p>
      : FormRuleAnswer && useFormRule
      ? <Suspense fallback={<p role="status">규정 검색을 여는 중입니다.</p>}><FormRuleAnswer question={submitted.question} kind={useFormRule}/></Suspense>
      : useMilestone
      ? <MilestoneAnswer question={submitted.question} amount={parsed.amount} facts={facts} setFacts={setFacts}/>
      : <LibraryAnswer question={submitted.question} scope={scope!}
        sources={[...publicMatches, ...(privateMatches?.sources ?? [])]} central={central} status={status}
        gemini={plan} geminiPending={useGemini && !plan} onSelectFiscalYear={year => {
          const text = `${submitted.question}\n결산기: ${year}`;
          setQuestion(text);
          setCompany(submitted.company);
          submitQuestion(text, submitted.company);
        }} onSelectReceipt={receipt => {
          const text = `${submitted.question}\n접수번호 ${receipt}`;
          setQuestion(text);
          setCompany(submitted.company);
          submitQuestion(text, submitted.company);
        }}/>}</EvidencePreviewScope>}
  </section>;
}
