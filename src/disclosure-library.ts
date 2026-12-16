import cases from "./disclosure-cases.json";
import common from "./common-rule-guide.json";
import treasury from "./treasury-attachment-results.json";
import dividend from "./dividend-evidence.json";
import krxGovernance from "./governance-krx.json";
import indicators from "./governance-indicators.json";
import bio from "./bio-december-guide.json";
import snapshot from "./snapshot.json";
import mergerCases from "./merger-filing-cases.json";
import { ckdTreasuryBody, ckdTreasuryBodySources } from "./disclosure-changes";
import { ckdTreasuryAttachmentLookup, ckdTreasuryCorrectionDate, ckdTreasuryInitialQuestion, ckdTreasuryInitialReceipt,
  ckdTreasuryKindReceipt, hasTreasuryCorrectionReceipt, treasuryCorrectionFields } from "./treasury-correction-receipts";
import {isKyongboTradingReceipt, kyongboTradingLookup} from "./kyongbo-trading-status";
import {kyongboCourtLookup} from "./kyongbo-suspension-status";
import {asksForKyongboFacilityFunding} from "./kyongbo-facility-query.mjs";
import {publicEventLookup} from "./public-event-review";
import {asksForConvocationFiling, asksForDirectorFiling, asksForDirectorWorkflow, asksForGroupDirectorFiling, asksForTrustSigningFiling, publicEventKindCutoff} from "./public-event-query.mjs";
import { correctionFieldsRequested, correctionFiscalYears, correctionHistoryQuestion, correctionHistoryVersions, correctionReference, correctionReferenceCompanies, correctionVersionSource, isCorrectionCaseReceipt, matchesCorrectionField, type CorrectionChange } from "./correction-reference-cases";
import { asksForCorrectionConflict, correctionConflictEvidence, type CorrectionComparison } from "./correction-conflict";
import { compareRegisteredCorrectionBody } from "./correction-body-comparison";
import { dividendVersionEvidence, jwDividendCheckedOn, jwDividendOriginal, type DividendVersionEvidence } from "./dividend-version-comparison";
import {mergerResolution} from "./disclosure-cutoff";
import {dividendKindCutoff} from "./dividend-kind-cutoff.mjs";
import {disclosureCutoff} from "./disclosure-cutoff-base.mjs";
import {kindTreasuryCorrectionReview} from "./treasury-kind-corrections.mjs";
import { datedAssetEvidence, datedDisclosureEvidence, disclosureKnowledgeDate, dividendRecordEvidence, mergerFilingsAt, mergerKnowledgeDate, observedMergerDate } from "./disclosure-versions";
import {assetStatementIssuer,assetStatementLookup,groupAssetCheckedThrough} from "./group-assets";
import {treasuryCheckedThrough, treasuryCompanyReview, treasuryFilingAt, type TreasuryHistory, type TreasuryReviewPeriod, type TreasuryVersion} from "./treasury-filing-versions";
import {kyongboEventIn, kyongboEventPairs, kyongboFilingRows, kyongboKindRow} from "./kyongbo-filings";
import {annualDividendEvidence, annualDividendLookup, dividendReviewedThrough, type AnnualDividendFiling} from "./dividend-review";
import {agmCharterEvidence, agmCharterLookup, charterEvidence} from "./agm-charter";
import {meetingNoticeLookup} from "./agm-meeting-notice";
import {asksForExerciseDates, exerciseCheckedThrough, treasuryExerciseEvidence} from "./treasury-exercise";
import {krxMarketTopic} from "./krx-market-threshold";
import {asksForAgmVotes} from "./agm-vote";
import {governancePreparationQuestion} from "./governance-preparation";
import {governanceKindCutoff} from "./governance-query.mjs";
import {asksForDeemedRatio} from "./treasury-ratio-query-base.mjs";
import {compensationQuestion} from "./compensation-review";
import {asksForTreasuryTransition} from "./treasury-transition";
import {treasuryApprovalCompanies,treasuryApprovalQuestion} from "./treasury-approval-query.mjs";
import {asksForCkd510Filings} from "./ckd510-filing-review";
import {disclosureCompanyNames, disclosureIssuerMentions, excludedGroupIssuers, explicitDisclosureCompany, genericDisclosureSubject,
  kyongboReportingIssuer, meetingSubjectCompany, reportTitlePeriods} from "./disclosure-query-base.mjs";
import {kyongboSuspensionLookup, revisionPublicationScope} from "./revision-query-base.mjs";
import {electronicAgmCompanies, electronicAgmQuery} from "./electronic-agm-query.mjs";
import {englishAgmQuestion} from "./kind-english-agm.mjs";
import {cpReviewQuestion} from "./ckd-cp-query.mjs";
import {asksForOwnershipTransferReview} from "./ownership-review";
import {treasuryWorkflowLookup} from "./treasury-review-workflow";

declare const __KDP_CENTRAL_PREVIEW__: boolean;

export const chatCompanies = disclosureCompanyNames;
export type ChatCompany = keyof typeof chatCompanies;
export type ChatSource = {label: string; url: string; excerpt?: string; xpath?: string; sha256?: string; navigationXPath?: string;
  sheet?: string; range?: string; centralArticles?: {series: string; article: string}[]};
export type ChatDetail = {label: string; text: string; source?: ChatSource; alternative?: ChatSource};
type TreasuryFiling = {
  receipt: string; date: string; attachment: string; body?: string; sources: ChatSource[];
};
export type TreasuryComparison = {
  initial: TreasuryFiling;
  corrected?: TreasuryFiling;
  correctionTable?: {text?: string; source: ChatSource};
  attachmentNote?: string;
  checkedThrough: string;
};
export type ChatEvidence = {
  id: string;
  title: string;
  kind: "rule" | "fact" | "example" | "listing" | "central" | "intake";
  text: string;
  action?: string;
  location?: string;
  intakePdfUrl?: string;
  keywords?: string[];
  topic?: string;
  relatedTopics?: string[];
  company?: string;
  date?: string;
  availableOn?: string;
  effectiveOn?: string;
  effectiveBefore?: string;
  showUpcoming?: boolean;
  upcoming?: boolean;
  decision?: {title: string; level: "priority" | "review"};
  reportPeriod?: string;
  reportYear?: string;
  treasuryComparison?: TreasuryComparison;
  treasuryReceiptFields?: ChatDetail[];
  correctionChanges?: CorrectionChange[];
  correctionComparisons?: CorrectionComparison[];
  correctionVersion?: "original" | "correction";
  dividendVersion?: DividendVersionEvidence;
  dividendFiling?: AnnualDividendFiling;
  links: ChatSource[];
};
export type ChatFiling = Pick<typeof snapshot.filings[number], "receipt_no" | "company_id" | "received_date" | "title" | "url" | "remarks">;

