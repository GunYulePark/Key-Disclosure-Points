import {calendarDate, dateToken} from './disclosure-cutoff-base.mjs';
import inquirySources from '../research/inquiry-followup-sources.json' with {type:'json'};
import kyongboSuspensionReport from './kyongbo-suspension-status.json' with {type:'json'};

const inquiryReceipts = new Map(inquirySources.cases.flatMap(item => item.reports.map(report => [report.receipt,report.company])));

export function inquiryFollowUpIssuer(receipt) {
  return inquiryReceipts.get(receipt);
}

export function acceptsInquiryFollowUpTopic(question) {
  const topic = revisionFilingTopic(question);
  return (!topic || topic === 'inquiry_reference') && !/배당\s*기준일|자기\s*주식\s*보고서/u.test(question);
}

export function kyongboSuspensionLookup(text) {
  const exact = text.includes(kyongboSuspensionReport.receipt);
  const correctionReceipt = Object.values(kyongboSuspensionReport.correction.filings).some(row => text.includes(row.receipt));
  const event = /영업\s*정지|품목\s*허가\s*취소/u.test(text) || exact || correctionReceipt;
  const pinsCorrection = correctionReceipt || /(?:2026[-./]09[-./]30|9\s*월\s*30\s*일).{0,15}정정/u.test(text);
  const asksProcedure = /결정문\s*(?:의\s*)?송달|재판부.{0,9}결정\s*(?:일|날짜)|종료.{0,8}(?:조건|문장)|(?:본안|항소심)\s*판결\s*결과/u.test(text);
  if (event && pinsCorrection && asksProcedure && !/3\s*분기|분기\s*보고서|정정\s*전\s*[·/→-]?\s*후/u.test(text)) {
    return {correction:true,order:false,progress:false,service:true,publicationDates:revisionPublicationScope(text),
      firstInstance:/(?:본안\s*판결\s*결과|제?\s*1\s*심)/u.test(text)};
  }
  if (!event || !/항소|집행\s*정지/u.test(text) || !exact &&
      !/3\s*분기|분기\s*보고서|후속\s*(?:공시|보고서|상태)|현재|진행\s*(?:중|상태)|계류/u.test(text)) return;
  const order = /결정\s*(?:일|날짜)|받은\s*날|수령\s*(?:일|날짜)|언제\s*(?:받|결정)/u.test(text);
  const progress = /진행|계류|현황|상태|어디까지|품목\s*(?:별|수)/u.test(text);
  const final = /최종|확정\s*판결|종료\s*(?:일|날짜)|승소|패소/u.test(text);
  const onlyFinal = final && /만\s*(?:보여|확인|알려)|결과만|판결만/u.test(text) && !order && !progress;
  const service = /송달|결정문.{0,7}(?:확인|받은)/u.test(text);
  const reportText = service ? text.replace(/(?:2026[-./]09[-./]30|(?:2026\s*년\s*)?9\s*월(?:\s*30\s*일)?)\s*(?:자\s*)?(?:영업\s*정지\s*)?정정(?=\s*(?:의\s*)?결정문)/gu, '정정') : text;
  return {order:order || !progress && !onlyFinal, progress:progress || !order && !onlyFinal,
    service, publicationDates:revisionPublicationScope(reportText)};
}

const publishingAfter = /^\s*(?:(?:자|의)\s*)?(?:(?:가장\s*)?최근\s*|최신\s*|마지막\s*)?(?:정정(?:\s*(?:본|공시|접수))?|조회\s*공시|공시|접수|(?:영업\s*정지|신규\s*시설\s*투자(?:등)?)\s*(?:(?:향후\s*대책|영향|투자\s*(?:금액|기간))\s*)?(?:공시|정정))/u;
const publishingBefore = /(?:정정|공시|접수)\s*일(?:자)?\s*(?:은|는|이|을|[:=])?\s*$/u;
const monthAndDay = /(?<!\d)(?:(20\d{2})\s*년\s*)?(\d{1,2})\s*월(?:\s*(\d{1,2})\s*일)?/gu;

export function revisionPublicationScope(question) {
  const qualifiers = [];
  const hasPublicationContext = (match) => publishingBefore.test(question.slice(0, match.index)) ||
    publishingAfter.test(question.slice(match.index + match[0].length));
  const fullDates = [...question.matchAll(dateToken)].filter(hasPublicationContext);
  for (const match of fullDates) {
    const date = calendarDate(match);
    if (!date) return null;
    qualifiers.push(date);
  }
  for (const match of question.matchAll(monthAndDay)) {
    if (!hasPublicationContext(match) || fullDates.some(d => d.index <= match.index && match.index < d.index + d[0].length)) continue;
    const [, year, month, day] = match;
    const complete = `${year ?? '2000'}-${month.padStart(2, '0')}-${(day ?? '1').padStart(2, '0')}`;
    if (!Number.isFinite(Date.parse(complete)) || new Date(complete).toISOString().slice(0, 10) !== complete) return null;
    const prefix = complete.slice(year ? 0 : 4, day ? undefined : 7);
    qualifiers.push(year ? prefix : '-' + prefix);
  }
  return [...new Set(qualifiers)];
}

