import { ArrowUpRight } from 'lucide-react';
import { contextById, evidenceReference, findIssue, type Finding } from './finding-evidence';

const evidenceLabels: Record<string, string> = {
  attachment_image: '공시 첨부 이미지',
  correction_summary: '정정 요약',
  mixed_correction_and_body: '정정 요약·공시 본문',
  rule_document: '공식 안내',
  rule_pdf: '규정·서식 PDF',
};

export default function FindingEvidence({ finding, onSelect }: { finding: Finding; onSelect: (finding: Finding) => void }) {
  const context = contextById[finding.id];
  const related = context?.related?.map(findIssue).filter(item => item !== undefined) ?? [];
  return <>
    {context && <section className="finding-decision" aria-label="판정과 대조 기준">
      <div><h3>판정</h3><p>{context.conclusion}</p></div>
      <div><h3>대조 기준</h3><p>{context.criterion}</p>
        {context.references?.map(reference => <a key={reference.url} href={reference.url} target="_blank" rel="noopener noreferrer">
          {reference.label} <ArrowUpRight size={13}/>
        </a>)}
      </div>
      {context.limit && <div><h3>추가 확인 범위</h3><p>{context.limit}</p></div>}
    </section>}
    <h3 className="detail-label">원문 근거 <span>{finding.evidence.length}</span></h3>
    <div className="evidence-list">
      {finding.evidence.map((source, index) => {
        const observation = context?.observations.find(item => item.source === evidenceReference(source));
        const location = observation?.location ?? source.location;
        return <article key={`${source.url}-${index}`}>
          <div className="evidence-header">
            <b>{evidenceLabels[source.region] ?? '공시 본문'}</b>
            <a href={source.url} target="_blank" rel="noopener noreferrer">원문 열기 <ArrowUpRight size={14}/></a>
          </div>
          <p className="finding-source-location">{location}</p>
          {/^[0-9]{14}$/.test(source.receipt_no) && <p className="location">접수번호 {source.receipt_no}</p>}
          {observation && <p className="finding-observation"><strong>확인한 값</strong> {observation.value}</p>}
          {source.excerpt && <blockquote>{source.excerpt}</blockquote>}
          {source.region === 'attachment_image' && <p className="hint">선정 필드의 시각 확인입니다. 담당자 승인·날인 진위는 확인 범위에 포함되지 않습니다.</p>}
          <details><summary>근거 식별 정보</summary>
            <p className="location">{source.receipt_no} · {source.location}</p>
            <code>{source.sha256}</code>
          </details>
        </article>;
      })}
    </div>
    {related.length > 0 && <section className="finding-related" aria-label="관련 시점의 점검">
      <h3 className="detail-label">관련 시점의 점검</h3>
      {related.map(item => <a key={item.id} href={`#finding=${encodeURIComponent(item.id)}`} onClick={event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        onSelect(item);
      }}><time dateTime={item.date}>{item.date}</time>{item.title} <ArrowUpRight size={13}/></a>)}
    </section>}
  </>;
}
