import {ckdCpRecordRoute,publicCaseQueueHref,publicCaseRecordFilings,publicCaseReviewHref} from "./public-case-record";
import {revisionReviewHref} from "./revision-review";
import {ckdCpDraft, ckdCpSources, ckdCpUnconfirmed} from "./ckd-cp-review";
import {ckdCpCheckedThrough, ckdCpFilings} from "./ckd-cp-query.mjs";
import CkdCpFollowUp from "./CkdCpFollowUp";
import {ckdTreasuryCorrectionDate, ckdTreasuryCorrectionVersions} from "./treasury-correction-receipts";
import {kyongboFacilityFunding} from "./kyongbo-facility-funding";
import {kyongboFundingAgency} from "./kyongbo-facility-query.mjs";
import {disclosureCompanyNames} from "./disclosure-query-base.mjs";
import eventCatalog from "./public-disclosure-events.json";
import {publicEventAlternateReceipt,publicEventKindReceipt} from "./public-event-query.mjs";
import {directorRecordRoute} from "./public-event-sources";
import {centralRuleHref} from "./central-rag-route";

const bondRoute = "#changes-hold-bond-offering";
const fundingRoute = "#changes-kb-facility-funding";
const bondReceipt = "20261116002430";
const bondDate = "2026-11-16";
const [bondFiling] = publicCaseRecordFilings([bondReceipt],bondDate);
const bondRows = bondFiling?.rows.filter(row => row.key === "useOperations42" || row.key === "useAcquisition42") ?? [];
const treasuryVersions = ckdTreasuryCorrectionVersions();
const {agency:fundingAgency, boardResolution:fundingBoard} = kyongboFacilityFunding;
const [facilityHalf,facilityQuarter] = kyongboFacilityFunding.plans;
const reviews = [
  {
    company:"종근당",title:"자기주식보고서 정정",
    selection:"10월 22일 DART 접수 세 건 · 시각은 KIND 공개 기준",
    receipts:treasuryVersions.map(version => ({label:`${version.kindTime} · ${version.receipt}`,
      href:revisionReviewHref({company:"ckd",asOf:ckdTreasuryCorrectionDate,receipt:version.receipt})})),
    check:"선택한 판본의 정정표, 본문 I.4 ‘바. 자기주식 보유현황’, 첨부 메뉴의 10월 22일 게시를 확인하세요.",
    sources:treasuryVersions.flatMap(version => [
      {label:`${version.kindTime} 정정표`,href:version.correction.url},
      {label:`${version.kindTime} 본문 I.4 보유현황`,
        href:version.body.url.split("#")[0] + "#:~:text=" + encodeURIComponent("바. 자기주식 보유현황")},
      {label:`${version.kindTime} 첨부 메뉴`,href:version.menu.url},
    ]),
    unknown:"최초로 실제 첨부한 접수와 시각",
    record:"선택한 접수의 ‘담당자 확인 기록’에서 10월 22일 조회 메모를 저장하세요.",
  },
  {
    company:"종근당홀딩스",title:"제4-2회 회사채 자금 사용",
    selection:`KIND 3분기 ${bondReceipt}`,
    receipts:[
      {label:"11월 16일 접수 검토",href:publicCaseReviewHref(bondRoute,bondDate,bondReceipt)},
      {label:"11월 15일 기준 조회",href:publicCaseReviewHref(bondRoute,"2026-11-15",bondReceipt)},
    ],
    check:"9월 30일 기준 운영자금 15,000백만원, 타법인증권 취득 30,000백만원 계획과 각각의 사용액 0백만원을 확인하세요.",
    sources:bondRows.map(row => ({label:row.label,href:row.source.url})),
    unknown:"11월 15일 조회의 3분기 사용액",
  },
  {
    company:"경보제약",title:"시설투자와 정책자금",
    selection:`DART 반기 ${facilityHalf.receipt} · 3분기 ${facilityQuarter.receipt}`,
    receipts:[
      {label:"8월 27일 기준 반기",href:publicCaseReviewHref(fundingRoute,"2026-08-27",facilityHalf.receipt)},
      {label:"8월 28일 기준 반기",href:publicCaseReviewHref(fundingRoute,"2026-08-28",facilityHalf.receipt)},
      {label:"11월 16일 3분기",href:publicCaseReviewHref(fundingRoute,facilityQuarter.publishedOn,facilityQuarter.receipt)},
    ],
    check:"회사 계획 960억원, 8월 27·28일 기관 자료의 406억원·신청액 200억원, 3분기 이사회 가결을 확인하세요.",
    sources:[
      {label:"DART 반기 투자계획",href:facilityHalf.source.url},
      {label:"산업통상부 8월 27일 참고자료",href:kyongboFundingAgency("motir").proofs.scope.url},
      {label:"금융위 8월 28일 보도자료",href:fundingAgency.proofs.scope.url},
      {label:"DART 3분기 이사회 행",href:fundingBoard.proofs["20261116001891"].url},
    ],
    unknown:"8월 27일 금융위 홈페이지 게시, 두 투자금액의 포함 범위, 실제 대출·집행·준공",
  },
];

