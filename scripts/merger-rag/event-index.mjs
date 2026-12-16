import {createHash} from 'node:crypto';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {isDeepStrictEqual} from 'node:util';
import catalog from '../../src/public-disclosure-events.json' with {type:'json'};
import funding from '../../src/kyongbo-facility-funding.json' with {type:'json'};
import treasuryGuide from '../../src/treasury-procedure-sources.json' with {type:'json'};
import treasuryMeetings from '../../src/treasury-approval-meetings.json' with {type:'json'};
import electronicGuide from '../../src/electronic-agm-guide.json' with {type:'json'};
import englishRules from '../../src/krx-english-rules.json' with {type:'json'};
import kyongboCourt from '../../src/kyongbo-suspension-status.json' with {type:'json'};
import coverageGazette from '../../src/kyongbo-coverage-gazette.json' with {type:'json'};
import cpRegistry from '../../src/ckd-cp-filings.json' with {type:'json'};
import {disclosureCutoff} from '../../src/disclosure-cutoff-base.mjs';
import {disclosureCompanyNames, disclosureIssuerMentions, disclosureQueryScope, disclosureStockCodes,
  hasOutsideCorpusIssuer} from '../../src/disclosure-query-base.mjs';
import {annualComparisonBasis, asksForGroupDirectorFiling, bondSeries, eventFilingScope, publicEventKindCutoff, publicEventLookup, publicEventRowForReceipt,
  publicEventSourceReceipts, requestedEventKindReceipt, usesPairedDartReceipt} from '../../src/public-event-query.mjs';
import {holdBondRegistryEvidence} from '../../src/hold-bond-registry.mjs';
import {asksForKyongboFacilityFunding,kyongboConstructionRows,kyongboFundingAgency,kyongboFundingBoardFilings,kyongboFundingFilings,kyongboFundingScope} from '../../src/kyongbo-facility-query.mjs';
import {treasuryProcedureQuestion} from '../../src/treasury-procedure-query.mjs';
import {treasuryApprovalCompanies,treasuryApprovalOutsideScope,treasuryApprovalQuestion,treasuryApprovalScope} from '../../src/treasury-approval-query.mjs';
import {asksForKyongboCoverage,asksForKyongboGazette,asksForKyongboInstitutions,kyongboCourtStatus,kyongboCoverageAttachments,kyongboCoverageMerits,kyongboCoverageScope,
  kyongboGazetteProduct,kyongboGazetteRule,kyongboGazetteScope,
  kyongboInstitutionCanCompare,kyongboInstitutionNotices,kyongboInstitutionScope,kyongboPermitCountEvidence,
  kyongboServiceEvidence} from '../../src/kyongbo-court-query.mjs';
import {candidateLimit} from './disclosure-hybrid.mjs';
import {assetPositions,assetQuery,assetSearchScope} from './asset-retrieval.mjs';
import {electronicAgmAssetLookup,electronicAgmCompanies,electronicAgmQuery} from '../../src/electronic-agm-query.mjs';
import {krxEnglishDocument,krxEnglishFields,krxEnglishOutsideScope,krxEnglishQuestion,krxEnglishThirdStage} from '../../src/krx-english-query.mjs';
import {englishAgmEditions,englishAgmQuestion,englishAgmScope} from '../../src/kind-english-agm.mjs';
import {eventEvidencePlan} from './event-evidence-fields.mjs';
import {ckdCpCheckedThrough, cpFilingSelection, cpReviewQuestion} from '../../src/ckd-cp-query.mjs';
import {localCorpusPath, localPublicIndex} from './local-public-index.mjs';
import governance from '../../src/governance-preparation-evidence.json' with {type:'json'};
import governanceRegistry from '../../src/governance-verified-editions.json' with {type:'json'};
import {governanceEditionForReceipt,governanceEditions,governanceFields,governanceKindCutoff,governancePreparationQuestion,
  governanceSelection} from '../../src/governance-query.mjs';

const invalidQuery = 'invalid_event_query';
const invalidCorpus = 'invalid_event_corpus';
const issuerCodes = Object.fromEntries(Object.entries(disclosureCompanyNames).map(([code,name]) => [name,code]));
const periodLabels = {'-03-31':'1분기','-06-30':'2분기 반기','-09-30':'3분기','-12-31':'결산'};
const date = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().startsWith(value + 'T');

function filingContext(filing, row) {
  const labels = [row.label];
  if (row.table) labels.push("단위 " + row.table.unit + " · " + row.table.summaryColumns.join(" · "));
  if (row.note) labels.push(`${row.note.year}년 ${row.note.period} · 단위 ${row.note.unit}`);
  if (filing.periodEnd) {
    const period = periodLabels[filing.periodEnd.slice(4)];
    labels.push(period ? filing.periodEnd.slice(0,4) + '년 ' + period : filing.periodEnd);
  }
  if (filing.role === 'audit') labels.push('감사보고서 제출 감사 후');
  else if (filing.role === 'business') labels.push('사업보고서 ' + (filing.edition === 'amended' ? '기재정정' : '최초 제출'));
  else if (filing.topic === 'annual_result_change') labels.push('결산 손익구조 변경 감사 전');
  if (row.key.startsWith('consolidated')) labels.push('연결 재무제표');
  if (row.key.startsWith('separate')) labels.push('별도 개별 재무제표');
  if (filing.subject !== filing.issuer) labels.push('자회사 ' + disclosureCompanyNames[filing.subject]);
  return labels.join('\n');
}

