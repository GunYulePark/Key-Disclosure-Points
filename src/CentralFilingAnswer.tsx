import {useEffect, useState} from 'react';
import {EvidenceResult, requestCentralRag, type Passage, type Result} from './CentralRagSearch';
import {chatCompanies} from './disclosure-library';
import type {CentralAnnualPeriodPlan, CentralFilingPlan} from './central-rag-route';

export default function CentralFilingAnswer({plan, csrf, onAuthRequired}: {
  plan: CentralFilingPlan; csrf: string; onAuthRequired: () => void;
}) {
  const [result,setResult] = useState<Result>();
  const [error,setError] = useState(false);
  const [active,setActive] = useState('');
  const {company,receipt,asOf,kindClock,periodEnd,query,focusQuery} = plan;
  useEffect(() => {
    const controller = new AbortController();
    requestCentralRag(csrf, {kind:'filing',company,receipt,query,as_of:asOf,period_end:periodEnd,kind_clock:kindClock,focus_query:focusQuery},
      controller.signal,onAuthRequired).then(value => {
      if (!controller.signal.aborted) setResult(value);
    }).catch(() => {if (!controller.signal.aborted) setError(true);});
    return () => controller.abort();
  }, [company,receipt,asOf,kindClock,periodEnd,query,focusQuery,csrf,onAuthRequired]);
  const messages: Partial<Record<Result['state'],string>> = {
    no_evidence:'미확인 · 지정한 회사·접수 및 조회 범위에서 중앙에 등록된 원문 근거를 찾지 못했습니다.',
    outside_snapshot:'미확인 · 조회 기준일이 중앙 색인의 확인 범위를 벗어났습니다.',
    no_batch:'미확인 · 중앙 색인의 활성 배치가 없습니다.',
    batch_changed:'조회 중 중앙 색인이 바뀌었습니다. 같은 질문을 다시 검토해 주세요.',
  };
  const rowView = (row: Result['rows'][number]) => <EvidenceResult key={row.passage_id} row={row}
    active={active === row.passage_id} onOpen={() => setActive(current => current === row.passage_id ? '' : row.passage_id)}
    onAuthRequired={onAuthRequired}/>;
  const focused = new Set(result?.focus?.flatMap(item => item.passage_id ? [item.passage_id] : []));
  const ranked = result?.rows ?? [];
  const conflictingMilestone = ranked.find(row => row.location.clinical_wording_conflict);
  const registry = conflictingMilestone?.location.clinical_registry;
  const head = focused.size ? [...focused].flatMap(id => ranked.find(row => row.passage_id === id) ?? []) : ranked.slice(0,5);
  const shown = new Set(head.map(row=>row.passage_id));
  const remainder = ranked.filter(row=>!shown.has(row.passage_id));
  const missing = result?.focus?.filter(item=>!item.passage_id).map(item=>item.label) ?? [];
  const href = '#search?' + new URLSearchParams({company,receipt,asOf,periodEnd,kindClock});
  return <section className="chat-answer-body rag-chat-answer" aria-label="지정 접수의 중앙 근거">
    <h3>{chatCompanies[company]} 공시 근거</h3>
    <p>접수번호 {receipt} · 조회 기준 {asOf}{kindClock && ` ${kindClock} KST`}{periodEnd && ` · 결산기 종료 ${periodEnd}`}</p>
    {error ? <p className="rag-notice" role="status">미확인 · 중앙 색인에 연결하지 못했습니다.</p> :
      !result ? <p role="status">이 접수의 원문 위치를 찾고 있습니다.</p> : result.state !== 'matched'
        ? <p className="rag-notice" role="status">{messages[result.state] ?? '미확인 · 입력한 조회 범위를 확인해 주세요.'}</p> : <>
          <p>이 접수에서 찾은 원문 후보 {ranked.length}개입니다.{focused.size > 0 && ' 질문에서 지정한 항목의 원문부터 표시합니다.'}</p>
          {conflictingMilestone && <div className="rag-notice">
            <strong>공시 문구 불일치</strong>
            <p>표제와 주요내용은 승인과 완료일을 적었고, 기타 중요사항은 사실확인일을 ‘신청을 확인한 날짜’로 설명합니다.</p>
            {registry ? <p><strong>기타 중요사항 수정 초안</strong> 식품의약품안전처 공개 목록의 임상시험계획 승인일은
              {' '}{registry.approved_on}입니다. 회사 내부의 승인 통지 수령 시점은 미확인입니다.</p> :
              <p>조회 기준의 식약처 독립 확인 근거는 미확인입니다.</p>}
          </div>}
          {missing.length > 0 && <p className="rag-notice">미확인 · {missing.join(', ')}</p>}
          {head.map(rowView)}
          {remainder.length > 0 && <details><summary>같은 접수의 근거 {remainder.length}개 더 보기</summary>
            {remainder.map(rowView)}</details>}
        </>}
    <p><a href={href}>같은 접수의 중앙 검색 열기</a></p>
  </section>;
}

