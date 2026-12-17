import {useEffect, useMemo, useState} from 'react';
import {EvidenceResult, OfficialPdfExcerpt, koreanToday, requestCentralRag, type Result} from './CentralRagSearch';
import {statutoryRuleQuery} from './statutory-rule-query.mjs';
import {formRuleQuery} from './form-rule-query.mjs';
import statutes from '../research/statutory-search-sources.json';

type Target = {article: string; paragraph?: number; item?: string; subitem?: string};
type Query = {series: string; asOf: string; targets: Target[]; version?: string; upcoming?: boolean};

function resolve(question: string): Query | string {
  const statute = statutoryRuleQuery(question);
  const form = formRuleQuery(question);
  const cutoff = statute?.cutoff ?? form?.cutoff;
  if (!cutoff || cutoff.state === 'invalid' || cutoff.state === 'ambiguous') return '확인할 조회 기준일을 하나 선택해 주세요.';
  const asOf = cutoff.state === 'dated' ? cutoff.date : koreanToday();
  if (statute) {
    if (statute.multipleFamilies) return '규정마다 적용 판본이 달라 각 규정의 이름과 조문을 따로 입력해 주세요.';
    if (statute.compare) return '신구 판본은 중앙 근거 검색에서 조회 기준일을 바꾸어 각각 열 수 있습니다.';
    const version = statutes.families.find(family => family.id === statute.family)?.editions.find(row => row.number === statute.number)?.id;
    if (statute.number && !version || statute.family === 'commercial-addendum' && !version)
      return '미확인 · 지정한 개정 번호의 검증된 판본이 없거나 개정 번호가 필요합니다.';
    if (!statute.requested.length || statute.requested.length > 5) return '조회할 조문을 최대 다섯 개까지 지정해 주세요.';
    if (statute.requested.some(target => target.subitem && !target.item)) return '목을 지정할 때 해당 호도 함께 입력해 주세요.';
    return {series:statute.family, asOf, targets:statute.requested, version, upcoming:statute.upcoming};
  }
  if (form?.compare || form?.editions.length) return '시행판을 비교하려면 중앙 근거 검색에서 각 기준일의 판본을 열어 주세요.';
  if (!form?.codes.length || form.codes.length > 5) return '조회할 서식의 조문을 최대 다섯 개까지 지정해 주세요.';
  return {series:'fss-form', asOf, targets:form.codes.map(article => ({article}))};
}

function labelFor(target: Target) {
  return (/^부칙/u.test(target.article) ? `부칙 제${target.article.slice(2)}조` : `조문 ${target.article}`) +
    (target.paragraph ? ` 제${target.paragraph}항` : '') + (target.item ? ` 제${target.item}호` : '') +
    (target.subitem ? ` ${target.subitem}목` : '');
}

const reasons = {no_evidence: '미확인 · 요청한 범위의 원문 근거가 중앙 색인에 없습니다.',
  outside_snapshot: '미확인 · 조회일이 중앙 색인의 공식 확인일보다 늦습니다.',
  no_batch: '중앙 색인에 연결할 활성 배치가 없습니다.', batch_changed: '중앙 색인이 갱신되었습니다. 같은 질문을 다시 검토해 주세요.',
  planned_before_snapshot: '입력한 날짜는 시행 예정판을 따로 확인할 범위가 아닙니다.',
  no_scheduled_version: '미확인 · 해당 날짜까지 공표된 시행 예정판이 중앙 색인에 없습니다.'};

const officialReasons = {busy: '공식 원문 조회가 진행 중입니다. 같은 질문으로 다시 확인할 수 있습니다.',
  no_verified_row: '공식 판본에서 요청한 조문 위치를 확인하지 못했습니다.',
  edition_unverified: '조회 기준일의 공식 판본을 확인하지 못했습니다.',
  unavailable: '공식 사이트에서 판본 또는 원문을 검증하지 못했습니다.', verified: ''};