function fundingChunks(financeSource) {
  const company = disclosureCompanyNames.kb;
  const companyFields = {company,stockCode:disclosureStockCodes.kb,subject:company,subjectStockCode:disclosureStockCodes.kb};
  const filings = kyongboFundingFilings.map(plan => {
    const {receipt,displayTitle,periodEnd,publishedOn,publishedAt,source,authority} = plan;
    const url = new URL(source.url);
    url.hash = '';
    const field = 'facilityPlan';
    const report = periodEnd ? '공장 투자계획' : '공시상 신규시설투자 금액';
    return {id:`${receipt}:${field}`,...companyFields,receipt,title:displayTitle,report,field,publishedOn,url:url.href,periodEnd,
      filingRole:periodEnd ? 'facility_periodic' : 'facility_decision',authority,...(publishedAt && {publishedAt}),text:source.excerpt,sha256:source.sha256,
      retrievalContext:filingContext({periodEnd,issuer:'kb',subject:'kb'},{key:field,label:[report,plan.amount,'원화',periodEnd && '원재료 및 생산설비'].filter(Boolean).join(' · ')}),
      locations:[{xpath:source.xpath}],verifiedRows:[{field,label:report,url:source.url,xpath:source.xpath}]};
  });

  const notices = [financeSource,'motir'].flatMap(edition => {
    const {documentId,publishedOn,publisher,authority,proofs,paragraphs} = kyongboFundingAgency(edition);
    const byParagraph = new Map();
    for (const field of ['meeting','approval','scope','request']) {
      const row = proofs[field];
      const related = byParagraph.get(row.xpath) ?? [];
      related.push({field,...row});
      byParagraph.set(row.xpath,related);
    }
    return [...byParagraph.entries()].map(([xpath,verifiedRows]) => {
      const url = new URL(verifiedRows[0].url);
      url.hash = '';
      const report = verifiedRows.length === 1 ? '기금운용심의회 개최일' : '경보제약 정책자금';
      const title = authority === 'MOTIR' ? '산업통상부 국민성장펀드 참고자료' : '국민성장펀드 기금운용심의회 보도자료';
      return {id:`${documentId}:${xpath}`,documentId,company:publisher,subject:company,subjectStockCode:disclosureStockCodes.kb,
        publishedOn,periodEnd:null,authority,filingRole:'policy_notice',title,report,url:url.href,
        normalizedParagraphSha256:paragraphs[xpath],locations:[{xpath}],verifiedRows,
        text:verifiedRows.map(row => row.excerpt).join('\n'),retrievalContext:`${publisher} · ${company} · ${report} · ${publishedOn} 공개`};
    });
  });
  const boardRows = kyongboFundingBoardFilings.map(({receipt,displayTitle,periodEnd,publishedOn,publishedAt,decidedOn,outcome,authority,source}) => {
    const field = 'boardResolution';
    const label = '이사회 신규 약정 안건';
    return {id:`${receipt}:${field}`,...companyFields,receipt,title:displayTitle,report:label,field,publishedOn,
      url:source.url.split('#',1)[0],periodEnd,filingRole:'facility_periodic',authority,...(publishedAt && {publishedAt}),
      text:source.excerpt,sha256:source.sha256,
      retrievalContext:`${company} · ${periodEnd} 3분기 · ${decidedOn} 이사회 ${outcome} · ${publishedOn} 공개`,
      locations:[{xpath:source.xpath}],verifiedRows:[{field,label,url:source.url,xpath:source.xpath}]};
  });
  const construction = kyongboConstructionRows.map(({field,label,value,section,plan,source}) => {
    const {receipt,displayTitle,periodEnd,publishedOn,publishedAt,authority} = plan;
    return {id:`${receipt}:${field}`,...companyFields,receipt,title:displayTitle,report:label,field,publishedOn,
      url:source.url.split('#',1)[0],periodEnd,filingRole:'facility_periodic',authority,...(publishedAt && {publishedAt}),
      text:source.excerpt,sha256:source.sha256,retrievalContext:`${company} · ${periodEnd} · ${section} · ${label} ${value}`,
      locations:[{xpath:source.xpath}],verifiedRows:[{field,label,url:source.url,xpath:source.xpath}]};
  });
  return [...filings,...notices,...boardRows,...construction];
}

const guidePositions = Object.entries(treasuryGuide.questions).map(([field,proof]) => {
  const {guide,announcedOn,effectiveOn} = treasuryGuide;
  const location = {page:proof.page,question:proof.number};
  return {id:`${guide.documentId}:${field}`,documentId:guide.documentId,authority:'MOJ',company:'법무부',
    publishedOn:announcedOn,periodEnd:null,filingRole:'treasury_guide',title:treasuryGuide.announcement.title,
    report:proof.label,field,url:guide.url,sha256:guide.sha256,passageSha256:proof.passageSha256,
    retrievalContext:`${proof.label} · ${proof.statute} · 2026년 자기주식 소각 및 보유·처분 · 시행 ${effectiveOn} · 게시 ${announcedOn}`,
    locations:[location],verifiedRows:[{field,label:`문답 ${proof.number}`,url:`${guide.url}#page=${proof.page}`,excerpt:proof.quote,...location}]};
});

const meetingPositions = Object.entries(treasuryMeetings.companies).flatMap(([issuer,record]) => ['DART','KIND'].map(authority => {
  const {receipt,agenda,charter,finance,agendaSha256,publishedAt} = record[authority];
  const company = disclosureCompanyNames[issuer];
  const periodEnd = `${treasuryMeetings.fiscalYear}-12-31`;
  const publishedOn = treasuryMeetings.meetingDate;
  const verifiedRows = [[agenda,'agenda','전체 안건 표 머리글'],[charter,'charter','정관 변경 가결 행'],[finance,'finance','재무제표 승인 가결 행']]
    .map(([row,field,label]) => ({field,label,url:row.url,xpath:row.xpath,excerpt:row.excerpt}));
  return {id:`${receipt}:agenda`,company,stockCode:disclosureStockCodes[issuer],receipt,periodEnd,publishedOn,authority,
    ...(publishedAt && {publishedAt}),
    title:'정기주주총회결과',report:`제${record.cycle}기 정기주총 안건표`,field:'agenda',filingRole:'treasury_approval_agm',
    url:agenda.url.split('#',1)[0],sha256:agenda.sha256,passageSha256:agendaSha256,
    retrievalContext:`${company} · ${periodEnd} 결산 · ${publishedOn} 정기주주총회 결과 · 자기주식 보유·처분계획 승인 안건 확인`,
    locations:verifiedRows.map(({xpath}) => ({xpath})),verifiedRows};
}));

const noticePositions = kyongboInstitutionNotices.flatMap(notice => notice.rows.map(({key,label,source,passageSha256}) => ({
  id:`${notice.documentId}:${key}`,documentId:notice.documentId,authority:notice.documentId.split(':')[0].toUpperCase(),
  company:notice.publisher,subject:disclosureCompanyNames.kb,subjectStockCode:disclosureStockCodes.kb,
  publishedOn:notice.date,periodEnd:null,title:notice.title,report:label,field:key,filingRole:'court_notice',
  url:notice.url,sha256:notice.contentSha256,passageSha256,
  retrievalContext:`${notice.publisher} · ${disclosureCompanyNames.kb} · ${label} · ${notice.date} 공개`,
  locations:[{xpath:source.xpath}],verifiedRows:[{field:key,label,url:source.url,xpath:source.xpath,excerpt:source.excerpt}],
})));

const coveragePositions = kyongboCoverageAttachments.flatMap(attachment => attachment.rows.map(({key,label,source,passageSha256}) => {
  const {sheet,range,url,sha256,excerpt} = source;
  return {id:`${attachment.documentId}:${key}`,documentId:attachment.documentId,authority:'KHA',
    company:'대한병원협회',subject:disclosureCompanyNames.kb,subjectStockCode:disclosureStockCodes.kb,
    publishedOn:attachment.publishedOn,periodEnd:null,title:attachment.title,report:label,field:key,filingRole:'coverage_attachment',
    url,sha256,passageSha256,retrievalContext:`대한병원협회 · 경보제약 · ${label} · 표 기준 ${attachment.listDate} · ${attachment.publishedOn} 공개`,
    locations:[{sheet,range}],verifiedRows:[{field:key,label,url,sheet,range,excerpt}]};
}));

const gazettePositions = [
  {field:'rule',authority:'NHIS',company:'보건복지부',record:coverageGazette.article,detail:kyongboGazetteRule,
    publishedOn:coverageGazette.publishedOn,location:{xpath:kyongboGazetteRule.source.xpath}},
  {field:'product',authority:'KHA',company:'대한병원협회',record:coverageGazette.attachment,detail:kyongboGazetteProduct,
    publishedOn:coverageGazette.attachment.publishedOn,location:{sheet:kyongboGazetteProduct.source.sheet,range:kyongboGazetteProduct.source.range}},
].map(({field,authority,company,record,detail,publishedOn,location}) => {
  const {source,label} = detail;
  return {id:`${record.documentId}:gazette:${field}`,documentId:record.documentId,authority,company,
    subject:disclosureCompanyNames.kb,subjectStockCode:disclosureStockCodes.kb,
    publishedOn,periodEnd:null,title:record.title,report:label,field,filingRole:'coverage_gazette',
    url:record.url,sha256:source.sha256,passageSha256:record.passageSha256,
    retrievalContext:`경보제약 · 보건복지부고시 ${coverageGazette.number} · 급여 목록 가스칸정 665001940 · ${label}`,
    locations:[location],verifiedRows:[{field,label,url:source.url,...location,excerpt:source.excerpt}]};
});

