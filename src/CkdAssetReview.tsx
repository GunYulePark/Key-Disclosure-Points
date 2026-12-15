import {useState} from "react";
import KrxMarketThresholdReview from "./KrxMarketThresholdReview";
import {assetGapToElectronicMeetingThreshold, assetReviewHref, assetReviewPath, ckdAssetReview, ckdElectronicMeetingScenario,
  type AssetReviewScope} from "./ckd-asset-review";
import {groupAssetCheckedThrough,groupAssetCompanies,groupAssetEvidence,groupAssetPeriods,groupAssetReport,kindAssetApproval} from "./group-assets";
import {boardSeatScenario, governanceFiling, governanceFilingDetails, governanceFilingPublishedOn} from "./governance-preparation";
import {electronicMeetingDraft, electronicMeetingDraftUnknown, meetingNoticePriorDetails, meetingNoticeRequirements, priorMeetingNotice} from "./agm-meeting-notice";
import {EvidencePreviewScope, EvidenceToggle} from "./EvidencePreview";
import type {ChatCompany, ChatSource} from "./disclosure-library";
import {revisionReviewHref} from "./revision-review";
import {assetThresholdPreparation} from "./asset-threshold-preparation";
import electronicGuide from "./electronic-agm-guide.json";

declare const __KDP_CENTRAL_PREVIEW__: boolean;

const won = (value: bigint) => value.toLocaleString("ko-KR") + "원";

function AssetPreparationTable({company,asOf}: AssetReviewScope) {
  return <EvidencePreviewScope><section className="change-governance-prep" aria-labelledby="asset-preparation-title">
    <h4 id="asset-preparation-title">{groupAssetCompanies[company]}의 현재 공시와 2조원 도달 시 준비</h4>
    <div className="change-conflict-table change-threshold-table" role="region" aria-label="현재 공시와 자산 2조원 도달 시 준비" tabIndex={0}>
      <table><thead><tr><th scope="col">업무</th><th scope="col">확인한 공시·적용 결산</th><th scope="col">기준을 충족할 때 준비할 사항</th></tr></thead>
        <tbody>{assetThresholdPreparation(company,asOf).map(row => <tr key={row.key}>
          <th scope="row">{row.label}</th>
          <td><p>{row.current}</p>{row.source && <EvidenceToggle label={`${row.label} 회사 원문 보기`} preview={{
            title:row.source.label,location:row.source.xpath ?? row.source.label,
            note:row.source.excerpt ? {label:"원문 발췌",text:row.source.excerpt} : undefined,
            links:[{label:"회사 공시 원문 열기",url:row.source.url}],
          }}/>}</td>
          <td><p>{row.next}</p><div className="change-conflict-links">{[row.notice,row.transition,row.check].flatMap(source => source ?
            [<a key={source.url} href={source.url} target="_blank" rel="noreferrer">{source.label}</a>] : [])}</div></td>
        </tr>)}</tbody>
      </table>
    </div>
  </section></EvidencePreviewScope>;
}

function AssetEvidence({source,label,alternate}: {source: ChatSource; label: string; alternate?: ChatSource}) {
  return <details className="change-evidence">
    <summary aria-label={label + " 근거 보기"}>근거 보기</summary>
    <figure className="change-quotation">
      <figcaption><strong>{source.label}</strong></figcaption>
      <blockquote>{source.excerpt}</blockquote>
      <a className="change-source" href={source.url} target="_blank" rel="noreferrer">DART 원문 행</a>
      {alternate && <a className="change-source" href={alternate.url} target="_blank" rel="noreferrer">{alternate.label}</a>}
    </figure>
  </details>;
}

