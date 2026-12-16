import {ownershipScenarioCalendar, ownershipScenarioExample, type OwnershipScenario} from './ownership-scenario';

const parties = [
  {id: 'seller', label: '매도인 이주원', method: '장외매도(-)', change: '−', counterparty: '매수인 종근당홀딩스'},
  {id: 'buyer', label: '매수인 종근당홀딩스', method: '장외매수(+)', change: '+', counterparty: '매도인 이주원'},
] as const;
const number = new Intl.NumberFormat('ko-KR');
const show = (value: bigint | undefined, unit: string) => value === undefined ? '[미확인]' : number.format(value) + unit;
const day = (value: string | undefined) => value ?? '[미확인]';

export default function OwnershipScenarioAnswer({scenario}: {scenario?: OwnershipScenario}) {
  if (!scenario) return <details className="ownership-scenario-guide">
    <summary>가정값으로 공시와 제출기한 검산</summary>
    <p>질문 끝에 다음 형식으로 붙여 넣으세요.</p>
    <p><code>{ownershipScenarioExample}</code></p>
    <p>규모 면제까지 검토하려면 특정증권등 총수량과 매도인·매수인의 6개월 수량·금액도 입력하세요.</p>
  </details>;

  const {issues, contract, settlement, reversed, plan, advanceExcluded, plannedSizeReached, advance, disposition} = scenario;
  const shares = show(plan.shares, '주');
  const unit = show(plan.unitWon, '원');
  const amount = show(plan.amount, '원');
  const settlementDay = reversed ? undefined : settlement;
  const contractDay = reversed ? undefined : contract;
  const before = day(plan.referenceDate);
  return <section aria-label="가정값 검산" className="ownership-scenario">
    <h3>가정값 검산</h3>
    <p>대금 지급과 주식 인도가 같은 날인 보통주 장외매매 한 건을 가정합니다. 실제 거래 조건은 미확인입니다.</p>
    <p>거래량 {shares} · 주당 {unit} · 총액 {amount} · 계약일 {day(contract)} · 결제일 {day(settlement)}</p>
    {!!issues.length && <ul>{issues.map(issue => <li key={issue}>{issue}</li>)}</ul>}
    <div className="ownership-scenario-parties">
      {parties.map(({id, label}) => {
        const basis = id === 'seller' ? settlementDay : contractDay;
        const advanceStatus = advance[id];
        return <article key={id} aria-label={label}>
          <h4>{label}</h4>
          <p><strong>거래계획보고</strong> · {advanceStatus === 'reached'
            ? `${plannedSizeReached ? '이번 거래만으로 규모 기준 도달' : '6개월 합산 규모 기준 도달'}. 예외가 없으면 30일 전 역산일 ${before}까지 보고 검토.`
            : advanceStatus === 'below' ? '입력한 합산 수량·금액이 두 기준 모두 미만. 규모 요건에 따라 사전보고 면제.'
              : '미확인 · 특정증권등 총수량과 직전 6개월 합계 필요.'}</p>
          <p>직전 6개월과 이번 거래 합계 {show(plan[id].aggregateShares, '주')} · {show(plan[id].aggregateWon, '원')}.
            {' '}규모 기준은 1%에 해당하는 {show(plan.minimumShares, '주')} 또는 50억원입니다.</p>
          <p><strong>소유상황 변동보고</strong> · {disposition.ownershipNeeded
            ? '경미한 변동 예외 기준 초과 또는 도달. 신고 대상 지위가 유지되면 제출.'
            : '미확인 · 경미한 변동 예외는 직전 보고 후 누적분까지 확인.'}
            {' '}기산일 {day(settlementDay)} · 해당 시 5일 기한 {day(disposition.ownershipDate)}.</p>
          <p><strong>5% 대량보유보고</strong> · 의무 미확인. 일반 변동보고에 해당하면 {id === 'seller' ? '처분 기준일' : '계약체결일'}
            {' '}{day(basis)}부터 계산한 5일 기한 {day(disposition.largeHolding[id])}.</p>
        </article>;
      })}
    </div>
    <p>5일 계산에는 기산일·토요일·공휴일을 빼고, 5% 보고의 목적별 특례는 적용하지 않았습니다. {advanceExcluded === true
      ? `30일 역산일 ${before}은 휴일이어서 실제 접수 가능일을 확인해야 합니다. ` : ''}
      2026년 12월부터 2027년까지의 공표 휴일로 검산합니다. <a href={ownershipScenarioCalendar} target="_blank" rel="noopener noreferrer">2027년 공식 월력요항 ↗</a></p>
    <p><strong>회사 명의 공시</strong> · 종근당의 최대주주등 변동신고는 소유변동과 신고 생략 요건을 확인합니다.
      홀딩스의 취득결정 공시와 중요 자산 양수 보고는 적용 자기자본·자산총액·결의일이 미확인이라 제출 여부와 날짜를 보류합니다.
      중요 자산 양수·최대주주 변경 등에 해당하면 사전 거래계획보고 예외도 대조합니다.</p>
    <details className="ownership-scenario-forms">
      <summary>가정값을 반영한 서식 초안</summary>
      {parties.map(({id, label, method, change, counterparty}) => <div key={id}>
        <h4>{label}</h4>
        {advance[id] !== 'below' && <p><strong>특정증권등 거래계획보고서</strong> · 종근당 보통주, {method}, {shares}, 주당 {unit},
          예상 총액 {amount}. 개시일·종료일 {day(settlementDay)}, 거래 목적·전후 보유수량 [미확인].</p>}
        {advance[id] === 'below' && <p>입력한 규모 기준에서 거래계획보고서 초안은 표시하지 않습니다.</p>}
        <p><strong>특정증권등 소유상황보고서 3.다</strong> · {day(settlementDay)} / {method} / 보통주 /
          변동 전 [미확인] / {plan.shares === undefined ? shares : change + shares} / 변동 후 [미확인] / 주당 {unit} / 비고 {counterparty}.</p>
      </div>)}
      <p><strong>대량보유상황보고서</strong> · 계약일 {day(contractDay)} · 결제일 {day(settlementDay)} · 보통주 {shares} · 주당 {unit} · 총액 {amount}.
        보고 의무 발생일, 대표보고자, 합산 전후 지분 및 주요계약은 [미확인].</p>
      <p><strong>종근당 최대주주등 소유주식변동신고서</strong> · {day(settlementDay)} 이주원 장외매도 {plan.shares === undefined ? shares : '−' + shares},
        종근당홀딩스 장외매수 {plan.shares === undefined ? shares : '+' + shares}. 양쪽 전후 보유수량 [미확인].</p>
      <p><strong>홀딩스 취득결정 공시·중요 자산 양수 보고</strong> · 종근당 보통주 {shares} · 주당 {unit} · 취득금액 {amount} · 결제 예정일 {day(settlementDay)}.
        결의일, 적용 자기자본·자산총액, 산정 비율은 [미확인].</p>
    </details>
  </section>;
}
