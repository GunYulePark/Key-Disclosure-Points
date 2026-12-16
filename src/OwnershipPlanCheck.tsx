import {useState, type FormEvent} from 'react';
import {assessPlanSize} from './ownership-plan';
import {centralRuleHref} from './central-rag-route';
import {ownershipPlanSources, ownershipReviewThrough} from './ownership-review';
import './ownership-plan-check.css';

const parties = [['seller', '매도인'], ['buyer', '매수인']] as const;
const sizeLabels = {reached: '규모 기준 도달', below: '입력값 기준 두 항목 모두 미만', unknown: '미확인 · 규모 산정 자료 부족'};
const format = new Intl.NumberFormat('ko-KR');
const show = (value: bigint | undefined, unit: string) => value === undefined ? '미확인' : format.format(value) + unit;
const threshold = (confirmed: boolean | undefined) => confirmed === undefined ? '미확인' : confirmed ? '기준 이상' : '기준 미만';

function IntegerInput({name, label, hint}: {name: string; label: string; hint?: string}) {
  return <label>{label}<input type="text" name={name} inputMode="numeric" maxLength={28} placeholder={hint}/></label>;
}

export default function OwnershipPlanCheck({asOf, showCentralLink}: {asOf: string; showCentralLink: boolean}) {
  const [result, setResult] = useState<ReturnType<typeof assessPlanSize>>();
  function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const get = (key: string) => String(form.get(key) ?? '');
    setResult(assessPlanSize({start: get('start'), shares: get('shares'), unitWon: get('unit'), totalSecurities: get('issued')}, {
      seller: {shares: get('seller-shares'), won: get('seller-won')}, buyer: {shares: get('buyer-shares'), won: get('buyer-won')},
    }));
  }
  return <details className="ownership-check">
    <summary>사전공시 규모와 30일 전 날짜 검산</summary>
    <p>보통주 장외매매 한 건을 가정합니다. 과거 6개월 합계는 당사자별로 확인된 값만 적습니다. 거래가 없음을 확인한 항목은 0을 입력하세요.</p>
    <form onSubmit={calculate} onChange={() => setResult(undefined)} aria-label="주식 양수도 사전공시 검산">
      <fieldset><legend>예정 거래</legend><div className="ownership-fields">
        <label>거래 개시일<input type="date" name="start"/></label>
        <IntegerInput name="shares" label="예정 거래수량 (주)"/>
        <IntegerInput name="unit" label="주당 거래가격 (원)"/>
        <IntegerInput name="issued" label="특정증권등 총수량 (주 환산)" hint="고시 제9조의5 제2항 기준"/>
      </div></fieldset>
      <div className="ownership-party-fields">
        {parties.map(([id, label]) => <fieldset key={id}><legend>{label}의 과거 6개월</legend><div className="ownership-fields">
          <IntegerInput name={`${id}-shares`} label={`${label} 과거 거래수량 합계 (주 환산)`}/>
          <IntegerInput name={`${id}-won`} label={`${label} 과거 거래금액 합계 (원)`}/>
        </div></fieldset>)}
      </div>
      <button type="submit" className="secondary">규모와 날짜 검산</button>
    </form>
    {result && <section aria-label="검산 결과" className="ownership-results">
      <dl><div><dt>예정 거래금액</dt><dd>{show(result.amount, '원')}</dd></div>
        <div><dt>1% 최소 도달 수량</dt><dd>{show(result.minimumShares, '주')}</dd></div>
        <div><dt>개시일 30일 역산일</dt><dd>{result.referenceDate ?? '미확인 · 개시일 필요'}</dd></div></dl>
      <table>
        <thead><tr><th scope="col">당사자</th><th scope="col">수량 합계 · 1%</th><th scope="col">금액 합계 · 50억원</th><th scope="col">규모 검산</th></tr></thead>
        <tbody>{parties.map(([id, label]) => <tr key={id}><th scope="row">{label}</th>
          <td>{show(result[id].aggregateShares, '주')}<small>{threshold(result[id].quantityReached)}</small></td>
          <td>{show(result[id].aggregateWon, '원')}<small>{threshold(result[id].moneyReached)}</small></td>
          <td>{sizeLabels[result[id].size]}</td></tr>)}</tbody>
      </table>
      <p>보고 의무와 제출일을 확정하려면 거래일에 적용할 판본, 보고자·거래 예외, 계약과 결제 일정, 접수 가능일을 대조하세요.</p>
      {result.amount !== undefined && <details className="ownership-draft">
        <summary>입력값을 반영한 거래계획보고서 초안</summary>
        <dl><div><dt>거래수량</dt><dd>{show(result.shares, '주')}</dd></div>
          <div><dt>예상 단가</dt><dd>{show(result.unitWon, '원')}</dd></div>
          <div><dt>예상 거래금액</dt><dd>{show(result.amount, '원')}</dd></div>
          <div><dt>예정 거래기간</dt><dd>{result.start ?? '[개시일]'} ~ [종료일]</dd></div></dl>
        <p>매도인 보고서의 거래방법은 장외매도(-), 매수인 보고서는 장외매수(+)입니다. 보고자, 발행회사, 거래목적, 제출 시 및 완료 예상 소유수량을 각 보고서에 기재합니다.</p>
      </details>}
    </section>}
    <div className="ownership-source-links">
      {ownershipPlanSources.map(source => <a key={source.url} href={source.url} target="_blank" rel="noopener noreferrer">{source.label} ↗</a>)}
      {showCentralLink && <a href={centralRuleHref({series:'fsc-insider',article:'9의5',asOf:asOf > ownershipReviewThrough ? ownershipReviewThrough : asOf})}>
        거래규모 산정 조문의 중앙 근거 열기</a>}
    </div>
  </details>;
}