export function matchesRevisionPublication(publishedOn, qualifiers) {
  return qualifiers !== null && (!qualifiers.length || qualifiers.some(date =>
    date.startsWith('--') ? publishedOn.slice(4).startsWith(date.slice(1)) : publishedOn.startsWith(date)));
}

export function asksForLatestRevision(question) {
  return /최신|가장\s*최근|마지막.{0,5}(?:정정|접수)/u.test(question) && !/정정\s*이력|여러\s*판본/u.test(question);
}

export function revisionFilingTopic(question) {
  if (/\bxbrl\b/iu.test(question)) return 'xbrl_metadata';
  if (/영업\s*정지|품목\s*허가\s*취소/u.test(question)) return 'suspension';
  if (/조회\s*공시|재\s*공시\s*예정일/u.test(question)) return 'inquiry_reference';
  if (/전자\s*투표|전자\s*위임장/u.test(question)) return 'agm_vote_hours';
  if (/정관(?:상)?[^.?!]{0,10}사업\s*목적|사업\s*목적\s*추가|신규?\s*사업\s*공시/u.test(question)) return 'business_purpose';
  if (/신규\s*시설\s*투자|시설\s*투자|adc\s*공장/iu.test(question)) return 'investment';
  if (/보수\s*총액|임원(?:의)?\s*보수|1\s*인당\s*평균\s*보수/u.test(question)) return 'pay_total';
}

export function inquiryFollowUpIntent(question, exactReceipt = false) {
  if (!exactReceipt && revisionFilingTopic(question) !== 'inquiry_reference') return;
  const amount = /혐의\s*(?:발생\s*)?금액|공소(?:장)?\s*(?:기재\s*)?금액|공소장에\s*적힌.{0,12}금액/u.test(question);
  const report = amount || /실제\s*재\s*공시|후속\s*공시|확정\s*(?:공시|내용)|공소\s*제기|기소|검찰\s*(?:의\s*)?(?:절차|단계|처분)/u.test(question);
  const final = /최종\s*(?:심|결론|결과|판결)|법원.{0,10}판결|유죄|무죄|확정\s*(?:손실|피해)액|실제\s*(?:손실|피해)액/u.test(question);
  return {report, amount, final};
}

export const revisionUnconfirmedLabels = {
  actual_investment_completion: '실제 준공·투자 완료일',
  merits_ruling: '본안 판결·효력정지 최종 종료일',
  suspension_decision_date: '재판부의 집행정지 결정일',
  responsibility: '기재 누락 담당자·책임 소재',
  actual_treasury_attachment: '지정 접수의 첨부 원본',
  business_actual_investment: '실제 투자금액·예상 자금소요액',
  agm_explicit_holidays: '공휴일 행사 가능 여부의 별도 명시',
  inquiry_actual_followup: '실제 후속 공시 접수',
  inquiry_final_result: '법원 최종 판결·확정 손실액',
  xbrl_metadata_values: 'XBRL의 세부 태그와 재무 수치 전후 값',
};

export function unsupportedRevisionClaims(question, exactInquiryReceipt = false) {
  const claims = [];
  if (/실제.{0,10}(?:준공|투자\s*완료)|(?:준공|투자\s*완료).{0,10}(?:완료일|실제)/u.test(question))
    claims.push('actual_investment_completion');
  if (/(?:항소심|본안).{0,18}(?:실제|최종).{0,8}(?:결과|판결|종료일)|효력\s*정지.{0,8}최종\s*종료일/u.test(question))
    claims.push('merits_ruling');
  if (/(?:누가|누구|어느\s*담당자).{0,18}(?:누락|실수|책임)|책임\s*소재/u.test(question)) claims.push('responsibility');
  if (/자기\s*주식\s*보고서/u.test(question) && /실제.{0,8}첨부|첨부\s*(?:파일|목록|증빙)|다운로드/u.test(question))
    claims.push('actual_treasury_attachment');
  if (revisionFilingTopic(question) === 'business_purpose' &&
      /실제\s*투자|투자\s*(?:금액|규모)|(?:예상\s*)?자금\s*소요액/u.test(question))
    claims.push('business_actual_investment');
  if (revisionFilingTopic(question) === 'agm_vote_hours' && /공휴일|휴일/u.test(question))
    claims.push('agm_explicit_holidays');
  const inquiry = inquiryFollowUpIntent(question, exactInquiryReceipt);
  if (inquiry?.report) claims.push('inquiry_actual_followup');
  if (inquiry?.final) claims.push('inquiry_final_result');
  if (revisionFilingTopic(question) === 'xbrl_metadata' && /태그|계정|재무\s*수치|금액|전후\s*값/u.test(question))
    claims.push('xbrl_metadata_values');
  return claims;
}