const electronicGuidePositions = Object.entries(electronicGuide.sections).map(([field,section]) => {
  const {guide,announcedOn} = electronicGuide;
  const {page,label,passageSha256,quote} = section;
  return {id:`${guide.documentId}:${field}`,documentId:guide.documentId,authority:'MOJ',company:'법무부',publishedOn:announcedOn,
    periodEnd:null,title:guide.title,report:label,field,filingRole:'electronic_agm_guide',url:guide.url,sha256:guide.sha256,passageSha256,
    retrievalContext:`법무부 전자주주총회 · ${label} · ${announcedOn} 공개 · ${electronicGuide.effectiveOn} 제도 시행`,
    locations:[{page,section:label}],verifiedRows:[{field,label,page,section:label,url:`${guide.url}#page=${page}`,excerpt:quote}]};
});

const englishRulePositions = Object.keys(englishRules.sections).map(field => {
  const {section,document,root,url} = krxEnglishDocument(field);
  const {label,page,quote} = section;
  const location = {page,section:label};
  return {id:`${document.documentId}:${field}`,documentId:document.documentId,authority:'KRX',company:'한국거래소',
    publishedOn:englishRules.publishedOn,periodEnd:null,title:document.title,report:label,field,filingRole:'krx_english_rule',
    url:root,sha256:document.sha256,passageSha256:createHash('sha256').update(quote).digest('hex'),
    retrievalContext:`거래소 영문공시 · ${label} · 2026년 코스피 상장법인 2조원 기준 · ${englishRules.publishedOn} 공개`,
    locations:[location],verifiedRows:[{field,label,...location,url,excerpt:quote}]};
});

const englishAgmPositions = Object.values(englishAgmEditions).flatMap(edition => {
  const {englishReceipt,koreanReceipt,company:issuer,periodEnd,title,publishedOn,publishedAt,meetingOn,koreanAt} = edition;
  const issuerName = disclosureCompanyNames[issuer];
  return [{field:'meeting',report:'영문 주총일과 접수',source:edition.meetingSource},
    {field:'agenda',report:'영문 제1호 재무제표 승인',source:edition.agendaSource},
    {field:'finance',report:'국문 제1호 재무제표 승인',source:edition.koreanAgenda}].map(({field,report,source}) => {
    const isKorean = field === 'finance';
    const receipt = isKorean ? koreanReceipt : englishReceipt;
    const date = isKorean ? meetingOn : publishedOn;
    const time = isKorean ? koreanAt : publishedAt;
    return {id:`${receipt}:english-agm:${field}`,receipt,authority:'KIND',company:issuerName,stockCode:disclosureStockCodes[issuer],
      title:isKorean ? '정기주주총회결과' : title,report,field,filingRole:'english_agm',periodEnd,publishedOn:date,publishedAt:time,
      url:source.url.split('#')[0],sha256:source.sha256,passageSha256:createHash('sha256').update(source.excerpt).digest('hex'),
      retrievalContext:`${issuerName} · ${date} ${time} 공개 · ${meetingOn} 주총 · ${report}`,
      locations:[{xpath:source.xpath}],verifiedRows:[{field,label:source.label,url:source.url,xpath:source.xpath,excerpt:source.excerpt}]};
  });
});

const courtFilingPositions = [
  {field:'service',issuer:'kb',receipt:kyongboServiceEvidence.receipt,label:'법원 결정문 송달',source:kyongboServiceEvidence},
  {field:'permitCount',issuer:'kb',receipt:kyongboServiceEvidence.receipt,label:'영업정지금액 산정 품목',source:kyongboPermitCountEvidence},
  ...kyongboCourtStatus.map(({issuer,receipt,source}) => ({field:`comparison:${issuer}`,issuer,receipt,source,label:'3분기보고서 소송 진행상황',
    periodEnd:kyongboCourt.periodEnd})),
].map(({field,issuer,receipt,label,source,periodEnd}) => {
  const publishedOn = periodEnd ? kyongboCourt.publishedOn : kyongboCourt.correction.publishedOn;
  const company = disclosureCompanyNames[issuer];
  return {id:`${receipt}:court:${field}`,receipt,authority:'DART',company,stockCode:disclosureStockCodes[issuer],
    title:periodEnd ? '3분기보고서 소송 진행상황' : '영업정지 기재정정',report:label,field,filingRole:'court_filing',
    publishedOn,periodEnd:periodEnd ?? null,url:source.url.split('#',1)[0],sha256:source.sha256,passageSha256:kyongboCourt.courtPassageSha256[field],
    retrievalContext:`${company} · ${label} · 경보제약 품목허가취소 및 집행정지 · ${publishedOn} 공개`,
    locations:[{xpath:source.xpath}],verifiedRows:[{field,label,url:source.url,xpath:source.xpath,excerpt:source.excerpt}]};
});

const governancePositions = governanceEditions.flatMap(item => [item.dartReceipt,item.kindReceipt]).flatMap(receipt => {
  const {company:issuer,filing,publishedOn,periodEnd,publishedAt,authority} = governanceEditionForReceipt(receipt);
  const company = disclosureCompanyNames[issuer];
  return Object.entries(governanceFields).map(([field,{label}]) => {
    const {url,xpath,sha256,excerpt} = filing[field];
    return {id:`${receipt}:governance:${field}`,receipt,authority,company,stockCode:disclosureStockCodes[issuer],
      title:'2026년 3분기보고서',report:label,field,filingRole:'governance_filing',periodEnd,publishedOn,
      url:url.split('#')[0],sha256,passageSha256:createHash('sha256').update(excerpt).digest('hex'),
      ...(publishedAt && {publishedAt}),
      retrievalContext:`${company} · ${periodEnd} 3분기 · ${label} · ${publishedOn} 공개`,
      locations:[{xpath}],verifiedRows:[{field,label,xpath,url}]};
  });
});

