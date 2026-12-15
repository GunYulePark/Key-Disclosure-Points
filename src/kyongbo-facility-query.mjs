import funding from './kyongbo-facility-funding.json' with {type:'json'};
import {disclosureIssuerMentions, disclosureQueryScope, kyongboReportingIssuer} from './disclosure-query-base.mjs';

const companyPlans = [
  ...funding.decisions.map(row => ({...row,periodEnd:null})),
  ...funding.plans.map(({kind,...row}) => row),
].map(row => ({...row,authority:'DART',displayTitle:row.title}));
const kindPlans = funding.plans.map(({kind,source,...row}) => ({...row,authority:'KIND',receipt:kind.kindReceipt,
  displayTitle:kind.kindTitle,publishedAt:kind.kindPublishedAt,source:{label:`KIND 경보제약 ${row.title} · 투자 계획`,
    url:kind.kindUrl + new URL(source.url).hash,sha256:kind.kindSha256,xpath:kind.xpath,excerpt:source.excerpt}}));

export const kyongboFundingFilings = [...companyPlans,...kindPlans];
const byReceipt = new Map(kyongboFundingFilings.map(plan => [plan.receipt,plan]));
export const kyongboConstructionRows = kyongboFundingFilings.flatMap(plan => {
  const dart = plan.authority === 'KIND' ? funding.plans.find(row => row.kind.kindReceipt === plan.receipt) : undefined;
  return Object.entries(funding.constructionEvidence[dart?.receipt ?? plan.receipt] ?? {}).map(([field,row]) => ({
    field,label:row.label,value:row.value,section:row.section,plan,
    source:dart ? {...row.source,label:row.source.label.replace('DART','KIND'),
      url:dart.kind.kindUrl + new URL(row.source.url).hash,sha256:dart.kind.kindSha256,xpath:row.kindXPath} : row.source,
  }));
});
const board = funding.boardResolution;
export const kyongboFundingBoardFilings = Object.entries(board.proofs).map(([receipt,source]) => ({
  ...byReceipt.get(receipt),source,decidedOn:board.decidedOn,outcome:board.outcome,
}));

export function kyongboFundingBoardForReceipt(receipt, asOf) {
  return kyongboFundingBoardFilings.find(row => row.receipt === receipt && row.publishedOn <= asOf);
}

export function kyongboFundingMirrorReceipt(receipt) {
  return funding.plans.find(row => row.receipt === receipt)?.kind.kindReceipt;
}

export const kyongboFundingNoticeId = 'fsc:87609';
const fscFundingNotice = /금융위(?:원회)?.{0,20}(?:정책\s*자금|대출|자금\s*지원)/u;
const industryNotice = /산업통상(?:자원)?부|산업부/u;

export function kyongboFundingAgency(edition) {
  const {agency} = funding;
  if (edition === 'fsc') return {documentId:kyongboFundingNoticeId,publishedOn:agency.publishedOn,
    publisher:'금융위원회',authority:'FSC',proofs:agency.proofs,paragraphs:agency.htmlParagraphSha256};
  const industry = edition === 'motir';
  const version = industry ? agency.industryReference : agency.fscRepublication;
  const label = industry ? '산업통상부 참고자료' : '금융위 정책브리핑 전재본';
  const proofs = Object.fromEntries(Object.entries(agency.proofs).map(([field,proof]) => [field,{
    ...proof,label:proof.label.replace('금융위',label),url:version.url + new URL(proof.url).hash,
    xpath:version.paragraphs[field === 'meeting' ? 'meeting' : 'company'].xpath,
  }]));
  return {documentId:version.documentId,publishedOn:version.publishedOn,publisher:industry ? '산업통상부' : '금융위원회',
    authority:industry ? 'MOTIR' : 'FSC',proofs,paragraphs:Object.fromEntries(Object.values(version.paragraphs).map(row => [row.xpath,row.sha256]))};
}

export function asksForKyongboFacilityFunding(text) {
  return asksForKyongboConstruction(text) || (/국민\s*성장\s*펀드|첨단\s*전략\s*산업\s*기금|406\s*억/u.test(text) || fscFundingNotice.test(text) ||
      industryNotice.test(text) && /대출|정책\s*자금|자금\s*지원/u.test(text)) &&
    /경보제약|adc|시설.{0,6}투자|공장|설비|406\s*억/iu.test(text);
}

