import {useEffect, useState} from 'react';
import {agmEvidenceHref, agmReviewTopics, type AgmReviewTopic} from './agm-commercial-act-review';
import type {AgmApplicationPlan} from './agm-application-query';
import guide from './electronic-agm-guide.json';

type Source = {state: string; label: string; excerpt?: string; url?: string; xpath?: string};
type Filing = Source & {title: string; year: number; type: string; receipt?: string; published_on?: string};
type Rule = Source & {effective_on: string; published_on: string};
type Result = {state: 'ready'; company: string; filings: Filing[]; rules: Rule[]; elapsed_ms: number; batch_checked_on?: string};
const sourceLabels: Record<string, string> = {central: '중앙 RAG', official: '공식 원문 추가 확인'};
const filingReasons: Record<string, string> = {
  ambiguous: '같은 기간에 여러 판본이 있어 접수판을 확인해야 합니다.',
  row_unverified: '공시를 확인했으나 해당 행에 직접 연결할 수 없습니다.',
  filing_unverified: '일치하는 회사 공시를 찾지 못했습니다.',
  unpublished: '조회 기준일까지 공개된 판본을 확인할 수 없습니다.',
  unavailable: 'KIND 원문 확인을 마치지 못했습니다.',
};

function filingHref(url: string, filing: Filing) {
  const fragment = /^(.*)#:~:text=([^,&]+)$/u.exec(url);
  if (!fragment || !filing.excerpt) return url;
  let anchor: string;
  try {
    anchor = decodeURIComponent(fragment[2]);
  } catch {
    return url;
  }
  const start = filing.excerpt.indexOf(anchor);
  if (start < 0) return url;
  // Keep the verified phrase intact and avoid ending the highlight mid-word.
  const suffix = /[\p{L}\p{M}\p{N}]$/u.test(anchor)
    ? filing.excerpt.slice(start + anchor.length).match(/^[\p{L}\p{M}\p{N}]+/u)?.[0] ?? '' : '';
  return suffix ? agmEvidenceHref({label: filing.label, url: fragment[1], anchor: anchor + suffix}) : url;
}