const topicTerms: Record<string, string[]> = {
  treasury: ["자기주식보고서", "자기주식 첨부", "자사주 첨부", "첨부 예외", "자기주식", "자사주"],
  "treasury-disposal": ["보유처분계획", "자기주식 소각", "자사주 소각", "교환사채", "미교환"],
  dividend: ["배당기준일", "현금배당", "배당 예측가능성", "결산배당", "정기배당", "6주 전", "배당일", "배당"],
  "audit-election": ["감사위원", "분리선임", "3%룰", "의결권 3%"],
  "electronic-meeting": ["전자주주총회", "전자 주총", "전자위임장", "전자출석", "원격 출석", "연기 속행", "통신장애"],
  "merger-fair-value": ["합병", "합병가액", "조직개편", "공정가액", "분할합병", "포괄적 주식교환", "영업양수도", "중요한 자산 양수도", "주식매수청구", "제38-44호", "외부평가기관 선정 의견서"],
  "director-duty": ["이사 충실의무", "충실의무", "주주 보호", "주주 공평대우"],
  "filing-correction": ["정정공시", "기재정정", "첨부정정", "정정신고", "최초 제출", "정정 대상", "정정"],
  "independent-director": ["독립이사", "사외이사", "이사 최소 인원"],
  "cumulative-voting": ["집중투표", "집중 투표", "투표 배제"],
  "asset-threshold": ["자산총액 2조", "자산 2조", "2조원", "대규모법인"],
  bio: ["연구개발 이력", "이력관리", "파이프라인 ID", "목표시장", "연구개발"],
  "bio-krx": ["포괄공시", "임상시험", "임상 3상", "임상 결과", "품목허가", "마일스톤", "기술이전", "기술도입", "보완 요구", "임상"],
  governance: ["기업지배구조보고서", "지배구조보고서", "지배구조핵심지표", "핵심지표", "세부원칙", "지배구조"],
};

function normalized(value: string) {
  return value.normalize("NFKC").toLowerCase().replace(/[\s·-]/g, "");
}

const caseCompanyNames = [...new Set([
  ...cases.flatMap(group => group.examples.map(example => example.company)),
  ...mergerCases.map(example => example.company),
  ...correctionReferenceCompanies,
].flatMap(splitCompanyNames))].filter(name => !Object.values(chatCompanies).some(company => normalized(company) === normalized(name)));

function splitCompanyNames(value: string) {
  return value.split(/\s*·\s*/u);
}

function mentionsCompany(text: string, name: string) {
  const pattern = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    .replace(/\s+/g, "\\s*").replace(/^([a-z]+)(?=[가-힣])/iu, "$1\\s*");
  return new RegExp(`(?<![\\p{L}\\p{N}])${pattern}(?:에서|의|은|는|이|가|을|를|과|와|도)?(?![\\p{L}\\p{N}])`, "iu").test(text);
}

const reportSubject = /^\s*(?:[.,]\s*)?(?:혹시\s+|dart에서\s+)?(?:\(주\)\s*)?([a-z가-힣][a-z가-힣0-9&-]{1,39}?)\s*(?:에서|의|은|는|이|가|도)?\s+(?=(?:20\d{2}\s*년\s*(?:도\s*)?)?(?:(?:[1-4]\s*분기|반기|사업|기업지배구조|지배구조)\s*보고서|자기주식(?:보고서|[\s은이])|자사주(?:보고서|[\s은이])))/iu;
const publicAuthority = /^(?:법무부|금융위원회|금융위|금융감독원|금감원|한국거래소|거래소)$/u;

function externalCompanyScope(text: string, agmVotes: boolean) {
  const explicit = explicitDisclosureCompany.exec(text);
  const match = explicit ?? reportSubject.exec(text) ?? (agmVotes ? meetingSubjectCompany.exec(text) : null);
  if (match && !genericDisclosureSubject.test(match[1]) && (explicit || !publicAuthority.test(match[1]))) {
    const subject = match[1];
    const key = normalized(subject);
    const names = caseCompanyNames.filter(name => mentionsCompany(text, name));
    const matched = names.find(name => normalized(name) === key);
    if (matched) return [matched];
    const subjectAt = match.index + match[0].lastIndexOf(subject);
    const scopedText = text.slice(subjectAt);
    const excluded = excludedGroupIssuers(scopedText, {atStart: true});
    if (excluded.length) return excluded;
    if (disclosureIssuerMentions(scopedText).mentions[0]?.index === 0) return explicit ? [] : excludedGroupIssuers(text);
    return [subject];
  }
  return [...new Set([...excludedGroupIssuers(text), ...caseCompanyNames.filter(name => mentionsCompany(text, name))])];
}

function reportPeriods(text: string) {
  const periods = [...text.matchAll(/\b([1-4])\s*분기/gu)].map(([, quarter]) =>
    quarter === "2" ? "반기" : quarter === "4" ? "사업" : quarter + "분기");
  if (/반기/.test(text)) periods.push("반기");
  if (/사업보고서|연간/.test(text)) periods.push("사업");
  return [...new Set(periods)];
}
const stopWords = new Set(["공시", "관련", "질문", "자료", "정보", "해야", "있어", "해야돼", "있나요", "알려줘", "알려주세요", "어떻게", "무엇", "어디", "정리", "지금", "비교", "확인", "필요", "규정", "회사", "내용", "있는지", "어떤", "가능", "대로", "올해", "신고", "의무", "대상", "검토", "기준", "시점", "당시"]);