function comparedEditions(first: Result, second: Result) {
  if (first.state !== 'matched' || second.state !== 'matched' || !first.batch_id || first.batch_id !== second.batch_id) return;
  const [original,amended] = first.rows[0]?.document.edition === 'original' ? [first.rows,second.rows] : [second.rows,first.rows];
  const before = original[0], after = amended[0];
  if (!before?.receipt || !after?.receipt || before.company_name !== after.company_name ||
      before.document.edition !== 'original' || after.document.edition !== 'amended' ||
      after.document.corrects_receipt !== before.receipt || before.document.authority !== after.document.authority ||
      !before.document.period_end || before.document.period_end !== after.document.period_end || before.published_on > after.published_on) return;
  return {original,amended,before,after};
}

function amountInWon(row?: Passage) {
  const amount = row?.location.unit === '원' && row.body.match(/^자산총계 · (\d{1,3}(?:,\d{3})*)$/u)?.[1];
  return amount ? BigInt(amount.replaceAll(',','')) : undefined;
}

export function CentralEditionComparison({plans, csrf, onAuthRequired}: {
  plans: [CentralFilingPlan, CentralFilingPlan]; csrf: string; onAuthRequired: () => void;
}) {
  const [results,setResults] = useState<[Result,Result] | null>();
  const [open,setOpen] = useState<Passage>();
  const [{company,receipt:first,asOf:firstDay,kindClock:firstClock,periodEnd},
    {receipt:second,asOf:secondDay,kindClock:secondClock}] = plans;
  useEffect(() => {
    const controller = new AbortController();
    const fetchEdition = (receipt: string, asOf: string, kindClock: string) =>
      requestCentralRag(csrf, {kind:'filing',company,receipt,query:'',article:'archived-annual-report',
        as_of:asOf,period_end:periodEnd,kind_clock:kindClock},
        controller.signal,onAuthRequired);
    Promise.all([fetchEdition(first,firstDay,firstClock),fetchEdition(second,secondDay,secondClock)]).then(([left,right]) => {
      if (!controller.signal.aborted) setResults(left && right ? [left,right] : null);
    }).catch(() => {if (!controller.signal.aborted) setResults(null);});
    return () => controller.abort();
  }, [company,first,firstDay,firstClock,second,secondDay,secondClock,periodEnd,csrf,onAuthRequired]);

  const comparison = results && comparedEditions(...results);
  const columnValue = (row?: Passage) => {
    if (!row) return '미확인';
    const amount = amountInWon(row);
    return <>
      <span>{amount === undefined ? row.body : `${amount.toLocaleString('ko-KR')}원`}</span>
      <button type="button" aria-label={`${row.title} ${row.receipt} 원문 근거`} onClick={() => setOpen(row)}>원문 근거</button>
    </>;
  };

  return <section className="chat-answer-body rag-chat-answer" aria-label="사업보고서 최초·정정 비교">
    <h3>{chatCompanies[company]} 사업보고서 비교</h3>
    {results === undefined ? <p role="status">두 접수의 관계와 원문 위치를 확인하고 있습니다.</p> : !comparison ?
      <p className="rag-notice" role="status">미확인 · 조회 범위에서 같은 포털·결산기의 최초본과 정정본 관계를 확인할 수 없습니다.</p> : <>
      <p>결산기 종료일 {comparison.before.document.period_end} · {comparison.before.document.authority}</p>
      <div className="rag-coverage-table rag-comparison">
        <table>
          <thead><tr><th scope="col">자산총계</th>
            <th scope="col">최초본<small>{comparison.before.receipt} · {comparison.before.published_on}</small></th>
            <th scope="col">정정본<small>{comparison.after.receipt} · {comparison.after.published_on}</small></th>
            <th scope="col">차이</th>
          </tr></thead>
          <tbody>{(['separateAssets','consolidatedAssets'] as const).map(field => {
            const left = comparison.original.find(row => row.location.field === field);
            const right = comparison.amended.find(row => row.location.field === field);
            const before = amountInWon(left), after = amountInWon(right);
            const difference = before !== undefined && after !== undefined ? after - before : undefined;
            return <tr key={field}><th scope="row">{field === 'separateAssets' ? '별도' : '연결'}</th>
              <td>{columnValue(left)}</td><td>{columnValue(right)}</td>
              <td>{difference === undefined ? '미확인' : difference === 0n ? '같음' :
                `${difference > 0n ? '+' : ''}${difference.toLocaleString('ko-KR')}원`}</td></tr>;
          })}</tbody>
        </table>
      </div>
      <h4>정정표에서 확인한 수정 사항</h4>
      {comparison.amended.some(row => row.location.field?.startsWith('correction')) ?
        <ul>{comparison.amended.filter(row => row.location.field?.startsWith('correction')).map(row =>
          <li key={row.passage_id}><strong>{row.title}</strong> {columnValue(row)}</li>)}</ul> : <p>미확인</p>}
      {open && <EvidenceResult key={open.passage_id} row={open} active onOpen={() => setOpen(undefined)} onAuthRequired={onAuthRequired}/>}
    </>}
    <p>{plans.map((plan,index) => <a key={plan.receipt} href={'#search?' + new URLSearchParams({company,
      receipt:plan.receipt,asOf:plan.asOf,periodEnd:plan.periodEnd,kindClock:plan.kindClock})}>
      {index === 1 && ' · '}{plan.receipt} 중앙 검색</a>)}</p>
  </section>;
}