function OfficialArticle({title, authority, number, published_on, effective_on, rows, unverified_rows, notice_url,
  passage_id, sha256, onAuthRequired}: NonNullable<Result['official_rule']> & {onAuthRequired: () => void}) {
  const form = authority === '금융감독원';
  return <div className="filing-review-proof">
    <p><strong>{title}</strong> · {authority} 추가 확인</p>
    <p className="rag-meta">{form ? `공지 ${number} · 게시` : `제${number}호 · 공포`} {published_on} · 시행 {effective_on}</p>
    {notice_url && /^https:\/\/dart\.fss\.or\.kr\/info\/selectGuide\.do\?seqno=[0-9]+$/u.test(notice_url) &&
      <p><a href={notice_url} target="_blank" rel="noreferrer">금감원 개정 공지 ↗</a></p>}
    {rows.map(row => <div className="filing-review-proof" key={row.xpath ?? row.page}>
      <p className="official-rule-excerpt">{row.excerpt}</p>
      {row.tables?.map((table, index) => <div className="official-rule-table" key={index}>
        <table aria-label={`공식 PDF ${row.page}쪽 표 ${index + 1}`}>
          <tbody>{table.map((line, y) => <tr key={y}>{line.map((cell, x) =>
            <td key={x} colSpan={cell.cols} rowSpan={cell.rows}>{cell.text}</td>)}</tr>)}</tbody>
        </table>
      </div>)}
      <div className="rag-links">
        {row.url.startsWith('https://www.law.go.kr/LSW/') &&
          <a href={row.url} target="_blank" rel="noreferrer">공식 조문 원문 ↗</a>}
        {row.page && row.url.startsWith('https://www.fss.or.kr/fss/cmmn/file/fileDown.do?') &&
          <a href={row.url} target="_blank" rel="noreferrer">공식 PDF {row.page}쪽 ↗</a>}
        {passage_id && <OfficialPdfExcerpt row={row} passageId={passage_id} sha256={sha256} onAuthRequired={onAuthRequired}/>}
      </div>
    </div>)}
    {unverified_rows > 0 && <p className="rag-meta">미확인 · {unverified_rows}개 단락의 원문 위치를 확인하지 못했습니다.</p>}
  </div>;
}

export default function CentralRuleAnswer({question, csrf, onAuthRequired}: {
  question: string; csrf: string; onAuthRequired: () => void;
}) {
  const plan = useMemo(() => resolve(question), [question]);
  const [results, setResults] = useState<PromiseSettledResult<Result | undefined>[]>();
  const [preview, setPreview] = useState('');
  useEffect(() => {
    if (typeof plan === 'string') return;
    const controller = new AbortController();
    const {series, asOf, version, upcoming, targets} = plan;
    const query = (target: Target) => {
      const task = {query:'', kind:'regulation', series, as_of:asOf, version:version ?? '', article:target.article,
        paragraph: target.paragraph?.toString() ?? '', item: target.item ?? '', subitem: target.subitem ?? ''};
      return requestCentralRag(csrf, task, controller.signal, onAuthRequired, '/api/rag/rule-review').then(initial =>
        initial?.state === 'outside_snapshot' && upcoming && !version
          ? requestCentralRag(csrf, {...task, planned:true}, controller.signal, onAuthRequired) : initial);
    };
    Promise.allSettled(targets.map(query)).then(data => {if (!controller.signal.aborted) setResults(data);});
    return () => controller.abort();
  }, [plan, csrf, onAuthRequired]);

  const batches = new Set(results?.flatMap(result => result.status === 'fulfilled' && result.value?.batch_id ? [result.value.batch_id] : []));
  return <section className="chat-answer-body rag-chat-answer" aria-label="중앙 공시 규정 답변">
    <h3>중앙 공시 규정 근거</h3>
    {typeof plan === 'string' ? <p className="rag-notice">{plan}</p> : <p>조회 기준일 {plan.asOf}</p>}
    {typeof plan !== 'string' && !results && <p role="status">중앙 색인에서 적용 판본과 조문을 찾고, 빠진 조문은 공식 원문을 확인합니다.</p>}
    {batches.size > 1 && <p role="status">조회 중 중앙 색인이 교체되었습니다. 같은 질문을 다시 검토해 주세요.</p>}
    {typeof plan !== 'string' && batches.size <= 1 && results?.map((lookup, index) => {
      const title = labelFor(plan.targets[index]);
      const value = lookup.status === 'fulfilled' ? lookup.value : undefined;
      const checked = value?.checked_on;
      const found = value?.state === 'matched';
      const proofOnly = found && value.rows.every(row => row.content_kind === 'location_only');
      const rowView = (row: Result['rows'][number]) => <EvidenceResult key={row.passage_id} row={row} active={preview === row.passage_id}
        onOpen={() => setPreview(active => active === row.passage_id ? '' : row.passage_id)} onAuthRequired={onAuthRequired}/>;
      return <section key={`${title}-${index}`}>
        <h4>{title}</h4>
        {checked && <p>공식 확인일 {checked}{value?.planned && ' · 확인일까지 공표된 시행 예정판'}</p>}
        {value?.official_rule ? <OfficialArticle {...value.official_rule} onAuthRequired={onAuthRequired}/> : !value ? <p className="rag-notice" role="status">중앙 검색에 연결하지 못했습니다.</p> :
          value.state !== 'matched' ? <p className="rag-notice" role="status">{reasons[value.state]}</p> : <>
            {proofOnly && <p className="rag-notice" role="status">제목과 위치를 확인했습니다. 본문은 미확인입니다.</p>}
            {value.rows.slice(0,3).map(rowView)}
            {value.rows.length > 3 && <details><summary>같은 판본의 근거 {value.rows.length - 3}개 더 보기</summary>
              {value.rows.slice(3).map(rowView)}</details>}
          </>}
        {value?.official_state && !value.official_rule && <p className="rag-meta">{officialReasons[value.official_state]}</p>}
      </section>;
    })}
    <p><a href="#search">중앙 공시 근거 검색 열기</a></p>
  </section>;
}
