import { ArrowUpRight } from "lucide-react";
import result from "./treasury-attachment-results.json";
import "./treasury-attachment-pilot.css";

type Version = (typeof result.cases)[number]["latest"];
type Holdings = {
  status: string;
  reason: string;
  shares: number | null;
  stockSource: { url: string } | null;
  noteSource: { url: string } | null;
  eb: {
    stockTargetShares: number[];
    noteTargetShares: number[];
    stockExerciseEnds: string[];
    noteExerciseEnds: string[];
  } | null;
  classMismatch: {
    totalClasses: Record<string, number | undefined>;
    movementClasses: Record<string, number | undefined>;
  } | null;
};

const stateLabels: Record<string, string> = {
  attached: "첨부 확인",
  correction_candidate: "정정 검토",
  historical_missing: "최초 첨부 미확인",
  needs_evidence: "추가 확인 필요",
  no_holding: "기준일 보유 없음",
  quarter_exempt: "분기 첨부 예외",
  reflected: "이미 반영",
};

const dates = (value: string) => value.replaceAll("-", ".");
const holdingsReasons: Record<string, string> = {
  dated_stock_total_unavailable: "기준일 자기주식수 합계 행을 확인하지 못했습니다.",
  eb_end_date_conflict: "교환권 행사 종료일이 다르게 기재돼 있습니다. 계약 원문과 대조하세요.",
  eb_quantity_conflict: "교환대상 수량과 기준일 보유 수량을 대사하세요.",
  eb_residual_unverified: "재무제표 주석에서 교환 조건 또는 잔량 근거를 추가 확인하세요.",
  financial_notes_unavailable: "별도 재무제표 주석을 확인하지 못했습니다.",
  stock_movement_conflict: "주식 종류별 기말수량을 주식 총수표와 대사하세요.",
  stock_section_unavailable: "주식의 총수 절을 확인하지 못했습니다.",
  stock_table_conflict: "자기주식수 합계와 발행·유통주식수 차이가 일치하는지 확인하세요.",
  zero_without_explicit_note: "표의 표시와 자기주식 보유 여부를 대조하세요.",
};
const shares = (count: number) => `${count.toLocaleString("ko-KR")}주`;
const classCounts = (counts: Record<string, number | undefined>) =>
  Object.entries(counts).flatMap(([name, count]) => count === undefined ? [] : [`${name} ${shares(count)}`]).join(" · ") || "0주";

function FilingVersion({ label, version, historical }: { label: string; version: Version; historical?: boolean }) {
  const status = historical && version.state === "correction_candidate"
    ? "최초 첨부 미확인"
    : stateLabels[version.state] ?? stateLabels.needs_evidence;

  return <div className="treasury-pilot-version">
    <dt>{label} · <time dateTime={version.date}>{dates(version.date)}</time></dt>
    <dd>
      <strong className={`treasury-pilot-state treasury-pilot-${version.state}`}>{status}</strong>
      <a href={version.url} target="_blank" rel="noopener noreferrer" aria-label={`${label} DART 접수 ${version.receipt}`}>
        {version.receipt} <ArrowUpRight size={13} aria-hidden="true" />
      </a>
      {version.attachment && <a href={version.attachment.url} target="_blank" rel="noopener noreferrer">
        자기주식보고서 원문 <ArrowUpRight size={13} aria-hidden="true" />
        <time dateTime={version.attachment.postedOn}>{dates(version.attachment.postedOn)} 게시</time>
      </a>}
    </dd>
  </div>;
}