function indexCorpus(financeSource) {
  const filingChunks = catalog.filings.flatMap(filing => filing.rows.map(row => {
    const source = new URL(row.source.url);
    source.hash = '';
    const dart = row.dartSource;
    const dartSource = dart && new URL(dart.url);
    if (dartSource) dartSource.hash = '';
    return {id:filing.receipt + ':' + row.key, receipt:filing.receipt, company:disclosureCompanyNames[filing.issuer],
      stockCode:disclosureStockCodes[filing.issuer], subject:disclosureCompanyNames[filing.subject], subjectStockCode:disclosureStockCodes[filing.subject],
      title:filing.title, report:row.label, field:row.key, filingRole:filing.role ?? filing.topic,
      periodEnd:filing.periodEnd ?? null, publishedOn:filing.publishedOn, url:source.href,
      text:row.source.excerpt, retrievalContext:row.director ?
        `${filingContext(filing,row)} · ${row.director.name} · ${row.director.status}` : filingContext(filing,row),
      sha256:row.source.sha256, locations:[{xpath:row.source.xpath}],
      ...(filing.primaryAuthority && {authority:filing.primaryAuthority,publishedAt:filing.publishedAt}),
      ...(dart && {dartReceipt:filing.dartReceipt,dartAlternative:{receipt:filing.dartReceipt,authority:'DART',url:dartSource.href,
        text:dart.excerpt,sha256:dart.sha256,locations:[{xpath:dart.xpath}],
        verifiedRows:[{field:row.key,label:row.label,xpath:dart.xpath,url:dart.url}]}}),
      ...(row.table && {table:row.table}),
      verifiedRows:[{field:row.key,label:row.label,xpath:row.source.xpath,url:row.source.url,
        ...(row.source.navigationXPath && {navigationXPath:row.source.navigationXPath})}]};
  }));
  return {schemaVersion:1,checkedThrough:catalog.checkedThrough,chunks:[...filingChunks,...fundingChunks(financeSource),...guidePositions,...meetingPositions,
    ...assetPositions,...noticePositions,...courtFilingPositions,...coveragePositions,...electronicGuidePositions,...englishRulePositions,...gazettePositions,
    ...englishAgmPositions,...governancePositions]};
}

function passageForReceipt(chunk, receipts, kindProof) {
  const {dartAlternative, dartReceipt, ...passage} = chunk;
  if (kindProof) {
    const {receipt, publishedAt, source} = kindProof;
    const location = new URL(source.url);
    location.hash = '';
    return {...passage, requestedSource:{receipt,authority:'KIND',publishedOn:chunk.publishedOn,publishedAt,sha256:source.sha256,
      url:location.href,text:source.excerpt,locations:[{xpath:source.xpath}],
      verifiedRows:[{field:chunk.field,label:source.navigationXPath ? source.label : chunk.report,xpath:source.xpath,url:source.url,
        ...(source.navigationXPath && {navigationXPath:source.navigationXPath})}]}};
  }
  if (!dartAlternative || !usesPairedDartReceipt({receipt:chunk.receipt,dartReceipt},receipts)) return passage;
  const {publishedAt, ...common} = passage;
  return {...common,...dartAlternative};
}

const referenceCorpus = indexCorpus('fsc');
const republicationCorpus = indexCorpus('korea');
const dartOnlyCorpora = [referenceCorpus,republicationCorpus].map(reference => ({...reference,chunks:reference.chunks.filter(chunk =>
  chunk.filingRole !== 'governance_filing' || governance.companies[issuerCodes[chunk.company]].receipt === chunk.receipt)}));
const priorCorpora = [referenceCorpus,republicationCorpus].map(reference =>
  ({...reference,chunks:reference.chunks.filter(chunk => chunk.filingRole !== 'governance_filing')}));
const priorCorpus = {...priorCorpora[0],chunks:priorCorpora[0].chunks.filter(chunk => chunk.authority !== 'MOTIR')};
const cpPositions = Object.values(cpRegistry.filings).flatMap(filing => ['dart','kind'].map(authority => {
  const {receipt, publishedAt, source} = filing[authority];
  const {url, label, excerpt, xpath, sha256} = source;
  const company = disclosureCompanyNames[cpRegistry.issuer];
  return {id:`${receipt}:${filing.field}`,receipt,company,stockCode:cpRegistry.stockCode,authority:authority.toUpperCase(),
    ...(publishedAt && {publishedAt}),title:filing.filingTitle,report:filing.label,field:filing.field,filingRole:'cp_filing',
    assessmentYear:filing.year,periodEnd:filing.periodEnd,publishedOn:filing.publishedOn,url:url.split('#',1)[0],
    text:excerpt,sha256,retrievalContext:`${company} · CP 공정거래 자율준수평가 · ${filing.year}년 평가 · ${filing.label}`,
    locations:[{xpath}],verifiedRows:[{field:filing.field,label,url,xpath}]};
}));
const eventCorpora = [referenceCorpus,republicationCorpus,...dartOnlyCorpora,...priorCorpora,priorCorpus];
function validateEventCorpus(value) {
  if (!Array.isArray(value?.chunks)) throw new Error(invalidCorpus);
  const chunks = value.chunks.map(chunk => {
    if (!chunk?.passageSha256) return chunk;
    const {text,...metadata} = chunk;
    if (typeof text !== 'string' || createHash('sha256').update(text).digest('hex') !== metadata.passageSha256) throw new Error(invalidCorpus);
    return metadata;
  });
  const cp = chunks.filter(chunk => chunk?.filingRole === 'cp_filing');
  if (cp.length && !isDeepStrictEqual(cp,cpPositions)) throw new Error(invalidCorpus);
  const existing = chunks.filter(chunk => chunk?.filingRole !== 'cp_filing');
  const hasBoard = existing.some(chunk => chunk?.field === 'boardResolution' && chunk.filingRole === 'facility_periodic');
  if (!eventCorpora.some(reference => isDeepStrictEqual({...value,chunks:existing},hasBoard ? reference : {
    ...reference, chunks:reference.chunks.filter(chunk => chunk.field !== 'boardResolution' || chunk.filingRole !== 'facility_periodic'),
  }))) throw new Error(invalidCorpus);
  return value;
}
const store = localPublicIndex('event',validateEventCorpus,[invalidCorpus]);
export const eventIndexFile = store.path;
export const inspectEventIndex = store.inspect;

function queryScope(payload, checkedThrough) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload) ||
      Object.keys(payload).some(key => !['question','asOf','issuer'].includes(key)) || typeof payload.question !== 'string' ||
      !payload.question.trim() || payload.question.length > 450 || payload.asOf !== undefined && !date(payload.asOf) ||
      payload.issuer !== undefined && !Object.hasOwn(issuerCodes,payload.issuer)) throw new Error(invalidQuery);
  const question = payload.question.normalize('NFKC').trim();
  const standard = disclosureCutoff(question);
  const timedEvent = publicEventKindCutoff(question,standard);
  const timedGovernance = governanceKindCutoff(question,standard);
  const cutoff = timedEvent?.cutoff ?? timedGovernance?.cutoff ?? standard;
  if (cutoff.state === 'invalid' || cutoff.state === 'ambiguous' ||
      cutoff.state === 'dated' && payload.asOf && cutoff.date !== payload.asOf) throw new Error(invalidQuery);
  const cpReview = cpReviewQuestion(cutoff.text);
  const asOf = cutoff.state === 'dated' ? cutoff.date : payload.asOf ?? (cpReview ? ckdCpCheckedThrough : checkedThrough);
  const scope = disclosureQueryScope(cutoff.text);
  if (!scope.issuers.length && payload.issuer) scope.issuers = [payload.issuer];
  if (!scope.issuers.length && asksForGroupDirectorFiling(cutoff.text)) scope.issuers = Object.keys(issuerCodes);
  const companies = scope.issuers.map(issuer => issuerCodes[issuer]);
  const externalIssuer = hasOutsideCorpusIssuer(cutoff.text);
  const outside = externalIssuer || !companies.length && !scope.receipts.length;
  const fundingLookup = !outside && asksForKyongboFacilityFunding(cutoff.text);
  const court = !fundingLookup && asksForKyongboInstitutions(cutoff.text,scope.receipts);
  const approval = !fundingLookup && treasuryApprovalQuestion(cutoff.text);
  const approvalOutside = approval && treasuryApprovalOutsideScope(cutoff.text);
  const guideTopics = externalIssuer || fundingLookup || scope.receipts.length ? [] : treasuryProcedureQuestion(cutoff.text);
  const electronicAgm = electronicAgmQuery(cutoff.text,scope.receipts);
  const english = krxEnglishQuestion(cutoff.text,scope.receipts);
  const englishAgm = englishAgmQuestion(cutoff.text,scope.receipts);
  const governance = governancePreparationQuestion(cutoff.text);
  const lookup = outside || fundingLookup || court || approval || guideTopics.length ? undefined : publicEventLookup(cutoff.text,scope.receipts,timedEvent?.minute);
  const asset = !lookup && !fundingLookup && !court && !approval && !guideTopics.length ? assetQuery(cutoff.text,scope,companies) : undefined;
  return {asOf,scope,companies,lookup,fundingLookup,court,externalIssuer,guideTopics,approval,approvalOutside,asset,electronicAgm,english,englishAgm,governance,cpReview,
    governanceMinute:timedGovernance?.minute,
    text:cutoff.text};
}