export function chatQuery(question: string, requested: ChatCompany | "all") {
  const plain = question.normalize("NFKC").toLowerCase();
  const kindTreasury = kindTreasuryCorrectionReview(plain,treasuryCheckedThrough,requested === "all" ? undefined : chatCompanies[requested]);
  const standardCutoff = disclosureCutoff(plain);
  const timedDividend = dividendKindCutoff(plain,standardCutoff);
  const {minute:annualDividendMinute,company:timedDividendCompany} = timedDividend;
  const timedEvent = publicEventKindCutoff(plain,standardCutoff);
  const timedGovernance = governanceKindCutoff(plain,timedDividend.cutoff);
  const cutoff = kindTreasury?.cutoff ?? timedEvent?.cutoff ?? timedGovernance?.cutoff ?? timedDividend.cutoff;
  const convocation = asksForConvocationFiling(cutoff.text);
  const directorWorkflow = !convocation && asksForDirectorWorkflow(cutoff.text);
  const agmVotes = !convocation && !directorWorkflow && asksForAgmVotes(cutoff.text);
  const requestedNotice = convocation || directorWorkflow ? undefined : meetingNoticeLookup(cutoff.text);
  const treasuryApproval = treasuryApprovalQuestion(cutoff.text);
  const externalCompanies = externalCompanyScope(cutoff.text, agmVotes || !!requestedNotice || treasuryApproval);
  const {companies, remaining} = disclosureIssuerMentions(cutoff.text);
  const compact = normalized(remaining);
  const topics = new Map<string, number>();
  for (const [topic, aliases] of Object.entries(topicTerms)) {
    const length = Math.max(0, ...aliases.map(normalized).filter(alias => compact.includes(alias)).map(alias => alias.length));
    if (length) topics.set(topic, length);
  }
  const terms = [...new Set((remaining.match(/[가-힣a-z0-9%]+(?:-[a-z0-9]+)?/g) ?? [])
    .map(token => token.replace(/(에서는|으로는|이라면|했나요|하나요|이라|에서|으로|까지|부터|처럼|보다|하면|에는|에게|으로서|이랑|라도|인가요|인지|나요|인지요|[을를은는이가와과의도만에])$/u, ""))
    .filter(token => token.length >= 2 && !stopWords.has(token) && (!/^\d+년?$/.test(token) || /^\d{14}$/.test(token))))].slice(0, 12);
  const titlePeriods = reportTitlePeriods(cutoff.text);
  const namedPeriod = (period: typeof titlePeriods[number]) => period.report === "분기"
    ? ({"03": "1분기", "09": "3분기"} as Record<string, string>)[period.periodEnd?.slice(5, 7) ?? ""] : period.report;
  const periods = [...new Set([...reportPeriods(cutoff.text), ...titlePeriods.flatMap(period => {
    const name = namedPeriod(period);
    return period.periodEnd && name ? [name] : [];
  })])];
  const titleYears = [...new Set(titlePeriods.flatMap(({periodEnd}) => periodEnd ? [periodEnd.slice(0, 4)] : []))];
  const year = (titleYears.length === 1 ? titleYears[0] : undefined)
    ?? /\b(20\d{2})\s*년\s*(?:[1-4]\s*분기|반기|사업보고서|연간)/u.exec(cutoff.text)?.[1]
    ?? /\b(20\d{2})\s*년/u.exec(cutoff.text)?.[1] ?? "";
  const requestedResolution = topics.has("merger-fair-value") ? mergerResolution(cutoff.text) : undefined;
  const observedResolution = topics.has("merger-fair-value")
    ? observedMergerDate(cutoff.text, cutoff.state === "dated" ? cutoff.date : mergerKnowledgeDate) : undefined;
  const resolution = requestedResolution === undefined ? observedResolution : requestedResolution;
  const meetingLookup = topics.has("electronic-meeting") && !externalCompanies.length &&
    /의무|자산|2\s*조|가정|라면|다면|최초\s*적용/u.test(cutoff.text);
  const dividendCorrection = topics.has("dividend") && /정정|6\s*주/u.test(cutoff.text);
  const dividendRecord = topics.has("dividend")
    && /배당\s*기준일|배당을\s*위한\s*주주명부/u.test(cutoff.text)
    && /옮|이연|미루|미뤄|미룬|늦추|변경|새로|정하|정해|설정|기준일.{0,14}결정|어떤.{0,8}공시/u.test(cutoff.text)
    && !/분기\s*배당|중간\s*배당|주식\s*배당|코스닥|코넥스/u.test(cutoff.text);
  const undatedScope = resolution ? mergerKnowledgeDate
    : meetingLookup || dividendCorrection || dividendRecord ? disclosureKnowledgeDate : undefined;
  const knowledgeDate = cutoff.state === "dated" ? cutoff.date : cutoff.state === "none" ? undatedScope : undefined;
  const historical = cutoff.state !== "none" || resolution !== undefined || knowledgeDate !== undefined
    || (/\b20\d{2}\s*년\s*(당시|시점|기준으로|기준일)/u.test(plain) && year < snapshot.asOf.slice(0, 4));
  const listingOnly = topics.size === 0 && /접수번호|원문\s*링크|보고서\s*링크|공시\s*목록/.test(plain);
  const treasuryComparison = topics.has("treasury") &&
    /최초.{0,20}(?:와|과|및|대비)\s*정정|정정.{0,20}(?:와|과|및|대비)\s*최초|정정\s*전\s*(?:[·/→-]|과|및)?\s*후|최초본.{0,20}정정본.{0,12}(?:비교|변경|차이)/u.test(cutoff.text);
  const receipts = [...new Set(cutoff.text.match(/(?<!\d)\d{14}(?!\d)/gu) ?? [])];
  const englishAgm = englishAgmQuestion(cutoff.text,receipts);
  const krxMarketReview = !receipts.length && !/정정표|정정\s*(?:본|공시|내역|항목|이력)/u.test(cutoff.text) && krxMarketTopic(cutoff.text);
  const correctionConflictLookup = asksForCorrectionConflict(cutoff.text, treasuryComparison ||
    /최초(?:본|\s*제출).{0,18}정정(?:본|\s*제출)/u.test(cutoff.text));
  const treasuryReceiptLookup = receipts.length > 0 && (topics.has("treasury") || receipts.some(hasTreasuryCorrectionReceipt));
  const referenceCompanies = correctionReferenceCompanies.filter(company => externalCompanies.some(name => normalized(company) === normalized(name)));
  const referenceCorrectionLookup = receipts.length > 0 && (receipts.some(isCorrectionCaseReceipt) || referenceCompanies.length > 0);
  const fiscalYears = referenceCorrectionLookup || referenceCompanies.length ? correctionFiscalYears(cutoff.text) : [];
  const dividendComparisonRequested = /나란히|비교|전\s*[·/]?\s*후|최초(?:본|\s*제출)?.{0,18}(?:와|과|및)\s*(?:두\s*)?정정/u.test(cutoff.text);
  const kyongboEvent = kyongboEventIn(cutoff.text);
  const kyongboBoth = companies.length === 2 && companies.includes("hold") && companies.includes("kb") && !externalCompanies.length;
  const correctionIssuer = kyongboBoth ? kyongboReportingIssuer(cutoff.text) : undefined;
  const kyongboCourt = !externalCompanies.length ? kyongboCourtLookup(cutoff.text, companies, receipts) : undefined;
  const kyongboFunding = !externalCompanies.length && asksForKyongboFacilityFunding(cutoff.text);
  const pairedKyongboEvent = !kyongboCourt && !receipts.length && kyongboBoth && !correctionIssuer &&
    /비교|각각|나란히|같은\s*(?:사건|건)/u.test(cutoff.text) ? kyongboEvent : undefined;
  const pairedKyongboPublications = pairedKyongboEvent ? revisionPublicationScope(cutoff.text) : undefined;
  const directIssuer = correctionIssuer ?? (companies.length === 1 ? companies[0] : !companies.length && requested !== "all" ? requested : undefined);
  const kyongboSuspension = !externalCompanies.length && !pairedKyongboEvent && (directIssuer || !companies.length) ?
    kyongboSuspensionLookup(cutoff.text) : undefined;
  const kyongboTrading = !externalCompanies.length && (directIssuer === "kb" || receipts.some(isKyongboTradingReceipt)) ?
    kyongboTradingLookup(cutoff.text, knowledgeDate) : undefined;
  const historyCompany = !companies.length && externalCompanies.length === 1 && referenceCompanies.length === 1 ? referenceCompanies[0]
    : !externalCompanies.length && (directIssuer === "hold" || directIssuer === "kb") && kyongboEvent &&
      /정정|최초\s*본|판본|공시\s*이력/u.test(cutoff.text) ? chatCompanies[directIssuer] : undefined;
  const correctionHistory = !receipts.length && historyCompany
    ? correctionHistoryQuestion(historyCompany, cutoff.text, fiscalYears, cutoff.state === "dated" ? cutoff.date : undefined,
      dividendComparisonRequested) : undefined;
  const correctionFamily = correctionHistory?.state === "selected" ? correctionHistory.family : undefined;
  const dividendComparisonAvailable = correctionFamily?.original === jwDividendOriginal;
  const correctionHistoryThrough = cutoff.state === "dated" ? cutoff.date
    : cutoff.state !== "none" ? undefined
      : correctionFamily && !correctionFamily.fiscalYear ? snapshot.asOf
      : dividendComparisonAvailable && dividendComparisonRequested ? jwDividendCheckedOn : undefined;
  const correctionHistoryLookup = !receipts.length && (!!correctionHistory ||
    (referenceCompanies.length > 0 && /정정/u.test(cutoff.text) && !topics.has("treasury")));
  const treasuryGroupLookup = topics.has("treasury") && !externalCompanies.length && !receipts.length && !correctionConflictLookup &&
    (companies.length > 1 || (!companies.length && requested === "all" && /세\s*회사|3\s*개?\s*사|모니터링\s*회사/u.test(cutoff.text)));
  const treasuryGroupPeriod: TreasuryReviewPeriod | undefined = treasuryGroupLookup && year === "2026" && periods.length === 1
    ? periods[0] === "반기" ? "2026-06-30" : periods[0] === "3분기" ? "2026-09-30" : undefined : undefined;
  const treasuryGroupThrough = treasuryGroupLookup && (cutoff.state === "dated" || cutoff.state === "none")
    ? cutoff.state === "dated" ? cutoff.date : treasuryCheckedThrough : undefined;
  const exactCompanies = companies.length || externalCompanies.length ? companies : requested !== "all" ? [requested] :
    timedDividendCompany ? [timedDividendCompany] : companies;
  const kindAttachmentOnly = receipts.length === 1 && receipts[0] === ckdTreasuryKindReceipt;
  const ckdTreasuryAttachment = !externalCompanies.length && (!periods.length || periods.length === 1 && periods[0] === "반기") &&
    (!year || year === "2026") && (kindAttachmentOnly ? exactCompanies.every(item => item === "ckd")
      : !receipts.length && exactCompanies.length === 1 && exactCompanies[0] === "ckd")
    ? ckdTreasuryAttachmentLookup(cutoff.text,kindAttachmentOnly,cutoff.state === "dated" ? cutoff.date : undefined) : undefined;
  const scopedCompanies = !exactCompanies.length && requested === "all" && /세\s*회사|3\s*개?\s*사|모니터링\s*회사/u.test(cutoff.text)
    ? Object.keys(chatCompanies) as ChatCompany[] : exactCompanies;
  const annualDividend = !convocation && !directorWorkflow && !externalCompanies.length && scopedCompanies.length && !referenceCorrectionLookup && !asksForTrustSigningFiling(cutoff.text)
    ? annualDividendLookup(cutoff.text,Boolean(annualDividendMinute)) : undefined;
  const annualDividendThrough = annualDividend && (cutoff.state === "dated" || cutoff.state === "none")
    ? cutoff.state === "dated" ? cutoff.date : dividendReviewedThrough : undefined;
  const agmCharter = !convocation && !directorWorkflow && !externalCompanies.length && scopedCompanies.length && !referenceCorrectionLookup
    ? agmCharterLookup(cutoff.text) : undefined;
  const agmCharterThrough = agmCharter && (cutoff.state === "dated" || cutoff.state === "none")
    ? cutoff.state === "dated" ? cutoff.date : charterEvidence.checkedThrough : undefined;
  const treasuryExercise = !externalCompanies.length && scopedCompanies.length === 1 &&
    !correctionConflictLookup && asksForExerciseDates(cutoff.text);
  const exerciseThrough = treasuryExercise && (cutoff.state === "dated" || cutoff.state === "none")
    ? cutoff.state === "dated" ? cutoff.date : exerciseCheckedThrough : undefined;
  const meetingNotice = !treasuryApproval && !correctionHistoryLookup && !referenceCorrectionLookup &&
    !correctionConflictLookup && !annualDividend && !agmCharter && !agmVotes ? requestedNotice : undefined;
  const governancePreparation = !convocation && !correctionHistoryLookup && !referenceCorrectionLookup && !correctionConflictLookup && !annualDividend && !agmCharter && !agmVotes && !meetingNotice &&
    !asksForDirectorFiling(cutoff.text)
    && governancePreparationQuestion(cutoff.text);
  const electronicAgm = !governancePreparation && !krxMarketReview && !agmVotes && !treasuryApproval
    ? electronicAgmQuery(cutoff.text,receipts) : undefined;
  const assetIssuer = !scopedCompanies.length && assetStatementIssuer(receipts);
  const assetCompanies = assetIssuer ? [assetIssuer] : scopedCompanies;
  const assetStatement = !externalCompanies.length && assetCompanies.length > 0 && !meetingLookup && !krxMarketReview &&
    !correctionHistoryLookup && !referenceCorrectionLookup && !correctionConflictLookup && !governancePreparation && !annualDividend && !agmCharter
    ? assetStatementLookup(cutoff.text, titlePeriods.flatMap(({periodEnd}) => periodEnd ?? []), receipts) : undefined;
  const eventCompanies = asksForGroupDirectorFiling(cutoff.text) ? scopedCompanies : exactCompanies;
  const publicEvent = !treasuryApproval && !externalCompanies.length && !meetingNotice && (eventCompanies.length > 0 || receipts.length > 0) &&
    !krxMarketReview && !agmVotes && !governancePreparation && !annualDividend && !agmCharter &&
    !correctionHistoryLookup && !referenceCorrectionLookup && !correctionConflictLookup
    ? publicEventLookup(cutoff.text, receipts, timedEvent?.minute) : undefined;
  const treasuryRatio = !referenceCorrectionLookup && !treasuryExercise && asksForDeemedRatio(cutoff.text);
  const compensation = !referenceCorrectionLookup && compensationQuestion(cutoff.text);
  const treasuryTransition = !referenceCorrectionLookup && !correctionConflictLookup && (treasuryApproval || asksForTreasuryTransition(cutoff.text));
  const ckdTreasuryInitial = !externalCompanies.length && !treasuryExercise && !treasuryRatio && !treasuryTransition &&
    ((receipts.length === 1 && receipts[0] === ckdTreasuryInitialReceipt && topics.has("treasury")) ||
      !receipts.length && exactCompanies.length === 1 && exactCompanies[0] === "ckd" && year === "2026" && !/하반기/u.test(cutoff.text) &&
      periods.length === 1 && periods[0] === "반기" && ckdTreasuryInitialQuestion(cutoff.text));
  const ckd510Filing = !referenceCorrectionLookup && asksForCkd510Filings(cutoff.text);
  const cpReview = (typeof __KDP_CENTRAL_PREVIEW__ === "undefined" || __KDP_CENTRAL_PREVIEW__) && cpReviewQuestion(cutoff.text);
  const ownershipTransfer = asksForOwnershipTransferReview(cutoff.text);
  const treasuryWorkflow = (typeof __KDP_CENTRAL_PREVIEW__ === "undefined" || __KDP_CENTRAL_PREVIEW__) &&
    !ownershipTransfer && treasuryWorkflowLookup({question:plain,companies:exactCompanies,outside:Boolean(externalCompanies.length),
      year,periods,receipts,titlePeriods});
  const approvalIssuers = treasuryApproval && !externalCompanies.length ? treasuryApprovalCompanies(cutoff.text,scopedCompanies,receipts) : scopedCompanies;
  return {companies: treasuryApproval ? approvalIssuers : assetStatement ? assetCompanies : electronicAgm
    ? electronicAgmCompanies(cutoff.text,scopedCompanies) : annualDividend || agmCharter || agmVotes || treasuryTransition || meetingNotice ?
      scopedCompanies : publicEvent ? eventCompanies : exactCompanies,
    externalCompanies,
    topics, terms, periods, titlePeriods, year, historical, cutoff, knowledgeDate, resolution, observedResolution, dividendRecord, listingOnly,
    receipts, treasuryComparison, treasuryReceiptLookup, ckdTreasuryAttachment, ckdTreasuryInitial, referenceCorrectionLookup, correctionConflictLookup, fiscalYears, correctionFamily, correctionHistory, correctionHistoryLookup,
    correctionHistoryThrough, dividendComparisonRequested, dividendComparisonAvailable,
    correctionIssuer, pairedKyongboEvent, pairedKyongboPublications, pairedKyongboThrough: cutoff.state === "dated" ? cutoff.date : snapshot.asOf,
    kyongboSuspension, kyongboTrading, kyongboCourt, kyongboFunding, suspensionIssuer: directIssuer,
    treasuryGroupLookup, treasuryGroupPeriod, treasuryGroupThrough,
    annualDividend, annualDividendThrough, annualDividendMinute, kindTreasury, agmCharter, agmCharterThrough, treasuryExercise, exerciseThrough, treasuryRatio, treasuryTransition, treasuryApproval,
    krxMarketReview, englishAgm, agmVotes, meetingNotice, electronicAgm, governancePreparation,governanceMinute:timedGovernance?.minute,
    assetStatement, publicEvent, compensation, ckd510Filing, cpReview, ownershipTransfer, treasuryWorkflow,
    correctionFields: referenceCorrectionLookup || correctionHistoryLookup ? correctionFieldsRequested(cutoff.text) : []};
}