function conditionalAnswer(topic: AgmReviewTopic, question: string, filings: Filing[], asOf: string) {
  const {draft, unverified} = agmReviewTopics[topic];
  switch (topic) {
    case 'independent-director': {
      const board = filings.find(row => row.type === 'governance' && row.url)?.excerpt;
      const match = board?.match(/(\d+)\s*(?:인|명)의?\s*사내이사[,，]\s*(\d+)\s*(?:인|명)의?\s*(?:사외|독립)이사/u);
      const fixed = /가정/u.test(question) && /총원[^.!?]{0,32}(?:그대로|유지)|이사\s*총원[^.!?]{0,60}그대로/u.test(question);
      if (!match || !fixed) return {
        application: '시행 당시 종전 사외이사는 독립이사로 보며, 개정 구성 요건은 시행 후 1년 내 갖춥니다. 선임 후 총원과 계속 재직할 독립이사 수를 확인합니다.', draft, unverified,
      };
      const existing = Number(match[2]);
      const total = Number(match[1]) + existing;
      const general = Math.ceil(total / 3);
      const large = Math.max(3, Math.floor(total / 2) + 1);
      return {
        application: `과거 공시의 이사 ${total}명 중 사외이사는 ${existing}명입니다. 총원과 해당 이사의 적법한 재직이 유지된다는 가정에서 일반 기준은 ${general}명(추가 ${Math.max(0, general - existing)}명), 대규모 기준은 ${large}명(추가 ${Math.max(0, large - existing)}명)입니다. 시행 당시 종전 사외이사는 독립이사로 보며, 개정 인원 요건은 시행 후 1년 내 갖춥니다.`,
        draft: {...draft, text: `회사는 이사 총수 ${total}명 중 독립이사 [일반 ${general}명 / 대규모 ${large}명]을 둔다. 소집공고 후보자 표의 ‘사외이사후보자 여부’를 ‘독립이사 후보자 여부’로 표기한다.`}, unverified,
      };
    }
    case 'cumulative-voting': {
      const firstElectionAtSpecialMeeting = /정기\s*주총[^.!?]{0,60}이사\s*선임\s*안건이\s*없/u.test(question)
        && /다음\s*임시\s*주총[^.!?]{0,60}이사\s*두\s*명/u.test(question);
      return {
        application: '자산 기준을 충족하면, 적용 시점은 시행 후 처음으로 이사 선임을 위해 주총을 소집할 때입니다.'
          + (firstElectionAtSpecialMeeting ? ' 질문의 가정에서는 그 임시주총 소집부터 적용됩니다.' : '')
          + ' 실제 집중투표에는 적법한 주주 청구가 필요합니다.',
        draft: {...draft, location: '정관의 집중투표 배제 조항과 이사 선임 소집공고의 의결권 안내', text: draft.text + ' 이사 선임 안건에 적법한 청구가 접수된 경우 관계 법령에 따라 집중투표로 선임합니다.'},
        unverified: ['실제 자산 기준 충족 여부', '첫 이사 선임 주총 소집일·안건 및 주주의 적법한 청구 여부'],
      };
    }
    case 'electronic-agm': {
      const canUseGuide = guide.announcedOn <= asOf;
      const months = question.match(/(\d{1,2})\s*월\s*정기\s*주총[^?]{0,60}?(\d{1,2})\s*월[^?]{0,20}?임시\s*주총/u);
      const approvalAssumed = /처음[^.!?]{0,120}(?:결산|재무제표)가?\s*승인/u.test(question);
      const timing = months && approvalAssumed ? `질문의 가정에서 ${months[1]}월 정기주총은 그 결산을 승인하므로 병행 개최 의무가 없고, 다음 ${months[2]}월 임시주총이 의무 적용 대상입니다.` : '처음 기준을 충족한 결산을 승인한 정기주총 이후 처음 열리는 주총부터 병행 개최 의무가 적용됩니다.';
      return {
        application: canUseGuide ? `최근 사업연도 말 별도·개별 자산 기준을 적용합니다. ${timing} 사전 전자투표와 주총 당일 전자출석·실시간 표결은 구분합니다.` : '최초 기준 충족 결산의 승인 전후 적용 시점은 조회일 당시 지침 근거가 확인될 때까지 보류합니다.',
        draft: {...draft, location: '소집공고 개최 방식과 기존 사전 전자투표 안내 다음에 전자출석·당일 표결 안내 추가', text: draft.text + ' 주주는 [당일 표결 방법]에 따라 전자적으로 의결권을 행사할 수 있습니다.'},
        unverified: ['실제 별도 자산과 결산 승인 여부', '실제 총회 일정, 참여 주소 및 전자출석·표결 절차'],
      };
    }
    case 'audit-separate-election':
      return {
        application: '감사위원회 설치 의무가 생긴다는 가정에서 상근감사를 감사위원회로 전환하고, 감사위원이 되는 이사 최소 2명을 다른 이사 선임과 분리합니다. 정관이 3명 이상을 정하면 그 인원을 적용합니다.',
        draft: {...draft, text: '정관: 회사는 관계 법령에 따라 감사위원회를 설치한다. 소집공고 제○-1호 및 제○-2호: 감사위원회 위원이 되는 독립이사 선임의 건(분리선출). 의안별 후보 [후보 A], [후보 B]의 성명·임기·자격을 각각 기재한다.'}, unverified,
      };
    case 'audit-voting-cap':
      return {
        application: '독립이사인 감사위원을 선임한다는 가정에서, 개정 전 사외이사인 감사위원 선임의 주주별 제한은 개정 후 최대주주와 특수관계인 등 합산 제한으로 바뀝니다. 분모는 의결권 없는 주식을 제외한 발행주식총수입니다. 정관이 더 낮은 한도를 정하면 그 한도를 적용합니다.',
        draft: {...draft, text: '감사위원 선임 의안에서 최대주주 및 관계 법령이 정한 합산 대상의 보유분을 합산하고, 의결권 없는 주식을 제외한 발행주식총수의 3% 또는 정관상 낮은 한도를 초과하는 주식은 의결권을 행사할 수 없습니다.'},
        unverified: ['실제 위원회 설치 대상과 안건·후보', '기준일 주주명부, 무의결권 주식·보유 및 위임 자료, 특수관계·정관 한도와 최종 행사 가능 수'],
      };
  }
}

