import funding from './kyongbo-facility-funding.json' with {type:'json'};
import {disclosureIssuerMentions, disclosureQueryScope, kyongboReportingIssuer} from './disclosure-query-base.mjs';

export const kyongboCompanyFundingPlans = [
  ...funding.decisions.map(row => ({...row,periodEnd:null})),
  ...funding.plans,
];

export const kyongboFundingNoticeId = 'fsc:87609';

export function asksForKyongboFacilityFunding(text) {
  return /국민\s*성장\s*펀드|첨단\s*전략\s*산업\s*기금|406\s*억|금융위.{0,20}(?:대출|자금\s*지원)/u.test(text) &&
    /경보제약|adc|시설.{0,6}투자|공장|설비|406\s*억/iu.test(text);
}

export function kyongboFundingScope(text, companies, receipts, asOf) {
  const {mentions} = disclosureIssuerMentions(text);
  const holdingReport = mentions.some(mention => mention.company === 'hold' &&
    /^(?:[의가이]|에서)?\s*(?:20\d{2}\s*년\s*)?(?:[1-4]\s*)?(?:사업|반기|분기)\s*보고서/u.test(text.slice(mention.end)));
  const namedSubmitter = /제출\s*(?:회사|인)\s*[:=]|(?:가|이|에서)\s*(?:(?:직접|자체)\s*)?(?:제출|공시(?:하|했|한))/u.test(text);
  const holdingFiling = holdingReport || namedSubmitter && kyongboReportingIssuer(text) === 'hold';
  const companyMatches = !holdingFiling && companies.includes('kb') && !companies.includes('ckd') &&
    (companies.length === 1 || /자회사|종속회사/u.test(text));
  const receiptMatches = !companies.length && receipts.some(receipt => kyongboCompanyFundingPlans.some(plan => plan.receipt === receipt));
  if (!companyMatches && !receiptMatches) {
    return {companyMatches:false,plans:[],missingReceipts:[],agencyFields:[],unavailable:['company_scope']};
  }

  const {periodEnds,invalidReportTitlePeriod} = disclosureQueryScope(text);
  const namedReport = /(?:반기|상반기|하반기|[1-4]\s*분기|사업)\s*보고서/u.exec(text)?.[0].replace(/\s+/gu,'');
  const report = namedReport === '상반기보고서' ? '반기보고서' : namedReport;
  const decisionOnly = !report && !periodEnds.length && /정정\s*(?:본|공시)|최초\s*(?:공시|결정)/u.test(text);
  const choices = invalidReportTitlePeriod ? [] : kyongboCompanyFundingPlans.filter(row => row.publishedOn <= asOf &&
    (!receipts.length || receipts.includes(row.receipt)) && (!periodEnds.length || row.periodEnd && periodEnds.includes(row.periodEnd)) &&
    (!report || row.title === report) && (!decisionOnly || !row.periodEnd));
  const firstDecision = decisionOnly && /최초/u.test(text);
  const planRequested = Boolean(receipts.length || report || periodEnds.length ||
    /(?:공장|시설)\s*투자|투자\s*(?:금액|계획)|960\s*억|준공|완공|투자.{0,10}집행/u.test(text));
  const plans = !planRequested ? [] : receipts.length ? choices : firstDecision ? choices.slice(0,1) : choices.slice(-1);
  const missingReceipts = receipts.filter(receipt => !plans.some(row => row.receipt === receipt));

  const asksLoan = /대출|약정|실행/u.test(text);
  const actualLoan = asksLoan && /실제|실행|약정|수령|입금|금리/u.test(text);
  const actualFacility = planRequested && (/준공|완공|투자.{0,12}집행/u.test(text) || !asksLoan && /실제|집행/u.test(text));
  const wantsScope = /406\s*억|대체|같은.{0,8}범위|범위.{0,8}비교|두\s*금액|공장\s*투자\s*금액/u.test(text);
  const wantsDate = /심의\s*일|배포\s*일|게시\s*일|발표\s*일|언제.{0,12}공개/u.test(text);
  const agencyRequested = !receipts.length && !invalidReportTitlePeriod && (!planRequested || wantsScope || wantsDate || asksLoan);
  const agencyPublished = asOf >= funding.agency.publishedOn;
  const agencyFields = !agencyRequested || !agencyPublished ? [] : [
    ...(wantsDate ? ['meeting'] : []),
    ...(wantsScope ? ['scope'] : []),
    ...(!wantsDate && (asksLoan || !wantsScope) ? ['approval','request'] : []),
  ];
  const unavailable = [
    ...(planRequested && !plans.length ? ['company_plan'] : []),
    ...(missingReceipts.length ? ['requested_original_missing'] : []),
    ...(agencyRequested && !agencyPublished ? ['agency_notice'] : []),
    ...(agencyFields.includes('scope') && plans.length ? ['funding_scope'] : []),
    ...(actualFacility ? ['facility_execution'] : []),
    ...(actualLoan ? ['loan_execution'] : []),
  ];
  return {companyMatches:true,plans,missingReceipts,agencyFields,unavailable};
}
