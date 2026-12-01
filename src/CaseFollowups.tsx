import { ArrowUpRight } from 'lucide-react';
import cases from './legal-cases.json';
import { findIssue, type Finding } from './finding-evidence';
import type { CaseCandidateKind, CaseFollowup, OperationState } from './operations-types';

export const isCaseFinding = (id: string) =>
  cases.some(item => item.events.some(event => event.sources.some(source => source.findingId === id)));

const labels: Record<CaseCandidateKind, string> = {
  family_revision: '같은 정정 이력 · 본문 검토 대기',
  legal_notice: '관련 후보 · 동일 사건 확인 대기',
  period_report: '정기보고서 · 제재 절 대조 대기',
};

const dartUrl = (receipt: string) => 'https://dart.fss.or.kr/dsaf001/main.do?rcpNo=' + receipt;
const date = (value: string) => value.slice(0, 10).replaceAll('-', '.');

function Candidates({ item, collected }: {item: typeof cases[number]; collected?: CaseFollowup}) {
  const complete = item.tracks.every(track => {
    const source = collected?.sources[track.companyId];
    return source?.listStatus === 'ok' && source.familyStatus === 'ok';
  });
  const candidates = collected?.candidates ?? [];
  return <section className="case-section" aria-label="후속 공시 검토 대기">
    <div className="case-section-head"><h3>후속 공시 검토 대기</h3><span>{candidates.length}건</span></div>
    {!complete && <p className="case-message">일부 수집 경로를 확인하지 못했습니다. 확인된 공시 및 마지막 수집 결과를 표시합니다.</p>}
    {complete && !candidates.length && <p className="case-message">마지막 확인 범위에서 새 검토 대기 공시는 없었습니다.</p>}
    {candidates.length > 0 && <ul className="case-candidates">{candidates.map(candidate => <li key={candidate.receipt_no}>
      <p>{labels[candidate.kind]}</p>
      <b>{candidate.title}</b>
      <span>{item.tracks.find(track => track.companyId === candidate.company_id)?.company} · {date(candidate.received_date)}</span>
      <a href={dartUrl(candidate.receipt_no)} target="_blank" rel="noopener noreferrer">
        DART {candidate.receipt_no} <ArrowUpRight size={14}/>
      </a>
    </li>)}</ul>}
    <details className="case-coverage">
      <summary>회사별 확인 범위</summary>
      {item.tracks.map(track => {
        const source = collected?.sources[track.companyId];
        return <p key={track.companyId}><b>{track.company}</b><span>
          목록 {source?.listCheckedAt ? date(source.listCheckedAt) : '미확인'}
          {source?.listStatus === 'failed' ? ' (최근 조회 실패)' : ''} ·
          정정 이력 {source?.familyCheckedAt ? date(source.familyCheckedAt) : '미확인'}
          {source?.familyStatus === 'unavailable' ? ' (최근 조회 실패)' : ''}
        </span></p>;
      })}
    </details>
  </section>;
}

export default function CaseFollowups({operations, onSelect}: {
  operations: OperationState | null;
  onSelect: (finding: Finding) => void;
}) {
  return <div className="case-followups">
    {cases.map(item => <article key={item.id} className="case-card">
      <header className="case-head">
        <div><p>경보제약 · 종근당홀딩스</p><h2>{item.title}</h2></div>
        <span>확인한 마지막 공시 <time dateTime={item.lastReviewedOn}>{date(item.lastReviewedOn)}</time></span>
      </header>
      <dl className="case-status">
        <div><dt>공시에서 확인한 사건 상태</dt><dd><strong>{item.latestStage}</strong></dd></div>
        <div><dt>집행정지 종료 조건</dt><dd>{item.stayEnd}</dd></div>
        <div><dt>기존 수시공시 정정</dt><dd>{item.correction}</dd></div>
        <div><dt>정기보고서 반영</dt><dd>{item.reporting}</dd></div>
      </dl>
      <Candidates item={item} collected={operations?.caseFollowups?.[item.id]}/>
      <section className="case-section" aria-label="공시로 확인한 경과">
        <div className="case-section-head"><h3>공시로 확인한 경과</h3></div>
        <ol className="case-timeline">
          {[...item.events].reverse().map(event => <li key={event.date}>
            <div className="case-date"><time dateTime={event.date}>{date(event.date)}</time><span>{event.dateLabel}</span></div>
            <div><h4>{event.title}</h4><p>{event.description}</p>
              <ul className="case-evidence-links">{event.sources.flatMap(source => {
                const finding = findIssue(source.findingId);
                const evidence = finding?.evidence.find(entry => entry.receipt_no === source.receipt);
                return finding && evidence ? [<li key={source.receipt}>
                  <a href={evidence.url} target="_blank" rel="noopener noreferrer">{source.label} <ArrowUpRight size={13}/></a>
                  <button type="button" onClick={() => onSelect(finding)} aria-label={`${source.label} 점검 상세 열기`}>점검 상세</button>
                </li>] : [];
              })}</ul>
            </div>
          </li>)}
        </ol>
      </section>
    </article>)}
  </div>;
}
