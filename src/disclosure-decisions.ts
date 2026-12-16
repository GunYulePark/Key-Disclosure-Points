import type {ChatDetail, ChatEvidence, ChatSource, TreasuryComparison, chatQuery} from "./disclosure-library";
import {ckdCpReviewDetails} from "./ckd-cp-review";
import {asksForLaterCorrectionEvidence, correctionComparisonStatus} from "./correction-conflict";
import {matchesCorrectionField} from "./correction-reference-cases";
import {annualApprovalDate} from "./disclosure-cutoff";
import {datedDisclosureEvidence, electronicMeetingRule, governanceRevision, mergerTransition} from "./disclosure-versions";
import {nextAnnualDividendReference} from "./governance-dates";
import {hasOutsideCorpusIssuer} from "./disclosure-query-base.mjs";
import governance from "./governance-krx.json";
import indicators from "./governance-indicators.json";
import dividendEvidence from "./dividend-evidence.json";
import {annualDividendDetails} from "./dividend-review";
import {agmCharterDetails, charterEvidence} from "./agm-charter";
import {meetingNoticeDetails} from "./agm-meeting-notice";
import {treasuryExerciseDetails} from "./treasury-exercise";
import {assetEditionDetails, assetStatementDetails, groupAssetCheckedThrough, groupAssetCompanies, groupAssetEvidence,
  type AssetEditionComparison} from "./group-assets";
import {electronicMeetingThresholdWon} from "./ckd-asset-review";
import {assetThresholdPreparation} from "./asset-threshold-preparation";
import {wonAmount} from "./milestone-review";
import {krxEnglishAdoption, krxEnglishApprovedOn, krxEnglishBylawOn, krxEnglishDeadlines,
  krxEnglishNotice, krxEnglishProposal, krxEnglishSource, krxEnglishTransitionText, krxFacilityRule,
  krxFinalEnglishRule, krxMarketAsset, krxMarketThresholdThrough, krxMarketThresholdWon, krxReportedEnglish} from "./krx-market-threshold";
import {krxEnglishFields,krxEnglishOutsideScope,krxEnglishStage,krxEnglishThirdStage} from "./krx-english-query.mjs";
import {englishAgmReview} from "./kind-english-agm-review";
import {agmVoteAdoption, agmVoteAnnounced, agmVoteCheckedThrough, agmVoteDecided, agmVoteDetails, agmVoteEffective, agmVoteProposal, agmVoteRule} from "./agm-vote";
import {governanceEvidenceThrough,governanceFilingDetails,governancePreparationRules} from "./governance-preparation";
import {governanceCompanyForReceipt,governanceSelection} from "./governance-query.mjs";
import {treasuryRatioCheckedThrough, treasuryRatioDetails} from "./treasury-ratio";
import {compensationCheckedThrough, compensationDetails, compensationRuleDetails, compensationRuleSources} from "./compensation-review";
import {treasuryTransitionReview, treasuryTransitionRule, treasuryTransitionThrough} from "./treasury-transition";
import {ckd510FilingDecision, ckd510ReviewedThrough} from "./ckd510-filing-review";
import {ckdTreasuryAttachmentDetails, ckdTreasuryInitialDetails} from "./treasury-correction-receipts";
import {kyongboCourtDetails, kyongboCourtTimeline, kyongboInstitutionDetails, kyongboSuspensionAvailable, kyongboSuspensionCorrectionDetails,
  kyongboSuspensionDetails, kyongboSuspensionReport} from "./kyongbo-suspension-status";
import {matchesRevisionPublication, revisionPublicationScope} from "./revision-query-base.mjs";
import {kyongboInstitutionCanCompare} from "./kyongbo-court-query.mjs";
import {kyongboTradingDetails} from "./kyongbo-trading-status";
import {kyongboFacilityFundingDetails} from "./kyongbo-facility-funding";
import {asksForKyongboConstruction} from "./kyongbo-facility-query.mjs";
import {asksForActualTreasuryApproval,treasuryProcedureDetails,treasuryProcedureQuestion} from "./treasury-procedure";
import {treasuryApprovalDetails} from "./treasury-approval";
import {publicEventCheckedThrough, publicEventDetails} from "./public-event-review";
import {electronicAgmAssetLookup, electronicAgmConveningDecree, electronicAgmDecree, electronicAgmGuideAnnouncement, electronicAgmGuideSource,
  type ElectronicAgmField, type ElectronicAgmQuery} from "./electronic-agm-query.mjs";
import electronicGuide from "./electronic-agm-guide.json";
import {ownershipReviewThrough, reviewOwnershipTransfer, type OwnershipCaseReview} from "./ownership-review";
import {runTreasuryWorkflow} from "./treasury-review-workflow";

export type DisclosureDecision = {
  title: string;
  details: ChatDetail[];
  evidenceIds: string[];
  ruleSources?: ChatSource[];
  receiptChoices?: {receipt: string; publishedOn: string; publishedAt?: string; title?: string; compareTo?: string}[];
  editionComparison?: AssetEditionComparison;
  governanceComparison?: {before:string; after:string};
  treasuryComparison?: TreasuryComparison;
  treasuryWorkflow?: ReturnType<typeof runTreasuryWorkflow>;
  ownershipCase?: OwnershipCaseReview;
  level: "priority" | "review";
};

type Query = ReturnType<typeof chatQuery>;
const assetApproximation = new Intl.NumberFormat("ko-KR", {maximumFractionDigits: 2});

function exactEok(value: bigint) {
  const unit = 100_000_000n;
  const fraction = (value % unit).toString().padStart(8, "0").replace(/0+$/u, "");
  return (value / unit).toLocaleString("ko-KR") + (fraction ? "." + fraction : "");
}

function krxEnglishRuleDetails(asOf: string, text: string): ChatDetail[] {
  if (asOf < krxEnglishApprovedOn) return [{label: "개정 의결", text: "조회 기준일까지 개정 의결 원문은 미확인입니다."}];
  const stage = krxEnglishStage(asOf);
  const adopted = asOf >= krxEnglishBylawOn;
  const fields = krxEnglishFields(text,asOf);
  const details: ChatDetail[] = [{label: "의무 범위", text: stage === "expanded"
    ? "2026-05-01부터 자산 2조원 이상 코스피 상장사의 주요경영사항·공정공시·조회공시 등 시행세칙에 열거된 항목에 적용합니다."
    : stage === "agm" ? "주주총회 결의 영문공시는 2026-03-01부터 적용합니다. 확대 항목은 2026-05-01부터 적용합니다."
    : "조회일에는 종전 1단계가 적용됩니다. 주주총회 결의는 2026-03-01, 확대 항목은 2026-05-01부터 시행됩니다.",
    source: adopted ? krxEnglishSource("implementation") : krxEnglishAdoption}];
  if (!adopted) return [...details, {label: "거래소 개정 통보", text: "조회 기준일까지 거래소 통보 원문은 미확인입니다."}];
  details.push({label: "공시규정상 대상", text: "2026년 5월 확대 기준은 코스피 상장법인의 최근 사업연도 말 자산총액 2조원 이상입니다.", source: krxEnglishSource("threshold")});
  details.push({label: "결산 적용과 공시 항목", text: "12월 결산법인은 다음 해 5월 1일부터 해당 결산을 적용합니다. 공시 항목은 시행세칙 제18조의4 제3항에서 확인합니다.", source: krxEnglishSource("scope")});
  if (fields.includes("transition")) {
    details.push({label: "3~4월 경과규정", text: krxEnglishTransitionText, source: krxEnglishSource("transitionEligibility"),
      alternative: krxEnglishSource("transition")});
  }
  if (fields.includes("deadline")) {
    details.push({label: "5월 확대 이후 제출기한", text: krxEnglishDeadlines, source: krxEnglishSource("deadline")});
  }
  return details;
}