const dart = (receipt: string) => "https://dart.fss.or.kr/dsaf001/main.do?rcpNo=" + receipt;
const link = (label: string, url: string): ChatSource => ({label, url});
const casePath = (id: string) => link("사이트 공시 사례", "#cases-" + id);
const treasuryRuleSources = [
  link("자본시장법 시행령 제176조의2 제6항", treasury.ruleSources[0].url),
  link("증권의 발행 및 공시 등에 관한 규정 제4-3조 제9항 · 2026.06.30 고시", "https://www.fsc.go.kr/po040200/87214"),
];
const caseChecks: ChatEvidence[] = cases.flatMap(item => [
  {id: item.id, title: item.title, kind: "rule", text: item.rule, topic: item.id,
    ...(item.id === "treasury" ? {availableOn: treasury.ruleEffective, effectiveOn: treasury.ruleEffective} : {}),
    links: [...(item.id === "treasury" ? [...treasuryRuleSources, ...item.ruleSources] : item.ruleSources), casePath(item.id)]},
  ...item.checks.map(check => ({id: item.id + "-" + check.company, title: item.title + " · 작성 점검", kind: "fact" as const,
    company: chatCompanies[check.company as ChatCompany], topic: item.id, text: check.action,
    ...("reportPeriod" in check ? {reportPeriod: check.reportPeriod, reportYear: check.reportYear} : {}),
    links: [...("sources" in check ? check.sources ?? item.ruleSources : item.ruleSources), casePath(item.id)]})),
  ...item.examples.map((entry, i) => ({id: item.id + "-case-" + i, title: entry.filing, kind: "example" as const,
    company: entry.company, topic: item.id, text: entry.after,
    ...(item.id === "treasury" ? {reportPeriod: reportPeriods(entry.filing)[0], reportYear: /^(20\d{2})년/u.exec(entry.filing)?.[1]} : {}),
    links: [...entry.sources, casePath(item.id)]})),
]);
const registeredCases = caseChecks.filter(item => item.kind === "example").map(item => {
  const dates = item.links.filter(source => source.url.startsWith("https://")).map(source => {
    const date = /[?&]rcpNo=(20\d{2})(\d{2})(\d{2})\d{6}(?!\d)|\/external\/(20\d{2})\/(\d{2})\/(\d{2})\//u.exec(source.url);
    return date && (date[1] ? date.slice(1, 4) : date.slice(4, 7)).join("-");
  });
  const date = dates.length && dates.every(Boolean) ? dates.sort().at(-1) ?? undefined : undefined;
  return {...item, date, availableOn: date, reportPeriod: reportPeriods(item.title)[0],
    reportYear: /^(20\d{2})년/u.exec(item.title)?.[1]};
});
const commonChecks: ChatEvidence[] = common.flatMap(group => [
  {id: "common-" + group.id, title: group.title, kind: "rule", topic: group.id, text: group.summary,
    links: [...group.sources.slice(0, 2), link("사이트 공통 기준", "#rules-" + group.id)]},
  ...group.checks.map((check, index) => ({id: group.id + "-check-" + index, title: check.title, kind: "rule" as const,
    topic: group.id, text: check.action, action: "reference" in check ? check.reference : undefined,
    location: "reference" in check ? check.reference : undefined,
    keywords: "keywords" in check ? check.keywords : undefined,
    links: [link("사이트 공통 기준", "#rules-" + group.id),
      ...("sources" in check && check.sources ? check.sources : group.sources.slice(0, 1))]})),
]);
const treasuryStateLabels: Record<string, string> = {
  reflected: "정정본에 자기주식보고서 첨부 확인", quarter_exempt: "분기 자기주식보고서 첨부 예외",
  attached: "자기주식보고서 첨부 확인", no_holding: "자기주식 보유 없음",
  correction_candidate: "첨부 대상 · 접수 당시 첨부 여부 미확인", needs_evidence: "첨부 여부 판단 보류",
};

