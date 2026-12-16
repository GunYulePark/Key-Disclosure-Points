import {useEffect, useState} from "react";
import {dividendRowUrl} from "./dividend-review";
import {EvidenceToggle} from "./EvidencePreview";
import {revisionUnconfirmedLabels} from "./revision-query-base.mjs";
import {holdBondRegistry} from "./hold-bond-registry.mjs";
import {kyongboFundingAgency,kyongboFundingNoticeId} from "./kyongbo-facility-query.mjs";
import treasuryGuide from "./treasury-procedure-sources.json";
import electronicGuide from "./electronic-agm-guide.json";
import englishRules from "./krx-english-rules.json";
import dividendMirrors from "./dividend-kind-rows.json";
import coverageGazette from "./kyongbo-coverage-gazette.json";
import {krxEnglishDocument, type KrxEnglishField} from "./krx-english-query.mjs";
import {englishAgmEditions} from "./kind-english-agm.mjs";
import {kyongboCoverageAttachments,kyongboGazetteProduct,kyongboGazetteRule,kyongboInstitutionNotices} from "./kyongbo-court-query.mjs";
import {kindTreasuryCorrectionRows,kindTreasuryCorrectionSource} from "./treasury-kind-corrections.mjs";
import {governanceEditionForReceipt,governanceFields} from "./governance-query.mjs";
import {disclosureCompanyNames} from "./disclosure-query-base.mjs";
import "./dividend-search.css";

type SourcePosition = {xpath?:string;page?:number;question?:number;section?:string;sheet?:string;range?:string};
type SourceLink = SourcePosition & {field:string;url:string;label?:string;navigationXPath?:string};
type PassageSource = {
  receipt?: string; documentId?: string; publishedOn: string; url: string; text: string;
  authority?: "DART" | "KIND" | "KRX" | "FSC" | "MOTIR" | "MOJ" | "HIRA" | "KHA" | "KPA" | "NHIS"; publishedAt?: string; normalizedParagraphSha256?: string;
  sha256?:string; passageSha256?:string;
  locations: SourcePosition[];
  verifiedRows: Record<string, {xpath: string; anchor: string}> | SourceLink[];
};
type Passage = PassageSource & {
  id: string; rank: number; company: string; filingRole?: string; report?: string; title: string;
  periodEnd: string | null; selected: boolean; revision?: string; requestedSource?: PassageSource;
};
type SearchTrace = {
  checkedThrough: string; asOf: string; asOfMinute?: string;
  state: "evidence" | "no_evidence" | "no_verified_fact" | "out_of_scope" | "ambiguous_period" | "choose_revision" | "stale_snapshot";
  refresh: "current" | "previous"; contextLimit: number; passages: Passage[]; unavailable?: string[];
  choices?: {receipt: string; publishedOn: string; publishedAt?: string; company: string; compareTo?:string}[];
  registry?: {isin:string;series:string;listedOn:string;url:string;xpath:string;sha256:string;excerpt:string}[];
};

