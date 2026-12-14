import type {ChatCompany,ChatSource} from "./disclosure-library";
import {electronicAgmGuideSource} from "./electronic-agm-query.mjs";
import electronicGuide from "./electronic-agm-guide.json";
import {groupAssetEvidence} from "./group-assets";
import {boardCompositionRule,boardSeatScenario,governanceElectionEffectiveOn,governanceElectionLawOn,governanceElectionNoticeOn,governanceFiling,
  governanceFilingDetails,governanceGenderRuleOn,governanceRuleSource} from "./governance-preparation";
import {krxEnglishBylawOn,krxEnglishSource,krxFacilityRule,krxMarketAsset,krxMarketThresholdWon} from "./krx-market-threshold";
import {krxEnglishStage} from "./krx-english-query.mjs";

type AssetPreparationRow = {
  key: "agm"|"board"|"gender"|"voting"|"audit"|"english"|"facility";
  label:string;
  current:string;
  next:string;
  source?:ChatSource;
  check?:ChatSource;
  notice?:ChatSource;
  transition?:ChatSource;
};

function krxAssetBasis({asset,window}: ReturnType<typeof krxMarketAsset>) {
  if (!asset) return `${window.periodEnd} 적용 결산 원문 미확인`;
  const basis = asset.scope === "consolidated" ? "연결" : "개별";
  return `${window.periodEnd} ${basis} 자산 ${asset.display}원`;
}