function treasuryBody(source?: {url: string; sha256: string} | null) {
  if (!source?.sha256) return undefined;
  return (["initial", "corrected"] as const).find(edition => {
    const item = ckdTreasuryBody[edition];
    return item.url === source.url && item.sha256 === source.sha256;
  });
}

function treasuryComparisonFor(item: TreasuryHistory, selected: TreasuryHistory["versions"][number]): TreasuryComparison {
  const initial = treasuryFiling(item.initial, item.initialAsOf?.stockSource, item.initialAsOf ?? item.initial);
  const showCorrection = selected.receipt === item.latest.receipt && selected.receipt !== item.initial.receipt;
  const corrected = showCorrection ? treasuryFiling(item.latest, item.holdings.stockSource) : undefined;
  const tableUrl = showCorrection ? item.latestCorrectionUrl : undefined;
  const verifiedTable = tableUrl === ckdTreasuryBody.correctionTable.url ? ckdTreasuryBody.correctionTable : undefined;
  const correctionTable = tableUrl ? {
    text: verifiedTable?.text,
    source: link("정정신고 · 정정사항 표", verifiedTable ? tableUrl + "#:~:text=" + verifiedTable.row : tableUrl),
  } : undefined;
  const attachmentNote = corrected && item.initial.receipt === ckdTreasuryInitialReceipt && item.latest.listingSha256 && item.latest.attachment
    ? `DART 누적 첨부 메뉴의 게시일은 ${item.latest.attachment.postedOn}입니다. 이 날 실제로 처음 첨부한 접수와 시각은 미확인입니다.`
    : undefined;
  return {initial, corrected, correctionTable, attachmentNote, checkedThrough: treasury.checkedOn};
}

function treasuryFiling(version: TreasuryVersion, stockSource?: TreasuryHistory["holdings"]["stockSource"],
                        filingEvidence: Pick<TreasuryVersion, "attachment"> = version): TreasuryFiling {
  const observedAttachment = filingEvidence.attachment;
  const attachment = version.listingSha256 && observedAttachment && observedAttachment.postedOn <= version.date ? observedAttachment : null;
  const body = treasuryBody(stockSource);
  return {receipt: version.receipt, date: version.date,
    attachment: attachment ? "첨부 확인 · 게시일 " + attachment.postedOn : "첨부 여부 미확인",
    body: body && ckdTreasuryBody[body].text,
    sources: [
      link("DART 첨부선택 메뉴 · 누적 목록", version.url + "#att"),
      ...(attachment ? [link("자기주식보고서 첨부 원문", attachment.url)] : []),
      ...(body ? ckdTreasuryBodySources(body) : stockSource?.sha256 ? [link("본문 I.4 주식의 총수 등", stockSource.url)] : []),
    ]};
}

