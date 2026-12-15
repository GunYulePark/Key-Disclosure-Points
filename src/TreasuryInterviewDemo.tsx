import {ArrowUpRight} from "lucide-react";
import {ckdTreasuryBodySources, treasuryNotices} from "./disclosure-changes";
import {revisionReviewHref} from "./revision-review";
import {centralFilingHref} from "./central-rag-route";
import {
  ckdTreasuryCorrectionDate, ckdTreasuryCorrectionVersions, ckdTreasuryInitialReceipt, ckdTreasuryKindDocument,
} from "./treasury-correction-receipts";
import "./treasury-interview-demo.css";

const [, announcement, commencement] = treasuryNotices;
const [fsc] = announcement.evidence;
const [fss, decree, form] = commencement.evidence;
const [initialCount, initialOmission] = ckdTreasuryBodySources("initial");
const editions = ckdTreasuryCorrectionVersions();
const firstCorrection = editions[0];
const correction = editions[editions.length - 1];

function OriginalLink({href, children}: {href: string; children: string}) {
  return <a href={href} target="_blank" rel="noopener noreferrer">{children}<ArrowUpRight size={13} aria-hidden="true"/></a>;
}

export default function TreasuryInterviewDemo() {
  return <article className="treasury-demo" aria-labelledby="treasury-demo-title">
    <nav className="change-case-return" aria-label="시연 관련 검토 화면">
      <a href="#changes">공시 사례 목록</a>
      <a href="#changes-treasury">자기주식 사례 상세</a>
      <a href="#changes-review-handoff">세 회사 인수 검토</a>
      <a href={revisionReviewHref({company: "ckd", asOf: ckdTreasuryCorrectionDate, receipt: correction.receipt})}>
        10월 22일 접수 검토 및 기록
      </a>
    </nav>
    <header className="treasury-demo-header">
      <p>면접 시연 · 종근당 2026년 반기보고서</p>
      <h2 id="treasury-demo-title">자기주식보고서 누락을 어떻게 발견하고 고치는가</h2>
    </header>

    <div className="treasury-demo-grid">
      <section aria-labelledby="treasury-demo-notice">
        <h3 id="treasury-demo-notice">기관 공지와 시행일</h3>
        <ol className="treasury-demo-dates">
          <li><time dateTime={announcement.date}>2026.06.23</time><OriginalLink href={fsc.url}>금융위 국무회의 의결 안내</OriginalLink></li>
          <li><time dateTime={commencement.date}>2026.06.30</time><OriginalLink href={fss.url}>금감원 개정 서식 공지 및 시행</OriginalLink></li>
        </ol>
        <p>시행령 제176조의2 제6항의 1% 요건이 삭제됐습니다. 개정 서식은 대상 교환사채의 미교환분을 보유현황의 별도 행에 기재하도록 안내합니다.</p>
        <div className="treasury-demo-links">
          <OriginalLink href={decree.url}>시행령 제176조의2 제6항</OriginalLink>
          <OriginalLink href={form.url}>작성지침 제3-4-2조 · PDF 7쪽</OriginalLink>
        </div>
      </section>

      <section aria-labelledby="treasury-demo-original">
        <h3 id="treasury-demo-original">8월 14일 최초본</h3>
        <p className="treasury-demo-receipt">DART <code>{ckdTreasuryInitialReceipt}</code> · I.4 주식의 총수 등</p>
        <p>총수 표에 <strong>626,712주</strong>를 적었습니다. 처분간주 주석 뒤에서 종전 1% 기준으로 상세 보유현황을 생략했습니다. 10월 정정표의 정정 전 항목에는 ‘미첨부’라고 적혀 있습니다. 8월 최초 접수 당시의 첨부 목록은 미확인입니다.</p>
        <div className="treasury-demo-links">
          <OriginalLink href={initialCount.url}>자기주식 수량 행</OriginalLink>
          <OriginalLink href={initialOmission.url}>상세 보유현황 생략 문구</OriginalLink>
          <OriginalLink href={correction.correction.url}>정정표의 최초 미첨부 표시</OriginalLink>
        </div>
      </section>

      <section aria-labelledby="treasury-demo-draft">
        <h3 id="treasury-demo-draft">수정 위치와 문구 초안</h3>
        <dl className="treasury-demo-draft">
          <div><dt>본문 I.4 ‘바. 자기주식 보유현황’</dt>
            <dd>“당반기말 현재 보통주 626,712주(4.54%)를 보유하고 있습니다. 교환사채 권리행사 가능기간은 2025년 11월 14일부터 2030년 9월 14일까지입니다.”</dd>
            <dd className="treasury-demo-note">제출 전 작성기준일 미교환 수량을 대사해 별도 행에 기재합니다.</dd>
          </div>
          <div><dt>정정표 ‘[첨부] 자기주식보고서’</dt><dd>“정정 전: 미첨부 / 정정 후: 첨부”</dd>
            <dd className="treasury-demo-note">제출할 파일과 실제 접수의 첨부 목록을 대조합니다.</dd></div>
        </dl>
      </section>

      <section aria-labelledby="treasury-demo-correction">
        <h3 id="treasury-demo-correction">10월 22일 정정본과 미확인 항목</h3>
        <p>I.4에 보유현황을 추가했습니다. {firstCorrection.kindTime} 대응본의 정정표에 ‘첨부’가 기재됐고, DART 누적 메뉴에서 10월 22일 게시본을 확인했습니다.</p>
        <p className="treasury-demo-unknown"><strong>미확인</strong> 최초로 파일이 실제 첨부된 접수번호와 그 시각</p>
        <div className="treasury-demo-links" aria-label="KIND 공개 시각별 DART 판본 검토">
          {editions.map(edition => <a key={edition.receipt} href={revisionReviewHref({company:"ckd",asOf:ckdTreasuryCorrectionDate,receipt:edition.receipt})}>
            {edition.kindTime} · {edition.receipt}
          </a>)}
          <a href={centralFilingHref({company:"ckd",asOf:ckdTreasuryCorrectionDate,receipt:correction.receipt})}>정정본의 중앙 근거 검색</a>
        </div>
        <div className="treasury-demo-links">
          <OriginalLink href={correction.bodyCount.url}>보유현황 합계 행</OriginalLink>
          <OriginalLink href={correction.body.url}>권리행사 가능기간</OriginalLink>
          <OriginalLink href={firstCorrection.correction.url}>{firstCorrection.kindTime + " 대응본 정정표"}</OriginalLink>
          <OriginalLink href={correction.menu.url}>DART 첨부선택</OriginalLink>
          <OriginalLink href={ckdTreasuryKindDocument.url}>KIND 날인본</OriginalLink>
        </div>
      </section>
    </div>
  </article>;
}