const roleLabel: Record<string, string> = {
  record: "배당기준일 결정", decision: "배당 이사회안", result: "정기주주총회 결과",
  vote: "주총 의결권 기준일", notice: "배당기준일 안내",
};
const fieldLabel: Record<string, string> = {
  recordDate: "배당기준일", decisionDate: "이사회 결정일", recordNotice: "배당기준일 공시의 범위",
  perShare: "보통주 주당 배당금", totalWon: "배당금 총액", plannedMeeting: "주총 예정일",
  pendingApproval: "주총 승인 전 안내", voteDate: "의결권 기준일", voteMonthDay: "의결권 기준일 월·일", votePurpose: "의결권 기준일 설정 사유",
  meetingDate: "실제 주총일", approval: "재무제표 승인 결과", priorNotice: "기준일 사전 안내", noticeConfirmationDate: "안내 공시 확인일",
  noticeRights: "연말 보유와 배당 권리", noticeDeadline: "기준일 공시 예정",
  stock_total: "자기주식 총수", stock_ratio: "총수 표의 보유비율", stock_deemed_ratio: "처분간주 주석의 보유비율", stock_issued: "발행주식 총수",
  stock_circulating: "유통주식수", stock_direct: "직접보유", stock_other: "기타 취득", stock_absent: "미보유 원문",
  stock_omitted: "생략 사유", stock_detailed_total: "상세 보유현황 합계", eb_claim_period: "최초본 교환청구 기간",
  eb_holding_end: "보유현황 주석의 행사기간", eb_plan_end: "단기 계획의 행사 종료일",
  response: "향후대책", impact: "영업정지영향", investment_amount: "투자금액", equity_ratio: "자기자본 대비",
  investment_note: "투자판단 참고사항", treasury_attachment: "자기주식보고서 첨부", treasury_body: "주식의 총수 등",
  separate_note: "별도 재무제표 주석", related_date: "관련 공시 제출일", planned_end: "투자 종료 예정일",
  pay_total: "이사·감사 전체의 보수총액", initial_date_notation: "최초제출일 원문 표기",
  business_purpose: "정관상 사업목적 추가 현황", business_funding: "투자와 자금소요액",
  business_relation: "기존 사업과의 연관성", business_risk: "주요 위험",
  business_outlook: "향후 추진계획", business_staff: "조직 및 인력 확보 계획",
  agm_vote_hours: "전자투표 접속 시간", agm_vote_dates: "전자투표 행사 기간", agm_voting_provider: "전자투표 관리기관",
  inquiry_reference: "조회공시 관련 날짜", inquiry_schedule: "재공시 예정일",
  inquiry_followup: "후속 공시의 공소 제기 확인", inquiry_followup_link: "같은 조회 요구에 답한 근거",
  inquiry_followup_amount: "공소장 기재 혐의금액", inquiry_followup_amount_limit: "혐의금액 확정 여부",
  suspension_order: "3분기보고서의 집행정지 인용 일자", suspension_group_13: "13개 품목 처분의 항소 진행 상황",
  suspension_group_10: "10개 품목 처분의 항소 진행 상황",
  cp_application: "CP 평가 신청",
  cp_grade: "CP 평가등급",
};
const eventMissingLabel: Record<string,string> = {
  company_scope:"지정 제출회사의 정책자금 원문",
  company_plan:"요청한 보고기간의 회사 공시 원문",
  agency_notice:"조회 기준일까지 금융위 홈페이지 게시",
  industry_notice:"조회 기준일까지 산업통상부 참고자료 게시",
  funding_scope:"공시와 보도자료의 투자금액 범위",
  facility_execution:"실제 투자 집행과 준공",
  loan_execution:"대출 실행액·약정금리·실행일",
  board_resolution:"조회 기준일까지 회사가 공시한 신규 약정 이사회 결의",
  treasury_guide_not_published:"조회 기준일까지 법무부 길라잡이 게시",
  electronic_agm_guide_not_published:"조회 기준일까지 법무부 전자주총 가이드 게시",
  krx_english_notice_not_published:"조회 기준일까지 한국거래소 영문공시 규정 개정 통보",
  krx_english_third_stage:"2027년 3단계 영문공시 최종 시행 원문",
  english_agm_receipt:"조회 기준일까지 지정 회사·접수의 영문 정기주총결과",
  english_agm_item:"지정한 안건의 검증된 표결 수치",
  debt_post_report_use:"표의 집계 기준일 이후의 실제 사용액",
  bond_usage:"조회일까지 요청한 보고기간의 공모자금 실제 사용액",
  treasury_agenda:"지정 회사·회의·접수의 주총 안건표",
  treasury_disposal_execution:"실제 교환청구일과 처분수량",
  convocation_vote:"소집결의 공시의 실제 주주총회 의결 결과",
  compensationAgenda:"지정 소집결의에 상정한 이사·감사 보수 한도 안건 번호",
  agendaCorrectionBefore:"지정 판본 정정표의 정정 전 안건 번호",
  agendaCorrectionAfter:"지정 판본 정정표의 정정 후 안건 번호",
  asset_edition:"지정 회사·보고기간·접수의 재무상태표",
  asset_amendment:"조회일까지 해당 보고기간의 정정 재무상태표",
  asset_meeting_approval:"결산 재무제표의 정기주총 승인",
  prior_consolidated:"지정 판본에서 요청한 연결 자산총계의 비교 열",
  prior_separate:"지정 판본에서 요청한 별도 자산총계의 비교 열",
  asset_scope_too_wide:"회사 수나 보고기간을 줄여 한 번에 대조할 원문 범위를 지정해 주세요.",
  initial_note_amounts:"최초본 주석 11의 금액과 지분율(제목만 기재)",
  amended_note:"지정 접수·조회 시점의 정정 주석 11",
  initial_note:"지정 접수·조회 시점의 최초 주석 11",
  subsidiary_note_row:"정정 주석 11에서 요청한 투자 대상 회사의 행",
  director_resolution:"조회 기준일까지 공개된 정기주총 의결 결과",
  director_notice:"조회 기준일까지 공개된 별도 독립이사 선임 신고",
  constructionBalance:"지정 판본의 유형자산 주석 건설중인자산 행",
  completionForecast:"지정 판본의 ADC 공장 완공 예상 문구",
  noncontrollingInterest:"지정 판본의 연결 비지배지분 행",
  consolidatedEquity:"지정 판본의 연결 자본총계 행",
  separateEquity:"지정 판본의 별도 자본총계 행",
  separate_noncontrolling_interest:"별도 재무상태표에 비지배지분으로 표시한 금액",
  court_company:"지정 회사의 기관 안내",
  court_notice:"조회 기준일까지 지정한 기관의 안내",
  court_merits:"항소심 본안 판결과 실제 종료일",
  coverage_requested_attachment:"조회 기준일까지 요청한 기관·시점의 급여 첨부 목록",
  coverage_gazette_unpublished:"조회 기준일까지 보건복지부 급여목록 삭제 고시 원문",
  coverage_gazette_product_unpublished:"조회 기준일까지 가스칸정의 별지 5 제품 행",
  cp_filing_scope:"지정 평가연도·조회일·접수의 회사 원문",
  cp_application_missing:"조회 기준일까지 공개된 CP 신청 공시",
  cp_current_result:"2026년 CP 지정·평가등급",
  cp_current_validity:"2026년 CP 평가증의 실제 유효기간",
  cp_index_unavailable:"로컬 CP 원문 검색 인덱스",
};