const {firstQuarter,summerNotice,correctedQuarter,previousNotice} = ckdCpFilings;
const cpRecordHref = publicCaseReviewHref(ckdCpRecordRoute,ckdCpCheckedThrough,summerNotice.dart.receipt);
const directorWorkflowCases = eventCatalog.filings.flatMap(filing => {
  if (filing.role !== "director_agm_result") return [];
  const notice = eventCatalog.filings.find(item => item.receipt === filing.directorNotice);
  const resolution = publicEventKindReceipt(publicEventAlternateReceipt(filing) ?? "");
  const appointed = notice && publicEventKindReceipt(publicEventAlternateReceipt(notice) ?? "");
  return resolution && appointed ? [{company:disclosureCompanyNames[resolution.company as "ckd" | "hold" | "kb"],resolution,appointed}] : [];
});

function CkdCpReview() {
  const [year,month,day] = ckdCpCheckedThrough.split("-").map(Number);
  return <>
    <div className="change-case-return"><a href="#changes-review-handoff">세 회사 인수 검토</a></div>
    <article className="change-overview change-cp-review" aria-labelledby="ckd-cp-review-title">
      <header className="change-header">
        <div><p>종근당 · <time dateTime="2026-07-22">2026년 7월 22일</time> · DART 20260722800459</p>
          <h2 id="ckd-cp-review-title">공정거래 자율준수프로그램(CP) 평가 신청 공시</h2>
        </div>
        <span className="change-status">차기 안내공시 보완 후보</span>
      </header>
      <section className="change-notice-section change-cp-status" aria-labelledby="ckd-cp-status">
        <h3 id="ckd-cp-status">{year}년 {month}월 {day}일 공개자료 대조</h3>
        <dl>
          <div><dt>3월 평가 신청</dt><dd>확인</dd></div>
          <div><dt>2026년 지정·평가등급</dt><dd>미확인</dd></div>
          <div><dt>종근당 지정 유효기간</dt><dd>미확인</dd></div>
        </dl>
        <p>한국공정거래조정원은 12월 17일 15시 평가증 수여식·포럼을 예고했습니다. 평가등급 등 관련 기사·홍보자료는 당일 18시 이후 배포하도록 안내했습니다.</p>
        <div className="change-conflict-links">
          <a href={ckdCpSources.forum} target="_blank" rel="noreferrer">조정원 행사 및 배포 안내</a>
          <a href={ckdCpSources.ftcPress} target="_blank" rel="noreferrer">공정위 평가증 보도자료 조회</a>
        </div>
      </section>
      <ol className="change-steps">
        <li className="change-step">
          <h3>기관 공지·시행일</h3>
          <p>공정위는 2025년 4월 23일 CP 운영 고시를 개정해 같은 날 시행했습니다. 평가를 AAA·AA·A 우수기업 지정제로 개편했습니다.</p>
          <a className="change-source" href={ckdCpSources.amendmentNotice} target="_blank" rel="noreferrer">공정위 개정 발표</a>
        </li>
        <li className="change-step">
          <h3>적용 조문</h3>
          <p>제12조에 따라 2026년 평가에는 2025년 1월 1일~12월 31일 운영 실적을 사용합니다. 부칙 제2조에 따라 제19조·제20조의 A등급 혜택 제외 규정은 2026년 평가부터 적용됩니다.</p>
          <p>제17조의 일반 기준은 신청 다음 해 1월 1일부터 2년입니다. 2026년 신청에 적용하면 2027년 1월 1일~2028년 12월 31일입니다. 종근당의 실제 기간은 서면 통보나 제22조에 따른 평가증 기재를 대조해야 합니다.</p>
          <div className="change-conflict-links">
            <a href={ckdCpSources.assessmentRule} target="_blank" rel="noreferrer">고시 제12조</a>
            <a href={ckdCpSources.periodRule} target="_blank" rel="noreferrer">고시 제17조</a>
            <a href={ckdCpSources.certificateRule} target="_blank" rel="noreferrer">고시 제22조</a>
            <a href={ckdCpSources.rule + "#:~:text=" + encodeURIComponent("A등급 혜택 미부여에 따른 경과조치")} target="_blank" rel="noreferrer">고시 부칙 제2조</a>
            <a href={centralRuleHref({series:"ftc-cp",article:"17",asOf:ckdCpCheckedThrough})}>제17조의 중앙 근거 검색</a>
          </div>
        </li>
        <li className="change-step">
          <h3>당시 공시 원문</h3>
          <p>2. 주요내용 → Ⅰ. 상반기 운영 실적 → 5. 대외 인증 및 활동 → 1) 항목에 <q>CP 등급평가 신청</q>이라고 기재했습니다.</p>
          <div className="change-conflict-links">
            <a href={summerNotice.dart.source.url} target="_blank" rel="noreferrer">DART 원문 해당 문구</a>
            <a href={summerNotice.kind.source.url} target="_blank" rel="noreferrer">KIND 동일 문구</a>
          </div>
        </li>
        <li className="change-step">
          <h3>보완 위치와 문구 초안</h3>
          <p>차기 CP 안내공시의 ‘대외 인증 및 활동’에 반영할 초안입니다.</p>
          <blockquote>{ckdCpDraft}</blockquote>
          <p>{ckdCpUnconfirmed}</p>
          <a className="change-source" href={cpRecordHref}>검토 기록과 검토표 열기</a>
        </li>
      </ol>
      <section className="change-notice-section" aria-labelledby="ckd-cp-unknown">
        <h3 id="ckd-cp-unknown">후속 공시와 미확인 항목</h3>
        <p>5월 15일 1분기보고서는 3월 신청을 기재했고 11월 16일 정정 3분기보고서에도 같은 신청과 2024년 AA 이력이 나옵니다. 7월 22일~{month}월 {day}일 DART·KIND 목록에서 해당 안내공시의 정정 접수와 2026년 결과를 담은 후속 공시는 미확인입니다.</p>
        <p>우수기업 명단은 지정 여부를, 회사별 결과나 평가증은 등급을 확인하는 데 사용합니다. 유효기간은 시작일과 종료일이 모두 명시된 근거를 대조한 뒤 반영합니다. 실제 혜택 적용과 기존 공시 정정 의무는 별도 근거가 필요합니다.</p>
        <div className="change-conflict-links">
          <a href="https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260722800459" target="_blank" rel="noreferrer">DART 접수·판본 보기</a>
          <a href={firstQuarter.dart.source.url} target="_blank" rel="noreferrer">1분기보고서의 신청 행 · DART</a>
          <a href={correctedQuarter.dart.source.url} target="_blank" rel="noreferrer">3분기 정정본의 신청 행 · DART</a>
          <a href={correctedQuarter.kind.source.url} target="_blank" rel="noreferrer">같은 신청 행 · KIND</a>
          <a href={ckdCpSources.dartQuarterHistory} target="_blank" rel="noreferrer">3분기 정정본의 2024년 등급 행 · DART</a>
        </div>
        <details className="change-cp-history">
          <summary>2024년 평가의 발표와 후속 공시 대조</summary>
          <p>공정위는 2024년 12월 12일 우수기업 명단에 종근당을 올렸습니다. 종근당이 공개한 평가증 제2024-1030호에는 AA와 2025년 1월 1일~2026년 12월 31일이 기재돼 있습니다. 2025년 1월 23일 후속 안내공시에도 2024년 AA 획득이 기재됐습니다.</p>
          <div className="change-conflict-links">
            <a href={ckdCpSources.designation2024} target="_blank" rel="noreferrer">공정위 우수기업 명단 8쪽</a>
            <a href={previousNotice.kind.source.url} target="_blank" rel="noreferrer">KIND 후속 공시의 AA 기재</a>
            <a href={ckdCpSources.certificate2024} target="_blank" rel="noreferrer">평가증 이미지</a>
            <a href={ckdCpSources.companyCertificates} target="_blank" rel="noreferrer">종근당 인증·수상 페이지</a>
          </div>
        </details>
        <details className="change-cp-history">
          <summary>후속 원문 후보와 조회 상태</summary>
          <CkdCpFollowUp/>
        </details>
      </section>
    </article>
  </>;
}