function krxMarketDecision(query: Query): DisclosureDecision | undefined {
  const topic = query.krxMarketReview;
  if (!topic || query.cutoff.state === "invalid" || query.cutoff.state === "ambiguous") return;
  const result = (title: string, details: ChatDetail[], ruleSources: ChatSource[] = []): DisclosureDecision =>
    ({title, details, level: "review", evidenceIds: [], ruleSources});
  if (query.externalCompanies.length || topic === "english" && krxEnglishOutsideScope(query.cutoff.text) ||
      query.companies.length > 1 || topic === "facility" && !query.companies.length) return result("미확인 · 제출회사 범위 확인", [
    {label: "조회 범위", text: "대상 회사 한 곳을 지정해 주세요. 종근당·종근당홀딩스·경보제약의 확인된 결산과 공시를 조회합니다."},
  ]);
  const [company] = query.companies;
  const asOf = query.cutoff.state === "dated" ? query.cutoff.date : krxMarketThresholdThrough;
  const text = query.cutoff.text;
  if (topic === "english" && asOf < krxEnglishApprovedOn && /2\s*단계|의결|확정/u.test(text)) {
    return result("미확인 · 2단계 개정 의결", [{label: "조회 기준일", text: "조회 기준일까지 개정 의결 원문은 미확인입니다."}],
      asOf >= "2025-11-17" ? [krxEnglishProposal] : []);
  }
  if (topic === "english" && krxEnglishThirdStage(text)) {
    return result("3단계 영문공시 · 시행 판본 미확인", [{label: "발표된 계획", text: asOf >= krxEnglishApprovedOn
      ? "금융위원회는 2027년 3월 전체 코스피 확대를 추진할 계획이라고 밝혔습니다. 확인 범위에서 최종 시행 판본과 세부 적용일은 미확인입니다."
      : "조회 기준일까지 2027년 3월 확대에 대한 의결 자료는 미확인입니다."}],
      asOf >= krxEnglishApprovedOn ? [krxEnglishAdoption] : []);
  }
  const rules = topic === "facility" ? [krxFacilityRule(asOf)] : [
    ...(asOf >= krxEnglishApprovedOn ? [krxEnglishAdoption] : asOf >= "2025-11-17" ? [krxEnglishProposal] : []),
    ...(asOf >= krxEnglishBylawOn ? [krxEnglishNotice, krxFinalEnglishRule] : []),
  ];
  if (!company) return result("거래소 영문공시 · 개정과 적용 시점", krxEnglishRuleDetails(asOf, text), rules);
  const englishMeeting = query.englishAgm && topic === "english" ? englishAgmReview(text,query.companies,query.receipts,asOf) : [];
  const {window, asset} = krxMarketAsset(company, asOf, topic);
  const specifiedFiscalYear = /\b(20\d{2})\s*년\s*(?:사업연도\s*)?(?:말|결산)/u.exec(text)?.[1];
  if (specifiedFiscalYear && window.periodEnd.slice(0, 4) !== specifiedFiscalYear) {
    return result("미확인 · 요청한 결산의 적용", [{label: "결산기", text: `${specifiedFiscalYear}년 말 수치는 이 조회일에 적용되는 결산 원문으로 미확인입니다. 조회일의 규정상 결산은 ${window.periodEnd}입니다.`}], rules);
  }
  const actual = asset && asOf <= krxMarketThresholdThrough;
  if (!actual || !asset) return result("미확인 · 적용 결산의 원문 부족", [{label: "결산기", text: window.periodEnd},
    ...(topic === "english" ? krxEnglishRuleDetails(asOf,text) : []),...englishMeeting], rules);
  const large = asset.value >= krxMarketThresholdWon;
  const scope = asset.scope === "consolidated" ? "연결" : "개별";
  const details: ChatDetail[] = [{label: `적용 결산 · ${scope} 자산총계`, source: asset.source,
    text: `${window.periodEnd} ${asset.display}원. ${window.appliesFrom}부터 적용하는 결산이며 2조원 기준에 ${large ? "해당합니다." : "미달합니다."}`}];
  if (asset.noConsolidated) details.push({label: "연결재무제표", text: "공시상 해당사항 없음", source: asset.noConsolidated});
  if (topic === "facility") {
    details.push({label: "자기자본 대비 투자금액", text: `신규시설투자의 공시 기준은 일반법인 10% 이상, 대규모법인 5% 이상입니다. 이 결산에서는 ${large ? "5%" : "10%"} 기준을 검토합니다.`});
    return result("신규시설투자 · 대규모법인 기준", details, rules);
  }
  if (asOf >= krxEnglishApprovedOn) details.push(...krxEnglishRuleDetails(asOf, text));
  const report = krxReportedEnglish(company, asOf);
  if (report) details.push({label: "실제 영문공시 기록", text: `${report.publishedOn} 기업지배구조보고서의 영문공시 비율은 ${report.ratio}%입니다. ${report.detail}`, source: report.source});
  return result("거래소 영문공시 · 적용 결산과 실제 제출", [...details,...englishMeeting], rules);
}

function mergerDecision(query: Query, sources: ChatEvidence[]): DisclosureDecision | undefined {
  if (!query.knowledgeDate || !query.resolution || !/합병/u.test(query.cutoff.text)) return;
  const current = query.resolution >= mergerTransition.effectiveOn;
  const rule = sources.find(item => current
    ? item.id.startsWith("merger-final-")
    : item.id === "merger-prior-form" || item.id.startsWith("merger-old-"));
  const filed = sources.find(item => item.id.startsWith("merger-observed-") &&
    (!query.observedResolution || item.text.includes(query.observedResolution)));
  if (query.observedResolution && query.observedResolution !== query.resolution) {
    return {title: "이사회 결의일 대조 필요", level: "review", evidenceIds: filed ? [filed.id] : [],
      details: [{label: "결의일", text: "질문에 제시된 " + query.resolution + "과 공개된 " + query.observedResolution
        + "이 다릅니다. 적용 판본을 정하기 전에 어느 결의에 관한 질문인지 확인하세요."}]};
  }
  if (!rule) return;
  const transitionAvailable = query.knowledgeDate >= mergerTransition.availableOn;
  const eventLabel = query.observedResolution ? "공시에서 확인한 결의일" : "질문에 제시된 결의일";
  const timing = current ? " 개정 공정가액 규정의 시행일 당일 또는 이후입니다."
    : transitionAvailable ? " 개정 공정가액 규정 시행 전의 결의이므로 종전 판본을 적용합니다."
    : " 기준일까지 확인 가능한 종전 합병 규정을 적용합니다.";
  const details = [{label: eventLabel, text: query.resolution + "." + timing}];
  if (filed?.action && query.observedResolution) details.push({label: "공시 점검", text: filed.action});
  return {
    title: current ? "합병 적용 판본 · 개정 기준" : "합병 적용 판본 · 종전 기준",
    level: query.observedResolution ? "priority" : "review",
    details, evidenceIds: filed && query.observedResolution ? [rule.id, filed.id] : [rule.id],
  };
}

function scenarioAssets(text: string) {
  const mark = /가정상|가정하면|가정하여|가정으로|가정[:：]/u.exec(text);
  const scenario = mark ? text.slice(mark.index + mark[0].length) : text;
  if (!mark && !/라면|다면|경우/u.test(scenario)) return undefined;
  const matches = [...scenario.matchAll(
    /(?:별도|개별)\s*(?:(?:확정|결산)\s*){0,2}자산(?:총액)?\s*(?:이|은|는|[:=])?\s*(?:처음(?:으로)?\s*|최초로?\s*)?(?:(?<trillion>[\d,]+(?:\.\d{1,12})?)\s*조(?:\s*(?<remainder>[\d,]+(?:\.\d{1,12})?)\s*억)?|(?<eok>[\d,]+(?:\.\d{1,12})?)\s*억|(?<won>[\d,]+)\s*원)\s*원?/gu
  )];
  if (matches.length !== 1) return {state: "incomplete" as const};
  const [match] = matches;
  const {trillion, remainder, eok, won} = match.groups!;
  const trailing = scenario.slice(match.index + match[0].length);
  if (/^\s*(?:이상|이하|초과|미만|[~～+\-]|(?:에서|내지|또는|이나|과|와|부터)\s*\d)/u.test(trailing)) {
    return {state: "incomplete" as const};
  }
  const fiscalEnds = [...new Set([...scenario.matchAll(/(20\d{2})\s*년\s*(?:연도\s*)?(?:결산|말)/gu)]
    .map(([, year]) => year + "-12-31"))];
  if (fiscalEnds.length > 1 || (!fiscalEnds.length && !/사업연도\s*말|연말|별도\s*(?:확정\s*)?결산\s*자산/u.test(scenario))) {
    return {state: "incomplete" as const};
  }
  const primary = trillion !== undefined ? wonAmount(trillion, "조") : eok !== undefined ? wonAmount(eok, "억") : wonAmount(won, "원");
  const extra = remainder !== undefined ? wonAmount(remainder, "억") : 0n;
  if (primary === null || extra === null || primary + extra <= 0n) return {state: "incomplete" as const};
  const approval = annualApprovalDate(scenario);
  const fiscalEnd = fiscalEnds[0];
  const approvalOn = approval && (!fiscalEnd || approval > fiscalEnd) ? approval : undefined;
  const firstCrossing = /처음|최초/u.test(match[0]);
  return {state: "identified" as const, assetWon: primary + extra, approvalOn, firstCrossing};
}