function safeTreasuryGuide(passage: PassageSource, kind: TraceKind, asOf: string) {
  const {guide,announcedOn,questions} = treasuryGuide;
  if (kind !== "event" || passage.documentId !== guide.documentId || passage.receipt !== undefined ||
      passage.url !== guide.url || passage.publishedOn !== announcedOn || announcedOn > asOf || passage.sha256 !== guide.sha256 ||
      !Array.isArray(passage.verifiedRows) || passage.verifiedRows.length !== 1 || passage.locations.length !== 1) return false;
  const [row] = passage.verifiedRows;
  if (!row || !Object.hasOwn(questions,row.field)) return false;
  const proof = questions[row.field as keyof typeof questions];
  const [location] = passage.locations;
  return location?.page === proof.page && location.question === proof.number && row.page === proof.page && row.question === proof.number &&
    row.url === `${guide.url}#page=${proof.page}` && row.label === `문답 ${proof.number}` &&
    passage.text === proof.quote && passage.passageSha256 === proof.passageSha256;
}

function safeElectronicAgmGuide(passage: PassageSource, kind: TraceKind) {
  const {guide,announcedOn,sections} = electronicGuide;
  if (kind !== "event" || passage.documentId !== guide.documentId || passage.receipt !== undefined ||
      passage.url !== guide.url || passage.publishedOn !== announcedOn || passage.sha256 !== guide.sha256 ||
      !Array.isArray(passage.verifiedRows) || passage.verifiedRows.length !== 1 || passage.locations.length !== 1) return false;
  const [row] = passage.verifiedRows;
  if (!row || !Object.hasOwn(sections,row.field)) return false;
  const proof = sections[row.field as keyof typeof sections];
  const [location] = passage.locations;
  return location?.page === proof.page && location.section === proof.label && row.page === proof.page && row.section === proof.label &&
    row.url === `${guide.url}#page=${proof.page}` && row.label === proof.label && passage.text === proof.quote &&
    passage.passageSha256 === proof.passageSha256;
}

function safeKrxEnglishRule(passage: PassageSource, kind: TraceKind) {
  if (kind !== "event" || passage.receipt !== undefined || passage.publishedOn !== englishRules.publishedOn ||
      !Array.isArray(passage.verifiedRows) || passage.verifiedRows.length !== 1 || passage.locations.length !== 1) return false;
  const [row] = passage.verifiedRows;
  if (!row || !Object.hasOwn(englishRules.sections,row.field)) return false;
  const {section,document,root,url} = krxEnglishDocument(row.field as KrxEnglishField);
  const [location] = passage.locations;
  return passage.documentId === document.documentId && passage.sha256 === document.sha256 && passage.url === root &&
    passage.text === section.quote && row.url === url && row.label === section.label && row.page === section.page &&
    row.section === section.label && location?.page === section.page && location.section === section.label;
}

