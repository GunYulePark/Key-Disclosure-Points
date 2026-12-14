import {publicCaseQueueHref,publicCaseReviewHref} from "./public-case-record";
import {revisionReviewHref} from "./revision-review";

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

const cpFiling = "https://dart.fss.or.kr/report/viewer.do?rcpNo=20260722800459&dcmNo=11489477&eleId=0&offset=0&length=0&dtd=HTML";
const cpKind = "https://kind.krx.co.kr/external/2026/07/22/000459/20260720000060/99752.htm";
const cpRules = "https://www.law.go.kr/admRulInfoP.do?admRulSeq=2100000258072";
const cpFollowUp = "https://kind.krx.co.kr/external/2026/11/16/002562/20261116006074/11013.htm";
const cpApplication = "#:~:text=" + encodeURIComponent("CP 등급평가 신청");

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
      <ol className="change-steps">
        <li className="change-step">
          <h3>기관 공지·시행일</h3>
          <p>공정위는 2025년 4월 23일 CP 운영 고시를 개정해 같은 날 시행했습니다. 평가를 AAA·AA·A 우수기업 지정제로 개편했습니다.</p>
          <a className="change-source" href="https://eiec.kdi.re.kr/policy/materialView.do?num=265798" target="_blank" rel="noreferrer">공정위 개정 발표</a>
        </li>
        <li className="change-step">
          <h3>적용 조문</h3>
          <p>제12조에 따라 2026년 평가에는 2025년 1월 1일~12월 31일 운영 실적을 사용합니다. 부칙 제2조에 따라 제19조·제20조의 A등급 혜택 제외 규정은 2026년 평가부터 적용됩니다.</p>
          <div className="change-conflict-links">
            <a href={cpRules + "#:~:text=" + encodeURIComponent("제12조(평가기준)")} target="_blank" rel="noreferrer">고시 제12조</a>
            <a href={cpRules + "#:~:text=" + encodeURIComponent("A등급 혜택 미부여에 따른 경과조치")} target="_blank" rel="noreferrer">고시 부칙 제2조</a>
          </div>
        </li>
        <li className="change-step">
          <h3>당시 공시 원문</h3>
          <p>2. 주요내용 → Ⅰ. 상반기 운영 실적 → 5. 대외 인증 및 활동 → 1) 항목에 <q>CP 등급평가 신청</q>이라고 기재했습니다.</p>
          <div className="change-conflict-links">
            <a href={cpFiling + cpApplication} target="_blank" rel="noreferrer">DART 원문 해당 문구</a>
            <a href={cpKind + cpApplication} target="_blank" rel="noreferrer">KIND 동일 문구</a>
          </div>
        </li>
        <li className="change-step">
          <h3>보완 위치와 문구 초안</h3>
          <p>차기 CP 안내공시의 같은 항목에 평가연도와 평가 대상 기간을 적습니다.</p>
          <blockquote>당사는 2026년 3월 공정거래 자율준수평가를 신청했습니다. 평가 대상은 2025년 1월 1일부터 12월 31일까지의 CP 운영 실적입니다.</blockquote>
        </li>
      </ol>
      <section className="change-notice-section" aria-labelledby="ckd-cp-unknown">
        <h3 id="ckd-cp-unknown">후속 공시와 미확인 항목</h3>
        <p>2026년 12월 14일까지 DART·KIND의 종근당 공시 목록과 원문 판본을 대조한 결과, 같은 안내공시의 정정 접수는 확인되지 않았습니다. 11월 16일 3분기보고서는 3월 평가 신청과 2024년 AA 등급 이력을 각각 기재했습니다.</p>
        <p><strong>미확인</strong> · 2026년 평가 결과, 지정 유효기간, 실제 혜택 적용 여부, 기존 안내공시의 정정 의무.</p>
        <div className="change-conflict-links">
          <a href="https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260722800459" target="_blank" rel="noreferrer">DART 접수·판본 보기</a>
          <a href={cpFollowUp + "#:~:text=" + encodeURIComponent("공정거래위원회 CP 등급평가 신청")} target="_blank" rel="noreferrer">3분기보고서 신청 이력</a>
          <a href={cpFollowUp + "#:~:text=" + encodeURIComponent("6회 연속 AA등급 획득")} target="_blank" rel="noreferrer">3분기보고서 2024년 등급 이력</a>
        </div>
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