export function CentralAnnualPeriodComparison({plan, csrf, onAuthRequired}: {
  plan: CentralAnnualPeriodPlan; csrf: string; onAuthRequired: () => void;
}) {
  const [result,setResult] = useState<Result | null>();
  const [selected,setSelected] = useState('');
  const {company,asOf,periodEnd,kindClock,authority} = plan;
  useEffect(() => {
    const controller = new AbortController();
    requestCentralRag(csrf, {kind:'filing',company,query:'',article:'archived-annual-report',as_of:asOf,
      period_end:periodEnd,kind_clock:kindClock},controller.signal,onAuthRequired).then(value => {
        if (!controller.signal.aborted) setResult(value ?? null);
      }).catch(() => {if (!controller.signal.aborted) setResult(null);});
    return () => controller.abort();
  }, [company,asOf,periodEnd,kindClock,csrf,onAuthRequired]);

  const receipts = new Map((result?.rows ?? []).flatMap(row => row.receipt && (!authority || row.document.authority === authority)
    ? [[row.receipt,row] as const] : []));
  const pairs = [...receipts.values()].flatMap(amended => {
    const original = receipts.get(amended.document.corrects_receipt ?? '');
    return amended.document.edition === 'amended' && original?.document.edition === 'original' &&
      original.document.authority === amended.document.authority ? [{original,amended}] : [];
  });
  const selection = pairs.length === 1 ? pairs[0] : pairs.find(pair => pair.amended.receipt === selected);
  const exact = (row: Passage) => ({company,asOf,periodEnd,kindClock,receipt:row.receipt!,query:'',focusQuery:''});
  return <section className="chat-answer-body rag-chat-answer" aria-label="결산기의 비교 가능 판본">
    <h3>{chatCompanies[company]} 사업보고서 접수 선택</h3>
    <p>결산기 종료일 {periodEnd} · 조회 기준 {asOf}{kindClock && ` ${kindClock} KST`}</p>
    {result === undefined ? <p role="status">중앙에서 비교할 수 있는 접수를 찾고 있습니다.</p> : !pairs.length ?
      <p className="rag-notice" role="status">미확인 · 이 조회 기준과 결산기에 함께 공개된 최초본·정정본 조합의 근거가 없습니다.</p> :
      pairs.length > 1 && <ul>{pairs.map(({original,amended}) => <li key={amended.receipt}>
        <button type="button" aria-pressed={selected === amended.receipt} onClick={() => setSelected(amended.receipt!)}>
          {amended.document.authority} {original.published_on} {original.receipt} → {amended.published_on} {amended.receipt}
        </button>
      </li>)}</ul>}
    {selection && <CentralEditionComparison key={selection.amended.receipt} plans={[exact(selection.original),exact(selection.amended)]}
      csrf={csrf} onAuthRequired={onAuthRequired}/>}
  </section>;
}
