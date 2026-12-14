import raw from "./governance-preparation-evidence.json";
import type {ChatCompany, ChatDetail, ChatSource} from "./disclosure-library";
import {electronicAgmGuideSource} from "./electronic-agm-query.mjs";
import {governanceFields,governancePreparationQuestion,type GovernanceTopic} from "./governance-query.mjs";
export {governanceFiling,governancePreparationQuestion} from "./governance-query.mjs";

type Filing = (typeof raw.companies)[ChatCompany] & {authority?:"DART"|"KIND"};
type Original = {url:string;excerpt:string;xpath:string;sha256:string};
const rules = {
  announced: {label: "법무부 · 2025.07.15 상법 개정 의결", url: "https://www.moj.go.kr/bbs/moj/182/597096/artclView.do"},
  board: {label: "상법 제542조의8 · 독립이사와 후보추천위원회", url: "https://www.law.go.kr/lsLinkCommonInfo.do?chrClsCd=010202&lsJoLnkSeq=1031757345"},
  boardJuly: {label: "상법 제542조의8 · 2026년 7월 23일 시행", url: "https://www.law.go.kr/LSW/lsSideInfoP.do?docCls=jo&joBrNo=08&joNo=0542&lsiSeq=272919&urlMode=lsScJoRltInfoR"},
  boardTransition: {label: "법률 제20991호 부칙 제2조 · 독립이사 경과조치", url: "https://www.law.go.kr/LSW/lsRvsDocListP.do?chrClsCd=010102&lsId=001702#:~:text=" + encodeURIComponent("제2조(독립이사에 관한 경과조치)")},
  gender: {label: "자본시장법 제165조의20 · 이사회 성별 구성", url: "https://www.law.go.kr/법령/자본시장과금융투자업에관한법률/제165조의20"},
  electionNotice: {label: "법무부 · 2025.09.02 상법 개정 의결", url: "https://www.moj.go.kr/bbs/moj/182/598452/artclView.do"},
  election: {label: "법률 제21044호 부칙 · 집중투표 적용례", url: "https://www.law.go.kr/LSW/lsInfoR.do?chrClsCd=010202&efYd=20260910&lsiSeq=273629#:~:text=" + encodeURIComponent("제2조(집중투표에 관한 적용례)")},
  cumulative: {label: "상법 제542조의7 · 집중투표", url: "https://www.law.go.kr/lsLinkCommonInfo.do?chrClsCd=010202&lsJoLnkSeq=1032337667"},
  audit: {label: "상법 제542조의11 · 감사위원회 설치와 구성", url: "https://www.law.go.kr/lsLinkCommonInfo.do?chrClsCd=010202&lsJoLnkSeq=1026974833"},
  auditMembership: {label: "상법 제415조의2 제2항 · 위원 수와 사외이사 비율", url: "https://www.law.go.kr/lsLinkCommonInfo.do?lsJoLnkSeq=1028619175"},
  auditElection: {label: "상법 제542조의12 · 분리선임 및 의결권 제한", url: "https://www.law.go.kr/lsLinkCommonInfo.do?lsJoLnkSeq=1026974751"},
  electronic: electronicAgmGuideSource("approvalTiming"),
} satisfies Record<string, ChatSource>;

export const governanceElectionNoticeOn = "2025-09-02";
export const governanceElectionLawOn = "2025-09-09";
export const governanceElectionEffectiveOn = "2026-09-10";
export const governanceGenderRuleOn = "2022-08-05";
export function governanceRuleSource(key:"gender"|"electionNotice"|"election"|"cumulative"|"auditElection") {
  return rules[key];
}
export function boardCompositionRule(asOf:string) {
  return asOf >= governanceElectionEffectiveOn ? rules.board : rules.boardJuly;
}

export const governanceFilingPublishedOn = raw.publishedOn;
export const governanceEvidenceThrough = raw.reviewedThrough;
export const governanceReportingPeriod = raw.periodEnd;

function exactSource(filing:Filing, {url,excerpt,xpath,sha256}:Original, section:string): ChatSource {
  return {url,excerpt,xpath,sha256,label:`${filing.authority ?? "DART"} ${section} · ${filing.receipt}`};
}

export function boardSeatScenario(total: number, currentIndependent: number) {
  const minimum = Math.max(3, Math.floor(total / 2) + 1);
  return {minimum, gap: Math.max(0, minimum - currentIndependent)};
}

export function governanceFilingDetails(filing: Filing, topics: Set<GovernanceTopic> = new Set(["board", "gender", "voting", "audit"])) {
  const {board, executives, nomination, audit, voting} = filing;
  const result: ChatDetail[] = [];
  if (topics.has("board")) {
    result.push({label: governanceFields.board.label, text: `${raw.periodEnd} 총 ${board.total}명. 사내이사 ${executives.inside}명, 기타비상무이사 ${executives.other}명, 독립이사 ${board.independent}명.`,
      source: exactSource(filing, board, "이사회 인원 원문"), alternative: exactSource(filing, executives, "등기이사 현황 원문 표")});
    result.push({label: governanceFields.nomination.label, text: "공시상 독립이사후보추천위원회 미설치.", source: exactSource(filing, nomination, "위원회 조직 원문")});
  }
  if (topics.has("gender")) result.push({label: governanceFields.executives.label, text: `${raw.periodEnd} 남 ${executives.men}명·여 ${executives.women}명. 임원 현황의 등기이사 행을 집계했습니다.`,
    source: exactSource(filing, executives, "등기이사 성별 원문 표")});
  if (topics.has("voting")) result.push({label: governanceFields.voting.label, text: "2026년 3분기 공시는 집중투표제 배제와 전자투표 도입으로 기재했습니다.",
    source: exactSource(filing, voting, "투표제도 도입여부 원문 행")});
  if (topics.has("audit")) result.push({label: governanceFields.audit.label, text: `${audit.observedOn} 기준 감사위원회 미설치, 상근감사 ${audit.standingAuditors}명.`,
    source: exactSource(filing, audit, "감사기구 원문")});
  return result;
}