function treasuryFact(item: TreasuryHistory, cutoff?: string, compare = false): ChatEvidence | undefined {
  const filing = treasuryFilingAt(item, cutoff);
  if (!filing) return;
  const {selected, latest, state, shares, stockSource, visibleAttachment, kindNoHoldingSource, kindStockSource, kindAttachmentSource} = filing;
  const verifiedBody = treasuryBody(stockSource);
  const notesSource = latest ? item.holdings.noteSource : undefined;
  const mismatch = latest ? item.holdings.classMismatch : undefined;
  const ebConflict = latest && item.holdings.reason === "eb_end_date_conflict";
  const classNames = (counts: Record<string, number>) =>
    Object.entries(counts).map(([name, count]) => name + " " + count.toLocaleString("ko-KR") + "주").join(", ");
  const period = item.report === "분기보고서" ? Math.ceil(Number(item.periodEnd.slice(5, 7)) / 3) + "분기"
    : item.report.replace("보고서", "");

  let action: string;
  if (state === "correction_candidate") {
    action = (period === "반기" ? "반기말" : "결산기말") + " 자기주식을 보유해 첨부 대상입니다. 접수 당시 첨부 목록을 확인하고 미첨부가 확인되면 정정 제출을 검토하세요.";
  } else if (state === "reflected" || state === "attached") {
    action = "첨부 확인 · 첨부 누락만을 이유로 다시 정정할 필요는 없습니다.";
  } else if (state === "quarter_exempt") {
    action = "분기보고서의 자기주식보고서 미첨부만으로 정정할 필요는 없습니다. 본문 I.4의 보유 수량·주식 종류·취득 및 처분 현황을 대조하세요. 다음 사업·반기보고서 기말에 자기주식을 보유하면 자기주식보고서 첨부 여부를 확인하세요.";
  } else if (state === "needs_evidence") {
    action = "이 접수본의 자기주식 보유와 첨부 여부를 원문과 접수 내역에서 확인하세요.";
  } else {
    action = "별도 자기주식보유처분계획서의 첨부 조건과 본문 기재는 공통 기준에서 대조합니다.";
  }
  if (mismatch) {
    action += " 본문 우선 확인 · 주식의 총수 현황은 " + classNames(mismatch.totalClasses)
      + ", 취득·처분 현황 총계는 " + classNames(mismatch.movementClasses)
      + "입니다. 주식 종류를 대조하고 오류가 확인되면 추가 정정 필요성을 검토하세요.";
  }
  if (ebConflict) action += " 교환사채 권리행사 종료일도 재무제표 주석과 대조하세요.";
  if (cutoff && cutoff > treasury.checkedOn) {
    action += " 저장된 판본 이력은 " + treasury.checkedOn + "까지 확인했습니다. 기준일까지 후속 공시를 확인하세요.";
  }

  return {id: item.id, title: period + " 자기주식보고서", kind: "fact", company: item.company, topic: "treasury",
    reportPeriod: period, reportYear: item.periodEnd.slice(0, 4),
    text: "보고서 기준일 " + item.periodEnd + " · " + (treasuryStateLabels[state] ?? treasuryStateLabels.needs_evidence)
      + (shares == null || verifiedBody ? "" : " · 자기주식 " + shares.toLocaleString("ko-KR") + "주")
      + (visibleAttachment ? " · 첨부 게시일 " + visibleAttachment.postedOn : "")
      + (verifiedBody ? "\n" + ckdTreasuryBody[verifiedBody].text : ""),
    action, date: selected.date, availableOn: selected.date,
    decision: {title: (cutoff && cutoff > treasury.checkedOn ? "마지막 확인 · " : "")
      + (treasuryStateLabels[state] ?? treasuryStateLabels.needs_evidence),
      level: state === "correction_candidate" ? "priority" : "review"},
    location: stockSource ? "I. 회사의 개요 · 4. 주식의 총수 등" : "DART 공시 본문과 첨부문서 목록",
    ...(compare ? {treasuryComparison: treasuryComparisonFor(item, selected)} : {}),
    links: [
      ...(verifiedBody ? ckdTreasuryBodySources(verifiedBody) : stockSource?.sha256 ? [link("주식의 총수 등 · 선택 판본", stockSource.url)] : []),
      ...(kindStockSource ? [kindStockSource] : []),
      ...(kindNoHoldingSource ? [kindNoHoldingSource] : []),
      ...(latest && item.latestCorrectionUrl ? [link("정정신고 · 정정사항 표", item.latestCorrectionUrl)] : []),
      link("DART 선택 판본 · 첨부문서 목록", selected.url),
      ...(visibleAttachment ? [link("자기주식보고서 첨부 원문", visibleAttachment.url)] : []),
      ...(kindAttachmentSource ? [kindAttachmentSource] : []),
      ...(ebConflict && notesSource?.sha256 ? [link("재무제표 주석 · 교환사채", notesSource.url)] : []),
      ...(!cutoff ? [link("첨부 판본 비교", "#rules-treasury")] : []),
    ]};
}
const treasuryFacts = treasury.cases.flatMap(item => treasuryFact(item) ?? []);
const dividendFacts: ChatEvidence[] = dividend.map(item => ({
  id: "dividend-evidence-" + item.id, title: "배당기준일과 지배구조 핵심지표", kind: "fact",
  company: item.company, topic: "dividend", text: "2026년 기업지배구조보고서의 현금배당 예측가능성 지표는 " + item.governance.indicator +
    ". 2025년 결산 배당 기준일은 " + item.dividend.recordDate + ", 배당액 확정일은 " + item.dividend.confirmedOn + "입니다.",
  action: item.nextAction, links: [link("기업지배구조보고서", item.governance.url), link("결산배당 원문", item.dividend.decisionUrl), link("정관·실적 대조", "#cases-dividend")],
}));
const governanceFacts: ChatEvidence[] = krxGovernance.companies.map(item => {
  const id = (Object.keys(chatCompanies) as ChatCompany[]).find(key => chatCompanies[key] === item.company)!;
  const values = indicators.rows.map(row => row.label + " " + row.values[id]);
  return {id: "governance-ox-" + id, title: "2026년 기업지배구조 핵심지표 O/X", kind: "fact", topic: "governance", company: item.company,
    relatedTopics: ["dividend"], keywords: ["O/X", "핵심지표", "준수 현황"],
    text: "공시 표의 핵심지표 " + values.length + "개 중 O " + values.filter(value => value.endsWith(" O")).length + "개 · X " +
      values.filter(value => value.endsWith(" X")).length + "개. " + values.join(", "),
    date: "2026-06-01", availableOn: "2026-06-01", location: "기업지배구조보고서 · 지배구조 핵심지표 준수 현황표",
    links: [link("DART 공시 원문", dart(item.report)), link("사이트 핵심지표 표", "#rules-governance")]};
});
const assetFacts = datedAssetEvidence(groupAssetCheckedThrough);

export const publicEvidence: ChatEvidence[] = [
  ...caseChecks, ...commonChecks, ...treasuryFacts, ...dividendFacts, ...governanceFacts, ...assetFacts,
  ...krxGovernance.checks.map(check => ({id: "governance-" + check.id, title: check.label, kind: "rule" as const,
    topic: "governance", text: check.text, links: [link("KRX 가이드라인 PDF", krxGovernance.guide + "#page=" + check.pages[0])]})),
  ...bio.checks.map(check => ({id: "bio-krx-" + check.id, title: check.title, kind: "rule" as const,
    topic: "bio-krx", text: check.change, action: check.action, date: "2026-12-03",
    links: [link("KRX 가이드라인 PDF " + check.pages[0] + "쪽", bio.pdfUrl + "#page=" + check.pages[0])]})),
  ...snapshot.rules.flatMap(rule => {
    const text = [rule.scope_of_latest_amendment, rule.report_type_condition, rule.company_action]
      .find(value => value?.trim() && !/^[a-z0-9_]+$/i.test(value.trim()));
    return text ? [{id: rule.id, title: rule.title, kind: "rule" as const,
      text, links: [link("공식 안내", rule.notice_url)]}] : [];
  }),
  ...snapshot.findings.map(item => ({id: item.id, title: item.title, kind: "fact" as const,
    company: chatCompanies[item.company_id as ChatCompany], text: item.instructions, date: item.date,
    links: item.evidence.slice(0, 3).map(e => link(e.location, e.url))})),
];