function safeCoverageAttachment(passage: PassageSource, kind: TraceKind) {
  const attachment = kyongboCoverageAttachments.find(item => item.documentId === passage.documentId);
  if (kind !== "event" || !attachment || passage.receipt !== undefined || attachment.url !== passage.url ||
      attachment.publishedOn !== passage.publishedOn || attachment.sha256 !== passage.sha256 ||
      !Array.isArray(passage.verifiedRows) || passage.verifiedRows.length !== 1 || passage.locations.length !== 1) return false;
  const [row] = passage.verifiedRows;
  const [location] = passage.locations;
  const prior = attachment.rows.find(item => item.key === row.field);
  return Boolean(prior && row.url === passage.url && row.label === prior.label && passage.text === prior.source.excerpt &&
    passage.passageSha256 === prior.passageSha256 && row.sheet === prior.source.sheet && row.range === prior.source.range &&
    location?.sheet === row.sheet && location.range === row.range);
}

function safeCoverageGazette(passage: PassageSource, kind: TraceKind) {
  if (kind !== "event" || passage.receipt !== undefined || !Array.isArray(passage.verifiedRows) ||
      passage.verifiedRows.length !== 1 || passage.locations.length !== 1) return false;
  const [row] = passage.verifiedRows;
  if (!row) return false;
  const [location] = passage.locations;
  const {article,attachment} = coverageGazette;
  if (passage.documentId === article.documentId) return passage.authority === "NHIS" && row.field === "rule" &&
    passage.url === article.url && row.url === kyongboGazetteRule.source.url && row.xpath === article.xpath && location?.xpath === row.xpath &&
    passage.publishedOn === coverageGazette.publishedOn && passage.text === article.excerpt &&
    passage.sha256 === article.passageSha256 && passage.passageSha256 === article.passageSha256;
  return passage.documentId === attachment.documentId && passage.authority === "KHA" && row.field === "product" &&
    passage.url === attachment.url && row.url === kyongboGazetteProduct.source.url && row.sheet === attachment.sheet && row.range === attachment.range &&
    location?.sheet === row.sheet && location.range === row.range && passage.publishedOn === attachment.publishedOn &&
    passage.text === attachment.excerpt && passage.sha256 === attachment.sha256 && passage.passageSha256 === attachment.passageSha256;
}

function safeKindEnglishAgm(passage: PassageSource, kind: TraceKind) {
  if (kind !== "event" || passage.documentId !== undefined || !Array.isArray(passage.verifiedRows) ||
      passage.verifiedRows.length !== 1 || passage.locations.length !== 1) return false;
  const [row] = passage.verifiedRows;
  const korean = row?.field === "finance";
  const edition = Object.values(englishAgmEditions).find(item => (korean ? item.koreanReceipt : item.englishReceipt) === passage.receipt);
  if (!edition || passage.publishedOn !== (korean ? edition.meetingOn : edition.publishedOn) ||
      passage.publishedAt !== (korean ? edition.koreanAt : edition.publishedAt)) return false;
  const source = korean ? edition.koreanAgenda : row?.field === "meeting" ? edition.meetingSource :
    row?.field === "agenda" ? edition.agendaSource : undefined;
  return Boolean(source && passage.url === source.url.split("#")[0] && passage.sha256 === source.sha256 &&
    row.xpath === source.xpath && row.url === source.url && row.label === source.label &&
    passage.locations[0]?.xpath === source.xpath && passage.text === source.excerpt);
}

function safeGovernanceFiling(passage:Passage,kind:TraceKind) {
  const edition = passage.receipt && governanceEditionForReceipt(passage.receipt);
  if (kind !== "event" || !edition || passage.authority !== edition.authority || passage.documentId ||
      passage.company !== disclosureCompanyNames[edition.company] || passage.publishedOn !== edition.publishedOn ||
      passage.publishedAt !== edition.publishedAt || passage.periodEnd !== edition.periodEnd ||
      !Array.isArray(passage.verifiedRows) || passage.verifiedRows.length !== 1 || passage.locations.length !== 1) return false;
  const [row] = passage.verifiedRows;
  if (!Object.hasOwn(governanceFields,row.field)) return false;
  const field = row.field as keyof typeof governanceFields;
  const source = edition.filing[field];
  return passage.url === source.url.split("#")[0] && passage.sha256 === source.sha256 && passage.text === source.excerpt &&
    row.label === governanceFields[field].label && row.url === source.url && row.xpath === source.xpath && passage.locations[0].xpath === source.xpath;
}