export default function PublicReviewHandoff({cpReview}: {cpReview?:boolean}) {
  if (cpReview) return <CkdCpReview/>;
  return <>
    <div className="change-case-return"><a href="#changes">대표 사례</a><a href={publicCaseQueueHref()}>사례 검토 목록</a></div>
    <section className="change-case-browser" aria-labelledby="public-review-handoff-title">
      <header className="change-featured-header">
        <h2 id="public-review-handoff-title">세 회사 공시 인수 검토</h2>
        <div className="change-conflict-links">
          <a href="#changes-treasury-demo">종근당 자기주식보고서 면접 시연</a>
          <a href="#changes-ckd-subsidiary-note">종근당 별도 주석 누락·정정</a>
          <a href="#changes-assets">자산 2조원 준비와 소집공고 초안</a>
          <a href="#changes-ckd-cp-review">종근당 CP 사례</a>
          <a href={cpRecordHref}>종근당 CP 검토표</a>
        </div>
      </header>
      <p>접수와 원문을 확인한 후 검토 메모를 입력하고 <strong>추가 확인으로 기록</strong>을 누르세요. 새로고침해 같은 접수와 조회일에 메모가 남아 있는지 확인하세요.</p>
      <div className="change-featured-grid">{reviews.map(({company,title,selection,receipts,check,sources,unknown,record}) =>
        <article key={company} className="change-featured-case">
          <header><p>{company}</p><h3>{title}</h3></header>
          <dl>
            <div><dt>접수 선택</dt><dd>{selection}
              <div className="change-conflict-links">{receipts.map(({label,href}) => <a href={href} key={href}>{label}</a>)}</div>
            </dd></div>
            <div><dt>원문 대조</dt><dd>{check}
              <div className="change-conflict-links">{sources.map(({label,href}) =>
                <a href={href} key={href} target="_blank" rel="noreferrer">{label}</a>)}</div>
            </dd></div>
            <div><dt>미확인</dt><dd>{unknown}</dd></div>
            {record && <div><dt>메모 저장 위치</dt><dd>{record}</dd></div>}
          </dl>
        </article>)}</div>
      <section className="change-notice-section" aria-labelledby="handoff-director-workflow">
        <h3 id="handoff-director-workflow">주총 의결과 별도 선임 신고 검토</h3>
        <p>주총의 의결 결과와 선임 신고의 임기·총 재직기간을 각각 원문에서 확인하세요.</p>
        <ul>{directorWorkflowCases.map(({company,resolution,appointed}) => <li key={resolution.kindReceipt}>
          <strong>{company}</strong> · <time dateTime={resolution.publishedOn}>{resolution.publishedOn}</time>
          <div className="change-conflict-links">
            <a href={publicCaseReviewHref(directorRecordRoute,resolution.publishedOn,resolution.kindReceipt,resolution.kindPublishedAt)}>
              {resolution.kindPublishedAt} 주총 의결 보기</a>
            <a href={publicCaseReviewHref(directorRecordRoute,appointed.publishedOn,appointed.kindReceipt,appointed.kindPublishedAt)}>
              {appointed.kindPublishedAt} 선임 신고 보기</a>
          </div>
        </li>)}</ul>
      </section>
    </section>
  </>;
}
