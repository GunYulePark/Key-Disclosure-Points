import guide from './electronic-agm-guide.json' with {type:'json'};
import {disclosureCompanyNames} from './disclosure-query-base.mjs';

const meeting = /전자\s*(?:주주총회|주총)/u;
const group = /세\s*회사|세\s*계열사|3\s*개\s*사|모니터링\s*회사/u;
const statutoryTopic = /2\s*조|의무|별도|개별|연결|자산|최초|시행|가이드|승인|언제부터|적용/u;
const noticeTopic = /소집\s*(?:통지|공고)/u;

export const electronicAgmGuideAnnouncement = {
  label:`법무부 가이드라인 게시 · ${guide.announcedOn}`,url:guide.announcement.url,
  excerpt:`작성일 ${guide.announcedOn} · ${guide.announcement.title}`,
};

export const electronicAgmDecree = {
  label:`상법 시행령 제42조의2 · ${guide.effectiveOn} 시행`,
  url:'https://www.law.go.kr/LSW/lsInfoP.do?ancYnChk=0&chrClsCd=010202&efYd=20270101&joNo=004202&lsiSeq=288205&urlMode=lsInfoP',
  excerpt:'최근 사업연도 말 현재의 자산총액이 2조원 이상인 상장회사',
};

export const electronicAgmConveningDecree = {
  label:`상법 시행령 제42조의5 · ${guide.effectiveOn} 시행`,
  url:'https://www.law.go.kr/법령/상법 시행령/(20270101,36511,20260721)/제42조의5',
  excerpt:'시행령 제42조의5 제1호부터 제6호까지의 소집통지 사항',
};

export function electronicAgmGuideSource(field) {
  const {page,printedPage,label,quote} = guide.sections[field];
  return {label:`법무부 가이드 PDF ${page}쪽(인쇄 ${printedPage}쪽) · ${label}`,url:`${guide.guide.url}#page=${page}`,
    sha256:guide.guide.sha256,excerpt:quote};
}

export function electronicAgmQuery(text, receipts) {
  if (receipts.length || !meeting.test(text) || !statutoryTopic.test(text) && !noticeTopic.test(text) ||
      /정정\s*(?:본|표|이력)|집중\s*투표|감사\s*위원|영문\s*공시|신규\s*시설\s*투자/u.test(text)) return;
  const notice = noticeTopic.test(text);
  const structural = /사업연도\s*중|기중|합병|분할|신규\s*상장/u.test(text);
  const basis = /2\s*조|자산|별도|개별|최초|언제부터|의무|승인/u.test(text);
  const timing = /최초|승인|처음|언제|적용|임시\s*(?:주주총회|주총)|결산/u.test(text);
  const fields = [
    ...(basis || !notice && !structural ? ['assetBasis'] : []),
    ...(timing && (!notice || basis) && !structural ? ['approvalTiming'] : []),
    ...(structural ? ['structuralChange'] : []),
    ...(notice ? ['conveningNotice'] : []),
  ];
  const fiscalYears = [...new Set([...text.matchAll(/(?<!\d)(20\d{2})\s*년\s*(?:사업연도\s*)?(?:결산|말)/gu)].map(([,year]) => year))];
  const actual = !/가이드\s*만|규정\s*만|회사\s*공시\s*제외/u.test(text) && (!notice || basis) && !structural;
  return {fields,actual,fiscalYears,quarter:/2026\s*년\s*3\s*분기|(?:최신|최근)\s*분기/u.test(text),
    consolidated:/연결/u.test(text),authority:/\bkind\b|거래소\s*원문/iu.test(text) ? 'KIND' : undefined,
    hypothetical:/가정|(?:이라|라|된|된다|이)면|가\s*넘|가\s*되면|처음\s*넘/u.test(text)};
}

export function electronicAgmCompanies(text, companies) {
  return companies.length ? companies : group.test(text) ? Object.keys(disclosureCompanyNames) : [];
}

export function electronicAgmAssetLookup(query, asOf) {
  const fiscal = query.hypothetical || !query.fiscalYears.length ? ['2025'] : query.fiscalYears;
  const periodEnds = [...fiscal.map(year => `${year}-12-31`),...(query.quarter ? ['2026-09-30'] : [])].sort();
  return {periodEnds,authority:query.authority,edition:'registered',includeSeparate:true,
    includeConsolidated:query.consolidated,asksApproval:asOf >= guide.announcedOn,asksComparison:false};
}