function meetingDecision(query: Query, sources: ChatEvidence[]): DisclosureDecision | undefined {
  if (!query.topics.has("electronic-meeting") || !query.knowledgeDate || query.companies.length !== 1) return;
  const [company] = query.companies;
  const asset = sources.find(item => item.id === "assets-dated-" + company);
  const rule = sources.find(item => item.id === "electronic-meeting-first-agm");
  const enacted = sources.find(item => item.id === "electronic-meeting-act");
  const {annual, approval, quarter} = groupAssetEvidence(company, query.knowledgeDate);
  if (!asset || !annual || !rule && !enacted) return;
  const evidenceIds = [asset.id, (rule ?? enacted)!.id];
  const detailActual = {label: "2025년 말 별도 자산", source: annual.separate.source,
    text: `${annual.separate.display}원(약 ${assetApproximation.format(Number(annual.separate.valueWon) / 100_000_000)}억 원). ` +
      (approval ? `재무제표는 ${approval.date} 정기주총에서 승인했습니다.` : "확정 결산의 승인 원문은 미확인입니다.")};
  if (!rule) return {title: "전자주총 · 시행령의 대상과 시행일", details: [detailActual,
    {label: "최초 적용 회의", text: "조회 기준일에 확인한 시행령은 자산 2조 원 기준을 제시합니다. 결산 적용 범위와 최초 적용 회의에 관한 실무 가이드는 미확인입니다."}],
    evidenceIds, level: "review"};
  const scenario = scenarioAssets(query.cutoff.text);
  if (!scenario) {
    const details: ChatDetail[] = [detailActual];
    if (approval) details.push({label: "정기주총 승인", source: approval.evidence,
      text: approval.date + " 재무제표 승인. 확인된 결산의 별도 자산은 전자주총의 2조원 기준에 " +
        (annual.separate.valueWon >= electronicMeetingThresholdWon ? "해당합니다." : "미달합니다.")});
    if (quarter && (!query.electronicAgm || query.electronicAgm.quarter)) details.push({label: "2026년 3분기 별도 자산",
      text: `${quarter.separate.display}원 · 결산 전 준비 수치`, source: quarter.separate.source});
    if (/연결/u.test(query.cutoff.text)) {
      if (annual.consolidated) details.push({label: "2025년 말 연결 자산",
        text: `${annual.consolidated.display}원 · 법무부는 전자주총 의무 판단에 별도·개별 자산을 사용하도록 안내합니다.`, source: annual.consolidated.source});
      else if (annual.noConsolidated) details.push({label: "2025년 연결재무제표", text: "공시 기재 해당사항 없음", source: annual.noConsolidated});
    }
    details.push({label: "2026년 말 결산", text: "미확인 · 확인된 결산 자산과 해당 정기주총 승인 원문이 필요합니다."});
    return {title: "전자주총 의무 · 다음 확정 결산 확인", details, evidenceIds, level: "review"};
  }
  if (scenario.state === "incomplete") {
    return {title: "전자주총 가정 확인 · 별도 결산 자산 필요", details: [detailActual,
      {label: "가정 입력", text: "사업연도 말 별도·개별 확정 자산을 금액 하나로 적고, 해당 결산을 승인할 정기주총일을 알려주세요."}],
      evidenceIds, level: "review"};
  }
  const scenarioAmount = `별도 확정 자산 ${exactEok(scenario.assetWon)}억 원` +
    (scenario.assetWon % 100_000_000n ? `(${scenario.assetWon.toLocaleString("ko-KR")}원)` : "");
  if (scenario.assetWon < electronicMeetingThresholdWon) {
    return {title: "전자주총 가정 · 자산 2조 원 기준 미달", details: [detailActual,
      {label: "질문 속 가정", text: scenarioAmount + "은 이 결산의 법정 자산 기준에 미달합니다."}],
      evidenceIds, level: "review"};
  }
  if (!scenario.approvalOn || !scenario.firstCrossing) {
    return {title: "전자주총 가정 · 최초 적용 주총 확인 필요", details: [detailActual, {label: "질문 속 가정",
      text: scenarioAmount + "으로 자산 기준을 충족합니다. 처음 기준을 충족한 결산인지와 그 결산의 승인 정기주총일을 확인하세요."}],
      evidenceIds, level: "review"};
  }
  const firstMeeting = scenario.approvalOn < electronicMeetingRule.effectiveOn
    ? "제도 시행일인 " + electronicMeetingRule.effectiveOn + "부터, 그 결산 승인 이후 처음 열리는 주총이 적용 대상입니다."
    : scenario.approvalOn + " 정기주총에서 결산을 승인하면 그 이후 첫 임시 또는 정기주총부터 적용됩니다.";
  return {title: "전자주총 가정 · 결산 승인 후 첫 주총부터", level: "review", evidenceIds, details: [
    detailActual, {label: "질문 속 가정", text: scenarioAmount + "으로 처음 2조 원에 도달하고 " + firstMeeting},
    {label: "준비", text: "최초 적용 회의의 소집공고와 원격 출석·질의·표결, 장애 대응을 준비하세요."},
  ]};
}

function electronicAgmRuleDetails(request: ElectronicAgmQuery, asOf: string): ChatDetail[] {
  if (asOf < electronicGuide.decreePublishedOn) return [{label:"공포된 최종 시행령",text:"조회일까지 최종 시행령 공포 원문은 미확인입니다."}];
  const statutes: ChatDetail[] = [];
  if (request.fields.some(field => field !== "conveningNotice")) statutes.push({label:"시행령 공포와 시행",
    text:`상법 시행령의 ${electronicGuide.decreePublishedOn} 공포판은 최근 사업연도 말 자산총액 2조원 이상 상장회사를 대상으로 정했습니다. 시행일은 ${electronicGuide.effectiveOn}입니다.`,source:electronicAgmDecree});
  if (request.fields.includes("conveningNotice")) statutes.push({label:"시행령 소집통지 기재사항",
    text:`${electronicGuide.decreePublishedOn} 공포한 상법 시행령 제42조의5는 전자주총 소집통지의 여섯 사항을 정했습니다. 시행일은 ${electronicGuide.effectiveOn}입니다.`,source:electronicAgmConveningDecree});
  if (asOf < electronicGuide.announcedOn) return [...statutes,{label:"법무부 실무 해석",text:"조회일까지 법무부의 전자주주총회 가이드 공개는 미확인입니다."}];
  const summaries: Record<ElectronicAgmField,string> = {
    assetBasis:"법무부 가이드는 전자주총 의무의 2조원 기준에 상장회사 별도·개별 재무제표를 사용하도록 안내합니다.",
    approvalTiming:"처음 2조원에 도달한 결산을 승인하는 정기주총 이후 첫 임시 또는 정기주총이 최초 적용 대상이라는 법무부 해석입니다.",
    structuralChange:"법무부는 사업연도 중 합병·분할로 자산이 변동한 경우 직전 결산기말을 기준으로 안내합니다. 전년도 말에 2조원 이상인 회사가 신규상장하면 상장 후 바로 의무가 생긴다는 해석도 담고 있습니다.",
    conveningNotice:"전자 개최 사실, 출석 방법과 시행령의 여섯 기재사항을 안내합니다. 사전 접수와 질의·발언 제한을 두는 경우에는 해당 절차와 기준을 기재합니다.",
  };
  return [{label:"법무부 가이드 공개",text:`${electronicGuide.announcedOn}에 법무부가 실무 가이드를 공개했습니다.`,source:electronicAgmGuideAnnouncement},
    ...statutes,...request.fields.map(field => ({label:electronicGuide.sections[field].label,text:summaries[field],source:electronicAgmGuideSource(field)}))];
}

