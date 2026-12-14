import {ckdCpRecordRoute,publicCaseQueueHref,publicCaseReviewHref} from "./public-case-record";
import {revisionReviewHref} from "./revision-review";
import {ckdCpDraft, ckdCpSources, ckdCpUnconfirmed} from "./ckd-cp-review";
import {ckdCpCheckedThrough, ckdCpFilings} from "./ckd-cp-query.mjs";
import CkdCpFollowUp from "./CkdCpFollowUp";

const asOfTreasury = "2026-10-22";
const bondRoute = "#changes-hold-bond-offering";
const fundingRoute = "#changes-kb-facility-funding";
const bondReceipt = "20261116002430";
const facilityHalf = "20260814003323";
const reviews = [
  {
    company:"종근당",title:"자기주식보고서 정정",
    task:"두 판본의 정정표·본문·첨부를 열고, 10월 22일 게시와 최초 첨부 접수 미확인을 구분하세요.",
    links:[
      {label:"10월 22일 KIND 17:26의 DART 대응본",href:revisionReviewHref({company:"ckd",asOf:asOfTreasury,receipt:"20261022000477"})},
      {label:"10월 22일 KIND 17:46의 DART 대응본",href:revisionReviewHref({company:"ckd",asOf:asOfTreasury,receipt:"20261022000500"})},
    ],
  },
  {
    company:"종근당홀딩스",title:"제4-2회 회사채 자금 사용",
    task:"11월 16일 원문에서 타법인증권 조달 30,000백만원·사용 0원을 확인하세요. 11월 15일 조회는 미확인입니다.",
    links:[
      {label:"11월 16일 KIND 3분기 접수",href:publicCaseReviewHref(bondRoute,"2026-11-16",bondReceipt)},
      {label:"11월 15일에 같은 접수 조회",href:publicCaseReviewHref(bondRoute,"2026-11-15",bondReceipt)},
    ],
  },
  {
    company:"경보제약",title:"시설투자와 정책자금",
    task:"회사 투자계획 960억원과 8월 27·28일 기관 자료의 406억원·대출 신청 200억원을 대조하세요. 실제 대출·집행과 준공은 미확인입니다.",
    links:[
      {label:"8월 27일 기준 반기보고서",href:publicCaseReviewHref(fundingRoute,"2026-08-27",facilityHalf)},
      {label:"8월 28일 기준 반기보고서",href:publicCaseReviewHref(fundingRoute,"2026-08-28",facilityHalf)},
      {label:"11월 16일 DART 3분기 접수",href:publicCaseReviewHref(fundingRoute,"2026-11-16","20261116001891")},
    ],
  },
];

const {firstQuarter,summerNotice,correctedQuarter,previousNotice} = ckdCpFilings;

function CkdCpReview() {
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
        <h3 id="ckd-cp-status">2026년 12월 14일 공개자료 대조</h3>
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
          <a className="change-source" href="https://eiec.kdi.re.kr/policy/materialView.do?num=265798" target="_blank" rel="noreferrer">공정위 개정 발표</a>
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
          <a className="change-source" href={publicCaseReviewHref(ckdCpRecordRoute,ckdCpCheckedThrough,summerNotice.dart.receipt)}>검토 기록과 검토표 열기</a>
        </li>
      </ol>
      <section className="change-notice-section" aria-labelledby="ckd-cp-unknown">
        <h3 id="ckd-cp-unknown">후속 공시와 미확인 항목</h3>
        <p>5월 15일 1분기보고서는 3월 신청을 기재했고 11월 16일 정정 3분기보고서에도 같은 신청과 2024년 AA 이력이 나옵니다. 7월 22일~12월 14일 DART·KIND 목록에서 해당 안내공시의 정정 접수와 2026년 결과를 담은 후속 공시는 미확인입니다.</p>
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
        <a href="#changes-ckd-cp-review">새 사례 · 종근당 CP 안내공시</a>
      </header>
      <p>회사별 원문과 아래 기준을 확인하세요. 검토 메모를 저장하고 새로고침한 뒤 같은 접수에서 다시 읽히면 인수 확인입니다.</p>
      <div className="change-featured-grid">{reviews.map(({company,title,task,links}) =>
        <article key={company} className="change-featured-case">
          <header><p>{company}</p><h3>{title}</h3></header>
          <p>{task}</p>
          <div className="change-conflict-links">{links.map(({label,href}) => <a href={href} key={href}>{label}</a>)}</div>
        </article>)}</div>
    </section>
  </>;
}