type PreparationRequest = NonNullable<ReturnType<typeof governancePreparationQuestion>>;

export function governancePreparationRules(request: PreparationRequest, cutoff: string, filing?: Filing) {
  const {plan, topics, transition, electronic} = request;
  const details: ChatDetail[] = [];
  const sources: ChatSource[] = [];
  if ((plan || transition) && topics.has("board") && cutoff >= "2025-07-15") {
    sources.push(rules.announced);
    if (cutoff >= "2025-07-22") {
      details.push({label: "독립이사 개정과 경과조치", text: "2026-07-23부터 명칭을 독립이사로 바꾸고 일반 상장사의 기준을 4분의 1에서 3분의 1로 높였습니다. 개정법 부칙은 시행 이후 1년 이내 구성요건을 갖추도록 합니다.",
        source: rules.boardTransition});
    }
    if (plan && cutoff >= "2026-07-23") {
      const comparison = filing && boardSeatScenario(filing.board.total, filing.board.independent);
      details.push({label: "2조원 도달 가정 · 이사회", source: boardCompositionRule(cutoff),
        text: "독립이사 3명 이상이면서 이사회 과반이어야 합니다. 독립이사 과반으로 후보추천위원회를 구성하고 추천을 거쳐 주총에 후보를 상정합니다." +
          (comparison && filing ? ` 현재 ${filing.board.total}석을 유지한다면 독립이사 최소 ${comparison.minimum}명으로, 공개된 구성과 ${comparison.gap}명 차이입니다.` : " 공개된 이사회 인원으로 대조할 근거는 미확인입니다.")});
    }
  }
  if (plan && topics.has("gender") && cutoff >= governanceGenderRuleOn) {
    details.push({label: "2조원 도달 가정 · 성별", source: rules.gender,
      text: "대상 회사는 이사 전원이 특정 성으로만 구성되지 않도록 선임 후 명단을 확인하고 공시의 임원 현황을 맞춥니다."});
  }
  if (plan && (topics.has("voting") || topics.has("audit")) && cutoff >= governanceElectionNoticeOn) {
    sources.push(rules.electionNotice);
    if (topics.has("voting") && cutoff >= governanceElectionLawOn) sources.push(rules.election);
    if (topics.has("voting") && cutoff >= governanceElectionEffectiveOn) {
      details.push({label: "2조원 도달 가정 · 집중투표", source: rules.cumulative,
        text: "대상 회사에서 2026-09-10 이후 최초 이사 선임 주총 소집부터 정관으로 집중투표를 배제할 수 없습니다. 이사 2명 이상 선임 안건에서 의결권 있는 발행주식 1% 이상 주주의 서면·전자문서 청구를 확인합니다. 정기주총의 6주 기한은 직전 연도 정기주총일에 해당하는 날을 기준으로 계산합니다."});
    }
    if (topics.has("audit")) {
      if (cutoff >= governanceElectionEffectiveOn) {
        details.push({label: "2조원 도달 가정 · 감사위원회 설치", source: rules.audit,
          text: "감사위원회를 이사 3명 이상으로 구성하고 그중 3분의 2 이상을 독립이사로 둡니다. 회계·재무 전문가 1명 이상과 독립이사인 대표를 확인합니다.", alternative: rules.auditMembership});
        details.push({label: "주총의 감사위원 선임 안건", source: rules.auditElection,
          text: "위원이 될 이사 2명 분리선임을 준비합니다. 정관에서 3명 이상으로 정한 경우 그 인원을 적용합니다. 최대주주와 특수관계인 합산 의결권 3% 제한과 정관상 더 낮은 기준을 산정표에서 확인합니다."});
      } else if (cutoff >= governanceElectionLawOn) {
        details.push({label: "분리선임 시행 전", source: rules.auditElection,
          text: "조회일에는 종전 1명 분리선임 기준을 확인합니다. 공포된 개정법은 2026-09-10부터 2명으로 확대합니다. 정관상 별도 인원도 확인합니다."});
      }
    }
  }
  if (electronic && cutoff >= "2026-11-25") details.push({label: "전자주주총회", source: rules.electronic,
    text: "전자투표 도입은 투표제도 공개 항목입니다. 전자주주총회는 원격 출석과 의사진행·결의의 실시간 참여를 포함합니다." + (plan
      ? " 2027-01-01 제도 시행 후, 법무부는 처음 2조원에 도달한 별도·개별 결산을 승인한 정기주총 뒤 첫 주총부터 적용하도록 안내합니다." : "")});
  return {details, sources};
}