export function matchesCorrectionIssuer(query: ReturnType<typeof chatQuery>, filing: {company: string; subject?: string}) {
  if (query.correctionIssuer && filing.subject === chatCompanies.kb) return filing.company === chatCompanies[query.correctionIssuer];
  return query.companies.every(company => chatCompanies[company] === filing.company);
}

export function correctionReceiptEvidence(query: ReturnType<typeof chatQuery>, receipt: string): ChatEvidence | undefined {
  const {cutoff} = query;
  if (cutoff.state === "invalid" || cutoff.state === "ambiguous" || query.resolution === null) return;
  if (query.correctionHistoryLookup && (!query.correctionFamily || !query.correctionHistoryThrough)) return;
  const filing = correctionReference(receipt, query.correctionFamily, query.fiscalYears);
  const through = query.correctionHistoryThrough ?? query.knowledgeDate;
  if (!filing || (through && filing.date > through) ||
      !matchesCorrectionIssuer(query, filing) ||
      query.externalCompanies.some(company => normalized(company) !== normalized(filing.company))) return;
  const changes = query.correctionFields.length ? filing.changes.filter(change =>
    query.correctionFields.some(field => matchesCorrectionField(change, field))) : filing.changes;
  return {id: receipt, title: filing.title, kind: "example", company: filing.company,
    date: filing.date, availableOn: filing.date, correctionChanges: changes,
    text: changes.map(change => change.label + " · " + change.text).join("\n"), links: changes.map(change => change.source)};
}

