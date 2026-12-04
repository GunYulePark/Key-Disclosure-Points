import { useState, type FormEvent } from "react";
import { ArrowUpRight, Copy, Send } from "lucide-react";
import bioGuide from "./bio-december-guide.json";
import { assessMilestone, ckd510, parseMilestoneQuestion, receiptLabels, stageLabels, startingFacts, type MilestoneFacts, type MilestoneStage, type ReceiptStatus } from "./milestone-review";
import "./disclosure-chat.css";

const sourceLinks = {
  assets:"https://dart.fss.or.kr/report/viewer.do?rcpNo=20260318001376&dcmNo=11142292&eleId=20&offset=425596&length=58608&dtd=dart4.xsd",
  sales:"https://dart.fss.or.kr/report/viewer.do?rcpNo=20260318001376&dcmNo=11142292&eleId=21&offset=484204&length=20759&dtd=dart4.xsd",
  initial:"https://dart.fss.or.kr/report/viewer.do?rcpNo=20231106800224&dcmNo=9483150&eleId=0&offset=0&length=0&dtd=HTML",
  previous:"https://dart.fss.or.kr/report/viewer.do?rcpNo=20250522800261&dcmNo=10655815&eleId=0&offset=0&length=0&dtd=HTML",
  quarter:"https://dart.fss.or.kr/report/viewer.do?rcpNo=20261116002243&dcmNo=11662807&eleId=17&offset=274968&length=163242&dtd=dart4.xsd",
};
const example = "CKD-510 마일스톤 300억 원을 받으면 공시해야 하나요?";
const previousDisclosureDate = "2025-05-22";
const decimal = new Intl.NumberFormat("ko-KR", {maximumFractionDigits:2});
const integer = new Intl.NumberFormat("ko-KR");
const eok = (won:bigint) => decimal.format(Number(won) / 100_000_000) + "억 원";
const pdfPage = (page:number) => bioGuide.pdfUrl + "#page=" + page;

function SourceLink({href, children}: {href:string; children:string}) {
  return <a href={href} target="_blank" rel="noopener noreferrer">{children}<ArrowUpRight size={13} aria-hidden="true"/></a>;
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

export default function DisclosureChat() {
  const [question,setQuestion] = useState("");
  const [submitted,setSubmitted] = useState("");
  const [facts,setFacts] = useState<MilestoneFacts>(startingFacts);
  const [revision,setRevision] = useState(0);
  const parsed = parseMilestoneQuestion(submitted);

  function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!question.trim()) return;
    setSubmitted(question.trim());
    setFacts(startingFacts);
    setRevision(value=>value+1);
  }

  return <section className="disclosure-chat" aria-label="종근당 공시 질의">
    <form className="chat-composer" onSubmit={ask}>
      <div className="chat-composer-heading"><h2>종근당</h2><span>유가증권시장 · CKD-510 마일스톤</span></div>
      <label htmlFor="disclosure-question">공시 질문</label>
      <textarea id="disclosure-question" rows={2} maxLength={450} value={question} onChange={event=>setQuestion(event.target.value)} placeholder={example} required/>
      <div className="chat-actions">
        <button type="button" className="secondary" onClick={()=>setQuestion(example)}>예시 입력</button>
        <button className="primary" type="submit" disabled={!question.trim()}><Send size={15}/>검토하기</button>
      </div>
      <p className="chat-note">공개 공시와 거래소 기준으로 계산합니다. 질문과 입력값은 이 화면에서만 처리합니다.</p>
    </form>
    {submitted && (parsed.supported
      ? <MilestoneAnswer key={revision} question={submitted} amount={parsed.amount} facts={facts} setFacts={setFacts}/>
      : <div className="chat-turn"><p className="chat-question">{submitted}</p><p className="chat-unsupported" role="status">현재 답변 범위는 종근당 CKD-510 마일스톤입니다. 파이프라인명과 이번 건의 금액을 입력해 주세요.</p></div>)}
  </section>;
}
