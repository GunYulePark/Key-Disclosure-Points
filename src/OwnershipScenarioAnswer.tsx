import {ownershipScenarioExample, type OwnershipScenario} from './ownership-scenario';
import {ownershipScenarioSummary} from './ownership-scenario-summary';
import type {ChatDetail} from './disclosure-library';

function Lines({details}: {details: ChatDetail[]}) {
  return details.map(({label,text,source}) => <p key={label}>
    <strong>{label}</strong> · {text}
    {source && <> <a href={source.url} target="_blank" rel="noopener noreferrer">{source.label} ↗</a></>}
  </p>);
}

export default function OwnershipScenarioAnswer({scenario}: {scenario?: OwnershipScenario}) {
  if (!scenario) return <details className="ownership-scenario-guide">
    <summary>가정값으로 공시와 제출기한 검산</summary>
    <p>질문 끝에 다음 형식으로 붙여 넣으세요.</p>
    <p><code>{ownershipScenarioExample}</code></p>
    <p>지급일과 인도일이 다르면 결제일 대신 지급일과 인도일을 각각 적으세요. 사전보고 기한은 별도로 확인한 거래개시일을 입력하면 계산합니다.</p>
    <p>규모 면제까지 검토하려면 특정증권등 총수량과 매도인·매수인의 6개월 수량·금액도 입력하세요.</p>
  </details>;

  const result = ownershipScenarioSummary(scenario);
  return <section aria-label="가정값 검산" className="ownership-scenario">
    <h3>가정값 검산</h3>
    <Lines details={result.overview}/>
    {!!result.issues.length && <ul>{result.issues.map(issue => <li key={issue}>{issue}</li>)}</ul>}
    <div className="ownership-scenario-parties">
      {result.parties.map(({label,checks}) => <article key={label} aria-label={label}>
        <h4>{label}</h4><Lines details={checks}/>
      </article>)}
    </div>
    <Lines details={result.notes}/>
    <details className="ownership-scenario-forms">
      <summary>가정값을 반영한 서식 초안</summary>
      {result.parties.map(({label,drafts}) => <div key={label}>
        <h4>{label}</h4><Lines details={drafts}/>
      </div>)}
      <Lines details={result.companyDrafts}/>
    </details>
  </section>;
}
