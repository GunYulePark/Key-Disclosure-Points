import status from './kyongbo-suspension-status.json' with {type:'json'};
import institutional from './kyongbo-court-notices.json' with {type:'json'};
import coverage from './kyongbo-coverage-attachments.json' with {type:'json'};
import gazette from './kyongbo-coverage-gazette.json' with {type:'json'};
import {hasOutsideCorpusIssuer,reportTitlePeriods} from './disclosure-query-base.mjs';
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

export const kyongboCoverageAttachments = coverage.attachments.map(attachment => ({...attachment,rows:attachment.rows.map(row => ({
  ...row, source:{label:`대한병원협회 첨부 · ${coverage.sheet}!${row.range}`,url:attachment.url,excerpt:row.excerpt,
    sha256:attachment.sha256,sheet:coverage.sheet,range:row.range},
  alternative:{label:`대한병원협회 · ${attachment.publishedOn} 게시 공지`,url:attachment.noticeUrl},
}))}));

const {article,attachment} = gazette;
export const kyongboGazetteRule = {
  label:'보건복지부 고시 제2025-150호 부칙 제2조',
  text:`${gazette.publishedOn} 고시 · ${gazette.effectiveOn} 시행. 별지 5의 삭제 대상은 ${gazette.coveredThrough}까지 요양급여 대상으로 봅니다.`,
  source:{label:'국민건강보험공단 법령 원문 · 부칙 제2조',
    url:`${article.url}#${article.headingAnchor}:~:text=${encodeURIComponent(article.excerpt)}`,
    xpath:article.xpath,excerpt:article.excerpt,sha256:article.passageSha256},
  alternative:{label:'국가법령정보센터 · 보건복지부 고시 제2025-150호',url:article.gazetteUrl},
};
export const kyongboGazetteProduct = {
  label:'별지 5의 가스칸정 제품코드',
  text:`경보제약 가스칸정(665001940)이 별지 5 삭제 대상입니다. 부칙의 경과기간이 끝난 ${gazette.excludedFrom}부터 급여목록에서 제외됩니다. 이 XLSX는 대한병원협회가 ${attachment.publishedOn} 공개한 고시 첨부입니다.`,
  source:{label:`대한병원협회 고시 첨부 · ${attachment.sheet}!${attachment.range}`,
    url:attachment.url,excerpt:attachment.excerpt,sheet:attachment.sheet,range:attachment.range,sha256:attachment.sha256},
  alternative:{label:'대한병원협회 · 2025-08-28 게시 공지',url:attachment.noticeUrl},
};

const namesRemovedProduct = text => /가스칸정|(?<!\d)665001940(?!\d)/u.test(text);
const comparesCoverage = text => /23\s*(?:개\s*)?품목.{0,36}22\s*(?:개\s*)?품목|22\s*(?:개\s*)?품목.{0,36}23\s*(?:개\s*)?품목|빠진|줄어|줄었|제외|급여\s*삭제|두\s*목록/u.test(text);

export function asksForKyongboGazette(text) {
  const issuerOrProduct = /경보제약/u.test(text) || namesRemovedProduct(text);
  return issuerOrProduct && (/2025\s*[-–]\s*150(?:호)?/u.test(text) || /고시/u.test(text) &&
    /급여\s*(?:삭제|제외)|가스칸정|665001940|별지\s*5|급여\s*목록/u.test(text));
}

export function kyongboGazetteScope(text,companies,asOf) {
  if (hasOutsideCorpusIssuer(text) || companies.some(company => company !== 'kb')) return {rule:false,product:false,unavailable:'court_company'};
  if (asOf < gazette.publishedOn) return {rule:false,product:false,unavailable:'coverage_gazette_unpublished'};
  const product = asOf >= attachment.publishedOn;
  const comparison = /병원협회|병협/u.test(text) && /23\s*(?:개\s*)?품목|22\s*(?:개\s*)?품목|두\s*목록/u.test(text)
    ? kyongboCoverageScope(text,companies,asOf) : undefined;
  return {rule:true,product,comparison,unavailable:product ? undefined : 'coverage_gazette_product_unpublished'};
}

export function asksForKyongboCoverage(text) {
  return /급여|보험|22\s*품목|23\s*품목/u.test(text) && (namesRemovedProduct(text) || /경보제약/u.test(text) &&
    /첨부|별첨|엑셀|xlsx|제품\s*코드|품목\s*목록|급여\s*목록/u.test(text));
}

export function kyongboCoverageScope(text,companies,asOf) {
  const outside = companies.some(company => company !== 'kb');
  const otherIssuer = !/병원협회|병협/u.test(text) && /심평원|심사평가원|약사회|보건복지부|식약처|식품의약품안전처/u.test(text);
  if (outside || otherIssuer) return {rows:[], unavailable:outside ? 'court_company' : 'coverage_requested_attachment'};
  const compare = namesRemovedProduct(text) || comparesCoverage(text);
  const asksBefore = /2025\s*년|23\s*(?:개\s*)?품목|기존\s*목록/u.test(text);
  const asksAfter = /2026\s*년|22\s*(?:개\s*)?품목|추가\s*연장|급여\s*삭제/u.test(text);
  const [before,after] = kyongboCoverageAttachments;
  const wantsBefore = compare || asksBefore || !asksAfter && asOf < after.publishedOn;
  const wantsAfter = compare || asksAfter || !asksBefore && asOf >= after.publishedOn;
  const rows = [
    ...(wantsBefore && asOf >= before.publishedOn ? compare ? before.rows : before.rows.slice(0,1) : []),
    ...(wantsAfter && asOf >= after.publishedOn ? after.rows : []),
  ];
  return {rows, unavailable:!rows.length || wantsAfter && asOf < after.publishedOn ? 'coverage_requested_attachment' : undefined};
}

export function kyongboCoverageMerits(text, asOf) {
  if (!/본안.{0,8}(?:판결|결과)|실제.{0,8}종료일/u.test(text)) return;
  const notice = kyongboInstitutionNotices.find(row => row.id === 'kha-2026-10-06');
  return {condition:notice?.date <= asOf ? notice.rows.find(row => row.key === 'appealOrder') : undefined};
}

export function asksForKyongboInstitutions(text,receipts) {
  return !receipts.length && (asksForKyongboGazette(text) || asksForKyongboCoverage(text) || /2026누331|2025아1293/u.test(text) || /경보제약/u.test(text) &&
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