function electronicAgmDecision(query: Query, sources: ChatEvidence[]): DisclosureDecision | undefined {
  if (!query.electronicAgm || query.cutoff.state !== "dated" && query.cutoff.state !== "none") return;
  if (query.externalCompanies.length || hasOutsideCorpusIssuer(query.cutoff.text)) return {title:"미확인 · 지정 회사의 전자주총 근거",details:[{
    label:"지정 회사와 결산",text:"지정 회사의 결산 원문과 전자주총 의무는 미확인입니다.",
  }],level:"review",evidenceIds:[]};
  const request = query.electronicAgm;
  const asOf = query.knowledgeDate ?? groupAssetCheckedThrough;
  const rules = electronicAgmRuleDetails(request,asOf);
  const useCase = request.actual && query.companies.length === 1 && !request.authority &&
    (!request.fiscalYears.some(year => year !== "2025") || request.hypothetical) && !request.fields.includes("conveningNotice");
  const existing = useCase ? meetingDecision(query,sources) : undefined;
  if (existing) return {...existing,details:[...existing.details,...rules]};
  const lookup = electronicAgmAssetLookup(request,asOf);
  const actual = request.actual ? query.companies.flatMap(company => {
    const {details} = assetStatementDetails(company,lookup,asOf,[]);
    return details.map(row => ({...row,label:query.companies.length > 1 ? `${groupAssetCompanies[company]} · ${row.label}` : row.label}));
  }) : [];
  return {title:"전자주총 적용 · 결산 원문과 법무부 안내",level:"review",evidenceIds:[],details:[...rules,...actual]};
}

function dividendDecision(query: Query, sources: ChatEvidence[]): DisclosureDecision | undefined {
  if (!query.topics.has("dividend") || !query.knowledgeDate || query.companies.length !== 1) return;
  const [company] = query.companies;
  const text = query.cutoff.text;
  const requestedReport = /\b(20\d{2})\s*년(?:도)?\s*(?:(?:제출|공시)(?:한|분)?\s*)?(?:기업\s*)?지배구조\s*보고서/u.exec(text)?.[1];
  if (requestedReport && Number(requestedReport) !== indicators.submissionYear) return;
  const filed = sources.find(item => item.id === "governance-ox-" + company);
  const rule = sources.find(item => item.id === "governance-current-dividend" || item.id === "governance-prior-dividend");
  const indicator = indicators.rows.find(row => row.label === "현금배당 예측가능성 제공")?.values[company];
  if (!filed?.date || !rule || !indicator) return;
  const details = [{label: "공시된 핵심지표", text: filed.date + " 제출본의 현금배당 예측가능성은 " + indicator + "입니다."}];
  const evidenceIds = [filed.id, rule.id];
  const dividend = sources.find(item => item.id === "dividend-dated-" + company);
  const verified = dividendEvidence.find(item => item.id === company);
  const procedure = verified?.governance.procedure;
  if (procedure && dividend && verified.dividend.confirmedOn <= query.knowledgeDate) {
    const paid = verified.dividend;
    details.push({label: "정관과 실제 배당 절차",
      text: procedure.location + "의 정관 반영은 " + (procedure.charterReflected ? "Y" : "N")
        + ", 실제 시행은 " + (procedure.implemented ? "Y" : "N") + "입니다. 배당기준일은 "
        + paid.recordDate + ", 배당결정 공시일은 " + paid.disclosedOn + "입니다."});
    evidenceIds.push(dividend.id);
  }
  if (filed.date < governanceRevision.effectiveOn && rule.id === "governance-current-dividend") {
    details.push({label: "기존 보고서의 정정",
      text: "6주 전 공시 항목은 " + governanceRevision.effectiveOn + " 이후 제출분부터 적용합니다. 이 개정 항목만으로 기존 제출본을 정정할 사유가 없습니다. 당시 기준의 중요 누락·오기는 별도로 점검하세요."});
    if (dividend && governance.pastAgmOn <= query.knowledgeDate) {
      const due = nextAnnualDividendReference(governance.pastAgmOn);
      const timing = query.knowledgeDate <= due ? "까지의 실제 배당결정 공시 여부를 기록하고" : "까지 공시했는지 해당 공시 이력을 확인하고";
      details.push({label: "2027년 제출 준비", text: due + timing + " 표 1-4-1에 예측가능성 제공일을 기재하세요."});
      if (!evidenceIds.includes(dividend.id)) evidenceIds.push(dividend.id);
    }
  }
  return {title: "현금배당 예측가능성 · " + indicator, level: "priority", details, evidenceIds};
}

function dividendRecordDecision(query: Query, sources: ChatEvidence[]): DisclosureDecision | undefined {
  if (!query.dividendRecord) return;
  const evidenceIds = sources.map(item => item.id);
  const yearEndExample = sources.find(item => item.id === "dividend-record-hold-december");
  const payoutExample = sources.find(item => item.id === "dividend-record-hold-example");
  if (!sources.some(item => item.id === "dividend-record-disclosures")) {
    if (!yearEndExample) return;
    const details = [{label: "12월 사전 안내와 의결권 기준일", text: yearEndExample.text}];
    if (payoutExample) details.push({label: "2월 배당 관련 공시", text: payoutExample.text});
    return {title: "종근당홀딩스 · 해당 날짜까지 확인된 공시", level: "review", details, evidenceIds};
  }
  const details = [
    {label: "12월 사전 안내 · 자율공시", text: "배당기준일을 결산기말 이후로 운영해 투자자 혼선이 예상되면 12월 중순에 「기타경영사항(자율공시)」로 변경 절차를 미리 알리는 일정을 검토하세요. 배당기준일이 미정이면 이사회에서 추후 결정할 예정임을 쓰고, 연말 보유만으로 배당받는다는 오해를 막으세요."},
    {label: "12월 주총 의결권 기준일 · 거래소 신고", text: "정기주총 의결권 기준일과 명부폐쇄 여부를 정관에서 확인하고 「주주명부폐쇄기간 또는 기준일 설정」을 별도로 챙기세요. 기준일·폐쇄에 관한 결의나 결정이 있으면 지체 없이 신고합니다. 12월 31일을 의결권 기준일로 운영하면 배당기준일과 구분해 연말 일정을 잡으세요."},
    {label: "기준일 결정", text: "이사회가 새 배당기준일을 확정하면 결정 당일 「현금·현물배당을 위한 주주명부폐쇄(기준일) 결정」을 공시하세요. 기준일, 권리주주 확정 목적, 결의일과 정관 근거를 기재합니다."},
    {label: "기준일 공고", text: "상법 제354조 제4항에 따라 기준일 2주 전에 정관이 정한 방법으로 공고하세요. 정관이 특정일을 직접 정했다면 기준일 결정공시와 별도 공고에 예외가 적용됩니다. 다른 날로 옮기려면 먼저 정관 개정 필요성을 확인하세요."},
    {label: "배당액 결정", text: "이사회가 배당액 또는 주총에 상정할 배당안을 결정한 날 「현금·현물배당 결정」을 공시하세요. 주당 배당금·총액·기준일과 주총 승인 예정 여부를 기재하고, 주총에 상정하는 경우 「주주총회소집결의」에 의안을, 「정기주주총회결과」에 승인 결과를 기재하세요."},
    {label: "이미 공시한 날짜를 바꾸는 경우", text: "기존 기준일이 지났는지 확인하고, 기존 공시·공고에 적힌 날짜를 새 결의일·기준일·변경 사유와 대조하세요. 관련 공시의 정정과 새 기준일 2주 전 공고를 함께 검토하세요."},
  ];
  if (sources.some(item => item.id === "governance-current-dividend")) {
    details.push({label: "지배구조 핵심지표", text: "배당액을 기준일 전에 공개했는지 실제 공시로 O/X를 판단하세요. 주총 6주 전 공시 여부는 세부원칙 1-4에 따로 기재합니다."});
  }
  return {title: "유가증권시장 결산 현금배당 · 기준일 변경 시 공시", level: "review", details, evidenceIds};
}

export function referenceCorrectionDecision(query: Query, receipt: string, evidence?: ChatEvidence): DisclosureDecision {
  const exact = evidence?.id === receipt && evidence.correctionChanges?.length ? evidence : undefined;
  const changes = exact?.correctionChanges ?? [];
  const missing = query.correctionFields.filter(field => !changes.some(change => matchesCorrectionField(change, field)))
    .map(({label}) => ({label, text: "미확인 · 지정 판본의 정정표에서 이 변경을 확인할 수 없습니다."}));
  if (!exact) {
    return {title: "미확인 · " + receipt + " 변경 근거 부족", level: "review", evidenceIds: [], details: missing};
  }
  return {title: exact.title + " · " + receipt, level: "review", evidenceIds: [receipt], details: [...changes, ...missing]};
}