export function GroupAssetThresholdTable({asOf, company, onSelect}:
  {asOf: string; company: ChatCompany; onSelect: (company: ChatCompany) => void}) {
  const guidanceAvailable = asOf >= electronicGuide.announcedOn;
  return <div className="change-conflict-table change-asset-table" role="region"
    aria-label="세 회사 전자주총 기준에 사용하는 별도 자산 비교" tabIndex={0}>
    <table>
      <thead><tr><th scope="col">제출회사</th><th scope="col">2025년 말 별도 자산</th>
        <th scope="col">전자주총 기준 대조</th><th scope="col">2026년 3분기 말 별도 자산</th></tr></thead>
      <tbody>{(Object.keys(groupAssetCompanies) as ChatCompany[]).map(id => {
        const {annual, quarter, approval} = groupAssetEvidence(id, asOf);
        const gap = annual && approval ? assetGapToElectronicMeetingThreshold(annual.separate.valueWon) : undefined;
        return <tr key={id}>
          <th scope="row"><button type="button" className="change-asset-company" aria-pressed={company === id}
            onClick={() => onSelect(id)}>{groupAssetCompanies[id]}</button></th>
          <td>{annual ? <>
            <strong>{won(annual.separate.valueWon)}</strong>
            <div className="change-conflict-links">
              <a href={annual.separate.source.url} target="_blank" rel="noreferrer">DART 결산 원문</a>
              {approval && <a href={approval.evidence.url} target="_blank" rel="noreferrer">{approval.date} 승인 행</a>}
            </div>
          </> : "미확인"}</td>
          <td>{!guidanceAvailable ? "법무부의 별도 산정 기준 미확인" : gap === undefined ? "결산 승인 미확인" :
            gap > 0n ? `2조원까지 ${won(gap)}` : "2조원 기준 충족"}</td>
          <td>{quarter ? <>
            {won(quarter.separate.valueWon)}
            <div className="change-conflict-links"><a href={quarter.separate.source.url} target="_blank" rel="noreferrer">DART 분기 원문</a></div>
          </> : "미확인"}</td>
        </tr>;
      })}</tbody>
    </table>
  </div>;
}

function MeetingScenario({asOf}: {asOf: string}) {
  const [amount, setAmount] = useState("");
  const [approvedOn, setApprovedOn] = useState("");
  const result = ckdElectronicMeetingScenario(amount, approvedOn);
  const measures = {
    "missing-amount": "가정한 결산 별도 자산총액을 입력하세요.",
    "invalid-amount": "자산총액을 원 단위 숫자로 입력하세요. 쉼표를 넣을 수 있습니다.",
    below: "가정한 결산의 별도 자산총액은 2조원 미만입니다.",
    "missing-approval": "자산 기준을 충족하는 가정입니다. 최초 적용 시점을 보려면 그 결산을 승인하는 정기주총일을 입력하세요.",
    "invalid-approval": "2026년 말 결산 이후의 승인 정기주총일을 확인하세요.",
    "after-approval": `${approvedOn} 승인 정기주총 이후 첫 임시 또는 정기주총부터 전자주총을 준비합니다.`,
  };
  if (asOf < electronicGuide.announcedOn) return null;
  return <details className="change-asset-scenario">
    <summary>2026년 결산에서 처음 2조원에 도달하는 경우</summary>
    <div className="change-review-fields">
      <label>가정한 별도 자산총액(원)<input type="text" inputMode="numeric" maxLength={24} value={amount}
        onChange={event => setAmount(event.target.value)} placeholder="2,000,000,000,000"/></label>
      <label>그 결산을 승인하는 정기주총일<input type="date" min="2027-01-01" value={approvedOn}
        onChange={event => setApprovedOn(event.target.value)}/></label>
    </div>
    <p role="status">{measures[result.state]}</p>
    <a href={ckdAssetReview.guide} target="_blank" rel="noreferrer">법무부 가이드라인 적용 시점</a>
  </details>;
}

function MeetingNoticePreparation({company,asOf}: {company: ChatCompany; asOf: string}) {
  const notice = priorMeetingNotice(company,asOf);
  const {guidance,requirements,examples} = meetingNoticeRequirements(asOf);
  return <section className="change-governance-prep" aria-labelledby="meeting-notice-title">
    <h4 id="meeting-notice-title">{groupAssetCompanies[company]} 주총 소집공고 준비</h4>
    {guidance?.source && <p>{guidance.text} <a href={guidance.source.url} target="_blank" rel="noreferrer">법무부 기관 공지</a></p>}
    <div className="change-notice-grid">
      <div>
        <h5>기존 공고 · 사전 전자투표</h5>
        {notice ? <dl>{meetingNoticePriorDetails(notice).map(detail => <div key={detail.label}>
          <dt>{detail.label}</dt><dd>{detail.text}</dd>
          {detail.source && <dd><AssetEvidence source={detail.source} label={detail.label}/></dd>}
        </div>)}</dl> : <p>조회일까지 등록된 소집공고 원문은 미확인입니다.</p>}
      </div>
      <div>
        <h5>전자주총 개최 시 추가할 공고 항목</h5>
        {requirements.length ? <>
          <p>2027년 1월 1일 시행. 향후 실제 소집공고의 기재 내용은 미확인입니다.</p>
          <p className="change-conflict-links">{[requirements[0].source,requirements[1].source,examples?.source].flatMap(source => source ?
            [<a key={source.url} href={source.url} target="_blank" rel="noreferrer">{source.label}</a>] : [])}</p>
          {notice && examples && <div className="change-notice-draft">
            <p><strong>반영 위치</strong> 기존 ‘{notice.heading.excerpt}’ 뒤에 ‘다. 전자주주총회 당일 출석 및 참여’ 추가</p>
            <AssetEvidence source={{...notice.heading,label:"기존 의결권 행사 안내 · " + notice.receipt}} label="공고 반영 위치"/>
            <h6>전자주총 개최 시 문구 초안</h6>
            <blockquote>{electronicMeetingDraft}</blockquote>
            <p>{electronicMeetingDraftUnknown}</p>
          </div>}
          <details>
            <summary>개정 조문별 공고 항목</summary>
            <ul>{requirements.map(detail => <li key={detail.label}><strong>{detail.label}</strong> {detail.text}</li>)}</ul>
          </details>
          <a href="#rules-electronic-meeting">이사회 결의와 운영규정 점검</a>
        </> : <p>조회일까지 최종 시행령 원문은 미확인입니다.</p>}
      </div>
    </div>
  </section>;
}

