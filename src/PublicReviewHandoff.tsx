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
    task:"정정표, 본문과 첨부 메뉴를 각각 열어 두 판본을 대조하세요. 최초 첨부 접수의 확인 여부와 각 판본의 검토 결과를 기록하세요.",
    links:[
      {label:"10월 22일 KIND 17:26의 DART 대응본",href:revisionReviewHref({company:"ckd",asOf:asOfTreasury,receipt:"20261022000477"})},
      {label:"10월 22일 KIND 17:46의 DART 대응본",href:revisionReviewHref({company:"ckd",asOf:asOfTreasury,receipt:"20261022000500"})},
    ],
  },
  {
    company:"종근당홀딩스",title:"제4-2회 회사채 자금 사용",
    task:"3분기 공시의 집계일, 단위, 운영자금과 타법인증권의 계획·사용액을 확인하세요. 하루 전의 조회 결과도 대조하세요.",
    links:[
      {label:"11월 16일 KIND 3분기 접수",href:publicCaseReviewHref(bondRoute,"2026-11-16",bondReceipt)},
      {label:"11월 15일에 같은 접수 조회",href:publicCaseReviewHref(bondRoute,"2026-11-15",bondReceipt)},
    ],
  },
  {
    company:"경보제약",title:"시설투자와 정책자금",
    task:"두 날짜의 회사 공시와 관계기관 공지를 각각 열어 날짜와 금액을 확인하세요. 실제 대출·투자 집행과 3분기 접수의 상태를 따로 기록하세요.",
    links:[
      {label:"8월 27일 기준 반기보고서",href:publicCaseReviewHref(fundingRoute,"2026-08-27",facilityHalf)},
      {label:"8월 28일 기준 반기보고서",href:publicCaseReviewHref(fundingRoute,"2026-08-28",facilityHalf)},
      {label:"11월 16일 DART 3분기 접수",href:publicCaseReviewHref(fundingRoute,"2026-11-16","20261116001891")},
    ],
  },
];

export default function PublicReviewHandoff() {
  return <>
    <div className="change-case-return"><a href="#changes">대표 사례</a><a href={publicCaseQueueHref()}>사례 검토 목록</a></div>
    <section className="change-case-browser" aria-labelledby="public-review-handoff-title">
      <h2 id="public-review-handoff-title">세 회사 공시 인수 검토</h2>
      <p>원문을 대조한 뒤 확인한 내용과 미확인 항목을 기록하세요. 새로고침 후 같은 접수의 기록을 다시 열어 보세요.</p>
      <div className="change-featured-grid">{reviews.map(({company,title,task,links}) =>
        <article key={company} className="change-featured-case">
          <header><p>{company}</p><h3>{title}</h3></header>
          <p>{task}</p>
          <div className="change-conflict-links">{links.map(({label,href}) => <a href={href} key={href}>{label}</a>)}</div>
        </article>)}</div>
    </section>
  </>;
}