export const asksForKyongboConstruction = text => /\badc\b/iu.test(text) &&
  /건설\s*중인\s*자산|유형\s*자산.{0,6}주석.{0,14}(?:준공|완공)|공장.{0,12}(?:실제|누적)\s*(?:지급|집행)/u.test(text);

export function kyongboFundingScope(text, companies, receipts, asOf) {
  const constructionLookup = asksForKyongboConstruction(text);
  const {mentions} = disclosureIssuerMentions(text);
  const holdingReport = mentions.some(mention => mention.company === 'hold' &&
    /^(?:[의가이]|에서)?\s*(?:20\d{2}\s*년\s*)?(?:[1-4]\s*)?(?:사업|반기|분기)\s*보고서/u.test(text.slice(mention.end)));
  const namedSubmitter = /제출\s*(?:회사|인)\s*[:=]|(?:가|이|에서)\s*(?:(?:직접|자체)\s*)?(?:제출|공시(?:하|했|한))/u.test(text);
  const holdingFiling = holdingReport || namedSubmitter && kyongboReportingIssuer(text) === 'hold';
  const companyMatches = !holdingFiling && companies.includes('kb') && !companies.includes('ckd') &&
    (companies.length === 1 || /자회사|종속회사/u.test(text));
  const receiptMatches = !companies.length && receipts.some(receipt => byReceipt.has(receipt));
  if (!companyMatches && !receiptMatches) {
    return {companyMatches:false,plans:[],planRows:[],boardFilings:[],constructionRows:[],missingReceipts:[],missingPeriods:[],agencyFields:[],industryFields:[],unavailable:['company_scope']};
  }

  const {periodEnds,invalidReportTitlePeriod} = disclosureQueryScope(text);
  const reports = [...text.matchAll(/(?:반기|상반기|하반기|[1-4]\s*분기|사업)\s*보고서/gu)].map(([name]) =>
    name.replace(/\s+/gu,'').replace(/^상반기/u,'반기'));
  const decisionOnly = !reports.length && !periodEnds.length && /정정\s*(?:본|공시)|최초\s*(?:공시|결정)/u.test(text);
  const mentionsKind = /\bkind\b/iu.test(text);
  const mentionsDart = /\bdart\b/iu.test(text);
  const authority = constructionLookup && mentionsKind !== mentionsDart ? mentionsKind ? 'KIND' : 'DART' : undefined;
  const candidates = receipts.length ? receipts.flatMap(receipt => byReceipt.get(receipt) ?? []) : authority === 'KIND' ? kindPlans : companyPlans;
  const choices = invalidReportTitlePeriod ? [] : candidates.filter(row => row.publishedOn <= asOf &&
    (!authority || row.authority === authority) && (!constructionLookup || row.periodEnd) &&
    (!periodEnds.length || row.periodEnd && periodEnds.includes(row.periodEnd)) &&
    (!reports.length || reports.includes(row.title)) && (!decisionOnly || !row.periodEnd));
  const firstDecision = decisionOnly && /최초/u.test(text);
  const namedIndustry = industryNotice.test(text);
  const namedFinance = /금융위/u.test(text);
  const companyOriginal = /DART|KIND|회사\s*공시|공시한\s*(?:투자|공장|시설)|960\s*억|준공|완공|투자.{0,10}집행/iu.test(text);
  const planRequested = Boolean(constructionLookup || receipts.length || reports.length || periodEnds.length || companyOriginal ||
    !namedIndustry && !namedFinance && /(?:공장|시설)\s*투자|투자\s*(?:금액|계획)/u.test(text));
  const comparePeriods = constructionLookup && periodEnds.length > 1;
  const plans = !planRequested ? [] : receipts.length ? choices : comparePeriods ? periodEnds.flatMap(period => choices.findLast(row => row.periodEnd === period) ?? []) :
    firstDecision ? choices.slice(0,1) : choices.slice(-1);
  const constructionFields = constructionLookup ? [
    ...(/투자\s*(?:계획|금액|액)|예산/u.test(text) ? ['facilityPlanTable'] : []),
    ...(/건설\s*중인\s*자산|장부\s*금액/u.test(text) ? ['constructionBalance'] : []),
    ...(/준공|완공/u.test(text) ? ['completionForecast'] : []),
  ] : [];
  const constructionRows = kyongboConstructionRows.filter(row => plans.includes(row.plan) && constructionFields.includes(row.field));
  const planRows = !constructionLookup || constructionFields.includes('facilityPlanTable') ?
    plans.filter(plan => !constructionRows.some(row => row.plan === plan && row.field === 'facilityPlanTable')) : [];
  const missingReceipts = receipts.filter(receipt => !plans.some(row => row.receipt === receipt));
  const missingPeriods = comparePeriods ? periodEnds.filter(period => !plans.some(row => row.periodEnd === period)) : [];

  const asksLoan = /대출|약정|실행/u.test(text);
  const actualLoan = asksLoan && /실제|실행|약정|수령|입금|금리/u.test(text);
  const boardRequested = /이사회|결의|가결|신규\s*약정|약정\s*안건|약정서.{0,6}체결/u.test(text);
  const boardFilings = boardRequested && !invalidReportTitlePeriod ? kyongboFundingBoardFilings.filter(row =>
    row.publishedOn <= asOf && (receipts.length ? receipts.includes(row.receipt) : row.authority === 'DART') &&
    (!reports.length || reports.includes(row.title)) && (!periodEnds.length || periodEnds.includes(row.periodEnd)) && !decisionOnly) : [];
  const actualFacility = planRequested && (constructionLookup ?
    /(?:준공|완공)\s*(?:되었|했|여부|완료|됐|은\s*확인)|(?:실제|누적)\s*(?:지급|집행|준공|완공)/u.test(text) :
    /준공|완공|투자.{0,12}집행/u.test(text) || !asksLoan && /실제|집행/u.test(text));
  const wantsScope = /406\s*억|대체|같은.{0,8}범위|범위.{0,8}비교|두\s*(?:투자\s*)?금액|공장\s*투자\s*금액|보도\s*자료.{0,12}투자\s*(?:액|금액)/u.test(text);
  const wantsDate = /심의\s*일|배포\s*일|게시\s*일|발표\s*일|언제.{0,12}공개|공개.{0,20}시점/u.test(text);
  const wantsLoanRequest = /대출\s*신청/u.test(text);
  const wantsApproval = /지원\s*승인|자금.{0,8}승인/u.test(text);
  const agencyPublished = asOf >= funding.agency.publishedOn;
  const industryPublished = asOf >= funding.agency.industryReference.publishedOn;
  const industryRequested = namedIndustry || !namedFinance && !agencyPublished && industryPublished;
  const financeRequested = !namedIndustry || namedFinance;
  const agencyRequested = !constructionLookup && !receipts.length && !invalidReportTitlePeriod &&
    (!planRequested || wantsScope || wantsDate || asksLoan || fscFundingNotice.test(text) || industryRequested);
  const fields = [
    ...(wantsDate ? ['meeting'] : []),
    ...(wantsScope ? ['scope'] : []),
    ...(!wantsDate && (asksLoan || !wantsScope) || wantsApproval ? ['approval'] : []),
    ...(!wantsDate && (asksLoan || !wantsScope) || wantsLoanRequest ? ['request'] : []),
  ];
  const agencyFields = agencyRequested && financeRequested && agencyPublished ? fields : [];
  const industryFields = agencyRequested && industryRequested && industryPublished ? fields : [];
  const unavailable = [
    ...(planRequested && (!plans.length || missingPeriods.length) ? ['company_plan'] : []),
    ...(missingReceipts.length ? ['requested_original_missing'] : []),
    ...(agencyRequested && financeRequested && !agencyPublished ? ['agency_notice'] : []),
    ...(agencyRequested && industryRequested && !industryPublished ? ['industry_notice'] : []),
    ...((agencyFields.includes('scope') || industryFields.includes('scope')) && plans.length ? ['funding_scope'] : []),
    ...(actualFacility ? ['facility_execution'] : []),
    ...(actualLoan ? ['loan_execution'] : []),
    ...(boardRequested && !boardFilings.length ? ['board_resolution'] : []),
    ...constructionFields.filter(field => !constructionRows.some(row => row.field === field)),
  ];
  return {companyMatches:true,plans,planRows,boardFilings,constructionRows,missingReceipts,missingPeriods,agencyFields,industryFields,unavailable};
}
