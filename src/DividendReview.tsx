import { ArrowUpRight } from "lucide-react";
import evidence from "./dividend-evidence.json";

const reference = "https://www.fsc.go.kr/comm/getFile?fileNo=2&fileTy=ATTACH&srvcId=BBSTY1&upperNo=88091#page=3";
const showDate = (value: string) => value.replaceAll("-", ".");

function Source({ url, children }: { url: string; children: React.ReactNode }) {
  return <a href={url} target="_blank" rel="noopener noreferrer">
    {children} <ArrowUpRight size={14} aria-hidden="true" />
  </a>;
}

export default function DividendReview({ company }: { company: string }) {
  return <section className="case-section dividend-review" aria-labelledby="dividend-review-heading">
    <h3 id="dividend-review-heading">정관·배당 실적·지배구조보고서 대조</h3>
    <p>2027년 제출분부터 결산배당 실시 여부와 금액을 주총 6주 전에 공시했는지 기재합니다. 아래 날짜는 2025년 결산의 실제 공시 이력입니다.</p>
    <ul className="case-sources"><li><Source url={reference}>금융위 개정 안내 PDF 3쪽</Source></li></ul>
    {evidence.filter(item => company === "all" || item.id === company).map(item => {
      const dividend = item.dividend;
      const charterMismatch = item.charter.method !== item.quarter.method;
      const confirmedBeforeRecord = dividend.confirmedOn < dividend.recordDate;
      const confirmationOrder = dividend.confirmedOn === dividend.recordDate ? "확정과 기준일이 같은 날입니다."
        : confirmedBeforeRecord ? "확정일이 기준일보다 앞섰습니다." : "확정일이 기준일보다 뒤였습니다.";
      const publicationLead = Math.round((Date.parse(dividend.confirmedOn) - Date.parse(dividend.disclosedOn)) / 86_400_000);
      const status = charterMismatch ? "기제출 정정 검토"
        : confirmedBeforeRecord ? "이미 반영" : "다음 결산 절차 검토";
      return <article className="case-example" key={item.id}>
        <div className="case-example-title">
          <h4>{item.company}</h4>
          <span className={confirmedBeforeRecord && !charterMismatch ? "dividend-confirmed" : "dividend-action"}>
            {confirmedBeforeRecord && !charterMismatch ? status : "P1 · " + status}
          </span>
        </div>
        <p>정관에 이사회 기준일 결정 근거 반영({showDate(item.charter.adoptedOn)}) · 2026년 지배구조보고서 예측가능성 지표 <strong>{item.governance.indicator}</strong></p>
        {charterMismatch && <p className="dividend-action"><strong>수정 위치</strong> · 3분기보고서 「배당에 관한 사항」 3. 가. 이익배당 관련 정관규정의 제42조 제2항. 해당 절은 결산기 말 기준으로 인용했고, 공개 정관은 이사회가 정한 기준일과 2주 전 공고를 규정합니다.</p>}
        <dl className="case-comparison dividend-dates">
          <div><dt>배당액 공시 · 주당 {dividend.perShareWon.toLocaleString("ko-KR")}원</dt><dd>{showDate(dividend.disclosedOn)}</dd></div>
          <div><dt>배당액 확정 · 정기주총</dt><dd>{showDate(dividend.confirmedOn)}</dd></div>
          <div><dt>배당기준일</dt><dd>{showDate(dividend.recordDate)}</dd></div>
        </dl>
        <p>배당액은 실제 주총 {publicationLead}일 전에 공시했습니다. {confirmationOrder}</p>
        <p>{item.nextAction}</p>
        <ul className="case-sources">
          {item.charter.url !== item.governance.url && <li><Source url={item.charter.url}>{item.charter.label}</Source></li>}
          <li><Source url={item.quarter.url}>3분기보고서 배당 절</Source></li>
          <li><Source url={item.governance.url}>
            {item.charter.url === item.governance.url ? "지배구조보고서 지표·정관 반영" : "지배구조보고서 핵심지표"}
          </Source></li>
          <li><Source url={dividend.decisionUrl}>결산배당 결정</Source></li>
          <li><Source url={dividend.meetingUrl}>정기주총 결과</Source></li>
          {dividend.recordNoticeUrl && <li><Source url={dividend.recordNoticeUrl}>배당기준일 결정</Source></li>}
        </ul>
      </article>;
    })}
  </section>;
}
