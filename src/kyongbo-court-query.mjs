import status from './kyongbo-suspension-status.json' with {type:'json'};
import institutional from './kyongbo-court-notices.json' with {type:'json'};
import {reportTitlePeriods} from './disclosure-query-base.mjs';
import {matchesRevisionPublication,revisionPublicationScope} from './revision-query-base.mjs';

const textAnchor = text => '#:~:text=' + encodeURIComponent(text).replaceAll('-','%2D');
const {kb:directCorrection} = status.correction.filings;
export const kyongboServiceEvidence = {...directCorrection,label:'DART 경보제약 · 결정문 송달',excerpt:status.serviceExcerpt};
export const kyongboPermitCountEvidence = {...status.permitCount,label:'DART 경보제약 · 영업정지금액 산정 품목'};
export const kyongboCourtStatus = status.courtComparison;

export const kyongboInstitutionNotices = institutional.notices.map(notice => ({...notice,rows:notice.rows.map(row => ({
  key:row.key,label:row.label,text:row.text,passageSha256:row.passageSha256,
  source:{label:`${notice.publisher} · ${notice.date} · ${row.label}`,url:notice.url + textAnchor(row.anchor),xpath:row.xpath,
    excerpt:row.excerpt,sha256:notice.contentSha256},
}))}));

export function asksForKyongboInstitutions(text,receipts) {
  return !receipts.length && (/2026누331|2025아1293/u.test(text) || /경보제약/u.test(text) &&
      /건강\s*보험|급여\s*중지|보건복지부|식약처|심사평가원|심평원|병원협회|병협|약사회|기관\s*(?:안내|공지|근거)|사건\s*번호/u.test(text) &&
      /급여|허가\s*취소|집행\s*정지|항소|소송|본안/u.test(text));
}

export function kyongboInstitutionCanCompare(text) {
  const reports = [...text.matchAll(/(?:(?<!\d)(20\d{2})\s*년\s*)?(반기|사업\s*보고서|[1-4]\s*분기)(?!\s*말\s*자산)/gu)];
  return reports.every(([,year,report]) => (!year || year === '2026') && /^3\s*분기$/u.test(report)) &&
    reportTitlePeriods(text).every(({periodEnd}) => periodEnd === status.periodEnd) &&
    matchesRevisionPublication(status.publishedOn,revisionPublicationScope(text));
}

export function kyongboInstitutionScope(text,companies,asOf,canCompareReports) {
  if (companies.includes('ckd') || companies.length === 1 && companies[0] !== 'kb' && !/경보제약/u.test(text)) {
    return {state:'issuer_unverified',notices:[],reports:false,service:false,permit:false,finalUnconfirmed:false};
  }
  const publishers = [
    /심사평가원|심평원|hira|잠정|2025아1293/iu.test(text) && '건강보험심사평가원',
    /병원협회|병협/u.test(text) && '대한병원협회',
    /약사회|2026누331/u.test(text) && '대한약사회',
  ].filter(Boolean);
  const exactUnregistered = !publishers.length && /(?:보건복지부|식약처|식품의약품안전처)(?:의|에서)?\s*(?:공식\s*)?(?:공지|안내|문서|원문)/u.test(text);
  const history = /이력|연혁|2025\s*년|두\s*(?:기관|시기)|23\s*품목.{0,10}22\s*품목/u.test(text);
  const caseNumber = /사건\s*번호/u.test(text);
  const notices = exactUnregistered ? [] : kyongboInstitutionNotices.filter(notice => notice.date <= asOf && (publishers.length
    ? publishers.includes(notice.publisher) : history || notice.publisher !== '건강보험심사평가원' && (!caseNumber || notice.publisher === '대한약사회')));
  if (!notices.length) return {state:'notice_unverified',notices,reports:false,service:false,permit:false,finalUnconfirmed:false};
  return {state:'evidence',notices,
    reports:canCompareReports && asOf >= status.publishedOn && /3\s*분기\s*보고서|두\s*공시|공시\s*표기/u.test(text) && companies.length === 2,
    service:/송달|결정문.{0,9}(?:공시|수령)/u.test(text) && asOf >= status.correction.publishedOn,
    permit:/23\s*(?:개\s*)?품목|허가취소.{0,9}품목\s*수/u.test(text) && asOf >= status.correction.publishedOn,
    finalUnconfirmed:notices.some(notice => notice.publisher !== '건강보험심사평가원')};
}