function queryTerms(text) {
  return disclosureIssuerMentions(text).remaining.replace(/(?<!\d)\d{14}(?!\d)/gu,' ').replace(/\s+/gu,' ').trim() || text;
}

async function rankSelectedPassages(query,summary,eligible,unavailable,forQuery,diagnostics,display) {
  if (!eligible.length) return {...summary,state:'no_evidence',unavailable};
  const byId = new Map(eligible.map(chunk => [chunk.id,chunk]));
  const rank = await forQuery(queryTerms(query.text),query.asOf);
  const methods = await rank([...byId.keys()]);
  const passages = methods.hybrid.map(({id,score},index) => ({...display(byId.get(id)),score,rank:index+1,selected:true}));
  return {...summary,state:passages.length ? 'evidence' : 'no_verified_fact',eligibleCount:eligible.length,
    contextLimit:passages.length,passages,unavailable,...(diagnostics && {methods})};
}

function searchFacilityFunding(query,summary,corpus,forQuery,diagnostics) {
  const {asOf,scope,companies,text} = query;
  const {planRows,boardFilings,constructionRows,agencyFields,industryFields,unavailable} = kyongboFundingScope(text,companies,scope.receipts,asOf);
  const receipts = new Set(planRows.map(plan => plan.receipt));
  const constructionIds = new Set(constructionRows.map(row => `${row.plan.receipt}:${row.field}`));
  const boardReceipts = new Set(boardFilings.map(plan => plan.receipt));
  const fields = {FSC:new Set(agencyFields),MOTIR:new Set(industryFields)};
  const eligible = corpus.chunks.filter(chunk => chunk.filingRole === 'policy_notice'
    ? chunk.publishedOn <= asOf && chunk.verifiedRows.some(row => fields[chunk.authority].has(row.field))
    : constructionIds.has(chunk.id) || receipts.has(chunk.receipt) && chunk.field === 'facilityPlan' ||
      boardReceipts.has(chunk.receipt) && chunk.field === 'boardResolution');
  const missing = [...unavailable,
    ...(industryFields.length && !eligible.some(chunk => chunk.authority === 'MOTIR') ? ['industry_notice'] : []),
    ...(boardReceipts.size && !eligible.some(chunk => chunk.field === 'boardResolution') ? ['board_resolution'] : [])];
  return rankSelectedPassages(query,summary,eligible,missing,forQuery,diagnostics,row => {
    if (row.filingRole !== 'policy_notice') return row;
    const verifiedRows = row.verifiedRows.filter(proof => fields[row.authority].has(proof.field));
    return {...row,verifiedRows,text:verifiedRows.map(proof => proof.excerpt).join('\n')};
  });
}

function guideSelection(query,corpus) {
  const {asOf,guideTopics} = query;
  const eligible = corpus.chunks.filter(chunk => chunk.authority === 'MOJ' && chunk.publishedOn <= asOf && guideTopics.includes(chunk.field));
  const unavailable = guideTopics.length && asOf < treasuryGuide.announcedOn ? ['treasury_guide_not_published'] : [];
  return {eligible,unavailable};
}

function searchCpFilings(query, summary, corpus, forQuery, diagnostics) {
  const {text, companies, scope, asOf} = query;
  const selection = cpFilingSelection(text,companies,scope.receipts,asOf);
  if (selection.state === 'out_of_scope') return {...summary,state:'out_of_scope'};
  const current = {...summary,checkedThrough:ckdCpCheckedThrough};
  if (selection.state === 'no_evidence') return {...current,state:'no_evidence',unavailable:['cp_filing_scope']};
  const receipts = new Set(selection.filings.map(filing => selection.receipt ?? filing.dart.receipt));
  const eligible = corpus.chunks.filter(chunk => chunk.filingRole === 'cp_filing' && receipts.has(chunk.receipt));
  const unavailable = [];
  if (selection.year === '2026') {
    if (!selection.filings.length) unavailable.push('cp_application_missing');
    if (/결과|등급을|등급은|우수기업|지정|발표/u.test(text)) unavailable.push('cp_current_result');
    if (/기간|유효|만료/u.test(text)) unavailable.push('cp_current_validity');
  }
  if (receipts.size && !eligible.length) {
    return {...summary,state:'no_evidence',unavailable:['cp_index_unavailable',...unavailable]};
  }
  return rankSelectedPassages(query,current,eligible,unavailable,forQuery,diagnostics,row => row);
}

function shortOriginal(row) {
  return {...row,text:row.verifiedRows.map(proof => proof.excerpt).join('\n')};
}

function matchingRows(row, wanted) {
  const verifiedRows = row.verifiedRows.filter(wanted);
  return shortOriginal({...row,verifiedRows,locations:verifiedRows.map(({xpath}) => ({xpath}))});
}

function searchTreasuryApproval(query,summary,corpus,forQuery,diagnostics) {
  if (query.approvalOutside) return {...summary,state:'out_of_scope'};
  const {text,asOf,scope,companies} = query;
  const issuers = treasuryApprovalCompanies(text,companies,scope.receipts);
  const meetings = treasuryApprovalScope(text,issuers,asOf,scope.receipts);
  const receipts = new Set(meetings.flatMap(({visible,edition}) => visible ? [edition.receipt] : []));
  const {eligible,unavailable} = guideSelection(query,corpus);
  eligible.push(...corpus.chunks.filter(chunk => chunk.filingRole === 'treasury_approval_agm' && receipts.has(chunk.receipt)));
  if (!meetings.length || meetings.some(({visible}) => !visible)) unavailable.push('treasury_agenda');
  return rankSelectedPassages(query,summary,eligible,unavailable,forQuery,diagnostics,row => row.filingRole === 'treasury_approval_agm'
    ? matchingRows(row,proof => proof.field !== 'finance') : shortOriginal(row));
}

function searchAssetStatements(query,summary,corpus,forQuery,diagnostics) {
  if (query.asset.outside) return {...summary,state:'out_of_scope'};
  if (query.asset.lookup.edition === 'compare' && query.asset.companies.length !== 1) {
    return {...summary,state:'no_evidence',unavailable:['asset_edition']};
  }
  const {eligible,unavailable,ambiguous,fieldFor,priorFor} = assetSearchScope(query.asset,query,corpus);
  if (!eligible.length && ambiguous.length) return {...summary,state:'choose_revision',choices:ambiguous};
  if (eligible.length > candidateLimit) return {...summary,state:'no_evidence',unavailable:['asset_scope_too_wide']};
  return rankSelectedPassages(query,summary,eligible,unavailable,forQuery,diagnostics,row => {
    const prior = priorFor(row);
    return matchingRows(row,proof => proof.field === fieldFor(row) || proof === prior);
  });
}