function safePassage(passage: PassageSource, kind: TraceKind, asOf: string) {
  if (!passage || passage.publishedOn > asOf || !passage.documentId && (typeof passage.receipt !== "string" || !/^\d{14}$/.test(passage.receipt)) ||
      !Array.isArray(passage.locations) || typeof passage.text !== "string" || !passage.verifiedRows) return false;
  if (passage.authority === "MOJ") return passage.documentId === electronicGuide.guide.documentId
    ? safeElectronicAgmGuide(passage,kind) : safeTreasuryGuide(passage,kind,asOf);
  if (passage.authority === "KRX") return safeKrxEnglishRule(passage,kind);
  if ((passage as Passage).filingRole === "english_agm") {
    return passage.authority === "KIND" && safeKindEnglishAgm(passage,kind);
  }
  if ((passage as Passage).filingRole === "governance_filing") return safeGovernanceFiling(passage as Passage,kind);
  if (passage.authority === "NHIS" || passage.documentId === coverageGazette.attachment.documentId) return safeCoverageGazette(passage,kind);
  if (passage.authority === "KHA" && kyongboCoverageAttachments.some(item => item.documentId === passage.documentId)) {
    return safeCoverageAttachment(passage,kind);
  }
  if (kind === "revision" && passage.authority === "KIND" && passage.receipt) {
    const edition = kindTreasuryCorrectionSource(passage.receipt);
    const verifiedRows = passage.verifiedRows;
    return Boolean(edition && !passage.documentId && passage.url === edition.url && passage.sha256 === edition.sha256 &&
      passage.publishedAt === edition.publishedAt && passage.publishedOn === edition.publishedOn &&
      Array.isArray(verifiedRows) && verifiedRows.length === 1 && passage.locations.length === 1 &&
      kindTreasuryCorrectionRows(edition.receipt).some(row => {
        const [verified] = verifiedRows;
        return verified.field === row.field && verified.url === row.url && verified.xpath === row.xpath &&
          verified.section === row.section && passage.locations[0].xpath === row.xpath && passage.locations[0].section === row.section && passage.text === row.excerpt;
      }));
  }
  if (kind !== "dividend") {
    if (!Array.isArray(passage.verifiedRows) || !passage.verifiedRows.every(row => typeof row?.field === "string" &&
        typeof row.xpath === "string" && typeof row.url === "string" && row.url.startsWith(passage.url + "#") && row.url.includes(":~:text=") &&
        passage.locations.some(location => location.xpath === row.xpath))) return false;
  } else if (Array.isArray(passage.verifiedRows) || !Object.values(passage.verifiedRows).every(row =>
    typeof row?.anchor === "string" && row.anchor.length <= 140 &&
      passage.locations.some(location => location.xpath === row.xpath))) return false;
  try {
    const url = new URL(passage.url);
    if (url.hash || url.username || url.password) return false;
    if (passage.authority === "FSC" || passage.authority === "MOTIR") {
      const agency = kyongboFundingAgency(passage.authority === "MOTIR" ? "motir" : passage.documentId === kyongboFundingNoticeId ? "fsc" : "korea");
      const proofs: Record<string,{label:string;url:string;xpath:string;excerpt:string}> = agency.proofs;
      return kind === "event" && passage.documentId === agency.documentId && passage.receipt === undefined &&
        passage.publishedOn === agency.publishedOn && passage.publishedOn <= asOf &&
        passage.url === agency.proofs.request.url.split("#")[0] && Array.isArray(passage.verifiedRows) &&
        passage.verifiedRows.length > 0 && passage.locations.length === 1 && passage.verifiedRows.every(row =>
          Object.hasOwn(proofs,row.field) && proofs[row.field].url === row.url && proofs[row.field].label === row.label &&
          proofs[row.field].xpath === row.xpath && passage.normalizedParagraphSha256 === agency.paragraphs[proofs[row.field].xpath]) &&
        passage.text === passage.verifiedRows.map(row => proofs[row.field].excerpt).join("\n");
    }
    if (passage.authority === "HIRA" || passage.authority === "KHA" || passage.authority === "KPA") {
      const notice = kyongboInstitutionNotices.find(row => row.documentId === passage.documentId);
      if (!notice || kind !== "event" || passage.receipt !== undefined || notice.url !== passage.url || notice.date !== passage.publishedOn ||
          notice.contentSha256 !== passage.sha256 || notice.documentId.split(":")[0].toUpperCase() !== passage.authority ||
          !Array.isArray(passage.verifiedRows) || passage.verifiedRows.length !== 1 || passage.locations.length !== 1) return false;
      const [result] = passage.verifiedRows;
      const original = notice.rows.find(row => row.key === result.field);
      return Boolean(original && original.source.xpath === result.xpath && original.source.url === result.url &&
        original.passageSha256 === passage.passageSha256 && original.source.excerpt === passage.text && original.label === result.label);
    }
    if (passage.documentId) return false;
    if (kind === "dividend" && passage.authority === "KIND") {
      const mirror = dividendMirrors.filings.find(item => item.kindReceipt === passage.receipt);
      return Boolean(mirror && mirror.kindUrl === passage.url && mirror.kindSha256 === passage.sha256 &&
        mirror.publishedOn === passage.publishedOn && mirror.kindPublishedAt === passage.publishedAt &&
        Object.entries(passage.verifiedRows).every(([field,row]) => (mirror.fields as Record<string,string | undefined>)[field] === row.xpath));
    }
    if (kind === "event" && passage.authority === "KIND") {
      const parts = url.pathname.match(/^\/external\/(\d{4})\/(\d{2})\/(\d{2})\/(\d{6})\/\d{14}\/\d{5}\.htm$/);
      return url.origin === "https://kind.krx.co.kr" && !url.search && Boolean(parts &&
        parts.slice(1).join("") === passage.receipt && parts.slice(1,4).join("-") === passage.publishedOn);
    }
    return url.origin === "https://dart.fss.or.kr" && url.pathname === "/report/viewer.do" &&
      url.searchParams.get("rcpNo") === passage.receipt;
  } catch {
    return false;
  }
}

