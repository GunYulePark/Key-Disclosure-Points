import { ArrowUpRight } from "lucide-react";
import evidence from "./commercial-act-kind-evidence.json";
import "./commercial-act-review.css";

const law = "https://www.law.go.kr/LSW/lsInfoR.do?lsiSeq=273629&chrClsCd=010202&efYd=20260910&ancYnChk=0&urlMode=lsInfoP#:~:text=정관으로%20집중투표를%20배제할%20수%20없다";
const supplement = "https://www.law.go.kr/LSW/lsRvsDocInfoR.do?lsiSeq=273629&chrClsCd=010202&efYd=20260910&lsRvsGubun=Doc#:~:text=제2조%28집중투표에%20관한%20적용례%29";
const decree = "https://www.law.go.kr/LSW/lsInfoR.do?lsiSeq=288205&chrClsCd=010202&efYd=20260723&ancYnChk=0&urlMode=lsInfoP#:~:text=제33조%28집중투표에%20관한%20특례의%20대상%20회사%29";
const prior = "https://kind.krx.co.kr/external/2026/06/01/000818/20260601001339/99667.htm#:~:text=집중투표제는%20채택하고%20있지%20않습니다";
const peerChange = "https://kind.krx.co.kr/external/2026/03/05/001871/20260305004158/00591.htm#:~:text=최근%20사업년도말%20자산총액이%202조원%20이상인%20경우에는";
const peerVote = "https://kind.krx.co.kr/external/2026/03/26/003211/20260325001117/91482.htm#:~:text=집중투표제%20배제금지%20관련%20단서%20추가의%20건";

function OriginalLink({ href, label }: { href: string; label: string }) {
  return <a href={href} target="_blank" rel="noopener noreferrer">{label}<ArrowUpRight size={13} aria-hidden="true"/></a>;
}

export default function CommercialActReview() {
  return <div className="commercial-act-review">
    <section aria-labelledby="commercial-act-case">
      <div className="section-heading"><h2 id="commercial-act-case">종근당 2027년 주총 · 집중투표 조항 검토</h2></div>
      <p>2026년 9월 10일 시행 후 처음 이사를 선임하기 위해 소집하는 주총부터, 적용 대상 상장사는 정관으로 집중투표를 배제할 수 없습니다.</p>
      <div className="commercial-act-links">
        <OriginalLink href={law} label="상법 제542조의7 제3항"/>
        <OriginalLink href={supplement} label="부칙 제2조"/>
        <OriginalLink href={decree} label="시행령 제33조"/>
      </div>
      <div className="rule-grid commercial-act-cards">
        <article className="rule-card">
          <h3>기존 공시 문구</h3>
          <p>2025년 결산 기업지배구조보고서 · 정관 제27조 제4항</p>
          <blockquote><mark>집중투표제는 채택하고 있지 않습니다.</mark></blockquote>
          <OriginalLink href={prior} label="종근당 KIND 해당 문단"/>
        </article>
        <article className="rule-card">
          <h3>수정 초안</h3>
          <p>적용 대상이면 정관 제27조 제4항에 단서 추가</p>
          <blockquote>다만, 회사가 상법 제542조의7 제2항의 상장회사에 해당하는 경우 집중투표를 배제할 수 없다.</blockquote>
          <p>소집공고의 이사 선임 의안과 의결권 행사 안내도 함께 검토합니다.</p>
        </article>
      </div>
      <p className="commercial-act-unconfirmed"><b>미확인</b> 2026년 말 확정 자산, 최초 적용 주총 소집일, 주주의 집중투표 청구 여부</p>
      <div className="commercial-act-links"><span>타사 사례</span><OriginalLink href={peerChange} label="한세실업 정관 변경안"/><OriginalLink href={peerVote} label="제2-1호 의안 가결"/></div>
    </section>

    <section aria-labelledby="commercial-act-evidence">
      <div className="section-heading"><h2 id="commercial-act-evidence">6/6으로 집계한 KIND 원문</h2></div>
      <p>상법 개정 5문항에서 검토실이 찾은 공시의 해당 행과 문단입니다.</p>
      <ul className="commercial-act-evidence">
        {evidence.map(({ company, filing, location, fact, url }) => <li key={url}>
          <div><h3>{company} · {location}</h3><p>{fact}</p><small>{filing}</small></div>
          <OriginalLink href={url} label={`${location} 원문 열기`}/>
        </li>)}
      </ul>
    </section>

    <section aria-labelledby="commercial-act-comparison">
      <div className="section-heading"><h2 id="commercial-act-comparison">상법 개정 5문항 답변 비교</h2></div>
      <div className="table-scroll"><table className="commercial-act-results">
        <thead><tr><th scope="col">평가 항목</th><th scope="col">유료 GPT 웹 검색</th><th scope="col">검토실 · 실측</th></tr></thead>
        <tbody>
          <tr><th scope="row">핵심 조문·시행일</th><td>5/5</td><td>5/5</td></tr>
          <tr><th scope="row">지정 KIND 행·문단 바로 열기</th><td>2/6</td><td><strong>6/6</strong></td></tr>
          <tr><th scope="row">조건부 수정 초안</th><td>5/5</td><td>5/5</td></tr>
          <tr><th scope="row">미확인 조건 표시</th><td>5/5</td><td>5/5</td></tr>
        </tbody>
      </table></div>
      <p className="commercial-act-method">개발에 사용한 문항을 검토실에서 재검증하고, 유료 GPT 웹 검색의 첫 답변과 비교했습니다.</p>
    </section>
  </div>;
}