export function assetThresholdPreparation(company:ChatCompany,asOf:string): AssetPreparationRow[] {
  const {annual,approval} = groupAssetEvidence(company,asOf);
  const filing = governanceFiling(company,asOf);
  const board = filing && boardSeatScenario(filing.board.total,filing.board.independent);
  const governance = filing ? governanceFilingDetails(filing) : [];
  const electionNotice = asOf >= governanceElectionNoticeOn ? governanceRuleSource("electionNotice") : undefined;
  const electionTransition = asOf >= governanceElectionLawOn ? governanceRuleSource("election") : undefined;
  const electionEffective = asOf >= governanceElectionEffectiveOn;
  const english = krxMarketAsset(company,asOf,"english");
  const facility = krxMarketAsset(company,asOf,"facility");
  const englishStage = krxEnglishStage(asOf);
  const hasAgmGuide = asOf >= electronicGuide.announcedOn;
  const hasEnglishNotice = asOf >= krxEnglishBylawOn;
  const englishStatus = english.asset && (english.asset.value < krxMarketThresholdWon ? "2조원 기준 미달" :
    englishStage === "expanded" ? "자산 기준 충족" : "종전 외국인 지분율 요건 확인");
  const facilityRate = facility.asset && (facility.asset.value >= krxMarketThresholdWon ? "5%" : "10%");
  const agmScope = annual ? `2025년 말 별도 자산 ${annual.separate.display}원 · ${approval ? `${approval.date} 결산 승인` : "결산 승인 미확인"}` :
    "2025년 말 별도 자산과 결산 승인 미확인";
  const agmStatus = hasAgmGuide && annual && approval && (annual.separate.valueWon >= krxMarketThresholdWon ? "자산 기준 충족" : "2조원 기준 미달");
  return [
    {key:"agm",label:"전자주총",current:`${agmScope}${agmStatus ? ` · ${agmStatus}` : ""}`,source:annual?.separate.source,
      next:hasAgmGuide ? "첫 기준 충족 별도·개별 결산을 승인하는 정기주총 뒤 첫 주총을 준비합니다. 소집공고에 접속·원격 출석·실시간 표결 방법을 적습니다." :
        "조회일까지 최초 적용 회의를 확인할 법무부 가이드는 미확인입니다.",
      check:hasAgmGuide ? electronicAgmGuideSource("approvalTiming") : undefined},
    {key:"board",label:"이사회",current:filing ? `2026년 3분기 공시 · 독립이사 ${filing.board.independent}명 / 이사 ${filing.board.total}명` :
        "조회일까지 등록된 이사회 구성 원문 미확인",source:governance.find(item=>item.label === "이사회 구성")?.source,
      next:asOf >= "2026-07-23" ? `독립이사 3명 이상 및 과반, 후보추천위원회 구성을 검토합니다.${board ? ` 현재 정원 기준으로 독립이사 최소 ${board.minimum}명입니다.` : ""}` :
        "조회일 이후 독립이사 개정 기준의 적용 시점을 확인합니다.",
      check:asOf >= "2026-07-23" ? boardCompositionRule(asOf) : undefined},
    {key:"gender",label:"이사회 성별",current:filing ? `2026년 3분기 공시 · 등기이사 남 ${filing.executives.men}명·여 ${filing.executives.women}명` :
        "조회일까지 등록된 등기이사 현황 미확인",source:governance.find(item=>item.label === "이사회 성별")?.source,
      next:asOf >= governanceGenderRuleOn ? "최근 사업연도 말 자산 기준을 충족하는 경우, 선임 후 이사회에 두 성이 포함되는지 확인합니다." :
        "조회일에 적용되는 이사회 성별 기준을 확인합니다.",
      check:asOf >= governanceGenderRuleOn ? governanceRuleSource("gender") : undefined},
    {key:"voting",label:"집중투표",current:filing ? "2026년 3분기 공시 · 집중투표제 배제, 전자투표 도입" :
        "조회일까지 등록된 투표제도 원문 미확인",source:governance.find(item=>item.label === "투표제도")?.source,
      next:electionEffective ? "2026년 9월 10일 이후 첫 이사 선임 주총 소집부터 정관 배제 조항을 점검합니다. 두 명 이상 선임 안건의 주주 청구 요건을 확인합니다." :
        electionTransition ? "공포된 개정법의 2026년 9월 10일 시행에 맞춰 정관과 첫 이사 선임 소집공고를 준비합니다." :
          "조회일의 집중투표 규정과 정관상 배제 조항을 확인합니다.",
      notice:electionNotice,transition:electionTransition,check:electionEffective ? governanceRuleSource("cumulative") : undefined},
    {key:"audit",label:"감사위원회",current:filing ? `2026년 3분기보고서의 ${filing.audit.observedOn} 기준 · 감사위원회 미설치, 상근감사 ${filing.audit.standingAuditors}명` :
        "조회일까지 등록된 감사기구 원문 미확인",source:governance.find(item=>item.label === "감사기구")?.source,
      next:electionEffective ? "감사위원회 설치 안건과 감사위원 2명의 분리선임을 준비합니다. 정관상 인원과 의결권 제한을 확인합니다." :
        "조회일의 감사위원회 설치와 분리선임 요건을 확인합니다.",
      notice:electionNotice,check:asOf >= governanceElectionLawOn ? governanceRuleSource("auditElection") : undefined},
    {key:"english",label:"영문공시",current:hasEnglishNotice ? `${krxAssetBasis(english)}${englishStatus ? ` · ${englishStatus}` : ""}` :
        "조회일까지 거래소의 2단계 개정 통보 미확인",
      source:hasEnglishNotice ? english.asset?.source : undefined,
      next:hasEnglishNotice ? "12월 결산법인은 다음 해 5월 1일 적용 결산을 갱신합니다. 지정 공시의 영문 작성과 제출기한을 확인합니다." :
        "거래소 개정 통보가 확인되는 시점에 확대 대상과 제출기한을 대조합니다.",
      check:hasEnglishNotice ? krxEnglishSource("scope") : undefined},
    {key:"facility",label:"신규시설투자",current:`${krxAssetBasis(facility)}${facilityRate ? ` · 자기자본 대비 ${facilityRate} 확인` : ""}`,
      source:facility.asset?.source,next:"대규모법인은 자기자본 대비 5%, 일반법인은 10% 이상을 대조합니다. 국내 12월 결산법인은 다음 해 4월 1일 적용 결산을 갱신합니다.",
      check:krxFacilityRule(asOf)},
  ];
}
