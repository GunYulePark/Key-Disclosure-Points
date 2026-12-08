import { ArrowUpRight } from "lucide-react";
import {EvidenceToggle} from "./EvidencePreview";
import GovernanceIndicators from "./GovernanceIndicators";
import krx from "./governance-krx.json";

const dart = "https://dart.fss.or.kr/dsaf001/main.do?rcpNo=";
const DAY = 86_400_000;
const historicalMeeting = new Date(krx.pastAgmOn);
const correspondingDay = Date.UTC(
  historicalMeeting.getUTCFullYear() + 1, historicalMeeting.getUTCMonth(), historicalMeeting.getUTCDate(),
);
const dividendReference = new Date(correspondingDay - 42 * DAY).toISOString().slice(0, 10);
const pastLead = (Date.parse(krx.pastAgmOn) - Date.parse(krx.pastAnnualFiledOn)) / DAY;
const dotted = (date: string) => date.replaceAll("-", ".");

function External({ url, children }: { url: string; children: React.ReactNode }) {
  return <a href={url} target="_blank" rel="noopener noreferrer">
    {children}<ArrowUpRight size={13} aria-hidden="true"/>
  </a>;
}

export default function GovernanceKrxReview() {
  return <div className="governance-krx">
    <GovernanceIndicators/>
    <details className="governance-writing">
      <summary>세부원칙 작성과 회사별 준비사항</summary>
      <p>세부원칙은 이행 현황을 기재하고, 미충족 사항의 사유와 개선계획을 설명합니다. 법정 의무는 해당 조문을 확인하고, 중요 기재사항의 누락·오기는 정정을 검토합니다.</p>
      <ul className="case-sources" aria-label="한국거래소 개정 자료">
        <li><External url={krx.kindNotice}>KIND 개정 통보</External></li>
        <li><External url={krx.guide}>가이드라인 전문</External></li>
        <li><External url={krx.changes}>개정 내용·신구대조표</External></li>
      </ul>
      <p>개정 가이드라인은 2026.11.06 이후 제출분에 적용합니다. 공시대상기간은 원칙적으로 전년도 1월 1일부터 12월 31일까지입니다. 제출일까지의 중요한 변경도 반영하며, 의무 제출회사의 제출기한은 5월 31일입니다.</p>
      <dl className="case-checks">
        {krx.checks.map(check => <div key={check.id}>
          <dt>{check.label}</dt>
          <dd>
            <p>{check.text}</p>
            <EvidenceToggle preview={{title: check.label, location: `가이드라인 PDF ${check.pages.join("·")}쪽`,
              links: [{label: "가이드라인 해당 쪽", url: `${krx.guide}#page=${check.pages[0]}`},
                ...(check.comparisonPages ? [{label: "신구대조표 해당 쪽", url: `${krx.changes}#page=${check.comparisonPages[0]}`}] : [])]}}/>
            <ul className="case-sources">
              <li><External url={`${krx.guide}#page=${check.pages[0]}`}>
                {check.id === "format" ? "전문" : `세부원칙 ${check.id}`} · PDF {check.pages.join("·")}쪽
              </External></li>
              {check.comparisonPages && <li><External url={`${krx.changes}#page=${check.comparisonPages[0]}`}>
                신구대조표 PDF {check.comparisonPages.join("·")}쪽
              </External></li>}
            </ul>
          </dd>
        </div>)}
      </dl>
      <h3>세 회사의 제출·준비 일정</h3>
      <p>세 회사 모두 {dotted(krx.pastAnnualFiledOn)}에 사업보고서를 제출하고 {dotted(krx.pastAgmOn)}에 정기주총을 열었습니다. 두 날짜의 간격은 {pastLead}일입니다.</p>
      <p>2027년 배당정보 준비 기준일은 <strong>{dotted(dividendReference)}</strong>입니다. 세 회사의 직전 정기주총일인 3월 26일에 해당하는 2027년 날짜에서 6주를 역산했습니다.</p>
      <ul className="case-sources"><li><External url={krx.law}>상법 제363조의2 · 산정 기준일</External></li></ul>
      <dl className="case-checks">
        {krx.companies.map(company => <div key={company.company}>
          <dt>{company.company}</dt>
          <dd>
            <p>{company.action}</p>
            <ul className="case-sources">
              <li><External url={dart + company.report}>2026년 지배구조보고서</External></li>
              <li><External url={dart + company.annual}>사업보고서</External></li>
              <li><External url={dart + company.agm}>정기주총 결과</External></li>
            </ul>
          </dd>
        </div>)}
      </dl>
      <details className="governance-supplementary">
        <summary>KIND 자료실의 관련 자료</summary>
        <ul>
          {krx.supplementary.map(source => <li key={source.url}>
            <External url={source.url}>{source.label}</External>
            <p>{source.note}</p>
          </li>)}
        </ul>
      </details>
    </details>
  </div>;
}