function GovernancePreparationReview({company, asOf}: {company: ChatCompany; asOf: string}) {
  const filing = governanceFiling(company, asOf);
  if (!filing) return <section className="change-governance-prep">
    <h4>2조원 도달 시 주총·이사회 준비</h4><p>조회일까지 확인할 수 있는 3분기보고서의 이사회·감사기구·투표제도는 미확인입니다.</p>
  </section>;
  const {minimum, gap} = boardSeatScenario(filing.board.total, filing.board.independent);
  const followUp: Record<string, string> = {
    "이사회 구성": `현재 이사회 ${filing.board.total}석을 유지하면 독립이사 최소 ${minimum}명. 공개된 구성과 ${gap}명 차이. 다음 주총의 후보와 잔여 임기를 대조합니다.`,
    "후보추천위원회": "독립이사 과반의 후보추천위원회를 구성하고 운영 규정과 추천 의결 절차를 정합니다.",
    "이사회 성별": filing.executives.women && filing.executives.men
      ? "현재 공개 명단에 남녀 이사가 있습니다. 임기 만료와 선임 후에도 두 성이 포함되는지 확인합니다."
      : "공개 명단의 이사가 한 성으로 구성돼 있습니다. 선임 후 구성과 임원 현황 기재를 확인합니다.",
    "투표제도": "배제 조항과 정관·소집공고를 대조합니다. 대상 이사 선임 안건의 집중투표 청구 요건과 6주 기한을 확인합니다.",
    "감사기구": "감사위원회 규정을 만들고 위원 자격, 분리선임 인원, 최대주주 합산 의결권 제한을 주총 안건과 표결표에 반영합니다.",
  };
  return <section className="change-governance-prep" aria-labelledby="governance-prep-title">
    <h4 id="governance-prep-title">2조원 도달 시 주총·이사회 준비</h4>
    <p>{governanceFilingPublishedOn} 공개된 3분기보고서와 도달 시 준비를 대조합니다.</p>
    <EvidencePreviewScope key={`${company}:${asOf}`}>
      <div className="change-conflict-table change-asset-table" role="region" aria-label="이사회와 감사기구의 현재 공시 및 준비" tabIndex={0}>
        <table><thead><tr><th scope="col">항목</th><th scope="col">확인한 공시와 원문</th><th scope="col">2조원 도달 가정</th></tr></thead>
          <tbody>{governanceFilingDetails(filing).map(detail => <tr key={detail.label}>
            <th scope="row">{detail.label}</th><td>{detail.text}
              {detail.source && <EvidenceToggle label={`${detail.label} 원문 보기`} preview={{title: detail.source.label,
                location: "DART 2026년 3분기보고서", verifiedDartRow: true,
                note: {label: "원문 발췌", text: detail.source.excerpt ?? ""},
                links: [{label: "DART 원문 열기", url: detail.source.url},
                  ...(detail.alternative ? [{label: detail.alternative.label, url: detail.alternative.url}] : [])]}}/>}
            </td><td>{followUp[detail.label]}</td>
          </tr>)}</tbody>
        </table>
      </div>
    </EvidencePreviewScope>
    <p>전자투표 도입 현황에 더해, 전자주총은 소집 안내·원격 출석·실시간 질의와 표결을 별도로 준비합니다.</p>
  </section>;
}