function searchGovernanceFiling(query,summary,corpus,forQuery,diagnostics) {
  const {asOf,companies,scope,externalIssuer,governance:request,governanceMinute} = query;
  const selection = governanceSelection(request,companies,scope.receipts,asOf,governanceMinute,externalIssuer);
  const available = new Set(corpus.chunks.filter(row => row.filingRole === 'governance_filing').map(row => row.receipt));
  const editions = selection.editions.filter(row => available.has(row.receipt));
  if (selection.state === 'out_of_scope') return {...summary,state:'out_of_scope'};
  if (!editions.length || editions.length !== selection.editions.length) return {...summary,state:'no_evidence',unavailable:['governance_filing']};
  if (selection.state === 'choose_revision') return {...summary,state:'choose_revision',choices:editions.map(({receipt,publishedOn,publishedAt,company}) =>
    ({receipt,publishedOn,publishedAt,company:disclosureCompanyNames[company]}))};
  const receipts = new Set(editions.map(row => row.receipt));
  const eligible = corpus.chunks.filter(chunk => chunk.filingRole === 'governance_filing' && receipts.has(chunk.receipt) &&
    (request.topics.has(governanceFields[chunk.field].topic) || chunk.field === 'executives' && request.topics.has('board')));
  const unavailable = request.compare && editions.length === 1 ? ['governance_comparison'] : eligible.length ? [] : ['governance_filing'];
  return rankSelectedPassages(query,summary,eligible,unavailable,forQuery,diagnostics,row => row);
}

function searchElectronicAgm(query,summary,corpus,forQuery,diagnostics) {
  if (query.externalIssuer) return {...summary,state:'out_of_scope'};
  const {electronicAgm,asOf,text} = query;
  const companies = electronicAgmCompanies(text,query.companies);
  const lookup = electronicAgmAssetLookup(electronicAgm,asOf);
  const assets = electronicAgm.actual && companies.length ? assetSearchScope({lookup,companies},query,corpus) : undefined;
  const eligible = assets?.eligible ?? [];
  const unavailable = assets?.unavailable ?? [];
  if (asOf >= electronicGuide.announcedOn) {
    eligible.push(...corpus.chunks.filter(row => row.documentId === electronicGuide.guide.documentId && electronicAgm.fields.includes(row.field)));
  } else {
    unavailable.push('electronic_agm_guide_not_published');
  }
  if (eligible.length > candidateLimit) return {...summary,state:'no_evidence',unavailable:['asset_scope_too_wide']};
  return rankSelectedPassages(query,summary,eligible,unavailable,forQuery,diagnostics,row => {
    const field = assets?.fieldFor(row);
    return field ? matchingRows(row,proof => proof.field === field) : shortOriginal(row);
  });
}

function searchKrxEnglishRules(query,summary,corpus,forQuery,diagnostics) {
  const {asOf,text} = query;
  if (krxEnglishOutsideScope(text)) return {...summary,state:'out_of_scope'};
  if (krxEnglishThirdStage(text)) return {...summary,state:'no_evidence',unavailable:['krx_english_third_stage']};
  if (asOf < englishRules.publishedOn) return {...summary,state:'no_evidence',unavailable:['krx_english_notice_not_published']};
  const fields = krxEnglishFields(text,asOf);
  const eligible = corpus.chunks.filter(row => row.filingRole === 'krx_english_rule' && fields.includes(row.field));
  return rankSelectedPassages(query,summary,eligible,[],forQuery,diagnostics,shortOriginal);
}

function searchKindEnglishAgm(query,summary,corpus,forQuery,diagnostics) {
  const {asOf,text,scope,companies} = query;
  const {state,selections,missing,unsupportedAgenda} = englishAgmScope(text,companies,scope.receipts,asOf);
  if (state === 'outside') return {...summary,state:'out_of_scope'};
  if (state !== 'scoped') return {...summary,state:'no_evidence',unavailable:['english_agm_receipt']};
  const english = new Map(selections.filter(row => row.english).map(row => [row.edition.englishReceipt,row.showVote]));
  const korean = new Set(selections.filter(row => row.korean).map(row => row.edition.koreanReceipt));
  const rules = !scope.receipts.length && asOf >= englishRules.publishedOn && /의무|2\s*조|결산\s*적용|적용\s*결산|시행세칙/u.test(text)
    ? krxEnglishFields(text,asOf) : [];
  const eligible = corpus.chunks.filter(row => row.filingRole === 'english_agm' && (korean.has(row.receipt) ||
      english.has(row.receipt) && (row.field === 'meeting' || english.get(row.receipt))) ||
    row.filingRole === 'krx_english_rule' && rules.includes(row.field));
  const unavailable = [...(missing.length || selections.some(row => !row.english) ? ['english_agm_receipt'] : []),
    ...(unsupportedAgenda ? ['english_agm_item'] : [])];
  return rankSelectedPassages(query,summary,eligible,unavailable,forQuery,diagnostics,shortOriginal);
}

function searchKyongboNotices(query,summary,corpus,forQuery,diagnostics) {
  if (query.externalIssuer) return {...summary,state:'out_of_scope'};
  const {text,companies,asOf} = query;
  if (asksForKyongboGazette(text)) {
    const {rule,product,comparison,unavailable} = kyongboGazetteScope(text,companies,asOf);
    const merits = rule ? kyongboCoverageMerits(text,asOf) : undefined;
    const fields = new Set(comparison?.rows.map(row => row.key));
    const eligible = corpus.chunks.filter(row => row.filingRole === 'coverage_gazette' && (row.field === 'rule' ? rule : product) ||
      row.filingRole === 'coverage_attachment' && fields.has(row.field) ||
      row.filingRole === 'court_notice' && row.field === merits?.condition?.key);
    const missing = [...[unavailable,comparison?.unavailable].filter(Boolean),...(merits ? ['court_merits'] : [])];
    return rankSelectedPassages(query,summary,eligible,missing,forQuery,diagnostics,shortOriginal);
  }
  if (asksForKyongboCoverage(text)) {
    const {rows,unavailable} = kyongboCoverageScope(text,companies,asOf);
    const merits = rows.length ? kyongboCoverageMerits(text,asOf) : undefined;
    const fields = new Set(rows.map(row => row.key));
    const eligible = corpus.chunks.filter(row => row.filingRole === 'coverage_attachment' && fields.has(row.field) ||
      row.filingRole === 'court_notice' && row.field === merits?.condition?.key);
    const missing = [...(unavailable ? [unavailable] : []),...(merits ? ['court_merits'] : [])];
    return rankSelectedPassages(query,summary,eligible,missing,forQuery,diagnostics,shortOriginal);
  }
  const selection = kyongboInstitutionScope(text,companies,asOf,kyongboInstitutionCanCompare(text));
  const ids = new Set(selection.notices.map(notice => notice.documentId));
  const fields = new Set([selection.service && 'service',selection.permit && 'permitCount',
    selection.reports && 'comparison:kb',selection.reports && 'comparison:hold'].filter(Boolean));
  const eligible = corpus.chunks.filter(row => ids.has(row.documentId) || row.filingRole === 'court_filing' && fields.has(row.field));
  const unavailable = selection.state === 'issuer_unverified' ? ['court_company'] : selection.state === 'notice_unverified' ? ['court_notice'] :
    selection.finalUnconfirmed ? ['court_merits'] : [];
  return rankSelectedPassages(query,summary,eligible,unavailable,forQuery,diagnostics,shortOriginal);
}