function rowLinks(passage: PassageSource) {
  const sources: SourceLink[] = Array.isArray(passage.verifiedRows)
    ? passage.verifiedRows
    : Object.entries(passage.verifiedRows).map(([field, row]) => ({field, url: dividendRowUrl(passage.url, row.anchor), label: undefined}));
  const location = passage.locations[0]?.sheet ? "XLSX 원본" : passage.locations[0]?.page ? "PDF 원문" :
    passage.locations[0]?.section && passage.authority === "KIND" ? "원문 절" : "원문 행";
  return new Map(sources.map(({field, url, label, navigationXPath}) => [url, {
    label: navigationXPath && label ? label : `${label ?? fieldLabel[field] ?? "근거"} ${location}`, url,
  }]));
}

function safeRegistry(result: SearchTrace, kind: TraceKind) {
  return result.registry === undefined || (kind === "event" && Array.isArray(result.registry) &&
    new Set(result.registry.map(entry => entry?.isin)).size === result.registry.length && result.registry.every(entry =>
      entry && holdBondRegistry.bonds.some(({isin,series,listedOn,listing}) => entry.isin === isin && entry.series === series &&
        entry.listedOn === listedOn && listedOn <= result.asOf && entry.url === listing.url && entry.xpath === listing.xpath &&
        entry.sha256 === listing.sha256 && entry.excerpt === listing.excerpt)));
}

type TraceKind = "dividend" | "treasury" | "revision" | "event";
const kindLabel: Record<TraceKind, string> = {dividend: "결산배당", treasury: "자기주식", revision: "정정 공시", event: "투자·계약·실적 등 공개 공시"};