export function reviewDisclosureDecision(query: Query, sources: ChatEvidence[]): DisclosureDecision | undefined {
  if (query.treasuryWorkflow) {
    const workflow = runTreasuryWorkflow(query.treasuryWorkflow);
    return {title:workflow.title,details:workflow.details,level:"review",evidenceIds:[],treasuryWorkflow:workflow};
  }
  if (query.ownershipTransfer) {
    if (query.cutoff.state !== "dated" && query.cutoff.state !== "none") return;
    return {...reviewOwnershipTransfer({text:query.cutoff.text, companies:query.companies, receipts:query.receipts,
      outside:Boolean(query.externalCompanies.length), asOf:query.cutoff.state === "dated" ? query.cutoff.date : ownershipReviewThrough}),
      level:"review", evidenceIds:[]};
  }
  if (query.cpReview) {
    if (query.cutoff.state !== "dated" && query.cutoff.state !== "none") return;
    return {...ckdCpReviewDetails({text:query.cutoff.text, companies:query.companies,
      outsideCompany:Boolean(query.externalCompanies.length), receipts:query.receipts, asOf:query.knowledgeDate}),
      level:"review",evidenceIds:[]};
  }
  if (query.kindTreasury) {
    const {selected,choices,rows} = query.kindTreasury;
    if (choices.length) return {title:"당시 공개된 KIND 정정본",level:"review",evidenceIds:[],details:[],
      receiptChoices:choices.map(({receipt,publishedOn,publishedAt}) => ({receipt,publishedOn,publishedAt,title:"KIND"}))};
    if (!selected) return {title:"미확인 · 지정한 시점의 KIND 정정본",level:"review",evidenceIds:[],
      details:[{label:"원문 공개 여부",text:"조회 조건에서 해당 KIND 정정본은 미확인입니다."}]};
    return {title:`KIND 정정본 · ${selected.receipt}`,level:"review",evidenceIds:[],details:[
      {label:"KIND 공개 시각",text:`${selected.publishedOn} ${selected.publishedAt} (한국시간) · 같은 판본의 DART 접수 ${selected.dartReceipt}`},
      ...(/공시\s*목록/u.test(query.cutoff.text) ? [{label:"기관 공시 목록",
        text:`KIND 상세검색에서 종근당과 ${selected.publishedOn}을 선택하면 공개 시각을 확인할 수 있습니다.`,
        source:{label:"한국거래소 공시 상세검색",url:"https://kind.krx.co.kr/disclosure/details.do?method=searchDetailsMain"}}] : []),
      ...rows.map(row => ({label:row.label,text:row.text,source:{label:row.section ? `KIND 원문 I.4 · ${row.label}` : row.label,
        url:row.url,xpath:row.xpath,excerpt:row.excerpt,sha256:selected.sha256}})),
      {label:"실제 최초 첨부 접수와 시각",text:"미확인 · 정정표에는 첨부 기재가 있고 첨부 메뉴는 누적 목록입니다."},
    ]};
  }
  if (query.kyongboFunding) {
    if (query.cutoff.state !== "dated" && query.cutoff.state !== "none") return;
    const details = kyongboFacilityFundingDetails(query.cutoff.text,query.companies,query.receipts,query.knowledgeDate ?? publicEventCheckedThrough);
    const hasSource = details.some(row => row.source);
    const title = asksForKyongboConstruction(query.cutoff.text) ?
      `${hasSource ? "경보제약" : "미확인"} · ADC 공장 투자계획과 건설중인자산` :
      hasSource ? "경보제약 · 공장 투자계획과 정책자금" : "미확인 · 정책자금 근거";
    return {title,
      level:"review",evidenceIds:[],details};
  }
  if (query.meetingNotice) {
    if (query.cutoff.state !== "dated" && query.cutoff.state !== "none") return;
    const result = meetingNoticeDetails(query.meetingNotice,query.externalCompanies.length ? [] : query.companies,
      query.cutoff.state === "dated" ? query.cutoff.date : groupAssetCheckedThrough,query.receipts);
    return {...result,level:"review",evidenceIds:[]};
  }
  if (query.publicEvent) {
    if (query.cutoff.state !== "dated" && query.cutoff.state !== "none" || query.titlePeriods.some(period => !period.periodEnd)) return;
    const asOf = query.knowledgeDate ?? publicEventCheckedThrough;
    const result = publicEventDetails(query.publicEvent, query.companies, query.receipts, asOf);
    const coverage = asOf > publicEventCheckedThrough ? [{label:"등록 원문 확인 범위",
      text:`${publicEventCheckedThrough}까지 등록한 원문으로 답했습니다. 그 이후 새로 공개됐거나 정정된 내용은 미확인입니다.`}] : [];
    return {...result,details:[...result.details,...coverage],level:"review",evidenceIds:[]};
  }
  if (query.assetStatement) {
    if (query.cutoff.state !== "dated" && query.cutoff.state !== "none" || query.titlePeriods.some(period => !period.periodEnd)) return;
    const asOf = query.knowledgeDate ?? groupAssetCheckedThrough;
    const lookup = query.assetStatement;
    const equity = lookup.equityFields?.length || lookup.separateNci;
    const subject = equity ? "자본과 비지배지분" : "자산총계";
    if (lookup.edition === "compare") {
      if (query.companies.length !== 1) return {title:`${subject} · 최초·정정 비교`,level:"review",evidenceIds:[],details:[
        {label:"대조 범위",text:"같은 회사의 보고기간 한 개와 그 기간의 최초·정정 접수를 지정하세요."}]};
      const comparison = assetEditionDetails(query.companies[0],lookup,asOf,query.receipts);
      return {title:`${subject} · ${comparison.receiptChoices ? "대조할 정정 접수 선택" : "최초·정정 비교"}`,
        level:"review",evidenceIds:[],...comparison};
    }
    const reports = query.companies.map(company => ({company,...assetStatementDetails(company,lookup,asOf,query.receipts)}));
    if (reports.length === 1 && reports[0].receiptChoices) return {title:`${subject} · 접수 선택`,level:"review",
      evidenceIds:[],details:[],receiptChoices:reports[0].receiptChoices};
    const details = reports.flatMap(({company,details,receiptChoices}) => {
      const rows = receiptChoices ? [{label:"정정·최신 접수",text:`${receiptChoices.map(row => row.receipt).join(", ")} 중 하나를 지정해 주세요.`}] : details;
      return reports.length === 1 ? rows : rows.map(row => ({...row,label:`${groupAssetCompanies[company]} · ${row.label}`}));
    });
    const title = lookup.periodEnds.length > 1 ? `${subject} · 보고기간별 대조` : equity ? `${subject} · 재무상태표` : "자산총계 · 보고기간과 주주총회 승인";
    return {title:details.some(row => row.source) ? title : `미확인 · 지정 범위의 ${subject}`,
      level:"review", evidenceIds:[], details};
  }
  if (query.kyongboCourt) {
    if (query.cutoff.state !== "dated" && query.cutoff.state !== "none" || query.titlePeriods.some(period => !period.periodEnd)) return;
    if (query.kyongboCourt === "institutions") {
      const canCompareReports = kyongboInstitutionCanCompare(query.cutoff.text);
      const details = kyongboInstitutionDetails(query.cutoff.text,query.companies,query.knowledgeDate ?? publicEventCheckedThrough,canCompareReports);
      return {title:details.some(row => row.source) ? "경보제약 · 기관 안내와 회사 공시" : "미확인 · 기관 안내",
        level:"review",evidenceIds:[],details};
    }
    const {publishedOn} = kyongboSuspensionReport;
    const publicationDates = revisionPublicationScope(query.cutoff.text);
    if (query.kyongboCourt === "timeline") {
      const periodYears = [...query.cutoff.text.matchAll(/\b(20\d{2})\s*년\s*(?:반기|상반기|[1-4]\s*분기)/gu)];
      const timelineAvailable = (!query.year || query.year === "2026") && !/하반기/u.test(query.cutoff.text) && periodYears.every(([,year]) => year === "2026") &&
        query.periods.every(period => period === "반기" || period === "3분기") &&
        query.titlePeriods.every(({periodEnd}) => periodEnd === "2026-06-30" || periodEnd === "2026-09-30");
      const details = timelineAvailable ? kyongboCourtTimeline(query.knowledgeDate,publicationDates) : kyongboCourtDetails("both",false);
      return {title:details.some(row => row.source) ? "23개 품목 허가취소 소송 · 반기에서 3분기까지" : "미확인 · 지정 범위의 소송 공시",
        level:"review", evidenceIds:[], details};
    }
    const available = (!query.knowledgeDate || publishedOn <= query.knowledgeDate) && (!query.year || query.year === "2026") &&
      query.periods.every(period => period === "3분기") && query.companies.every(company => company === "kb" || company === "hold") &&
      (query.kyongboCourt === "both" || !query.companies.length || query.companies.includes("hold")) &&
      matchesRevisionPublication(publishedOn, publicationDates);
    return {title:available ? "23개 품목 허가취소 소송 · 3분기보고서" : "미확인 · 지정 범위의 3분기보고서",
      level:"review", evidenceIds:[], details:kyongboCourtDetails(query.kyongboCourt, available)};
  }
  if (query.kyongboTrading) {
    if (query.cutoff.state !== "dated" && query.cutoff.state !== "none") return;
    const details = kyongboTradingDetails(query.kyongboTrading, query.suspensionIssuer, query.receipts, query.knowledgeDate);
    return {title:details.some(item => item.source) ? "경보제약 주권 매매거래 정지와 해제" : "미확인 · 매매거래 상태 근거",
      level:"review", evidenceIds:[], details};
  }
  if (query.kyongboSuspension) {
    if (query.cutoff.state !== "dated" && query.cutoff.state !== "none") return;
    const scope = {
      company:query.suspensionIssuer, receipts:query.receipts, asOf:query.knowledgeDate, periods:query.periods, year:query.year,
    };
    if (query.kyongboSuspension.correction) return {
      ...kyongboSuspensionCorrectionDetails(query.kyongboSuspension,scope),level:"review",evidenceIds:[],
    };
    const available = kyongboSuspensionAvailable(query.kyongboSuspension,scope);
    return {title:available ? `경보제약 항소심 · ${kyongboSuspensionReport.publishedOn} 공개 3분기보고서` : "미확인 · 지정 범위의 후속 분기보고서",
      level:"review", evidenceIds:[], details:kyongboSuspensionDetails(query.kyongboSuspension, available, !query.receipts.length)};
  }
  if (query.ckdTreasuryInitial) {
    if (query.cutoff.state !== "dated" && query.cutoff.state !== "none" || query.titlePeriods.some(period => !period.periodEnd)) return;
    const details = sources.length ? ckdTreasuryInitialDetails(query.knowledgeDate) : [];
    return {title:details.length ? "종근당 반기 자기주식보고서 · 최초본" : "미확인 · 지정 범위의 최초본",
      level:"review", evidenceIds:[], details:details.length ? details :
        [{label:"최초 접수",text:"조회 기준일과 회사·보고기간에 해당하는 최초본 근거를 확인할 수 없습니다."}]};
  }
  if (query.ckdTreasuryAttachment) {
    if (query.cutoff.state !== "dated" && query.cutoff.state !== "none") return;
    return {title:"종근당 반기 자기주식보고서 첨부 확인", level:"review", evidenceIds:[],
      details:ckdTreasuryAttachmentDetails(query.ckdTreasuryAttachment, query.knowledgeDate)};
  }
  if (query.englishAgm && (query.krxMarketReview !== "english" || !/의무|2\s*조|결산\s*적용|적용\s*결산|시행세칙/u.test(query.cutoff.text))) {
    if (query.cutoff.state === "invalid" || query.cutoff.state === "ambiguous") return;
    const date = query.cutoff.state === "dated" ? query.cutoff.date : krxMarketThresholdThrough;
    const details = englishAgmReview(query.cutoff.text,query.companies,query.receipts,date);
    return {title:details.some(detail=>detail.source) ? "주총 결과의 국문·영문 공개 이력" : "미확인 · 지정한 영문 주총결과",
      details,evidenceIds:[],level:"review"};
  }
  if (query.krxMarketReview) return krxMarketDecision(query);
  if (query.ckd510Filing) {
    if (query.cutoff.state === "invalid" || query.cutoff.state === "ambiguous") return;
    const asOf = query.cutoff.state === "dated" ? query.cutoff.date : ckd510ReviewedThrough;
    return {level: "review", evidenceIds: [], ...ckd510FilingDecision(query.cutoff.text, query.companies,
      query.externalCompanies, asOf, query.receipts)};
  }
  if (query.treasuryTransition) {
    if (query.cutoff.state === "invalid" || query.cutoff.state === "ambiguous") return;
    const asOf = query.cutoff.state === "dated" ? query.cutoff.date : treasuryTransitionThrough;
    const {companies, externalCompanies, receipts, periods} = query;
    const question = query.cutoff.text;
    if (query.treasuryApproval) {
      if (externalCompanies.length) return {level:"review",evidenceIds:[],title:"미확인 · 주총 승인 근거",
        details:[{label:"등록 원문",text:`대상 회사 ${externalCompanies.join(" · ")}의 주총 승인 여부는 미확인입니다.`}]};
      const procedures = receipts.length ? [] : treasuryProcedureQuestion(question);
      return {level:"review",evidenceIds:[],title:"자기주식 보유·처분계획 · 주총 승인 근거",
        details:[...treasuryApprovalDetails(question,companies,asOf,receipts),
          ...(procedures.length ? treasuryProcedureDetails(asOf,procedures) : [])]};
    }
    const unknown = (text: string): DisclosureDecision => ({level: "review", evidenceIds: [], title: "미확인 · 자기주식 소각 검토 범위",
      details: [{label: "조회 범위", text}]});
    if (externalCompanies.length || receipts.length > 1 || receipts.length && companies.length !== 1) {
      return unknown("대상 회사와 판본의 접수번호를 확인해 주세요.");
    }
    const procedure = receipts.length ? [] : treasuryProcedureQuestion(question);
    if (procedure.length) return {level:"review",evidenceIds:[],title:"자기주식 소각·보유·처분 절차",
      details:treasuryProcedureDetails(asOf,procedure,companies.length > 0 && asksForActualTreasuryApproval(question))};
    if (!companies.length && !receipts.length) return {level: "review", evidenceIds: [], title: "상법 개정 · 자기주식 소각과 경과조치", details: treasuryTransitionRule(asOf)};
    const [period] = periods;
    const year = /\b(20\d{2})\s*년\s*(?:[1-4]\s*분기|반기|사업보고서)/u.exec(question)?.[1] ?? "2026";
    const end = period === "반기" ? "06-30" : period === "3분기" ? "09-30" : undefined;
    if (periods.length > 1 || period && (!end || year !== "2026")) return unknown("등록된 소각기한 원문은 2026년 반기·3분기입니다. 보고기간 또는 정확한 접수를 확인해 주세요.");
    const selection = {periodEnd: end && `${year}-${end}`, receipt: receipts[0],
      correction: /정정\s*(?:본|판본|공시)|기재\s*정정/u.test(question),
      initial: /최초\s*(?:본|판본|제출)/u.test(question), latest: /최종|최신|마지막/u.test(question)};
    if (companies.length > 1) return {level: "review", evidenceIds: [], title: "회사별 자기주식 소각기한",
      details: [...treasuryTransitionRule(asOf), ...companies.flatMap(company => {
        const {details, receiptChoices} = treasuryTransitionReview(company, asOf, selection);
        const label = groupAssetCompanies[company];
        return receiptChoices ? [{label, text: `정정 접수 선택 · ${receiptChoices.map(row => row.receipt).join(", ")}`}]
          : details.map(detail => ({...detail, label: label + " · " + detail.label}));
      })]};
    const review = treasuryTransitionReview(companies[0], asOf, selection);
    if (review.receiptChoices) return {level: "review", evidenceIds: [], title: "정정 접수 선택", ...review};
    return {level: "review", evidenceIds: [], title: "자기주식 소각기한 · 공시와 경과조치",
      details: [...(receipts.length ? [] : treasuryTransitionRule(asOf)), ...review.details]};
  }
  if (query.compensation) {
    if (query.cutoff.state === "invalid" || query.cutoff.state === "ambiguous") return;
    const asOf = query.cutoff.state === "dated" ? query.cutoff.date : compensationCheckedThrough;
    const [company] = query.companies;
    if (!query.externalCompanies.length && query.companies.length <= 1 && query.compensation.rule &&
        !query.compensation.periods.length && !query.receipts.length) return {level: "review", evidenceIds: [],
      title: "임원 보수 공시의 개정과 적용 시점", details: compensationRuleDetails(asOf), ruleSources: compensationRuleSources(asOf)};
    if (query.externalCompanies.length || query.companies.length !== 1) return {level: "review", evidenceIds: [],
      title: "미확인 · 제출회사의 임원 보수 원문", details: [{label: "조회 범위", text: "검토할 회사 한 곳을 지정해 주세요."}]};
    const covered = compensationDetails(query.compensation, company, asOf, query.receipts);
    return {level: "review", evidenceIds: [], ...covered, ...(query.compensation.rule && !query.receipts.length && {ruleSources: compensationRuleSources(asOf)})};
  }
  if (query.treasuryRatio) {
    if (query.cutoff.state === "invalid" || query.cutoff.state === "ambiguous") return;
    if (query.externalCompanies.length || query.companies.length !== 1) return {level: "review", evidenceIds: [],
      title: "미확인 · 제출회사의 자기주식 비율 원문", details: [{label: "조회 범위", text: "확인할 회사 한 곳을 지정해 주세요."}]};
    const cutoff = query.cutoff.state === "dated" ? query.cutoff.date : treasuryRatioCheckedThrough;
    return {level: "review", evidenceIds: [], ...treasuryRatioDetails(query.cutoff.text, groupAssetCompanies[query.companies[0]],
      query.receipts, query.periods, query.year, cutoff)};
  }
  const governanceQuestion = query.governancePreparation;
  if (governanceQuestion) {
    if (query.cutoff.state === "invalid" || query.cutoff.state === "ambiguous") return;
    const date = query.cutoff.state === "dated" ? query.cutoff.date : governanceEvidenceThrough;
    const company = query.companies[0] ?? governanceCompanyForReceipt(query.receipts);
    const result = (title: string, details: ChatDetail[], ruleSources: ChatSource[] = []): DisclosureDecision =>
      ({title, details, evidenceIds: [], level: "review", ruleSources});
    if (query.externalCompanies.length || !company || query.companies.length > 1) return result("미확인 · 제출회사 범위", [
      {label: "조회 범위", text: "지정한 회사의 원문은 미확인입니다. 종근당·종근당홀딩스·경보제약 중 확인할 회사 한 곳을 지정해 주세요."},
    ]);
    const selected = governanceSelection(governanceQuestion,query.companies,query.receipts,date,query.governanceMinute);
    if (selected.state === "choose_revision") return {...result("조회 기준일까지 공개된 지배구조 공시 판본",[]),
      receiptChoices:selected.editions.map(({receipt,authority,edition,publishedOn,publishedAt}) => ({receipt,publishedOn,publishedAt,
        title:`${authority} ${edition === "initial" ? "최초본" : "정정본"}`}))};
    const edition = selected.editions.at(-1);
    const filing = edition?.filing;
    const actual = filing ? governanceFilingDetails(filing, governanceQuestion.topics) : [{label: "공시 근거",
      text: "지정한 회사·기간·접수의 이사회와 감사기구 원문은 조회 기준일까지 미확인입니다."}];
    if (edition && (edition.publishedAt || query.receipts.length || governanceQuestion.compare)) {
      actual.unshift({label:"공시 판본",text:`${edition.authority} ${edition.edition === "initial" ? "최초본" : "정정본"} · ${edition.receipt} · ${edition.publishedOn}${edition.publishedAt ? ` ${edition.publishedAt} (한국시간)` : ""}`});
    }
    if (edition && selected.editions.length > 1) {
      const prior = selected.editions[0];
      const previous = governanceFilingDetails(prior.filing,governanceQuestion.topics);
      const comparison = governanceFilingDetails(edition.filing,governanceQuestion.topics).map(row => {
        const before = previous.find(item => item.label === row.label);
        return {...row,text:before?.text === row.text ? `${row.text} 최초본과 정정본의 확인한 원문 기재가 같습니다.` :
          `최초본 ${before?.text ?? "미확인"} / 정정본 ${row.text}`,source:before?.source,alternative:row.source};
      });
      const description = ({receipt,publishedOn,publishedAt}:typeof edition) => `${publishedOn}${publishedAt ? ` ${publishedAt}` : ""} · ${receipt}`;
      return {...result(`${prior.authority} 최초·정정 지배구조 대조`,comparison),
        governanceComparison:{before:description(prior),after:description(edition)}};
    }
    if (governanceQuestion.compare && edition) actual.push({label:"최초·정정 대조",text:"미확인 · 조회 시점까지 확인한 한 판본의 원문을 표시합니다."});
    const asset = governanceQuestion.completePlan && governanceQuestion.releasedPeriod && governanceQuestion.authority === "DART" && !query.receipts.length
      ? groupAssetEvidence(company,date) : undefined;
    if (asset?.annual && asset.approval) actual.unshift({label: "전자주총의 승인 결산", source: asset.annual.separate.source,
      alternative: asset.approval.evidence, text: `2025년 말 별도·개별 ${asset.annual.separate.display}원. ${asset.approval.date} 승인.`});
    const checked = query.receipts.length ? {details: [], sources: []} : governancePreparationRules(governanceQuestion, date, filing);
    const market = governanceQuestion.completePlan && governanceQuestion.releasedPeriod && governanceQuestion.authority === "DART" && !query.receipts.length
      ? assetThresholdPreparation(company,date).filter(row => row.key === "english" || row.key === "facility").map(row => ({
        label:row.label + " · 적용 결산과 준비",text:`${row.current}. ${row.next}`,source:row.source,alternative:row.check,
      })) : [];
    const title = market.length ? "자산 2조원 도달 가정 · 기존 공시와 준비"
      : governanceQuestion.plan ? "자산 2조원 도달 가정 · 주총과 이사회 준비"
      : filing ? "2026년 3분기 공개자료 · 이사회와 감사기구" : "미확인 · 지정 범위의 공시 근거";
    return result(title, [...actual, ...checked.details, ...market], checked.sources);
  }
  if (query.agmVotes) {
    if (query.cutoff.state === "invalid" || query.cutoff.state === "ambiguous") return;
    const date = query.cutoff.state === "dated" ? query.cutoff.date : agmVoteCheckedThrough;
    const ruleSources = date >= agmVoteDecided ? [agmVoteAdoption, agmVoteRule] : date >= agmVoteAnnounced ? [agmVoteProposal] : [];
    if (!query.externalCompanies.length && !query.companies.length && /규정|의무|서식|언제부터/u.test(query.cutoff.text) && date >= agmVoteDecided) {
      return {title: "주총 표결결과 공시의 적용 시점", level: "review", evidenceIds: [], ruleSources, details: [
        {label: "신규 기재", text: `${agmVoteEffective} 이후 개최 주총부터 적용합니다. 당일에는 의안별 표결 비율을, 정기보고서에는 의안별 주식수를 기재합니다.`},
      ]};
    }
    if (query.externalCompanies.length || !query.companies.length) return {title: "미확인 · 대상 회사의 표결 원문", level: "review",
      evidenceIds: [], details: [{label: "조회 범위", text: "종근당·종근당홀딩스·경보제약의 확인된 주주총회 표결 자료를 조회합니다."}]};
    const details = query.companies.flatMap(company => agmVoteDetails(query.cutoff.text, company, date, query.receipts)
      .map(item => query.companies.length > 1 ? {...item, label: `${groupAssetCompanies[company]} · ${item.label}`} : item));
    const found = details.some(item => item.source);
    return {title: found ? "정기주총 · 공시된 찬반 비율과 주식수" : "미확인 · 지정한 정기주총의 표결 원문",
      level: "review", evidenceIds: [], details, ruleSources};
  }
  if (query.treasuryExercise && query.exerciseThrough) {
    const facts = sources.filter(item => item.topic === "treasury-exercise");
    return {title: facts.length ? "교환사채 행사 종료일 · 보고서의 두 주석 대조" : "미확인 · 지정 범위의 종료일 원문 부족",
      level: "review", evidenceIds: facts.map(item => item.id), details: treasuryExerciseDetails(facts)};
  }
  if (query.agmCharter && query.agmCharterThrough) {
    const facts = sources.filter(item => item.topic === "agm-charter");
    return {title: facts.length ? charterEvidence.fiscalYear + "년 결산 정기주총 · 정관과 안건 대조"
      : "미확인 · 해당 정기주총 원문 근거 부족", level: "review", evidenceIds: facts.map(item => item.id),
      details: agmCharterDetails(query.agmCharter, query.companies, facts, query.receipts.length > 0)};
  }
  if (query.annualDividend && query.annualDividendThrough) {
    const facts = sources.filter(item => item.dividendFiling);
    const {fiscalYears} = query.annualDividend;
    const title = fiscalYears.length === 1 ? fiscalYears[0] + "년 결산배당 · 공시 확인" : "결산배당 · 공시 확인";
    const details = annualDividendDetails(query.annualDividend, query.companies, facts, query.receipts,
      query.annualDividendThrough);
    return {title: facts.length ? title : "미확인 · 결산배당 원문 근거 부족",
      level: "review", evidenceIds: facts.map(item => item.id), details};
  }
  if (query.pairedKyongboEvent && (query.cutoff.state === "dated" || query.cutoff.state === "none")) {
    return {title: sources.length ? "경보제약 직접 공시와 종근당홀딩스 자회사 공시" : "미확인 · 기준일까지 공개된 접수 없음",
      level: "review", evidenceIds: sources.map(item => item.id), details: sources.map(item => ({
        label: `${item.company} ${item.date}`, text: item.text, source: item.links[0],
      }))};
  }
  if (query.treasuryGroupLookup && (query.cutoff.state === "dated" || query.cutoff.state === "none")) {
    return query.treasuryGroupPeriod ? {title: "같은 보고기간의 회사별 자기주식보고서", level: "review",
      evidenceIds: sources.map(item => item.id), details: sources.map(item => ({label: item.title, text: item.text, source: item.links[0]}))}
      : {title: "비교할 보고기간 확인", level: "review", evidenceIds: [], details: [{label: "보고기간",
        text: "2026년 반기 또는 2026년 3분기를 지정해 주세요."}]};
  }
  if (query.correctionConflictLookup && !query.correctionHistoryLookup) {
    if (query.cutoff.state === "invalid" || query.cutoff.state === "ambiguous" || query.resolution === null) return;
    const filing = sources.find(item => item.correctionComparisons?.length);
    const comparisons = filing?.correctionComparisons ?? [];
    const later = comparisons.flatMap(item => item.corroboration.filter(entry => entry.scope === "later-period"));
    const title = comparisons.some(item => item.state === "conflict") ? "공시 원문 표기 불일치"
      : comparisons.some(item => item.state === "match") ? "정정표와 본문 대조"
      : "미확인 · 대조할 원문 근거 부족";
    return {title,
      level: "review", evidenceIds: filing ? [filing.id] : [],
      details: comparisons.length
        ? [...comparisons.map(item => ({label: item.field, text: correctionComparisonStatus(item)})),
          ...(asksForLaterCorrectionEvidence(query.cutoff.text) ? later.length ? later.map(entry => ({
            label:entry.source.label, text:entry.value, source:entry.source,
          })) : [{label:"후속 보고서 근거",text:"미확인"}] : [])]
        : [{label: "조회 결과", text: "질문에 해당하는 본문과 정정표의 불일치를 등록 사례에서 확인할 수 없습니다."}]};
  }
  if (query.referenceCorrectionLookup) {
    if (query.cutoff.state === "invalid" || query.cutoff.state === "ambiguous" || query.resolution === null) return;
    const [receipt] = query.receipts;
    if (query.receipts.length !== 1) {
      return {title: "미확인 · 접수번호를 한 건씩 지정해 주세요", level: "review", evidenceIds: [], details: []} satisfies DisclosureDecision;
    }
    return referenceCorrectionDecision(query, receipt, sources.find(item => item.id === receipt));
  }
  if (query.correctionHistoryLookup) {
    if (query.cutoff.state === "invalid" || query.cutoff.state === "ambiguous" || query.resolution === null) return;
    const {correctionFamily: family, correctionHistory: history} = query;
    if (!history || !query.correctionHistoryThrough) {
      return {title: "미확인 · 정정 이력 조회 조건 확인", level: "review", evidenceIds: [], details: [{label: "조회 조건",
        text: "회사명과 공시 제목, 조회 기준일을 입력해 주세요. 결산을 다루는 공시는 결산기도 지정할 수 있습니다."}]};
    }
    if (!family) {
      if (history.state === "choose" || history.state === "conflict") {
        return {title: "결산기 선택", level: "review", evidenceIds: [], details: history.state === "conflict"
          ? [{label: "결산기 확인", text: "한 번에 한 결산기를 지정해 주세요."}] : []};
      }
      return {title: "미확인 · 해당 결산기 공시 근거 부족", level: "review", evidenceIds: [], details: [{label: "조회 범위",
        text: history.state === "unregistered" ? `${history.fiscalYear}년 결산 공시는 등록 사례에서 확인되지 않습니다.` : "질문에 해당하는 기준일까지의 공시를 등록 사례에서 확인할 수 없습니다."}]};
    }
    const versions = sources.filter(item => item.correctionVersion);
    const hasCorrection = versions.some(item => item.correctionVersion === "correction");
    const fiscalYear = family.fiscalYear ? ` ${family.fiscalYear}년 결산` : "";
    return {title: `${family.company}${fiscalYear} ${family.title} 정정 이력`, level: "review", evidenceIds: versions.map(item => item.id),
      details: hasCorrection ? [] : [{label: "미확인", text: versions.length ? "기준일까지 확인된 정정본이 없습니다." : "최초 제출을 기준일까지 확인할 수 없습니다."}]};
  }
  if (query.externalCompanies.length) {
    if (query.cutoff.state === "invalid" || query.cutoff.state === "ambiguous" || query.resolution === null) return;
    const subject = query.externalCompanies.join(" · ");
    const examples = sources.filter(item => item.kind === "example");
    if (!examples.length) {
      return {title: "미확인 · 해당 회사의 원문 근거 부족", level: "review", evidenceIds: [],
        details: [{label: "대상 회사", text: subject + "의 질문에 해당하는 원문 근거가 등록된 사례에서 확인되지 않습니다."}]} satisfies DisclosureDecision;
    }
    const evidenceIds = examples.map(item => item.id);
    if (query.observedResolution && query.knowledgeDate && examples.some(item => item.id.startsWith("merger-observed-"))) {
      const rules = datedDisclosureEvidence(query.knowledgeDate, query.cutoff.text).filter(item => item.kind === "rule");
      const decision = mergerDecision(query, [...examples, ...rules]);
      if (decision) {
        const ruleSources = rules.filter(rule => decision.evidenceIds.includes(rule.id)).flatMap(rule => rule.links);
        return {...decision, evidenceIds, ruleSources};
      }
    }
    return {title: "등록된 공시 사례", level: "review", evidenceIds,
      details: [{label: "대상 회사", text: subject + "의 등록 사례에서 확인한 내용입니다. 사례 밖의 사항은 미확인입니다."}]} satisfies DisclosureDecision;
  }
  if (query.treasuryReceiptLookup) {
    if (query.cutoff.state === "invalid" || query.cutoff.state === "ambiguous") return;
    if (query.receipts.length !== 1) {
      return {title: "미확인 · 접수번호를 한 건씩 지정해 주세요", level: "review", evidenceIds: [], details: []} satisfies DisclosureDecision;
    }
    const [receipt] = query.receipts;
    const exact = sources.find(item => item.id === receipt);
    if (!exact?.treasuryReceiptFields) {
      return {title: "미확인 · 지정 접수의 변경 근거 부족", level: "review", evidenceIds: [],
        details: [{label: "접수번호 " + receipt, text: "질문의 범위에서 이 판본의 정정 내용과 첨부 근거를 확인할 수 없습니다.",
          source: exact?.links[0]}]} satisfies DisclosureDecision;
    }
    return {title: "지정 정정본 · " + receipt, level: "review", evidenceIds: [receipt],
      details: [{label: exact.title, text: "접수일 " + exact.date}, ...exact.treasuryReceiptFields]} satisfies DisclosureDecision;
  }
  const comparisons = sources.filter(item => item.treasuryComparison);
  if (query.treasuryComparison && comparisons.length === 1) {
    const [item] = comparisons;
    return {title: "자기주식보고서 · 최초본과 정정본", level: "review", evidenceIds: [item.id],
      details: [], treasuryComparison: item.treasuryComparison} satisfies DisclosureDecision;
  }
  return mergerDecision(query, sources) ?? electronicAgmDecision(query, sources) ?? meetingDecision(query, sources)
    ?? dividendRecordDecision(query, sources) ?? dividendDecision(query, sources);
}