function HoldingEvidence({ evidence }: { evidence: Holdings }) {
  const { status, reason, shares: count, stockSource, noteSource, eb, classMismatch } = evidence;
  const needsCheck = status === "unknown" || status === "conflict";
  return <details className="treasury-pilot-holdings" open={status === "conflict"}>
    <summary>{status === "conflict" ? "P1 자료 대사" : needsCheck ? "보유 근거 추가 확인" : "기준일 보유 근거"}
      {count !== null && <span> · 표상 {shares(count)}</span>}
    </summary>
    {needsCheck && <p className="treasury-pilot-action">{holdingsReasons[reason]}</p>}
    {classMismatch && <p>종류별 수량이 다릅니다. 주식 총수표 {classCounts(classMismatch.totalClasses)} · 취득·처분표 기말 합계 {classCounts(classMismatch.movementClasses)}.</p>}
    {eb && <div className="treasury-pilot-eb">
      {eb.stockTargetShares.length > 0 && <p>주식 총수 절의 EB 교환대상 {eb.stockTargetShares.map(shares).join(" · ")}</p>}
      {eb.noteTargetShares.length > 0 && <p>재무제표 주석의 EB 교환대상 {eb.noteTargetShares.map(shares).join(" · ")}</p>}
      {eb.stockExerciseEnds.length > 0 && <p>주식 총수 절 행사 종료일 {eb.stockExerciseEnds.map(dates).join(" · ")}</p>}
      {eb.noteExerciseEnds.length > 0 && <p>재무제표 주석 행사 종료일 {eb.noteExerciseEnds.map(dates).join(" · ")}</p>}
    </div>}
    <ul className="treasury-pilot-sources">
      {stockSource && <li><a href={stockSource.url} target="_blank" rel="noopener noreferrer">
        주식의 총수 등 <ArrowUpRight size={13} aria-hidden="true" />
      </a></li>}
      {noteSource && <li><a href={noteSource.url} target="_blank" rel="noopener noreferrer">
        별도 재무제표 주석 <ArrowUpRight size={13} aria-hidden="true" />
      </a></li>}
    </ul>
  </details>;
}

export default function TreasuryAttachmentPilot() {
  return <section id="treasury-attachment-pilot" className="treasury-pilot" aria-labelledby="treasury-pilot-heading">
    <h4 id="treasury-pilot-heading">자기주식보고서 첨부 비교</h4>
    <p>최초 접수일과 후속 첨부 게시일을 대조했습니다. 당시 접수의 첨부 목록이 확보되면 최초 첨부 여부를 확인할 수 있습니다.</p>
    <ul className="treasury-pilot-cases">
      {result.cases.map(item => {
        const revised = item.initial.receipt !== item.latest.receipt;
        return <li key={item.id}>
          <div className="treasury-pilot-case-title">
            <h5>{item.company}</h5>
            <span>{dates(item.periodEnd)} 기준 {item.report}</span>
          </div>
          <dl className={`treasury-pilot-versions${revised ? " has-revisions" : ""}`}>
            {revised && <FilingVersion label="최초 접수" version={item.initial} historical />}
            <FilingVersion label={revised ? "최신 정정본" : "확인한 접수"} version={item.latest} />
          </dl>
          {item.latest.state === "correction_candidate" && <p className="treasury-pilot-action">
            P1 우선 점검 · 기제출 보고서의 정정 필요 여부를 확인하세요.
          </p>}
          {item.holdings && <HoldingEvidence evidence={item.holdings}/>}
          {item.holdingSource && item.holdingSource !== item.latest.attachment?.url &&
            <a href={item.holdingSource} target="_blank" rel="noopener noreferrer">
              기준일 보유 근거 <ArrowUpRight size={13} aria-hidden="true" />
            </a>}
          {item.versions.length > 2 && <details>
            <summary>전체 접수 이력 ({item.versions.length}건)</summary>
            <ul className="treasury-pilot-history">
              {item.versions.map(version => <li key={version.receipt}>
                <time dateTime={version.date}>{dates(version.date)}</time>
                <a href={version.url} target="_blank" rel="noopener noreferrer">
                  {version.receipt} <ArrowUpRight size={13} aria-hidden="true" />
                </a>
              </li>)}
            </ul>
          </details>}
        </li>;
      })}
    </ul>
    <p>분기보고서 본문의 자기주식 기재와 자기주식보유처분계획서의 제출 조건은 아래 ‘회사별 적용·필수 점검·PDF 근거’에서 확인할 수 있습니다.</p>
    <ul className="treasury-pilot-sources">
      {result.ruleSources.map(source => <li key={source.url}>
        <a href={source.url} target="_blank" rel="noopener noreferrer">
          {source.label} <ArrowUpRight size={13} aria-hidden="true" />
        </a>
      </li>)}
    </ul>
  </section>;
}