export default function CkdAssetReview({scope}: {scope:AssetReviewScope|null}) {
  if (!scope) return <section className="change-conflict" aria-label="자산 검토 조회 조건">
    <p role="status">조회 회사나 기준일이 올바르지 않습니다.</p><a href={assetReviewPath}>최근 확인 범위 보기</a>
  </section>;
  const {company,asOf} = scope;
  const setCompany = (next:ChatCompany) => { window.location.hash = assetReviewHref({company:next,asOf}); };
  const setAsOf = (next:string) => { window.location.hash = assetReviewHref({company,asOf:next || groupAssetCheckedThrough}); };
  const {approval} = groupAssetEvidence(company,asOf);
  const rows = groupAssetPeriods.map(row => ({...row,report:groupAssetReport(company,asOf,row.periodEnd)}));
  return <section className="change-conflict" aria-labelledby="ckd-asset-review-title">
    <div className="change-conflict-heading">
      <h3 id="ckd-asset-review-title">세 회사의 별도 자산과 전자주총 준비</h3>
      <span>확인 기준일 {groupAssetCheckedThrough}</span>
    </div>
    <div className="change-review-fields change-asset-fields">
      <label>제출회사<select value={company} onChange={event => setCompany(event.target.value as ChatCompany)}>
        {Object.entries(groupAssetCompanies).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select></label>
      <label>공시 조회 기준일<input type="date" value={asOf} onChange={event => setAsOf(event.target.value)}/></label>
    </div>
    {asOf > groupAssetCheckedThrough && <p className="change-asset-note">회사 자산 자료는 {groupAssetCheckedThrough}까지 확인했습니다.</p>}
    <AssetPreparationTable key={`preparation:${company}:${asOf}`} company={company} asOf={asOf}/>
    <GroupAssetThresholdTable asOf={asOf} company={company} onSelect={setCompany}/>
    <h4 className="change-asset-detail-title">{groupAssetCompanies[company]} 별도·연결 원문 대조</h4>
    <div className="change-conflict-table change-asset-table" role="region" aria-label="결산과 분기의 별도 및 연결 자산총액" tabIndex={0}>
      <table><thead><tr><th scope="col">보고기간</th><th scope="col">별도·개별 자산총계</th><th scope="col">연결 자산총계</th><th scope="col">결산 승인과 활용</th></tr></thead>
        <tbody>{rows.map(row => <tr key={row.periodEnd}>
          <th scope="row">{row.name}<small>{row.periodEnd}</small>
            {row.report && <small>DART {row.report.separate.edition === "amended" && "정정 "}{row.report.separate.receipt}</small>}
            {typeof __KDP_CENTRAL_PREVIEW__ !== "undefined" && __KDP_CENTRAL_PREVIEW__ && row.report?.separate.edition === "amended" &&
              <small><a href={revisionReviewHref({company,asOf,receipt:row.report.separate.receipt})}>이 정정 접수 검토</a></small>}</th>
          <td>{row.report ? <>
            <strong>{won(row.report.separate.valueWon)}</strong>
            {row.annual && approval && asOf >= electronicGuide.announcedOn && <small>{assetGapToElectronicMeetingThreshold(row.report.separate.valueWon) > 0n
              ? `2조원까지 ${won(assetGapToElectronicMeetingThreshold(row.report.separate.valueWon))}` : "2조원 기준 충족"}</small>}
            <AssetEvidence source={row.report.separate.source} label={row.name + " 별도 자산총계"} alternate={row.report.kindSource("separate")}/>
          </> : "미확인"}</td>
          <td>{row.report?.consolidated ? <>
            {won(row.report.consolidated.valueWon)}
            <AssetEvidence source={row.report.consolidated.source} label={row.name + " 연결 자산총계"} alternate={row.report.kindSource("consolidated")}/>
          </> : row.report?.noConsolidated ? <>
            공시상 해당사항 없음
            <AssetEvidence source={row.report.noConsolidated} label={row.name + " 연결재무제표"} alternate={row.report.kindSource("noConsolidated")}/>
          </> : "미확인"}</td>
          <td>{row.annual ? approval ? <>
            {approval.date} 결산 승인
            <AssetEvidence source={approval.evidence} label={row.name + " 재무제표 승인"} alternate={kindAssetApproval(company,approval.date)}/>
          </> : "결산 승인 미확인" : row.report ? "결산 전 준비 자료" : "분기 원문 미확인"}</td>
        </tr>)}</tbody>
      </table>
    </div>
    <p className="change-asset-note">2026년 말 별도 자산총액과 그 결산의 승인일은 확인 범위에서 미확인입니다.</p>
    <MeetingScenario key={company} asOf={asOf}/>
    <MeetingNoticePreparation key={`${company}:${asOf}`} company={company} asOf={asOf}/>
    <GovernancePreparationReview company={company} asOf={asOf}/>
    {asOf && <KrxMarketThresholdReview company={company} asOf={asOf}/>}
  </section>;
}