export default function CentralAgmApplication({plan, question, csrf, onAuthRequired}: {
  plan: AgmApplicationPlan; question: string; csrf: string; onAuthRequired: () => void;
}) {
  const [result, setResult] = useState<Result>();
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    async function run() {
      try {
        const response = await fetch('/api/rag/agm-application', {method: 'POST', signal: controller.signal,
          headers: {'Content-Type': 'application/json', 'X-KDP-CSRF': csrf}, body: JSON.stringify(plan)});
        if (controller.signal.aborted) return;
        if (response.status === 401) { onAuthRequired(); return; }
        if (!response.ok) throw new Error('agm_application_unavailable');
        const data = await response.json() as Result | {state: 'batch_changed'};
        if (controller.signal.aborted) return;
        if (data.state === 'ready') setResult(data);
        else setError('조회 중 중앙 배치가 변경됐습니다. 같은 질문으로 다시 확인해 주세요.');
      } catch {
        if (!controller.signal.aborted) setError('중앙 검토를 마치지 못했습니다.');
      }
    }
    void run();
    return () => controller.abort();
  }, [plan, csrf, onAuthRequired]);

  const answer = result && conditionalAnswer(plan.topic, question, result.filings, plan.as_of);
  const completeRules = result?.rules.every(rule => rule.url);
  const {label, effectiveOn} = agmReviewTopics[plan.topic];
  return <article className="chat-answer-body rag-chat-answer" aria-label="상법 개정 공시 검토 답변">
    <h2>{label} · 상법 개정 공시 검토</h2>
    {error && <p role="status">미확인 · {error}</p>}
    {!error && !result && <p role="status">중앙 색인과 필요한 KIND 원문을 확인하고 있습니다.</p>}
    {result && answer && <>
      <p>공개자료 기준일 {plan.as_of}{result.batch_checked_on && ` · 중앙 배치 ${result.batch_checked_on}`}</p>
      <h3>적용 조문과 시행일</h3>
      {completeRules ? <p><strong>{effectiveOn} 시행</strong> · {answer.application}</p> : <p>미확인 · 필요한 조문 원문이 모두 확인되면 적용 조건을 판단할 수 있습니다.</p>}
      <ul>{result.rules.map(rule => <li key={rule.label + rule.effective_on}>{rule.label} · 시행 {rule.effective_on}{rule.url
        ? <> · <a href={rule.url} target="_blank" rel="noreferrer">국가법령정보센터 원문</a> · {sourceLabels[rule.state]}</>
        : ' · 원문 위치 미확인'}</li>)}</ul>
      {plan.topic === 'electronic-agm' && guide.announcedOn <= plan.as_of &&
        <p><a href={guide.guide.url + '#page=8'} target="_blank" rel="noreferrer">법무부 가이드라인 · 결산 승인 이후 적용 PDF 8쪽</a></p>}
      <h3>이전 공시 원문</h3>
      {result.filings.map(filing => <section className="filing-review-proof" key={filing.type}>
        <h4>{filing.label}</h4>
        <p>{result.company} · {filing.year}년 {filing.title}{filing.receipt && ` · KIND ${filing.receipt} (${filing.published_on})`}</p>
        {filing.url ? <>
          <blockquote>{filing.excerpt}</blockquote>
          <p>{sourceLabels[filing.state]} · <a href={filingHref(filing.url, filing)} target="_blank" rel="noreferrer">KIND 해당 행·문단 원문</a></p>
          <details><summary>원문 위치</summary><code>{filing.xpath}</code></details>
        </> : <p>미확인 · {filingReasons[filing.state]}</p>}
      </section>)}
      <h3>수정 위치와 조건부 문구</h3>
      {completeRules ? <><p>{answer.draft.location} · {answer.draft.condition}</p><blockquote>{answer.draft.text}</blockquote></>
        : <p>미확인 · 적용 규정 확인 후 문구를 확정합니다.</p>}
      <h3>미확인 사항</h3>
      <ul>{answer.unverified.map(item => <li key={item}>{item}</li>)}</ul>
    </>}
  </article>;
}