export default function DisclosureSearchTrace({question, asOf, asOfMinute, issuer, kind = "dividend", snapshotFingerprint}:
  {question: string; asOf?: string; asOfMinute?: string; issuer?: string; kind?: TraceKind; snapshotFingerprint?: string}) {
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<"idle" | "running" | "failed" | "ready">("idle");
  const [trace, setTrace] = useState<SearchTrace>();
  useEffect(() => {
    if (!attempt) return;
    const controller = new AbortController();
    const endpoint = new URL(`./api/${kind}-search`, document.baseURI);
    setStatus("running");
    fetch(endpoint, {
      method: "POST", headers: {"Content-Type": "application/json"}, signal: controller.signal,
      body: JSON.stringify({question, ...(asOf && {asOf}), ...(issuer && {issuer}), ...(snapshotFingerprint && {snapshotFingerprint})}),
    }).then(async response => {
      if (!response.ok) throw new Error("disclosure_search_unavailable");
      const result: SearchTrace = await response.json();
      if (result.asOfMinute !== asOfMinute || !Array.isArray(result.passages) || result.passages.length > 20 ||
          asOfMinute && result.passages.some(passage => {
            const shown = passage.requestedSource ?? passage;
            return shown.authority !== "KIND" || !shown.publishedAt || shown.publishedOn === result.asOf && shown.publishedAt > asOfMinute;
          }) ||
          !result.passages.every(passage => safePassage(passage,kind,result.asOf) && (!passage.requestedSource ||
            (kind === "event" && passage.requestedSource.authority === "KIND" &&
             passage.requestedSource.publishedOn === passage.publishedOn && safePassage(passage.requestedSource,kind,result.asOf)))) || !safeRegistry(result,kind)) {
        throw new Error("disclosure_search_bad_result");
      }
      if (!controller.signal.aborted) {
        setTrace(result);
        setStatus("ready");
      }
    }).catch(() => {
      if (!controller.signal.aborted) setStatus("failed");
    });
    return () => controller.abort();
  }, [question, asOf, asOfMinute, issuer, kind, attempt, snapshotFingerprint]);
  const missing = kind === "revision" ? trace?.unavailable?.filter((claim): claim is keyof typeof revisionUnconfirmedLabels =>
    Object.hasOwn(revisionUnconfirmedLabels, claim)).map(claim => revisionUnconfirmedLabels[claim]) ?? [] : [];
  const missingTreasury = kind === "treasury" ? (trace?.unavailable ?? []).flatMap(slot => {
    const [receipt, field] = slot.split(":");
    return field === "stock_deemed_ratio" ? [`${receipt} ${fieldLabel[field]}`] : [];
  }) : [];
  const originalMissing = kind === "event" && trace?.unavailable?.includes("requested_original_missing");
  const missingEvent = kind === "event" ? trace?.unavailable?.flatMap(claim =>
    Object.hasOwn(eventMissingLabel,claim) ? [eventMissingLabel[claim]] : []) ?? [] : [];
  const describedMissing = missing.length + missingEvent.length + missingTreasury.length + Number(Boolean(originalMissing));
  return <details className="chat-library-more dividend-search-trace">
    <summary>검색 후보와 원문 위치</summary>
    <button type="button" className="secondary" disabled={status === "running"} onClick={() => setAttempt(value => value + 1)}>
      {status === "ready" ? "후보 다시 검색" : "후보 검색 실행"}
    </button>
    {status === "running" && <p role="status">보고기간과 조회일을 적용해 원문 근거를 검색하고 있습니다.</p>}
    {status === "failed" && <p role="status">이 개발판에서 로컬 검색 결과를 불러오지 못했습니다.</p>}
    {status === "ready" && trace && <>
      <p>조회 기준일 <time dateTime={trace.asOf}>{trace.asOf}</time>{trace.asOfMinute && ` ${trace.asOfMinute} (한국시간)`} ·
        저장 자료 확인일 <time dateTime={trace.checkedThrough}>{trace.checkedThrough}</time></p>
      {trace.refresh === "previous" && <p>마지막으로 검증한 인덱스를 검색했습니다.</p>}
      {trace.state === "stale_snapshot" && <p>정정 수집본이 갱신됐습니다. 같은 질문을 다시 제출해 근거를 확인하세요.</p>}
      {trace.state === "out_of_scope" && <p>세 회사의 {kindLabel[kind]} 질문에서 원문 후보를 표시합니다.</p>}
      {trace.state === "no_evidence" && !describedMissing && <p>해당 보고기간과 조회 기준일의 원문 후보를 확인할 수 없습니다.</p>}
      {trace.state === "no_verified_fact" && !describedMissing && <p>{kind === "revision"
        ? "검색 인덱스에서 질문에 답할 정정 원문 행은 미확인입니다."
        : "관련 공시에서 질문에 답할 원문 행을 확인할 수 없습니다."}</p>}
      {trace.state === "choose_revision" && <>
        <p>질문에 해당하는 정정 접수가 여러 건입니다. 아래 접수번호 하나를 지정해 주세요.</p>
        <ul>{trace.choices?.map(row => <li key={row.receipt}>{row.company} · {row.publishedOn}{row.publishedAt && ` ${row.publishedAt}`} · {row.receipt}
          {row.compareTo && ` · 최초 ${row.compareTo}`}</li>)}</ul>
      </>}
      {trace.state === "ambiguous_period" && <p>{kind === "dividend"
        ? "여러 결산기의 원문이 있습니다. 질문에 결산 연도나 기수를 넣어 주세요."
        : "질문에 보고기간 또는 접수번호를 넣어 주세요."}</p>}
      {kind === "event" && trace.state === "ambiguous_period" && <ul>{trace.choices?.map(row =>
        <li key={row.receipt}>{row.company} · {row.publishedOn} 공개 · {row.receipt}</li>)}</ul>}
      {kind !== "dividend" && trace.state === "evidence" && (trace.unavailable?.length ?? 0) > describedMissing &&
        <p>요청한 항목 중 일부는 해당 판본의 원문 근거가 미확인입니다.</p>}
      {missingTreasury.length > 0 && <p>처분간주 근거 미확인 · {missingTreasury.join(", ")}</p>}
      {missing.length > 0 && <p>검색 근거 미확인 · {missing.join(", ")}</p>}
      {missingEvent.length > 0 && <p>검색 근거 미확인 · {missingEvent.join(", ")}</p>}
      {originalMissing && <p>지정한 접수에서 요청한 항목의 원문 위치는 미확인입니다.</p>}
      {trace.registry && trace.registry.length > 0 && <div aria-label="예탁결제원 종목 대조">
        <p>예탁결제원 종목 대조</p>
        <ul>{trace.registry.map(row => <li key={row.isin}>제{row.series}회 · {row.isin} · {row.excerpt} <a href={row.url}
          target="_blank" rel="noreferrer">상장일 원문 행</a></li>)}</ul>
      </div>}
      {trace.passages.length > 0 && <>
        <p>검색 후보 {trace.passages.length}개 · 선택 문맥 {trace.passages.filter(passage => passage.selected).length}개</p>
        <div className="change-conflict-table" role="region" aria-label="확인 가능한 검색 후보와 공식 출처" tabIndex={0}>
          <table>
            <thead><tr><th scope="col">순위</th><th scope="col">기관·제출회사와 문서</th><th scope="col">공개일과 접수번호</th><th scope="col">원문 근거</th></tr></thead>
            <tbody>{trace.passages.map(passage => {
              const shown = passage.requestedSource ?? passage;
              const links = rowLinks(shown);
              const authority = shown.authority ?? "DART";
              const location = shown.locations[0];
              const navigation = Array.isArray(shown.verifiedRows) ? shown.verifiedRows.find(row => row.xpath === location?.xpath)?.navigationXPath : undefined;
              const attachment = shown.documentId === coverageGazette.attachment.documentId ? coverageGazette.attachment :
                kyongboCoverageAttachments.find(item => item.documentId === shown.documentId);
              const agency = authority === "NHIS" ? "보건복지부 고시 제2025-150호" : authority === "KRX" ? "한국거래소 개정 통보" :
                authority === "MOJ" ? location?.section ? "법무부 전자주총 가이드" : "법무부 길라잡이" :
                authority === "FSC" ? shown.documentId === kyongboFundingNoticeId ? "금융위원회 보도자료" : "금융위 보도자료 · 정책브리핑" :
                authority === "MOTIR" ? "산업통상부 참고자료" :
                attachment ? "대한병원협회 첨부" : kyongboInstitutionNotices.find(row => row.documentId === shown.documentId)?.publisher;
              return <tr key={passage.id}>
              <th scope="row">{passage.rank}{passage.selected && <small>선택 문맥</small>}</th>
              <td>{passage.company}<small>{kind === "dividend"
                ? `${passage.periodEnd?.slice(0, 4)}년 결산 · ${roleLabel[passage.filingRole ?? ""]}`
                : [passage.periodEnd, passage.report].filter(Boolean).join(" · ")}</small></td>
              <td><time dateTime={shown.publishedOn}>{shown.publishedOn}{shown.publishedAt && ` ${shown.publishedAt}`}</time><small>{shown.receipt ?? agency}</small>
                {passage.revision && passage.revision !== passage.receipt && <small>대조 접수 {passage.revision}</small>}</td>
              <td><EvidenceToggle label="원문 근거 보기" preview={{
                title: passage.title, location: attachment ? `${location.sheet}!${location.range}` :
                  location?.page ? `PDF ${location.page}쪽 · ${location.section ?? `문답 ${location.question}`}` :
                  navigation ? `검증 행 ${location.xpath} · 링크 시작 ${navigation}` : location?.xpath ?? `원문 행 ${shown.locations.length}개`,
                note: {label: "원문 발췌", text: shown.text}, verifiedDartRow: authority === "DART" && links.size > 0,
                verifiedKindRow: authority === "KIND" && links.size > 0 && !location?.section,
                links: [...links.values(), authority === "NHIS" ? {label:"국가법령정보센터 고시",url:coverageGazette.article.gazetteUrl} :
                  authority === "KRX" ? {label:"한국거래소 개정 통보",url:englishRules.notice.url} :
                  attachment ? {label:"대한병원협회 게시 공지",url:attachment.noticeUrl} :
                  {label: agency ? `${agency} 전체` : `선택 판본의 ${authority} 원문`, url: shown.url}],
              }}/></td>
            </tr>;
            })}</tbody>
          </table>
        </div>
      </>}
    </>}
  </details>;
}