export function searchDisclosureLibrary(question: string, company: ChatCompany | "all" = "all", extraFilings: ChatFiling[] = []): ChatEvidence[] {
  const query = chatQuery(question, company);
  if (query.treasuryWorkflow || query.ownershipTransfer || query.kindTreasury || query.cutoff.state === "invalid" || query.cutoff.state === "ambiguous" || query.resolution === null ||
    query.titlePeriods.some(period => !period.periodEnd)) return [];
  if (query.ckdTreasuryInitial) {
    if (query.companies.some(company => company !== "ckd") || query.year && query.year !== "2026" ||
        query.periods.some(period => period !== "반기") || /하반기/u.test(query.cutoff.text)) return [];
    const history = treasury.cases.find(item => item.initial.receipt === ckdTreasuryInitialReceipt);
    if (!history || query.knowledgeDate && query.knowledgeDate < history.initial.date) return [];
    const original = treasuryFact(history, history.initial.date);
    return original ? [original] : [];
  }
  if (query.cpReview || query.krxMarketReview || query.agmVotes || query.meetingNotice || query.treasuryRatio || query.treasuryTransition || query.compensation || query.ckd510Filing || query.ckdTreasuryAttachment || query.kyongboSuspension || query.kyongboTrading || query.kyongboCourt || query.kyongboFunding || query.assetStatement || query.publicEvent ||
      query.governancePreparation && !query.governancePreparation.completePlan) return [];
  const cutoff = query.knowledgeDate;
  const receipts = new Set(query.receipts);
  if (query.treasuryExercise && query.exerciseThrough) {
    return treasuryExerciseEvidence(query.companies[0], query.receipts, query.periods, query.year, query.exerciseThrough,
      /최초\s*(?:본|제출|공개)/u.test(query.cutoff.text));
  }
  if (query.treasuryGroupLookup) {
    if (!query.treasuryGroupPeriod || !query.treasuryGroupThrough) return [];
    return treasuryCompanyReview(query.treasuryGroupPeriod, query.treasuryGroupThrough, query.companies.map(company => chatCompanies[company]))
      .map(row => ({id: row.receipt ?? `treasury-unconfirmed-${row.company}`, title: row.company, kind: "fact", company: row.company,
        topic: "treasury", text: (row.shares == null ? "기준일 보유 미확인" : `기준일 자기주식 ${row.shares.toLocaleString("ko-KR")}주`) +
          ` · ${row.attachment}` + (row.published ? ` · 첨부 게시일 ${row.published}` : ""),
        date: row.date, availableOn: row.date, links: row.sources, action: row.followUp}));
  }
  if (query.pairedKyongboEvent) {
    const event = kyongboEventPairs[query.pairedKyongboEvent];
    return kyongboFilingRows(query.pairedKyongboEvent, query.pairedKyongboThrough, query.pairedKyongboPublications).flatMap(row => [
      {receipt: row.direct, issuer: chatCompanies.kb}, {receipt: row.parent, issuer: chatCompanies.hold},
    ].map(({receipt, issuer}) => ({id: receipt, title: event.title, kind: "example", company: issuer,
      date: row.date, availableOn: row.date, text: row.detail, links: [{
        ...correctionVersionSource(receipt, row.original), url: kyongboKindRow(receipt, row.anchor),
      }]})));
  }
  if (query.correctionConflictLookup && !query.correctionHistoryLookup) {
    const evidence = correctionConflictEvidence(query) ?? compareRegisteredCorrectionBody(query);
    return evidence ? [evidence] : [];
  }
  if (query.referenceCorrectionLookup) {
    const evidence = receipts.size === 1 ? correctionReceiptEvidence(query, query.receipts[0]) : undefined;
    return evidence ? [evidence] : [];
  }
  if (query.correctionHistoryLookup) {
    const family = query.correctionFamily;
    if (!family || !query.correctionHistoryThrough) return [];
    return correctionHistoryVersions(family, query.correctionHistoryThrough).map(({receipt, date, original}) => ({
      id: receipt, title: family.title, company: family.company, kind: "listing", date, availableOn: date, reportYear: family.fiscalYear,
      correctionVersion: original ? "original" : "correction", text: original ? "최초 제출" : "기재정정",
      links: [correctionVersionSource(receipt, original)],
      dividendVersion: query.dividendComparisonAvailable && !query.correctionConflictLookup ? dividendVersionEvidence(receipt) : undefined,
    }));
  }
  if (query.annualDividend && query.annualDividendThrough) {
    return annualDividendEvidence(query.annualDividend,query.companies,query.annualDividendThrough,query.receipts,query.annualDividendMinute);
  }
  if (query.agmCharter && query.agmCharterThrough) {
    return agmCharterEvidence(query.agmCharter, query.companies, query.agmCharterThrough, query.receipts);
  }
  if (query.externalCompanies.length) {
    const names = new Set(query.externalCompanies.map(normalized));
    return [...registeredCases, ...mergerFilingsAt(cutoff ?? mergerKnowledgeDate, query.cutoff.text)].filter(item =>
      item.company && splitCompanyNames(item.company).some(name => names.has(normalized(name))) &&
      (!cutoff || (item.availableOn && item.availableOn <= cutoff)) &&
      (!query.topics.size || (item.topic && query.topics.has(item.topic))) &&
      (!query.periods.length || (!!item.reportPeriod && query.periods.includes(item.reportPeriod))) &&
      (!query.periods.length || !query.year || query.year === item.reportYear) &&
      (!receipts.size || item.links.some(source => {
        const receipt = /[?&]rcpNo=(\d{14})(?!\d)/u.exec(source.url)?.[1];
        return receipt && receipts.has(receipt);
      })) && item.links.some(source => /^https:\/\//u.test(source.url))).slice(0, 8);
  }
  if (query.treasuryReceiptLookup && (receipts.size !== 1 || query.receipts.some(hasTreasuryCorrectionReceipt))) {
    if (receipts.size !== 1 || (cutoff && cutoff < ckdTreasuryCorrectionDate) ||
        (query.companies.length && !query.companies.includes("ckd")) ||
        (query.year && query.year !== "2026") || (query.periods.length && !query.periods.includes("반기"))) return [];
    const [receipt] = receipts;
    const fields = treasuryCorrectionFields(receipt);
    if (!fields) return [];
    return [{id: receipt, title: "종근당 2026년 반기보고서 정정", kind: "fact", company: chatCompanies.ckd, topic: "treasury",
      date: ckdTreasuryCorrectionDate, availableOn: ckdTreasuryCorrectionDate,
      text: fields.map(field => field.text).join("\n"), treasuryReceiptFields: fields,
      links: fields.flatMap(field => field.source ? [field.source] : [])}];
  }
  const filings = [...new Map([...snapshot.filings, ...extraFilings].map(item => [item.receipt_no, item])).values()]
    .filter(item => !/철회|취소/.test(item.remarks ?? ""));
  const listings: ChatEvidence[] = filings.map(item => {
    const reported = /(?:분기|반기|사업)보고서\s*\((20\d{2})\./u.exec(item.title);
    return {id: item.receipt_no, title: item.title, kind: "listing", company: chatCompanies[item.company_id as ChatCompany],
      text: "사이트 공시 목록의 접수일은 " + item.received_date + "입니다.", date: item.received_date, availableOn: item.received_date,
      reportYear: reported?.[1], links: [link("DART 제출 원문", item.url)]};
  });
  if (query.dividendRecord && cutoff && !query.resolution) {
    const recordEvidence = dividendRecordEvidence(cutoff, query.companies.length === 1 ? query.companies[0] : undefined);
    const exampleLinks = recordEvidence.filter(item => item.kind === "example").flatMap(item => item.links);
    if (recordEvidence.length && [...receipts].every(receipt =>
      exampleLinks.some(source => source.url.includes("rcpNo=" + receipt)))) return recordEvidence;
  }
  const focus = new Set(query.companies.map(id => chatCompanies[id]));
  const primaryTopics = Math.max(0, ...query.topics.values());
  const terms = query.terms.map(normalized).filter(term => term.length > 1);
  const normalizedQuestion = normalized(question);
  const compare = query.treasuryComparison && !receipts.size && focus.size === 1 && query.periods.length === 1 && !!query.year;
  const evidence = cutoff || compare
    ? [...publicEvidence.filter(item => !treasuryFacts.includes(item) && (!cutoff || !assetFacts.includes(item))),
      ...treasury.cases.flatMap(item => treasuryFact(item, cutoff, compare) ?? []),
      ...(cutoff ? datedDisclosureEvidence(cutoff, query.cutoff.text) : [])]
    : publicEvidence;
  const ranked = [...evidence, ...listings].flatMap(item => {
    const exactReceipt = item.kind === "listing" && receipts.has(item.id);
    const appliesOn = item.topic === "merger-fair-value" && query.resolution ? query.resolution : cutoff;
    const upcoming = Boolean(appliesOn && item.effectiveOn && item.effectiveOn > appliesOn);
    if ((query.listingOnly && item.kind !== "listing") ||
        (focus.size && item.company && !focus.has(item.company) && item.kind !== "example") ||
        (cutoff ? (!item.availableOn || item.availableOn > cutoff ||
          (item.kind === "rule" && (!item.effectiveOn || (upcoming && !item.showUpcoming) ||
            (item.effectiveBefore && appliesOn && appliesOn >= item.effectiveBefore)))) :
          (query.historical && (!item.date || item.date.slice(0, 4) > query.year))) ||
        (item.reportPeriod && query.periods.length && !query.periods.includes(item.reportPeriod)) ||
        (!exactReceipt && item.reportYear && query.periods.length && query.year && item.reportYear !== query.year)) return [];
    const title = normalized(item.title);
    const body = normalized(item.text);
    const matchesPeriod = query.periods.some(period => item.reportPeriod === period || title.includes(period) ||
      (period === "3분기" && /분기보고서.*\.09\b/.test(title)) ||
      (period === "1분기" && /분기보고서.*\.03\b/.test(title)));
    const topic = Math.max(query.topics.get(item.topic ?? "") ?? 0,
      ...(cutoff ? item.relatedTopics ?? [] : []).map(key => query.topics.get(key) ?? 0));
    if (cutoff && query.topics.size && item.topic && !topic) return [];
    const titleHits = terms.filter(term => title.includes(term));
    const bodyHits = terms.filter(term => body.includes(term));
    const wideTopic = topic >= primaryTopics - 1 && topic > 0;
    const meaningfulTitle = titleHits.some(term => !/^(?:[1-4]분기|반기|사업보고서|공시|규정|기준|계약|보고서)$/.test(term));
    if (!wideTopic && !meaningfulTitle && bodyHits.length < 2 && !exactReceipt &&
        !(item.kind === "listing" && focus.size && matchesPeriod)) return [];
    if (query.periods.length && item.kind === "listing" && !matchesPeriod && !exactReceipt) return [];
    const matchesCheck = wideTopic && item.keywords?.some(keyword => normalizedQuestion.includes(normalized(keyword)));
    const score = (wideTopic ? 13 + topic : 0) + titleHits.length * 5 + bodyHits.length * 2 +
      (matchesCheck ? 12 : 0) +
      (focus.has(item.company ?? "") ? 7 : 0) + (item.action ? 2 : 0) + (item.id.startsWith("dividend-evidence") ? 3 : 0) +
      (matchesPeriod ? 15 : 0) + (query.year && (title.includes(query.year) || item.date?.startsWith(query.year)) ? 4 : 0) +
      (item.kind === "listing" ? -14 : 0) + (exactReceipt ? 50 : 0);
    return [{item: cutoff ? {...item, upcoming, links: item.links.filter(source => !source.url.startsWith("#"))} : item, score}];
  }).sort((a,b) => b.score - a.score || (b.item.date ?? "").localeCompare(a.item.date ?? ""));
  if (listings.some(item => receipts.has(item.id)) || ((query.listingOnly || query.treasuryReceiptLookup) && receipts.size)) {
    return ranked.flatMap(({item}) => item.kind === "listing" && receipts.has(item.id) ? [item] : []);
  }
  const rules = ranked.filter(({item}) => item.kind === "rule").slice(0, 2);
  const facts = ranked.filter(({item}) => item.kind === "fact" && (!focus.size || focus.has(item.company ?? ""))).slice(0, 3);
  const examples = ranked.filter(({item}) => item.kind === "example").slice(0, 2);
  const foundFilings = ranked.filter(({item}) => item.kind === "listing").slice(0, 3);
  if (!rules.length && !facts.length && !examples.length) return foundFilings.map(({item}) => item);
  const ordered = focus.size ? [...facts, ...rules, ...examples] : [...rules, ...facts, ...examples];
  return [...ordered, ...foundFilings.slice(0, 1)].slice(0, 8).map(({item}) => item);
}
