import {useEffect, useState} from 'react';
import {EvidenceResult, requestCentralRag, type Result} from './CentralRagSearch';
import {chatCompanies} from './disclosure-library';
import type {CentralFilingPlan} from './central-rag-route';

export default function CentralFilingAnswer({plan, csrf, onAuthRequired}: {
  plan: CentralFilingPlan; csrf: string; onAuthRequired: () => void;
}) {
  const [result,setResult] = useState<Result>();
  const [error,setError] = useState(false);
  const [active,setActive] = useState('');
  const {company,receipt,asOf,kindClock,periodEnd,query} = plan;
  useEffect(() => {
    const controller = new AbortController();
    requestCentralRag(csrf, {kind:'filing',company,receipt,query,as_of:asOf,period_end:periodEnd,kind_clock:kindClock},
      controller.signal,onAuthRequired).then(value => {
      if (!controller.signal.aborted) setResult(value);
    }).catch(() => {if (!controller.signal.aborted) setError(true);});
    return () => controller.abort();
  }, [company,receipt,asOf,kindClock,periodEnd,query,csrf,onAuthRequired]);
  const messages: Partial<Record<Result['state'],string>> = {
    no_evidence:'미확인 · 지정한 회사·접수 및 조회 범위에서 중앙에 등록된 원문 근거를 찾지 못했습니다.',
    outside_snapshot:'미확인 · 조회 기준일이 중앙 색인의 확인 범위를 벗어났습니다.',
    no_batch:'미확인 · 중앙 색인의 활성 배치가 없습니다.',
    batch_changed:'조회 중 중앙 색인이 바뀌었습니다. 같은 질문을 다시 검토해 주세요.',
  };
  const rowView = (row: Result['rows'][number]) => <EvidenceResult key={row.passage_id} row={row}
    active={active === row.passage_id} onOpen={() => setActive(current => current === row.passage_id ? '' : row.passage_id)}
    onAuthRequired={onAuthRequired}/>;
  const href = '#search?' + new URLSearchParams({company,receipt,asOf,periodEnd,kindClock});
  return <section className="chat-answer-body rag-chat-answer" aria-label="지정 접수의 중앙 근거">
    <h3>{chatCompanies[company]} 공시 근거</h3>
    <p>접수번호 {receipt} · 조회 기준 {asOf}{kindClock && ` ${kindClock} KST`}{periodEnd && ` · 결산기 종료 ${periodEnd}`}</p>
    {error ? <p className="rag-notice" role="status">미확인 · 중앙 색인에 연결하지 못했습니다.</p> :
      !result ? <p role="status">이 접수의 원문 위치를 찾고 있습니다.</p> : result.state !== 'matched'
        ? <p className="rag-notice" role="status">{messages[result.state] ?? '미확인 · 입력한 조회 범위를 확인해 주세요.'}</p> : <>
          <p>이 접수에서 찾은 원문 후보 {result.rows.length}개입니다. 찾은 근거로 확인할 수 없는 항목은 미확인입니다.</p>
          {result.rows.slice(0,4).map(rowView)}
          {result.rows.length > 4 && <details><summary>같은 접수의 근거 {result.rows.length-4}개 더 보기</summary>
            {result.rows.slice(4).map(rowView)}</details>}
        </>}
    <p><a href={href}>같은 접수의 중앙 검색 열기</a></p>
  </section>;
}
