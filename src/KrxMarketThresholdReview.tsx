import {useState} from "react";
import type {ChatCompany, ChatSource} from "./disclosure-library";
import {krxEnglishAdoption, krxEnglishApprovedOn, krxEnglishBylawOn, krxEnglishDeadlines,
  krxEnglishNotice, krxEnglishProposal, krxEnglishSource,
  krxEnglishTransitionText, krxFacilityRule, krxFinalEnglishRule,
  krxMarketAsset, krxMarketThresholdWon, krxReportedEnglish, krxThresholdScenario} from "./krx-market-threshold";
import {krxEnglishStage} from "./krx-english-query.mjs";
import {englishAgmEditions} from "./kind-english-agm.mjs";

function Evidence({source}: {source: ChatSource}) {
  return <a href={source.url} target="_blank" rel="noreferrer">{source.label}</a>;
}

function FacilityScenario() {
  const [assets, setAssets] = useState("");
  const [equity, setEquity] = useState("");
  const [investment, setInvestment] = useState("");
  const {englishEligible, threshold, facilityState} = krxThresholdScenario(assets, equity, investment);
  return <details className="change-asset-scenario">
    <summary>2조원 경계에서 신규시설투자 공시 계산</summary>
    <div className="change-review-fields">
      <label>거래소 적용 결산 자산총액(원)<input type="text" inputMode="numeric" maxLength={22}
        value={assets} onChange={event => setAssets(event.target.value)}/></label>
      <label>공시규정상 자기자본(원)<input type="text" inputMode="numeric" maxLength={22}
        value={equity} onChange={event => setEquity(event.target.value)}/></label>
      <label>가정한 신규시설 투자금액(원)<input type="text" inputMode="numeric" maxLength={22}
        value={investment} onChange={event => setInvestment(event.target.value)}/></label>
    </div>
    <p role="status">{facilityState === "missing" ? "적용 결산 자산, 공시규정상 자기자본, 투자금액을 원 단위로 입력하세요."
      : `가정의 자산은 2조원 기준에 ${englishEligible ? "해당합니다." : "미달합니다."} 신규시설투자는 자기자본 대비 ${threshold}% 기준에 ${facilityState === "file" ? "해당합니다." : "미달합니다."}`}</p>
  </details>;
}

export default function KrxMarketThresholdReview({company, asOf}: {company: ChatCompany; asOf: string}) {
  const english = krxMarketAsset(company, asOf, "english");
  const investment = krxMarketAsset(company, asOf, "facility");
  const filed = krxReportedEnglish(company, asOf);
  const englishMeeting = englishAgmEditions[company];
  const englishStage = krxEnglishStage(asOf);
  const rows = [
    {name: "영문공시", rule: "12월 결산법인 · 다음 해 5월 1일 갱신", data: english},
    {name: "신규시설투자", rule: "국내 12월 결산법인 · 다음 해 4월 1일 갱신", data: investment},
  ];
  return <section className="change-case-details" aria-labelledby="krx-threshold-title">
    <h3 id="krx-threshold-title">거래소 공시의 자산 2조원 기준</h3>
    <ol className="change-notices" aria-label="영문공시 기관 발표와 개정 시행">
      {asOf >= "2025-11-17" && <li><time dateTime="2025-11-17">2025.11.17</time>
        <h4>금융위원회 영문공시 확대안 발표</h4><Evidence source={krxEnglishProposal}/></li>}
      {asOf >= krxEnglishApprovedOn && <li><time dateTime={krxEnglishApprovedOn}>2026.01.28</time>
        <h4>금융위원회 거래소 규정 개정 의결</h4><Evidence source={krxEnglishAdoption}/></li>}
      {asOf >= krxEnglishBylawOn && <li><time dateTime={krxEnglishBylawOn}>2026.01.30</time>
        <h4>한국거래소 공시규정·시행세칙 개정 통보</h4>
        <Evidence source={krxEnglishNotice}/>
        <p>{englishStage === "agm" ? krxEnglishTransitionText : "3월 1일 주주총회 결의부터 적용합니다. 5월 1일부터 자산 2조원 이상 코스피 상장사에 주요경영사항·공정공시·조회공시 등 지정 항목을 적용합니다."}</p>
        <div className="change-notice-links">
          <Evidence source={krxEnglishSource("threshold")}/>
          <Evidence source={krxEnglishSource("scope")}/>
          <Evidence source={krxEnglishSource("implementation")}/>
          <Evidence source={krxEnglishSource("transitionEligibility")}/>
          <Evidence source={krxEnglishSource("transition")}/>
          <Evidence source={krxFinalEnglishRule}/>
        </div></li>}
    </ol>
    <div className="change-conflict-table change-asset-table" role="region" aria-label="거래소 규정에 적용하는 결산" tabIndex={0}>
      <table><thead><tr><th scope="col">업무</th><th scope="col">적용 결산</th><th scope="col">2조원 기준</th></tr></thead>
        <tbody>{rows.map(({name, rule, data}) => <tr key={name}>
          <th scope="row">{name}<small>{rule}</small></th>
          <td>{data.window.periodEnd}{data.asset && <>
            <strong>{data.asset.display}원</strong><Evidence source={data.asset.source}/>
            {data.asset.noConsolidated && <small><Evidence source={data.asset.noConsolidated}/></small>}
          </>}</td>
          <td>{data.asset ? data.asset.value >= krxMarketThresholdWon ? "해당" : "미달" : "미확인"}</td>
        </tr>)}</tbody>
      </table>
    </div>
    {englishMeeting && englishMeeting.publishedOn <= asOf && <p>
      {englishMeeting.meetingOn} 정기주총 결과 영문 공시 · {englishMeeting.publishedOn} {englishMeeting.publishedAt} KIND 접수 {englishMeeting.englishReceipt}{" "}
      <Evidence source={englishMeeting.meetingSource}/>{" "}<Evidence source={{...englishMeeting.koreanAgenda,label:`KIND 국문 ${englishMeeting.koreanReceipt} 승인 행`}}/>
    </p>}
    {filed && <p>{filed.publishedOn} 기업지배구조보고서의 영문공시 비율은 {filed.ratio}%입니다. {filed.detail} <Evidence source={filed.source}/></p>}
    <ul className="change-tasks">
      {asOf >= krxEnglishBylawOn && <li><h4>영문공시 제출기한</h4>
        <p>2026년 5월 확대 이후 {krxEnglishDeadlines}</p>
        <p>2027년 3월 전체 코스피 확대는 금융위원회가 발표한 추진 계획입니다. 최종 시행 판본은 확인 범위에서 미확인입니다.</p>
        <Evidence source={krxEnglishSource("deadline")}/>
      </li>}
      <li><h4>신규시설투자 공시 검토</h4>
        <p>공시규정상 자기자본 대비 10% 이상을 확인합니다. 대규모법인은 5% 이상입니다.</p>
        <Evidence source={krxFacilityRule(asOf)}/> {asOf >= "2026-02-02" &&
          <a href="#changes-kb-investment">경보제약 ADC 투자 전후 공시</a>}
      </li>
    </ul>
    <FacilityScenario/>
  </section>;
}