export async function loadEventSearch(filename = eventIndexFile) {
  const {corpus,fingerprint,close,forQuery} = await store.open(filename);
  const byId = new Map(corpus.chunks.map(row => [row.id,row]));
  return {close, fingerprint, async search(payload, {diagnostics = false} = {}) {
    const query = queryScope(payload,corpus.checkedThrough);
    const {asOf, scope, companies, lookup, text} = query;
    const minute = query.governanceMinute ?? lookup?.kindMinute;
    const summary = {asOf,...(minute && {asOfMinute:minute}),checkedThrough:corpus.checkedThrough, fingerprint, scope, contextLimit:0, passages:[]};
    if (query.cpReview) return searchCpFilings(query,summary,corpus,forQuery,diagnostics);
    if (query.governanceMinute) return searchGovernanceFiling(query,summary,corpus,forQuery,diagnostics);
    if (query.englishAgm) return searchKindEnglishAgm(query,summary,corpus,forQuery,diagnostics);
    if (query.fundingLookup) return searchFacilityFunding(query,summary,corpus,forQuery,diagnostics);
    if (query.court) return searchKyongboNotices(query,summary,corpus,forQuery,diagnostics);
    if (query.approval) return searchTreasuryApproval(query,summary,corpus,forQuery,diagnostics);
    if (query.guideTopics.length) {
      const {eligible,unavailable} = guideSelection(query,corpus);
      return rankSelectedPassages(query,summary,eligible,unavailable,forQuery,diagnostics,shortOriginal);
    }
    if (query.electronicAgm) return searchElectronicAgm(query,summary,corpus,forQuery,diagnostics);
    if (query.english) return searchKrxEnglishRules(query,summary,corpus,forQuery,diagnostics);
    if (query.governance) return searchGovernanceFiling(query,summary,corpus,forQuery,diagnostics);
    if (query.asset) return searchAssetStatements(query,summary,corpus,forQuery,diagnostics);
    if (!lookup) return {...summary,state:'out_of_scope'};
    const {state,filings,basisMismatches = [],supplementary = []} = eventFilingScope(lookup,companies,scope.receipts,asOf);
    if (state === 'no_evidence') return {...summary,state};
    if (state === 'no_verified_fact') return {...summary,state,unavailable:['statement_basis']};
    if (state === 'ambiguous_period' || state === 'choose_revision') return {...summary,state,
      choices:filings.map(filing => ({receipt:lookup.topic === 'agm_convocation' && lookup.authority === 'DART' ? filing.dartReceipt ?? filing.receipt : filing.receipt,
        publishedOn:filing.publishedOn,company:disclosureCompanyNames[filing.issuer],
        ...(lookup.topic === 'agm_convocation' && lookup.authority !== 'DART' && filing.publishedAt && {publishedAt:filing.publishedAt})}))};
    const kindProofs = new Map();
    const originalMissing = new Set();
    function evidenceId(filing,row) {
      const id = filing.receipt + ':' + row.key;
      const sourceReceipts = publicEventSourceReceipts(filing,lookup,scope.receipts);
      const source = publicEventRowForReceipt(filing,row,sourceReceipts);
      if (!source) {
        originalMissing.add(id);
        return [];
      }
      const requested = requestedEventKindReceipt(filing,sourceReceipts);
      if (requested) kindProofs.set(id,{receipt:requested.kindReceipt,publishedAt:requested.kindPublishedAt,source});
      return [id];
    }
    const additional = supplementary.flatMap(({filing,row}) => evidenceId(filing,row));
    const eligible = [...filings.flatMap(filing => {
      const basis = lookup.annualMode ? annualComparisonBasis(lookup,filing.issuer,filings.filter(row => row.periodEnd === filing.periodEnd)) : undefined;
      const disallowed = basis === '연결' ? 'separate' : basis === '별도' ? 'consolidated' : '';
      return filing.rows.filter(row => !disallowed || !row.key.startsWith(disallowed)).flatMap(row => evidenceId(filing,row));
    }),...additional];
    const rank = await forQuery(queryTerms(text),asOf);
    const methods = await rank(eligible);
    const plan = eventEvidencePlan(filings,lookup);
    const available = new Set(eligible);
    const evidenceIds = [...plan.ids.filter(id => available.has(id)),...additional];
    const requiredCount = Math.min(plan.count + additional.length,evidenceIds.length);
    const wanted = new Set(evidenceIds);
    const found = methods.hybrid.filter(candidate => wanted.has(candidate.id));
    const planned = found.length < Math.min(requiredCount,candidateLimit) && wanted.size
      ? (await rank(evidenceIds)).hybrid : found;
    const chosen = planned.slice(0,Math.min(requiredCount,candidateLimit));
    const selected = new Set(chosen.map(candidate => candidate.id));
    const ordered = [...chosen,...methods.hybrid.filter(candidate => !selected.has(candidate.id))].slice(0,candidateLimit);
    const passages = ordered.map(({id,score},index) => ({...passageForReceipt(byId.get(id),scope.receipts,kindProofs.get(id)),score,rank:index+1,selected:selected.has(id)}));
    const registry = holdBondRegistryEvidence(lookup,filings,scope.receipts,asOf,bondSeries(lookup.text))
      .map(({isin, series, listedOn, listing}) => ({isin,series,listedOn,...listing}));
    const unavailable = [...plan.unavailable.filter(field => !registry.length || field !== 'exchange_listing'),
      ...(requiredCount > candidateLimit ? ['too_many_fields'] : []),
      ...(plan.ids.some(id => originalMissing.has(id)) ? ['requested_original_missing'] : []),
      ...(basisMismatches.length ? ['statement_basis'] : [])];
    return {...summary,state:selected.size ? 'evidence' : 'no_verified_fact',eligibleCount:eligible.length,
      contextLimit:selected.size,passages,unavailable,...(registry.length && {registry}),...(diagnostics && {methods})};
  }};
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argumentsAfterScript = process.argv.slice(2);
  const cpFlags = argumentsAfterScript.filter(value => value.startsWith('--cp='));
  const [eventPath,policyPath = '.local/event-search/funding-verified.json',guidePath = '.local/event-search/treasury-guide-verified.json',
    meetingPath = '.local/event-search/treasury-meetings-verified.json',dartAssetsPath = '.local/event-search/dart-assets-verified.json',
    kindAssetsPath = '.local/event-search/kind-assets-verified.json',courtPath = '.local/event-search/court-notices-verified.json',
    electronicPath = '.local/event-search/electronic-agm-verified.json',englishPath = '.local/event-search/krx-english-verified.json',
    englishAgmPath = '.local/event-search/english-agm-verified.json',governancePath,kindGovernancePath,...extra] =
      argumentsAfterScript.filter(value => !value.startsWith('--cp='));
  if (!eventPath || extra.length || cpFlags.length > 1) throw new Error('Usage: node scripts/merger-rag/event-index.mjs .local/<verified-events>.json [funding] [guide] [meetings] [dartAssets] [kindAssets] [court] [electronicAgm] [krxEnglish] [englishAgm] [governance] [governanceKind] [--cp=.local/<verified-cp>.json]');
  const [events,policy,guide,meetings,dartAssets,kindAssets,court,electronic,english,englishAgm] = await Promise.all(
    [eventPath,policyPath,guidePath,meetingPath,dartAssetsPath,kindAssetsPath,courtPath,electronicPath,englishPath,englishAgmPath].map(localCorpusPath));
  const readSnapshot = async filename => JSON.parse((await readFile(filename,'utf8')).replace(/^\uFEFF/u,''));
  const verifiedCp = cpFlags.length > 0;
  if (verifiedCp && !isDeepStrictEqual(await readSnapshot(await localCorpusPath(cpFlags[0].slice(5))),cpRegistry)) {
    throw new Error('verified_cp_filings_mismatch');
  }
  const verifiedGovernance = governancePath && await readSnapshot(await localCorpusPath(governancePath));
  if (verifiedGovernance && !isDeepStrictEqual(verifiedGovernance,governance)) throw new Error('verified_governance_snapshot_mismatch');
  const verifiedKindGovernance = kindGovernancePath && await readSnapshot(await localCorpusPath(kindGovernancePath));
  if (verifiedKindGovernance && (!verifiedGovernance || !isDeepStrictEqual(verifiedKindGovernance,governanceRegistry))) {
    throw new Error('verified_kind_governance_snapshot_mismatch');
  }
  if (!isDeepStrictEqual(await readSnapshot(events),catalog)) throw new Error('verified_event_snapshot_mismatch');
  const verifiedFunding = await readSnapshot(policy);
  if (!isDeepStrictEqual(verifiedFunding?.spec,funding) || !['fsc','korea'].includes(verifiedFunding.financeSource)) {
    throw new Error('verified_funding_snapshot_mismatch');
  }
  const verifiedGuide = await readSnapshot(guide);
  if (verifiedGuide?.schemaVersion !== 1 || verifiedGuide.sha256 !== treasuryGuide.guide.sha256 ||
      !verifiedGuide.passages || Object.keys(verifiedGuide.passages).length !== guidePositions.length) throw new Error('verified_treasury_guide_mismatch');
  const verifiedElectronic = await readSnapshot(electronic);
  if (verifiedElectronic?.schemaVersion !== 1 || verifiedElectronic.sha256 !== electronicGuide.guide.sha256 ||
      !verifiedElectronic.passages || Object.keys(verifiedElectronic.passages).length !== electronicGuidePositions.length) {
    throw new Error('verified_electronic_agm_guide_mismatch');
  }
  const verifiedEnglish = await readSnapshot(english);
  const englishDigests = Object.fromEntries(Object.entries(englishRules.documents).map(([key,doc]) => [key,doc.sha256]));
  if (verifiedEnglish?.schemaVersion !== englishRules.schemaVersion || verifiedEnglish.publishedOn !== englishRules.publishedOn ||
      !isDeepStrictEqual(verifiedEnglish.documents,englishDigests) ||
      !verifiedEnglish.passages || Object.keys(verifiedEnglish.passages).length !== englishRulePositions.length) {
    throw new Error('verified_krx_english_rules_mismatch');
  }
  const verifiedEnglishAgm = await readSnapshot(englishAgm);
  if (verifiedEnglishAgm?.schemaVersion !== 1 || !verifiedEnglishAgm.passages ||
      Object.keys(verifiedEnglishAgm.passages).length !== englishAgmPositions.length) {
    throw new Error('verified_kind_english_agm_mismatch');
  }
  const verifiedMeetings = await readSnapshot(meetings);
  if (verifiedMeetings?.schemaVersion !== 1 || !verifiedMeetings.passages ||
      Object.keys(verifiedMeetings.passages).length !== meetingPositions.length) throw new Error('verified_treasury_meeting_mismatch');
  const assetTexts = {};
  for (const [authority,path] of [['DART',dartAssets],['KIND',kindAssets]]) {
    const verified = await readSnapshot(path);
    if (verified?.schemaVersion !== 1 || !verified.passages ||
        Object.keys(verified.passages).length !== assetPositions.filter(row => row.authority === authority).length) {
      throw new Error('verified_asset_snapshot_mismatch');
    }
    assetTexts[authority] = verified.passages;
  }
  const courtTexts = await readSnapshot(court);
  if (courtTexts?.schemaVersion !== 1 || !courtTexts.notices || !courtTexts.filings || !courtTexts.coverage || !courtTexts.gazette ||
      Object.keys(courtTexts.notices).length !== noticePositions.length || Object.keys(courtTexts.filings).length !== courtFilingPositions.length ||
      Object.keys(courtTexts.coverage).length !== coveragePositions.length || Object.keys(courtTexts.gazette).length !== gazettePositions.length) {
    throw new Error('verified_court_notice_mismatch');
  }
  const useRepublication = verifiedFunding.financeSource === 'korea';
  const verifiedCorpus = verifiedKindGovernance ? (useRepublication ? republicationCorpus : referenceCorpus) :
    (verifiedGovernance ? dartOnlyCorpora : priorCorpora)[Number(useRepublication)];
  const corpus = {...verifiedCorpus,chunks:verifiedCorpus.chunks.map(chunk => {
    if (chunk.filingRole === 'governance_filing') {
      const filing = verifiedGovernance.companies[issuerCodes[chunk.company]];
      return {...chunk,text:filing[chunk.field].excerpt};
    }
    if (chunk.filingRole === 'english_agm') return {...chunk,text:verifiedEnglishAgm.passages[`${chunk.receipt}:${chunk.field}`]};
    if (chunk.filingRole === 'coverage_gazette') return {...chunk,text:courtTexts.gazette[chunk.field]};
    if (chunk.filingRole === 'krx_english_rule') return {...chunk,text:verifiedEnglish.passages[chunk.field]};
    if (chunk.filingRole === 'electronic_agm_guide') return {...chunk,text:verifiedElectronic.passages[chunk.field]};
    if (chunk.authority === 'MOJ') return {...chunk,text:verifiedGuide.passages[chunk.field]};
    if (chunk.filingRole === 'treasury_approval_agm') return {...chunk,text:verifiedMeetings.passages[chunk.receipt]};
    if (chunk.filingRole === 'asset_statement') return {...chunk,text:assetTexts[chunk.authority][`${chunk.receipt}:${chunk.field}`]};
    if (chunk.filingRole === 'court_notice') return {...chunk,text:courtTexts.notices[chunk.id]};
    if (chunk.filingRole === 'court_filing') return {...chunk,text:courtTexts.filings[chunk.field]};
    if (chunk.filingRole === 'coverage_attachment') return {...chunk,text:courtTexts.coverage[chunk.id]};
    return chunk;
  })};
  if (verifiedCp) corpus.chunks.push(...cpPositions);
  validateEventCorpus(corpus);
  const destination = resolve(dirname(eventIndexFile),'corpus.json');
  await mkdir(dirname(destination),{recursive:true});
  await writeFile(destination,JSON.stringify(corpus) + '\n');
  console.log(JSON.stringify(await store.write(destination)));
}
