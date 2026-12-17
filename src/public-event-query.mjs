import catalog from './public-disclosure-events.json' with {type:'json'};
import kindSources from './public-event-kind-rows.json' with {type:'json'};
import {disclosureCompanyNames, disclosureQueryScope, hasOutsideCorpusIssuer, kyongboReportingIssuer} from './disclosure-query-base.mjs';
import {calendarDate, dateToken, minuteDisclosureCutoff} from './disclosure-cutoff-base.mjs';
import {matchesRevisionPublication, revisionPublicationScope} from './revision-query-base.mjs';
import {holdBondCodeSeries, holdBondCodes} from './hold-bond-registry.mjs';

export const publicEventTopics = {
  investment_rumor: {title:'시흥 배곧 투자 해명', match:/풍문|보도.{0,10}해명|투자\s*양해\s*각서|\bmou\b/iu,
    context:/시흥|배곧/u, fields:['scale','land','redisclosure','uncertain']},
  land_progress: {title:'시흥 배곧 토지 취득의 회사 보고', match:/(?:토지|부지)(?:의)?\s*(?:취득|매입)\s*완료|(?:토지|부지).{0,6}(?:취득|매입).{0,8}(?:했|되었|됐)/u,
    context:/시흥|배곧/u, fields:['completion']},
  asset_acquisition: {title:'시흥 배곧 유형자산 취득', match:/유형\s*자산\s*취득|(?:토지|부지)(?:의)?\s*(?:취득|매입)/u,
    context:/시흥|배곧|유형\s*자산\s*취득/u, fields:['property','amount','counterparty','scheduled']},
  facility_investment: {title:'시흥 배곧 신규시설투자', match:/투자|시설/u,
    context:/시흥|배곧/u, fields:['reporter','project','amount','start','end','caveat']},
  regulatory_milestone: {title:'CKD-339 공시의 신청·승인 단계', match:/ckd\s*-?\s*339/iu,
    context:/신청|승인|품목허가|사실확인/u, fields:['reporter','milestone','applicationDate','approvalDate','confirmDate','confirmationWording']},
  marketing_approval: {title:'엠파맥스에스정 품목허가 공시', match:/\bckd\s*[-–]?\s*371\b|엠파맥스\s*에스\s*정/iu,
    context:/허가|승인|정정|사실\s*확인|공시|임상|출시/u, fields:['milestone','applicationDate','approvalDate','confirmDate','plan']},
  contract_termination: {title:'판매·공급계약 해지', match:/계약.{0,14}해지|해지.{0,12}계약/u,
    context:/판매|공급|원료|해지금액|해지액|계약액|상대방/u, fields:['reporter','party','amount','reason','noticeDate','calculation']},
  contract_signing: {title:'판매·공급계약 체결', match:/공급\s*계약|판매.{0,6}계약/u,
    context:/체결|수주|최초\s*계약|당초\s*계약/u, fields:['signedAmount','signedOn','party']},
  debt_offering: {title:'회사채 발행조건과 발행실적', match:/회사채|채무증권|증권발행실적|무보증\s*사채|\bkr[a-z0-9]{10}\b/iu,
    context:/이자율|금리|발행|납입|상장|모집|공모|수요\s*예측|정정/u, fields:['amount41','amount42','coupon41','coupon42','issued41','issued42','payment41','payment42','listed']},
  treasury_trust: {title:'자기주식 신탁계약 체결·취득·해지', match:/자기\s*주식|자사주|신탁\s*계약\s*(?:에\s*의한|해지\s*결과)\s*/u,
    context:/신탁.{0,15}(?:체결|해지|취득|매수|만기)|신탁\s*계약\s*(?:금액|내역|이력)/u,
    fields:['trustPlan','trustStart','trustEnd','trustProgress','trustScheduledDate','trustScheduledShares','trustTerminated','trustResult','trustAmounts']},
  treasury_disposal_decision: {title:'자기주식 처분결정 공시', match:/(?:자기\s*주식|자사주)\s*처분\s*결정/u,
    context:/공시|보통주|교환\s*권|수량|단가|금액/u, fields:['plannedShares','plannedPrice','plannedAmount','plannedDay','purpose','decisionDate','actualTiming']},
  treasury_disposal_result: {title:'자기주식 처분결과보고서',match:/(?:자기\s*주식|자사주)\s*처분\s*결과\s*보고서/u,
    context:/처분/u,fields:['reportedResult','assumption','actualTiming']},
  bonus_issue: {title:'무상증자 결정·권배락·추가상장', match:/무상\s*증자|권배락/u,
    context:/무상\s*증자|권배락/u,
    fields:['bonusPlanShares','bonusRecord','bonusExDate','bonusListed','bonusActual','bonusTotals']},
  value_plan: {title:'기업가치 제고 계획 공시', match:/기업\s*가치\s*제고/u,
    context:/계획|공시|목표|첨부/u, fields:['objectives','attachment','forward']},
  agm_convocation: {title:'주주총회 소집결의',match:/(?:주주\s*총회|주총)\s*소집\s*결의/u,
    context:/소집\s*결의/u,fields:['meetingDate','boardDate','dividendProposal','charterAgenda','directorAgenda','compensationAgenda']},
  director_change: {title:'독립·사외이사 선임 신고', match:/사외\s*이사|독립\s*이사/u,
    context:/신규|재선임|선임|변경|임기|총수|비율|비중|구성/u, fields:['appointment','totalBefore','outsideBefore','ratioBefore','totalAfter','outsideAfter','ratioAfter']},
  separate_investment_note: {title:'별도 재무제표 주석 · 종속기업투자', match:/주석\s*11|(?:종속|관계)\s*기업.{0,14}투자/u,
    context:/주석|지분율|취득\s*원가|장부\s*금액/u, fields:['initialNoteHeading','subsidiaryCorrection']},
  annual_result_change: {title:'결산 매출액·손익구조 변동 공시', match:/손익\s*구조|매출액\s*또는\s*손익/u,
    context:/공시|변동|변경|결산|감사/u, fields:['statementBasis','annualStart','annualEnd','unit','warning']},
  provisional_results: {title:'분기 영업 잠정실적', match:/잠정\s*실적|영업\s*\(?잠정|공정공시/u,
    context:/영업\s*이익|매출|순이익|순손익|순익|실적|증감률/u, fields:['unit','statementBasis','warning']},
};

const byReceipt = new Map(catalog.filings.map(filing => [filing.receipt, filing]));
const pairedDart = new Map(catalog.filings.filter(filing => filing.dartReceipt).map(filing => [filing.dartReceipt,filing]));
const kindByDartReceipt = new Map(kindSources.filings.map(mirror => [mirror.dartReceipt,mirror]));
const directorResolutions = catalog.filings.filter(filing => filing.role === 'director_agm_result');
const directorResolutionNames = new Set(directorResolutions.flatMap(filing => filing.rows.map(row => row.director.name)));

export function publicEventKindRow(filing,row) {
  const mirror = kindByDartReceipt.get(filing.receipt);
  if (!mirror || mirror.company !== filing.issuer || mirror.publishedOn !== filing.publishedOn) return;
  const link = mirror.fields[row.key];
  if (!link || (typeof link === 'string' ? mirror.dartSha256 : link.dartSha256) !== row.source.sha256) return;
  const fragment = (typeof link === 'string' ? undefined : link.kindFragment) ?? new URL(row.source.url).hash;
  if (!/^#(?:[\w-]+)?:~:text=/u.test(fragment)) return;
  const noteHeading = row.investment && typeof link !== 'string' && link.navigationXPath ? ' · 주석 11부터 열기' : '';
  return {label:`KIND ${row.director ? row.director.name + " · " : ""}${row.label} · ${mirror.kindPublishedAt} · ${mirror.kindReceipt}${noteHeading}`,
    url:mirror.kindUrl + fragment, xpath:typeof link === 'string' ? link : link.xpath,
    sha256:mirror.kindSha256,excerpt:row.source.excerpt,
    ...(typeof link !== 'string' && link.navigationXPath && {navigationXPath:link.navigationXPath})};
}

const kindByReceipt = new Map(kindSources.filings.flatMap(mirror => {
  const filing = byReceipt.get(mirror.dartReceipt);
  return kindByDartReceipt.get(mirror.dartReceipt) === mirror && filing?.rows.some(row => publicEventKindRow(filing,row))
    ? [[mirror.kindReceipt,mirror]] : [];
}));
export const publicEventKindReceipt = receipt => byReceipt.has(receipt) ? undefined : kindByReceipt.get(receipt);
export const publicEventPairedDart = receipt => pairedDart.get(receipt);
export function publicEventAlternateReceipt(filing) {
  const dart = filing.dartReceipt;
  if (dart && !byReceipt.has(dart) && pairedDart.get(dart)?.receipt === filing.receipt && filing.rows.some(row => row.dartSource)) return dart;
  const mirror = kindByDartReceipt.get(filing.receipt);
  if (mirror && publicEventKindReceipt(mirror.kindReceipt) === mirror) return mirror.kindReceipt;
}
export const resolvePublicEventReceipts = receipts => [...new Set(receipts.map(receipt =>
  publicEventKindReceipt(receipt)?.dartReceipt ?? publicEventPairedDart(receipt)?.receipt ?? receipt))];
export const usesPairedDartReceipt = (filing, receipts) => Boolean(filing.dartReceipt &&
  receipts.find(receipt => receipt === filing.receipt || receipt === filing.dartReceipt) === filing.dartReceipt);

function authorityReceipt(filing, authority) {
  const mirror = kindByDartReceipt.get(filing.receipt);
  if (authority === 'KIND') return filing.primaryAuthority === 'KIND' ? filing.receipt :
    mirror && publicEventKindReceipt(mirror.kindReceipt) === mirror ? mirror.kindReceipt : undefined;
  if (authority === 'DART') return filing.primaryAuthority === 'KIND' ? filing.dartReceipt : filing.receipt;
}

export function publicEventSourceReceipts(filing, lookup, receipts) {
  const selected = !receipts.length && authorityReceipt(filing,lookup.authority);
  return selected ? [selected] : receipts;
}

export function requestedEventKindReceipt(filing,receipts) {
  const candidate = receipts.find(receipt => receipt === filing.receipt || publicEventKindReceipt(receipt)?.dartReceipt === filing.receipt);
  return candidate && candidate !== filing.receipt ? publicEventKindReceipt(candidate) : undefined;
}

export function publicEventRowForReceipt(filing,row,receipts) {
  if (requestedEventKindReceipt(filing,receipts)) return publicEventKindRow(filing,row);
  if (usesPairedDartReceipt(filing,receipts)) return row.dartSource;
  return row.source;
}

export const isPublicEventAmendment = receipt => byReceipt.get(receipt)?.edition === 'amended';
const quarterEnds = {'1분기':'03-31','2분기':'06-30','3분기':'09-30','4분기':'12-31',
  '반기':'06-30','상반기':'06-30','사업보고서':'12-31','연간':'12-31','결산':'12-31'};
const pretaxMeasure = /(?:법인세\s*(?:비용\s*)?차감\s*전|세전)(?:\s*(?:계속\s*사업|당기)?\s*(?:순\s*)?이익)?/u;
const incomeMeasurePatterns = [['sales',/매출|영업\s*수익/u],['profit',/영업\s*이익/u],
  ['pretax',pretaxMeasure],['netIncome',/순이익|순손익|순익/u]];
const expensePatterns = [['CostOfSales','매출원가',/매출\s*원가/u],['SellingAndAdmin','판매비와관리비',/판매비\s*(?:와|및)\s*관리비|판관비/u],
  ['ResearchExpenses','경상연구개발비',/경상\s*연구\s*개발비/u],['IncomeTax','법인세비용',/법인세\s*비용(?!\s*차감\s*전)/u]];
const eventRequestedFields = {
  treasury_disposal_decision: {
    plannedShares:/수량|몇\s*주|주식\s*수/u,
    plannedPrice:/주당|단가|처분\s*가격/u,
    plannedAmount:/금액|가액|총액/u,
    plannedDay:/예정\s*(?:일|기간)/u,
    purpose:/목적|이유/u,
    decisionDate:/결의\s*일|결정\s*일/u,
    actualTiming:/실제|확정|교환\s*권\s*행사/u,
  },
  bonus_issue: {
    bonusPlanShares:/예정\s*(?:수량|주식)|신주\s*(?:수량|보통주)/u,
    bonusPriorPlan:/결정.{0,12}(?:증자\s*전|발행\s*주식\s*총수)/u,
    bonusRecord:/(?:신주\s*)?배정\s*(?:기준\s*일|일)/u,
    bonusRatio:/배정\s*비율|1\s*주당/u,
    bonusAccrual:/배당\s*기산/u,
    bonusRecordNotice:/명의\s*개서|주주\s*명부.{0,6}(?:폐쇄|설정|기준)|기준일\s*설정/u,
    bonusRecordPurpose:/명의\s*개서|주주\s*명부.{0,6}(?:폐쇄|설정|기준)|기준일\s*설정/u,
    bonusRecordClosedStart:/명의\s*개서|정지\s*기간/u,
    bonusRecordClosedEnd:/명의\s*개서|정지\s*기간/u,
    bonusPlannedListing:/상장\s*예정/u,
    bonusExclusion:/배정\s*제외|자기\s*주식|현금\s*지급\s*예정/u,
    bonusExPrice:/기준\s*(?:가|가격)|권배락.{0,12}가격/u,
    bonusExReason:/권배락.{0,8}(?:이유|사유)/u,
    bonusExDate:/적용\s*일|권배락\s*일/u,
    bonusListingShares:/추가상장.{0,25}(?:수량|발행\s*주식\s*수(?!총))/u,
    bonusIssuedDate:/발행\s*일/u,
    bonusListed:/추가\s*상장|상장\s*일/u,
    bonusPriorTotal:/(?:결산\s*말|연\s*말).{0,8}주식\s*수/u,
    bonusActual:/실제\s*발행|발행\s*실적/u,
    bonusTotals:/발행\s*주식\s*총수|전후.{0,8}주식/u,
    bonusFractions:/단주\s*(?:매입|취득)/u,
  },
  land_progress: {
    completion:/완료|했|되었|됐|진행|잔금|소유권/u,
    roundedLandAmount:/(?:취득|매입)\s*(?:금액|가액|대금)|얼마/u,
  },
  investment_rumor: {
    bidder:/우선\s*협상|협상\s*대상/u,
    mouDate:/양해\s*각서|\bmou\b/iu,
    scale:/전체\s*(?:사업|규모)|총\s*(?:투자|사업)|사업\s*규모|투자\s*규모|운영비/u,
    land:/토지\s*(?:대(?:금|만)?|(?:매입|취득)\s*(?:금액|가액|결의액))|용지\s*매입/u,
    landDecision:/이사회|토지\s*(?:매입|취득).{0,8}결의/u,
    landContractPlan:/토지\s*(?:매매\s*)?계약/u,
    landContract:/토지\s*(?:매매\s*)?계약/u,
    settlement:/잔금|소유권|취득\s*일/u,
    redisclosure:/재\s*공시|후속\s*공시|다음\s*공시/u,
    uncertain:/확정|구체적\s*(?:계획|금액)|투자\s*규모/u,
  },
  regulatory_milestone: {
    reporter:/자회사\s*(?:명|이름|인지)|공시\s*대상\s*(?:회사|법인)/u,
    milestone:/신청\s*단계|승인\s*단계|제목|완료\s*여부/u,
    applicationDate:/신청\s*일|신청.{0,10}(?:날짜|언제)/u,
    approvalDate:/(?:승인|완료)\s*일|승인.{0,8}(?:날짜|언제)|승인\s*완료/u,
    confirmDate:/사실\s*확인\s*(?:일|날짜)|확인\s*일이/u,
    confirmationWording:/사실\s*확인.{0,12}(?:표현|문구|설명|문장)|신청을\s*확인/u,
  },
  contract_signing: {
    signedAmount:/계약\s*(?:금액|액)|얼마/u,
    signedOn:/계약\s*(?:일|체결\s*일)|수주\s*일|체결.{0,6}(?:날짜|언제)/u,
    party:/상대|거래처|계약처/u,
    termStart:/계약\s*기간|효력|시작\s*일/u,
    termEnd:/계약\s*기간|만료|종료\s*일/u,
    initialFx:/환율|달러|외화|\busd\b/iu,
    orderCondition:/연간\s*주문|수량에\s*따라|정정\s*(?:예정|공시)/u,
  },
  contract_termination: {
    amount:/해지\s*(?:금액|액|잔액)|미이행\s*잔액|잔여\s*계약액/u,
    party:/상대|거래처|계약처/u,
    reason:/이유|해지\s*사유|원인/u,
    noticeDate:/해지\s*일|통지\s*일|통보\s*일|공문\s*접수/u,
    noticeMeaning:/공문\s*접수|해지\s*일.{0,12}(?:의미|뜻|구분)|통보\s*받/u,
    calculation:/산정|계산|환율/u,
  },
  value_plan: {
    objectives:/목표|핵심\s*(?:내용|과제)|계획\s*본문/u,
    attachment:/첨부|별첨/u,
    forward:/실제.{0,12}(?:완공|준공|완료|실현)|(?:완공|준공|완료|실현).{0,12}실제|실현\s*(?:여부|됐|되었)|예정|장래|전망/u,
  },
};

export function annualExpenseMeasures(text) {
  return expensePatterns.filter(([, ,pattern]) => pattern.test(text)).map(([key,label]) => ({key,label}));
}

export const asksForAnnualEquity = text => /자본\s*변동표/u.test(text);
const equityPatterns = [
  ['Opening',/기초\s*자본|기초\s*잔액|연초/u],
  ['BonusIssue',/무상\s*증자/u],
  ['TreasuryAcquisition',/자기\s*주식(?:의)?\s*(?:취득|매입)|자사주\s*(?:취득|매입)/u],
  ['Closing',/기말\s*자본|기말\s*잔액|연말|기말의/u],
];

export function annualIncomeMeasures(text, fallback = true) {
  const core = text.replace(/매출액\s*또는\s*손익구조/gu,'손익구조').replace(/매출\s*원가/gu,'');
  const afterTax = core.replace(new RegExp(pretaxMeasure.source,'gu'),'');
  const specified = incomeMeasurePatterns.filter(([key,pattern]) => pattern.test(key === 'netIncome' ? afterTax : core)).map(([key]) => key);
  return specified.length ? specified : !fallback || /감사\s*의견/u.test(text) ? [] : ['sales','profit','netIncome'];
}

export const asksForAnnualNoticePeriod = text => /(?:사업\s*연도|결산)\s*(?:의\s*)?(?:기간|시작일|종료일)/u.test(text);
export const asksOnlyForAnnualNoticePeriod = text => asksForAnnualNoticePeriod(text) && !annualIncomeMeasures(text,false).length &&
  !/변동\s*(?:원인|사유)|이사회|결의일|자산\s*총계|대규모\s*법인|감사\s*(?:전후|의견)/u.test(text);

export function asksForAnnualIncomeReconciliation(text) {
  const measures = annualIncomeMeasures(text,false);
  return measures.includes('netIncome') && measures.includes('pretax') && /차이|변동|변경|원인|이유|대조|왜/u.test(text);
}

export function asksForPreliminaryTax(text) {
  return /감사\s*전.{0,16}(?:손익\s*구조|결산\s*공시|잠정)|감사\s*전\s*공시/u.test(text) &&
    /법인세\s*비용(?!\s*차감\s*전)/u.test(text) && !annualIncomeMeasures(text,false).length &&
    !/사업\s*보고서|감사\s*후|감사\s*전\s*후/u.test(text);
}

export function asksForFinancialRevisionNotes(text) {
  return /정정\s*(?:표|신고).{0,25}(?:주\s*[12]|변경\s*범위)|주\s*[12](?:[·,ㆍ ]+주\s*[12])?.{0,14}(?:변경\s*범위|정정\s*항목)/u.test(text);
}

export function asksForAnnualFinancialNotes(text) {
  return /주석/u.test(text) && !asksForFinancialRevisionNotes(text) && !asksForAnnualEquity(text);
}

const notePatterns = [
  ['TaxBurden', '법인세부담액', /법인세\s*부담액/u],
  ['TaxTotal', '법인세비용 합계', /법인세\s*비용\s*(?:\(수익\)\s*)?(?:합계|총액)/u],
  ['Translation', '해외사업환산손익', /해외\s*사업\s*환산\s*손익/u],
  ['OtherCapitalTotal', '기타자본구성요소 합계', /기타\s*자본(?:\s*구성\s*요소)?\s*(?:합계|총액)/u],
  ['FairValueReserve', '공정가치 평가손실 적립금', /평가\s*손실\s*적립금/u],
  ['EquityChange', '지분법자본변동', /지분법\s*자본\s*변동/u],
  ['Guarantee', '제공받은 지급보증', /서울\s*보증\s*보험|제공\s*받은\s*지급\s*보증/u],
];

export function annualNoteMeasures(text) {
  return notePatterns.filter(([, , pattern]) => pattern.test(text)).map(([key,label]) => ({key:'Note' + key,label}));
}

function annualNoteRows(filing, text, scopes) {
  const keys = annualNoteMeasures(text).flatMap(({key}) => scopes.map(scope => scope + key));
  const current = /당기/u.test(text);
  const previous = /전기/u.test(text);
  return filing.rows.filter(row => row.note && keys.includes(row.key) && (current === previous ||
    (previous ? row.note.period === '전기' : row.note.period !== '전기')));
}

export function comparesAnnualBusinessEditions(text) {
  return /정정\s*전\s*(?:[·/→-]|과|및)?\s*후/u.test(text) ||
    /최초(?:\s*본|\s*사업\s*보고서|\s*제출)?.{0,18}정정/u.test(text) && /비교|각각|나란히|바뀌/u.test(text);
}

function asksForAnnualAuditReplacement(text) {
  return /감사\s*(?:보고서|후)/u.test(text) && /손익\s*구조|결산.*공시|잠정\s*공시/u.test(text) &&
    /갈음|대체|대신|별도\s*정정/u.test(text);
}

export function asksForAnnualReplacementAmounts(text) {
  return /순이익|순손익|순익|영업\s*(?:이익|수익)|세전\s*이익|당기\s*매출|매출액.{0,8}(?:얼마|차이|수치)|차액/u.test(text);
}

export function annualAuditReplacementRows(filing, filings) {
  if (filing.role === 'audit') return filing.rows.filter(row => row.key === 'replacementNotice' || row.key === 'replacementLink');
  if (filing.role) return [];
  const audits = filings.filter(candidate => candidate.role === 'audit' && candidate.issuer === filing.issuer &&
    candidate.periodEnd === filing.periodEnd);
  return !audits.length || audits.some(candidate => candidate.replacesNotice === filing.receipt)
    ? filing.rows.filter(row => row.key === 'warning') : [];
}

function annualLookupMode(text, exact) {
  const business = /사업\s*보고서/u.test(text);
  const audit = /감사\s*보고서\s*(?:를\s*)?제출/u.test(text);
  const historicalComparison = /비교|대조|일치|차이|나란히/u.test(text);
  const compare = /감사\s*전\s*(?:[·/→-]\s*)?후|감사\s*전.{0,10}감사\s*후/u.test(text) ||
    audit && historicalComparison && /감사\s*전.{0,16}(?:손익\s*구조|결산\s*공시|잠정)/u.test(text);
  if (asksForAnnualFinancialNotes(text) && !/분기|반기|상반기|하반기/u.test(text) &&
      (business || exact.some(filing => filing.role === 'business'))) return 'business';
  if (asksForAnnualEquity(text) && (business || exact.some(filing => filing.role === 'business') ||
      /결산|회계\s*연도|20\d{2}\s*년/u.test(text) && !/분기|반기/u.test(text))) return 'business';
  if (!/매출|영업\s*(?:이익|수익)|순이익|순익|순손익|손익계산서|감사\s*의견|실적/u.test(text) && !compare &&
      !annualExpenseMeasures(text).length && !asksForFinancialRevisionNotes(text)) return;
  if (exact.some(filing => filing?.role === 'audit' || filing?.role === 'business')) {
    if (historicalComparison && exact.some(filing => filing.role === 'audit') && exact.some(filing => filing.role === 'business')) {
      return 'compare_filed';
    }
    return business && exact.every(filing => filing?.role !== 'audit') ? 'business' : 'audit';
  }
  if (exact.length && !compare) return;
  if (compare) return business ? 'compare_business' : 'compare';
  if (audit && business && historicalComparison && !/분기|반기|상반기|하반기/u.test(text)) return 'compare_filed';
  if (business && !/분기|반기|상반기|하반기/u.test(text)) return 'business';
  if (!/결산|회계\s*연도|20\d{2}\s*년/u.test(text)) return;
  if (/감사\s*보고서/u.test(text) && !/손익\s*구조/u.test(text)) return 'audit';
}

export function asksForTrustSigningFiling(text) {
  if (/(?:해지|결과|취득\s*상황)\s*(?:결정|보고서)|이력|전\s*과정/u.test(text)) return false;
  return /(?:자기\s*주식|자사주)\s*(?:취득\s*)?신탁\s*계약\s*체결(?:\s*결정)?/u.test(text);
}

export const asksForDirectorFiling = text => /(?:독립|사외)\s*이사(?:의)?\s*(?:신규\s*|재\s*)?선임/u.test(text);
export const asksForGroupDirectorFiling = text => asksForDirectorFiling(text) && /세\s*회사|3\s*개?\s*사|모니터링\s*회사/u.test(text);
export const asksForDirectorWorkflow = text => asksForDirectorFiling(text) && /선임.{0,20}신고/u.test(text) &&
  /주주\s*총회|주총/u.test(text) && /가결|결의|의안|승인|결과/u.test(text);

const convocationFields = [
  ['meetingDate','주주총회 예정 일시',/일시|예정\s*(?:일|시각)|몇\s*시|언제\s*(?:열|개최)/u],
  ['boardDate','소집 이사회 결의일',/이사회|결의\s*일/u],
  ['dividendProposal','현금배당안',/배당/u],
  ['charterAgenda','정관 변경안',/정관/u],
  ['charterArticles','정관 변경 대상 조문',/정관.{0,15}(?:조문|어느\s*조|몇\s*조)/u],
  ['directorAgenda','이사 선임안',/이사\s*선임|이사\s*후보/u],
  ['voteRecordDate','의결권 행사 기준일',/의결권.{0,12}기준일|권리\s*주주.{0,12}기준일/u],
  ['compensationAgenda','이사·감사 보수 한도 안건 번호',/보수\s*한도|안건\s*번호/u],
  ['agendaCorrectionBefore','정정표에서 확인할 정정 전 안건',/정정표|정정\s*전\s*(?:후|[·/→-]\s*후)|어떻게\s*(?:정정|바뀌)/u],
  ['agendaCorrectionAfter','정정표에서 확인할 정정 후 안건',/정정표|정정\s*전\s*(?:후|[·/→-]\s*후)|어떻게\s*(?:정정|바뀌)/u],
];
export function requestedConvocationFields(text) {
  return convocationFields.filter(([, , pattern]) => pattern.test(text)).map(([key,label]) => ({key,label}));
}
export const convocationVoteRequested = text => /가결|실제.{0,12}(?:승인|선임|결과)|(?:확정|승인)\s*여부|주총.{0,8}결과|의결\s*결과/u.test(text);

export const asksForConvocationFiling = text => publicEventTopics.agm_convocation.match.test(text) &&
  !/전자\s*투표|전자\s*위임장|소집\s*공고.{0,10}(?:비교|대조)/u.test(text);

const filingAfterDate = /^\s*(?:자|에|[,，])?\s*(?:(?:(?:종근당홀딩스|종근당|경보제약)(?:이|가|의|은|는)?|(?:kind|dart|한국거래소|거래소)(?:에서|에|의)?)\s*){0,2}(?:(?:낸|제출한|공시한|공개한)\s*(?:(?:종근당홀딩스|종근당|경보제약)(?:의)?\s*)?)?(?:(?:\[정정\]|최초|정정|정기)\s*)*/iu;

export function eventPublicationDates(text, filingTitle) {
  const dates = revisionPublicationScope(text);
  if (dates === null) return null;
  const dated = [...text.matchAll(dateToken)].filter(match => {
    const afterDate = text.slice(match.index + match[0].length).replace(filingAfterDate,'');
    return afterDate.search(filingTitle) === 0;
  }).map(calendarDate);
  return dated.includes(null) ? null : [...new Set([...dates,...dated])];
}

function eventTopicLookup(text, receipts) {
  const trustSigning = asksForTrustSigningFiling(text);
  const named = trustSigning ? 'treasury_trust' : Object.keys(publicEventTopics).find(topic => {
    const {match, context} = publicEventTopics[topic];
    if (topic === 'asset_acquisition' && /신규\s*시설\s*투자/u.test(text) && !/유형\s*자산\s*취득/u.test(text)) return false;
    if (topic === 'treasury_trust' && /(?:반기|분기|사업)\s*보고서|첨부\s*(?:목록|누락)|일반\s*(?:규정|요건)/u.test(text)) return false;
    if (topic === 'bonus_issue' && /자본\s*변동표/u.test(text)) return false;
    if (topic === 'separate_investment_note' &&
        (/연결\s*(?:재무\s*제표|주석)/u.test(text) && !/별도|개별/u.test(text) ||
        !/별도|개별|(?:종속|관계)\s*기업|지분율|취득\s*원가|장부\s*금액/u.test(text))) return false;
    return topic === 'agm_convocation' ? asksForConvocationFiling(text) : match.test(text) && context.test(text);
  });
  const registered = resolvePublicEventReceipts(receipts).flatMap(receipt => byReceipt.get(receipt) ?? []);
  const exactFilings = registered.filter(filing => filing.role !== 'funds_usage');
  const exact = exactFilings.map(filing => filing.topic);
  const publicationDates = revisionPublicationScope(text);
  if (asksForConvocationFiling(text) || !named && exact.includes('agm_convocation')) {
    return {topic:'agm_convocation',text,publicationDates:eventPublicationDates(text,publicEventTopics.agm_convocation.match)};
  }
  const disposalResult = publicEventTopics.treasury_disposal_result.match;
  if (named === 'treasury_disposal_result' || exact.length && exact.every(topic => topic === 'treasury_disposal_result')) {
    return {topic:'treasury_disposal_result',text,publicationDates:eventPublicationDates(text,disposalResult)};
  }
  if (asksForDirectorWorkflow(text)) return {topic:'director_change',text,publicationDates,directorWorkflow:true};
  if (!named && exact.includes('separate_investment_note')) return;
  const fundUse = /(?:공모|미사용)\s*자금|자금\s*(?:의\s*)?(?:사용|집행|배정|운용)|(?:사용|집행)\s*(?:내역|실적|액)|운용\s*(?:원금|평가)/u.test(text);
  if (fundUse && (named === 'debt_offering' || registered.some(filing => filing.topic === 'debt_offering') ||
      /회사채|공모\s*자금|미사용\s*자금/u.test(text))) {
    return {topic:'debt_offering',text,publicationDates,debtUse:true};
  }
  if (asksForAnnualAuditReplacement(text) && (!named || named === 'annual_result_change' || named === 'provisional_results')) {
    return {topic:'annual_result_change',text,publicationDates,annualMode:'compare',annualReplacement:true};
  }
  const contractTopics = ['contract_signing','contract_termination'];
  if (exact.length && exact.every(topic => contractTopics.includes(topic))) {
    return {topic:exact.includes('contract_termination') ? 'contract_termination' : 'contract_signing',
      text,publicationDates,contractLifecycle:new Set(exact).size > 1};
  }
  if (!receipts.length && named && contractTopics.includes(named)) {
    const start = /(?:최초|당초|처음|기존).{0,6}계약|계약.{0,8}체결|체결.{0,8}공시/u.test(text);
    const end = /해지|미이행\s*잔액/u.test(text);
    if (start && end) return {topic:'contract_termination',text,publicationDates,contractLifecycle:true};
  }
  const annualMode = annualLookupMode(text,exactFilings);
  if (annualMode && (!named || named === 'annual_result_change' || named === 'provisional_results')) {
    return {topic:'annual_result_change', text, annualMode, publicationDates:revisionPublicationScope(text)};
  }
  if (!annualMode && !named && exactFilings.some(filing => filing.role === 'audit' || filing.role === 'business')) return;
  if (asksForPreliminaryTax(text) && /결산|회계\s*연도|20\d{2}\s*년/u.test(text)) {
    return {topic:'annual_result_change', text, publicationDates:revisionPublicationScope(text)};
  }
  if (!named && (!exact.length || /배당\s*기준일|자기\s*주식|교환\s*사채|영문\s*공시|2\s*조/u.test(text))) return;
  if (named === 'facility_investment' && /공시\s*(?:기준|의무)|대규모\s*법인/u.test(text) && !exact.length) return;
  if (named === 'land_progress' && exact.length && exact.every(topic => topic === 'asset_acquisition')) {
    return {topic:'asset_acquisition',text,publicationDates:revisionPublicationScope(text)};
  }
  if (named === 'facility_investment' && exact.length && exact.every(topic => topic === 'investment_rumor') && !/신규\s*시설\s*투자/u.test(text)) {
    return {topic:'investment_rumor',text,publicationDates:revisionPublicationScope(text)};
  }
  return {topic:named ?? exact[0], text, publicationDates:revisionPublicationScope(text)};
}

const authorityScopedTopics = new Set(['treasury_trust','treasury_disposal_decision','treasury_disposal_result','debt_offering','director_change','separate_investment_note','annual_result_change','provisional_results','agm_convocation']);

export function publicEventLookup(text, receipts, kindMinute) {
  const lookup = eventTopicLookup(text,receipts);
  if (!lookup || !authorityScopedTopics.has(lookup.topic)) return lookup;
  const kind = /\bkind\b/iu.test(text);
  const dart = /\bdart\b|전자\s*공시\s*시스템/iu.test(text);
  const authority = kindMinute ? 'KIND' : kind === dart ? undefined : kind ? 'KIND' : 'DART';
  const publicationDates = lookup.topic === 'director_change' && asksForDirectorFiling(text) ?
    revisionPublicationScope(text.replace(/(?:독립|사외)\s*이사(?:의)?\s*(?:신규\s*|재\s*)?선임/gu, '공시')) : lookup.publicationDates;
  return {...lookup,authority,kindMinute,publicationDates};
}

export function publicEventKindCutoff(text, standard) {
  if (standard.state !== 'invalid' || standard.reason !== 'intraday') return;
  const timed = minuteDisclosureCutoff(text);
  if (!timed || hasOutsideCorpusIssuer(timed.cutoff.text) || /\bdart\b|전자\s*공시\s*시스템/iu.test(timed.cutoff.text)) return;
  const {issuers,receipts} = disclosureQueryScope(timed.cutoff.text);
  const lookup = eventTopicLookup(timed.cutoff.text,receipts);
  const subsidiary = lookup?.topic === 'annual_result_change' && issuers.length === 2 &&
    issuers.includes(disclosureCompanyNames.hold) && annualSubsidiaryFiling(timed.cutoff.text) &&
    !/양사|두\s*회사|각\s*회사/u.test(timed.cutoff.text);
  if (receipts.length > 1 || issuers.length > 1 && !subsidiary ||
      !/\bkind\b/iu.test(timed.cutoff.text) && !(receipts.length === 1 && publicEventKindReceipt(receipts[0]))) return;
  if (lookup && authorityScopedTopics.has(lookup.topic)) return timed;
}

export function bondSeries(text) {
  const named = [...text.matchAll(/(?:제\s*)?(\d+)\s*[-–－]\s*(\d+)(?:\s*회|\s*호|(?=\s+(?:회사채|사채|무보증)))/gu)]
    .map(([,major,minor]) => [major,minor]);
  const codes = holdBondCodes(text);
  if (!codes.length) return named;
  return codes.flatMap(isin => {
    const series = holdBondCodeSeries(isin);
    return series && (!named.length || named.some(parts => parts.join('-') === series.join('-'))) ? [series] : [];
  });
}

function debtFields(text) {
  const tranches = bondSeries(text).map(parts => parts.join(''));
  const named = tranches.length ? tranches : ['41','42'];
  const fields = [
    ['amount',/모집\s*(?:금액|액)|공모\s*금액|발행\s*(?:조건|예정\s*금액)/u],
    ['coupon',/이자율|금리|쿠폰/u],
    ['pendingCoupon',/이자율|금리|쿠폰/u],
    ['issued',/발행\s*(?:실적|금액|액|량)|실제\s*발행/u],
    ['payment',/납입/u],
  ].flatMap(([key,pattern]) => pattern.test(text) ? named.map(number => key + number) : []);
  if (/상장/u.test(text)) fields.push('listed');
  if (/모집\s*총액|공모\s*총액|정정\s*(?:전후|전\s*[·와과]?\s*후)/u.test(text)) fields.push('offerTotal','revisedTotal');
  if (/정정\s*(?:사유|이유)|수요\s*예측|기준금리.{0,10}확정/u.test(text)) fields.push('offerRevisionReason','stageReason','couponReason');
  return fields;
}

function debtVersions(filings, text, hasReceipt, debtUse) {
  const stage = filing => filing.role;
  const sort = (a,b) => a.publishedOn.localeCompare(b.publishedOn) ||
    (a.publishedAt ?? '').localeCompare(b.publishedAt ?? '') || a.receipt.localeCompare(b.receipt);
  const ordered = [...filings].sort(sort);
  if (hasReceipt) return ordered;
  if (debtUse) {
    const reports = ordered.filter(filing => stage(filing) === 'funds_usage');
    const asksIssuance = /발행\s*(?:당시|때)|증권\s*발행\s*실적\s*보고서/u.test(text);
    if (reports.length && /(?:사업|반기|분기)\s*보고서\s*에서/u.test(text) && !asksIssuance) return reports;
    const compare = /발행\s*(?:당시|때)|계획.{0,24}실제|실제.{0,24}계획|비교|대조/u.test(text);
    return [...(!reports.length || compare ? ordered.filter(filing => stage(filing) === 'issued') : []),...reports];
  }
  const times = [...text.matchAll(/\b([01]\d|2[0-3]):([0-5]\d)(?=\s*(?:접수|판본|공개|공시))/gu)]
    .map(match => match[1] + ':' + match[2]);
  if (times.length) return ordered.filter(filing => times.includes(filing.publishedAt ??
    kindSources.filings.find(mirror => mirror.dartReceipt === filing.receipt)?.kindPublishedAt));
  if (/정정\s*이력|공개\s*순서|진행\s*이력|시간\s*순/u.test(text)) return ordered;
  const terms = ordered.filter(filing => ['offer','spread_terms','terms'].includes(stage(filing)));
  const issuance = ordered.filter(filing => stage(filing) === 'issued');
  if (/최초\s*(?:신고|공시|제출)|처음\s*(?:신고|공시)/u.test(text)) return terms.filter(filing => stage(filing) === 'offer');
  if (/기재\s*정정|정정\s*전후|모집\s*총액.{0,10}(?:조정|증액|바뀌)/u.test(text)) {
    return ordered.filter(filing => stage(filing) === 'offer_revision');
  }
  const fields = debtFields(text);
  const asksIssuance = fields.some(key => /^(?:issued|payment|listed)/u.test(key));
  const asksTerms = fields.some(key => !/^(?:issued|payment|listed)/u.test(key));
  if (asksIssuance && !asksTerms && issuance.length) return issuance;
  return [...terms.slice(-1), ...(!fields.length || asksIssuance ? issuance : [])];
}

function coversBondUsePeriod(filing, periods) {
  return catalog.filings.some(report => report.role === 'funds_usage' && report.issuer === filing.issuer &&
    report.series === filing.series && periods.includes(report.periodEnd));
}

export function asksForPostBondUse(text) {
  return /(?:기준일|집계일|분기\s*말|보고\s*기간|9\s*월\s*30\s*일)\s*이후.{0,20}(?:사용|집행)/u.test(text);
}

const debtInstruments = [['useMMF',/MMF/iu],['useOcio',/\bOCIO\b|콜럼버스\s*EMP/iu],
  ['useKodex',/KODEX|머니마켓\s*액티브/iu],['useRP',/\bRP\b|환매조건부/iu]];
const wholePortfolio = /(?:미사용\s*자금|운용|상품)(?:의)?\s*전체|전체\s*(?:미사용\s*자금|운용|상품)|운용\s*(?:금액|원금|내역)(?:의)?\s*(?:총액|합계)/u;
const combinedDifference = /합산|합계|합친|더한|총\s*(?:차액|차이|평가)/u;
const evaluationSpread = /평가\s*(?:금액|액)(?:의)?\s*(?:간|끼리|사이)(?:의)?\s*(?:차액|차이)/u;
const investmentPair = /^-?(?:\d+|\d{1,3}(?:,\d{3})+) · -?(?:\d+|\d{1,3}(?:,\d{3})+)$/u;

export const asksForFundDifference = text => evaluationSpread.test(text) || /평가\s*(?:손익|차익|차손|차액)/u.test(text) ||
  /평가\s*(?:금액|액)/u.test(text) && /운용\s*(?:금액|액)|원금/u.test(text) && /차액|차이|초과|증가|얼마나\s*(?:늘|줄)/u.test(text);
export const asksForFundRealization = text => /현금화|현금\s*회수|실현\s*(?:손익|수익|이익|액|했|됐|되었)|(?:실제|이미)\s*(?:매도|환매)/u.test(text);

function requestedDebtInstruments(text) {
  return debtInstruments.filter(([,pattern]) => pattern.test(text)).map(([key]) => key);
}

export function debtFundDifference(filing, text) {
  const named = requestedDebtInstruments(text);
  const countText = /([두둘2２세셋3３네넷4４])\s*(?:개\s*)?(?:항목|상품|종류)/u.exec(text)?.[1];
  const expectedCount = countText && ('두둘2２'.includes(countText) ? 2 : '세셋3３'.includes(countText) ? 3 : 4);
  const spread = evaluationSpread.test(text);
  if (expectedCount && named.length !== expectedCount || spread && named.length !== 2 ||
      named.length === 1 && combinedDifference.test(text) && !wholePortfolio.test(text)) return;
  const keys = named.length ? named : wholePortfolio.test(text) ? ['useBalance'] : [];
  const rows = keys.map(key => filing.rows.find(row => row.key === key));
  if (!rows.length || rows.some(row => !row || !investmentPair.test(row.value))) return;
  const amounts = rows.map(row => row.value.replaceAll(',','').split(' · ').map(BigInt));
  if (spread) {
    const difference = amounts[0][1] - amounts[1][1];
    return {spread,portfolio:false,total:difference < 0n ? -difference : difference};
  }
  const total = amounts.reduce((sum,[principal,evaluation]) => sum + evaluation - principal,0n);
  return {spread,portfolio:keys.includes('useBalance'),total};
}

function debtUseRows(filing,text) {
  const named = bondSeries(text).map(parts => parts.join(''));
  const first = !named.length || named.includes('41');
  const second = !named.length || named.includes('42');
  const funds = /미사용|운용\s*(?:원금|금액|평가)|평가\s*(?:액|금액)|상품|예금|MMF|\bRP\b/iu.test(text);
  const namedInstruments = requestedDebtInstruments(text);
  const instruments = /상품|어디|무엇|예금|MMF|\bRP\b|KODEX|\bOCIO\b/iu.test(text);
  const loan = /대출|신한은행|제2회|상환\s*대상/u.test(text);
  const actual = !funds || /실제\s*(?:사용|집행)|계획/u.test(text);
  if (filing.role === 'issued') {
    return filing.rows.filter(row => row.key.startsWith('usePlan') &&
      (first && row.key.endsWith('41') || second && row.key.endsWith('42')));
  }
  const keys = [
    ...(/단위|(?:집계|표의)\s*기준일/u.test(text) ? ['useBasis'] : []),
    ...(first && actual ? ['useDebt41'] : []),
    ...(first && loan ? ['useBankRedemption41','useBondRedemption41'] : []),
    ...(second && actual ? ['useOperations42','useAcquisition42'] : []),
    ...(second && funds ? namedInstruments.length ? [...namedInstruments,...(wholePortfolio.test(text) ? ['useBalance'] : [])]
      : ['useBalance',...(instruments ? debtInstruments.map(([field]) => field) : [])] : []),
  ];
  return filing.rows.filter(row => keys.includes(row.key));
}

function trustVersions(filings,text,receipts) {
  const ordered = [...filings].sort((a,b) => a.publishedOn.localeCompare(b.publishedOn));
  if (receipts.length || /이력|공개\s*순서|각\s*단계|전\s*과정|(?:체결|중간).{0,24}(?:해지|결과).{0,10}(?:비교|대조)/u.test(text)) return ordered;
  const result = /결과|최종|차액|집행|보유\s*상황.{0,8}(?:a|합계)/iu.test(text);
  const byRole = (role) => ordered.filter(filing => filing.role === role);
  if (asksForTrustSigningFiling(text) || asksForTrustLimit(text) || asksForTrustFractionalShares(text)) return byRole('trust_signed');
  if (result) {
    const reports = byRole('trust_result');
    return reports.length ? reports : byRole('trust_decision');
  }
  if (/취득\s*상황|중간|3\s*개월/u.test(text)) return byRole('trust_progress');
  if (/해지\s*예정|보유\s*예상|입고|해지\s*(?:결정|목적|사유|계획)/u.test(text)) return byRole('trust_decision');
  if (/체결|계약\s*(?:금액|기간)|최초/u.test(text)) return byRole('trust_signed');
  return ordered;
}

export const asksForTrustLimit = text => /(?:자기\s*주식\s*)?취득\s*(?:금액\s*)?한도|배당\s*가능\s*이익.{0,8}한도/u.test(text);
export const asksForTrustFractionalShares = text => /(?:단주|단수주)(?:(?:\s*매입|\s*취득)?\s*(?:수량|주식\s*수)|.{0,12}(?:몇\s*주|포함))/u.test(text);
export const asksForBoardGenderTotal = text => /(?:이사회|등기\s*이사|전체|변경\s*후).{0,18}(?:여성|남성)\s*(?:이사\s*)?(?:수|비율|명)|(?:여성|남성)\s*이사\s*(?:총\s*)?(?:수|비율)/u.test(text);

const trustLimitPatterns = [
  ['trustLimitBasis',/배당\s*가능\s*이익|소계/u],
  ['trustLimitAcquired',/직전\s*사업\s*연도\s*말\s*이후\s*자기\s*주식\s*취득\s*(?:금액|액)/u],
  ['trustLimitDividend',/주주\s*총회.{0,14}(?:배당|이익\s*준비금)/u],
  ['trustLimitInterim',/분기\s*[ㆍ·/및과]?\s*중간\s*배당|중간\s*배당|이사회.{0,18}배당금/u],
  ['trustLimitContract',/신탁\s*계약(?:의)?\s*계약\s*금액/u],
  ['trustLimitDisposal',/처분\s*(?:주식|원가|시)|이동\s*평균/u],
];

function trustLimitRows(filing,text) {
  const fields = trustLimitPatterns.filter(([,pattern]) => pattern.test(text)).map(([key]) => key);
  if (!fields.length && /산식|계산식|구성|어떻게\s*계산/u.test(text)) fields.push(...trustLimitPatterns.map(([key]) => key));
  return filing.rows.filter(row => fields.includes(row.key) || row.key === 'trustLimit' &&
    (!fields.length || /최종|한도는|한도까지|한도\s*(?:금액|액)|계산(?:해|식)|어떻게/u.test(text)));
}

function fractionalNoteMatches(row,text) {
  const dateScope = /\b(20\d{2})\s*년(?:\s*(\d{1,2})\s*월)?(?:\s*(\d{1,2})\s*일)?[^.!?]{0,20}(?:무상\s*증자|단주|단수주)/u.exec(text);
  if (!dateScope) return true;
  const sourceDate = /주3\)\s*(20\d{2})년\s*(\d{1,2})월\s*(\d{1,2})일/u.exec(row.value);
  return Boolean(sourceDate && dateScope.slice(1).every((part,index) => !part || Number(part) === Number(sourceDate[index + 1])));
}

function trustRows(filing,text,keys) {
  const limit = asksForTrustLimit(text);
  const fractional = asksForTrustFractionalShares(text);
  if (limit || fractional) return [
    ...(limit ? trustLimitRows(filing,text) : []),
    ...(fractional ? filing.rows.filter(row => row.key === 'trustFractionalNote' && fractionalNoteMatches(row,text)) : []),
  ];
  const fields = [
    ['trustPlan',/계약\s*(?:금액|액)|얼마|계획/u],
    ['trustStart',/기간|시작일/u], ['trustEnd',/기간|종료일/u],
    ['trustPurpose',/계약\s*목적|체결\s*이유/u], ['trustBroker',/체결\s*기관|수탁|증권사/u],
    ['trustProgress',/취득\s*상황|중간|3\s*개월/u],
    ['trustReason',/만기|해지\s*(?:이유|사유|목적)/u], ['trustScheduledDate',/해지\s*(?:일|예정일)|언제/u],
    ['trustScheduledShares',/해지\s*예정\s*주식|반환\s*(?:주식|수량)|입고/u],
    ['trustReturnMethod',/반환\s*방법|현금|실물/u], ['trustHoldingPlan',/보유\s*예상|소각\s*기한/u],
    ['trustTerminated',/해지(?:했|일)|언제/u],
    ['trustResult',/실제.{0,12}(?:취득|매수)|수량|총\s*취득|149,997|100[.]00/u],
    ['trustAmounts',/차액|대비|미달|달성률|계획과.{0,12}(?:실제|취득)|계획\s*금액/u],
    ['trustHolding',/531,021|보유\s*상황|해지\s*후.{0,12}보유/u],
    ['trustHoldingNote',/531,021|보유\s*상황|입고/u],
  ];
  const requested = new Set(fields.filter(([,pattern]) => pattern.test(text)).map(([field]) => field));
  const matches = filing.rows.filter(row => requested.has(row.key));
  if (matches.length || requested.size && filing.role === 'trust_decision' && /결과|최종/u.test(text)) return matches;
  return filing.rows.filter(row => keys.has(row.key));
}

function directorRows(filing,text,keys) {
  const individuals = individualDirectorSelection(filing,text);
  if (individuals) return individuals.rows;
  const totalTenure = /(?:총|누적)\s*(?:사외\s*이사\s*)?(?:재직|근속)\s*기간|현\s*임기\s*포함/u.test(text);
  const former = /전직|이전\s*(?:직책|직위)|(?:과거|이전)\s*경력/u.test(text);
  const current = /현직|현재\s*(?:직책|직위)/u.test(text);
  const career = /경력|약력/u.test(text);
  const specific = totalTenure || career || former || current;
  if (!specific) return filing.rows.filter(row => keys.has(row.key));
  const asked = new Set([
    ...(totalTenure ? ['directorTotalTenure'] : []),
    ...(former || career ? ['directorFormerRole'] : []),
    ...(current || career ? ['directorCurrentRole'] : []),
    ...(/임기\s*(?:시작|종료)|선임\s*(?:일자|일)|임기\s*(?:자체|동안)/u.test(text) ? ['appointment'] : []),
    ...(/(?:등기|사외|독립)\s*이사\s*(?:총수|비율|비중|인원)/u.test(text) ? [...keys].filter(key => key !== 'appointment') : []),
  ]);
  return filing.rows.filter(row => asked.has(row.key));
}

const directorMeasurements = {
  directorAppointment: {label:'선임 구분과 임기 시작일', pattern:/선임\s*(?:일자|일|구분)|임기\s*시작/u},
  directorTerm: {label:'임기', pattern:/임기/u},
  directorTotalTenure: {label:'사외이사 총 재직기간(현 임기 포함)', pattern:/재직\s*기간|근속\s*기간|현\s*임기\s*포함/u},
  directorFormerRole: {label:'공시 기재 전직', pattern:/전직|이전\s*(?:직책|직위)|경력|약력/u, missing:'director_former_role'},
  directorCurrentRole: {label:'공시 기재 현직', pattern:/현직|현재\s*(?:직책|직위)|경력|약력/u, missing:'director_current_role'},
};

export function individualDirectorSelection(filing,text) {
  const appointees = filing.rows.filter(row => row.director && row.key.startsWith('directorAppointment:'));
  if (!appointees.length) return;
  const named = appointees.filter(row => text.includes(row.director.name));
  const omitNew = /신규.{0,12}제외/u.test(text);
  const omitReappointed = /재선임.{0,12}제외/u.test(text);
  const wantsNew = !omitNew && /신규/u.test(text);
  const wantsReappointed = !omitReappointed && /재선임/u.test(text);
  const chosen = (named.length ? named : appointees).filter(({director}) => director.status === '신규' ?
    !omitNew && (!wantsReappointed || wantsNew) : !omitReappointed && (!wantsNew || wantsReappointed));
  const termless = text.replace(/현\s*임기\s*포함|임기\s*시작/gu,'');
  const requested = Object.entries(directorMeasurements).filter(([key,item]) => item.pattern.test(key === 'directorTerm' ? termless : text));
  const endDate = /임기\s*(?:만료|종료)\s*(?:일자|일|날짜)|임기.{0,8}언제\s*끝/u.test(text);
  const totals = /등기\s*이사\s*(?:총수|수|인원)|(?:독립|사외)\s*이사\s*(?:총수|수|비율|비중|인원)/u.test(text);
  const rows = totals ? filing.rows.filter(row => !row.director) : [];
  const missing = [];
  for (const appointee of chosen) {
    const {name} = appointee.director;
    if (endDate) missing.push({name,label:'임기 종료일',field:'director_term_end'});
    if (!requested.length) { rows.push(appointee); continue; }
    const suffix = appointee.key.slice(appointee.key.indexOf(':'));
    for (const [key,item] of requested) {
      const row = filing.rows.find(candidate => candidate.key === key + suffix);
      if (row) rows.push(row);
      else if (item.missing) missing.push({name,label:item.label,field:item.missing});
    }
  }
  return {rows,missing};
}

function directorWorkflowNames(text) {
  const registered = [...directorResolutionNames].filter(name => text.includes(name));
  if (registered.length) return registered;
  return [...text.matchAll(/([가-힣]{2,4})\s+이사(?:의|는|가|를|와|\s)/gu)].map(([,name]) => name)
    .filter(name => !/총|사외|독립|등기|포함|별도|전체/u.test(name));
}

const subsidiaryMeasures = [
  ['ownership','지분율',/지분율|보유\s*비율/u], ['cost','취득원가',/취득\s*원가|취득\s*금액/u],
  ['book','장부금액',/장부\s*(?:가액|금액|가치)/u],
];
const normalizedSubsidiary = name => name.toLowerCase().replace(/[\s.\-]+/gu,'');
const subsidiaryNames = [...new Set(catalog.filings.flatMap(filing => filing.rows.flatMap(row => row.investment ? [row.investment.name] : [])))];
export const comparesSubsidiaryEditions = text => /전\s*(?:[·/→-]|과|및)?\s*후/u.test(text) || /최초|원본/u.test(text) && /정정|같은\s*값|판본.{0,8}대조/u.test(text);
const datedMonthEnd = /(?<!\d)(20\d{2})\s*년(?:도)?\s*(0?[1-9]|1[0-2])\s*월\s*말/gu;

function subsidiaryRows(filing,text) {
  if (filing.edition === 'original') return filing.rows.filter(row => row.key === 'initialNoteHeading');
  const normalized = normalizedSubsidiary(text);
  const companies = subsidiaryNames.filter(name => normalized.includes(normalizedSubsidiary(name)));
  const listRequested = /어느\s*회사|몇\s*개|전체|명단|회사별|종속기업.{0,8}목록/u.test(text) ||
    !/(?:\(주\)|㈜|주식회사)\s*[가-힣A-Za-z0-9]/u.test(text) && subsidiaryMeasures.some(([, , pattern]) => pattern.test(text));
  const asksCorrection = comparesSubsidiaryEditions(text) || /정정.{0,10}(?:사유|내용|항목)|누락|보완/u.test(text);
  return filing.rows.filter(row => row.investment ? companies.length ? companies.includes(row.investment.name) : listRequested
    : asksCorrection && row.key === 'subsidiaryCorrection');
}

export function subsidiaryInvestmentText(investment, text, periodEnd) {
  const priorEnd = periodEnd && `${Number(periodEnd.slice(0,4)) - 1}-12-31`;
  const calendarColumns = new Set(periodEnd ? [
    ...[...text.matchAll(dateToken)].map(calendarDate).filter(date => date && Object.values(quarterEnds).includes(date.slice(5))),
    ...[...text.matchAll(/(?<!\d)(20\d{2})\s*년(?:도)?\s*(?:사업\s*연도\s*)?말/gu)].map(([,year]) => `${year}-12-31`),
    ...[...text.matchAll(datedMonthEnd)].map(([,year,month]) => new Date(Date.UTC(Number(year),Number(month),0)).toISOString().slice(0,10)),
  ] : []);
  const current = calendarColumns.has(periodEnd) || /당\s*(?:분기|기)\s*말|9\s*월\s*말/u.test(text.replace(datedMonthEnd,' ')) ||
    !calendarColumns.size && /현재/u.test(text);
  const prior = calendarColumns.has(priorEnd) || /전기\s*말|직전\s*연도\s*말/u.test(text);
  const requested = subsidiaryMeasures.filter(([, ,pattern]) => pattern.test(text));
  const fields = requested.length ? requested : subsidiaryMeasures;
  const readings = [
    ...(current || !prior && !calendarColumns.size ? [['당분기말',investment.current]] : []),
    ...(prior ? [['전기말',investment.prior]] : []),
  ].map(([period,values]) => `${period} · ${fields.map(([field,label]) =>
    `${label} ${values[field] === '-' ? '미확인 (원문 ‘-’)' : values[field] + (field === 'ownership' ? '%' : investment.unit)}`).join(' · ')}`);
  return [...readings,...[...calendarColumns].filter(date => date !== periodEnd && date !== priorEnd)
    .map(date => `${date} · 이 주석의 해당 날짜 열은 미확인입니다.`)].join(' / ');
}

export function missingSubsidiaryNote(filings, lookup) {
  const {text} = lookup;
  const corrected = filings.filter(filing => filing.edition === 'amended');
  return [
    ...(filings.some(filing => filing.edition === 'original') ? ['initial_note_amounts'] : []),
    ...(!corrected.length && (comparesSubsidiaryEditions(text) || /정정\s*(?:본|후|공시)/u.test(text)) ? ['amended_note'] : []),
    ...(comparesSubsidiaryEditions(text) && !filings.some(filing => filing.edition === 'original') ? ['initial_note'] : []),
    ...(corrected.length && !corrected.some(filing => subsidiaryRows(filing,text).some(row => row.investment)) &&
      subsidiaryMeasures.some(([, ,pattern]) => pattern.test(text)) ? ['subsidiary_note_row'] : []),
  ];
}

export const asksForPriorQuarter = text => /전기\s*(?:실적|대비|영업|매출|당기|순|와|과|의)|직전\s*분기|흑자전환|적자전환/u.test(text);

export function eventAnswerRows(filing, {text, topic, contractLifecycle, debtUse, directorWorkflow}, requestedBasis = requestedStatementBasis(text)) {
  if (contractLifecycle) topic = filing.topic;
  const keys = new Set(publicEventTopics[topic].fields);
  if (topic === 'treasury_trust') return trustRows(filing,text,keys);
  if (topic === 'separate_investment_note') return subsidiaryRows(filing,text);
  if (topic === 'agm_convocation') {
    const requested = requestedConvocationFields(text);
    return filing.rows.filter(row => requested.length ? requested.some(field => field.key === row.key) : keys.has(row.key));
  }
  if (topic === 'director_change') {
    const names = directorWorkflow ? directorWorkflowNames(text) : [...directorResolutionNames].filter(name => text.includes(name));
    if (filing.role === 'director_agm_result') return filing.rows.filter(row => !names.length || names.includes(row.director.name));
    if (directorWorkflow && names.length && !filing.rows.some(row => row.director ? names.includes(row.director.name) :
        row.key === 'appointment' && names.includes(row.value.split(' · ')[0]))) return [];
    return directorRows(filing,text,keys);
  }
  const requestedFields = eventRequestedFields[topic];
  if (requestedFields) {
    const requested = Object.entries(requestedFields).filter(([,pattern]) => pattern.test(text)).map(([key]) => key);
    if (filing.role === 'bonus_record' && !requested.length &&
        [filing.receipt,filing.dartReceipt].some(receipt => receipt && text.includes(receipt))) return filing.rows;
    if (!requested.length && topic === 'regulatory_milestone' && /품목허가|임상\s*결과/u.test(text)) return [];
    if (topic === 'contract_signing' || topic === 'contract_termination') {
      if (topic === 'contract_termination' && !contractLifecycle) {
        if (requested.includes('noticeMeaning')) keys.add('noticeMeaning');
        return filing.rows.filter(row => keys.has(row.key));
      }
      const fields = requested.length ? new Set(requested) : keys;
      if (filing.subject !== filing.issuer) fields.add('reporter');
      return filing.rows.filter(row => fields.has(row.key));
    }
    return filing.rows.filter(row => requested.length ? requested.includes(row.key) : keys.has(row.key));
  }
  if (topic === 'marketing_approval') {
    const comparisonScope = /주요\s*내용|기재\s*범위|(?:어떻게|무엇이).{0,8}(?:변경|바뀌)|정정.{0,8}(?:전후|사항|항목)|정정표|임상.{0,8}결과/u.test(text);
    const requested = [
      ['milestone',/제목|어떤\s*품목/u.test(text)],
      ['applicationDate',/신청\s*일|신청.{0,8}(?:언제|날짜)/u.test(text)],
      ['approvalDate',/허가\s*일|승인\s*일|승인.{0,8}(?:언제|날짜)/u.test(text)],
      ['confirmDate',/사실\s*확인/u.test(text)],
      ['confirmationWording',/사실\s*확인.{0,12}(?:표현|문구|의미|설명|차이)/u.test(text)],
      ['plan',/진출|출시|판매\s*개시/u.test(text)],
      ['initialScope',comparisonScope],['amendmentScope',comparisonScope],['trialResults',comparisonScope && !/갈음/u.test(text)],
      ['correctionReason',/정정.{0,7}(?:사유|이유)|임상.{0,8}추가/u.test(text)],
      ['replacesApplication',/갈음|대체|이전\s*신청/u.test(text)],
    ].filter(([,match]) => match).map(([key]) => key);
    const fields = requested.length ? new Set(requested) : keys;
    if (filing.issuer !== filing.subject) fields.add('reporter');
    return filing.rows.filter(row => fields.has(row.key));
  }
  if (topic === 'asset_acquisition') {
    const requested = [
      ['property',/취득\s*(?:물건|대상)|소재지|주소/u],
      ['amount',/취득\s*(?:가액|금액)|계약\s*금액|매입\s*(?:금액|가액)|얼마/u],
      ['assets',/자산\s*총액(?!\s*대비)|분모/u],
      ['assetRatio',/자산\s*총액\s*대비|비율/u],
      ['largeIssuer',/대규모\s*법인/u],
      ['counterparty',/거래\s*(?:상대|처)|상대방/u],
      ['purpose',/취득\s*목적/u],
      ['scheduled',/예정\s*(?:일자|일)|잔금|소유권|완료/u],
      ['decision',/이사회\s*(?:결의|결정)|결의\s*일/u],
      ['basis',/결산\s*(?:일|기준)|연결\s*(?:재무|기준)|분모|자산\s*총액(?!\s*대비)/u],
      ['costs',/제세\s*공과금|부대\s*비용/u],
      ['expected',/예정\s*(?:일자|일)|잔금|소유권|완료/u],
    ].filter(([,pattern]) => pattern.test(text)).map(([key]) => key);
    const fields = requested.length ? new Set(requested) : keys;
    if (filing.subject !== filing.issuer) fields.add('reporter');
    return filing.rows.filter(row => fields.has(row.key));
  }
  if (topic === 'facility_investment') {
    if (/자기\s*자본|비율/u.test(text)) { keys.add('equity'); keys.add('equityRatio'); }
    if (/이사회|결의/u.test(text)) keys.add('boardDate');
    if (/토지/u.test(text)) keys.add('landScope');
  }
  if (topic === 'debt_offering') {
    if (debtUse) return debtUseRows(filing,text);
    const requested = debtFields(text);
    return requested.length ? filing.rows.filter(row => requested.includes(row.key)) : filing.rows.filter(row => !row.key.startsWith('use'));
  }
  if (topic === 'provisional_results') {
    const measures = [...(/매출/u.test(text) ? ['sales'] : []), ...(/순이익|순손익|순익|당기손익/u.test(text) ? ['netIncome'] : [])];
    if (!measures.length || /영업\s*이익/u.test(text)) measures.push('profit');
    const cumulative = /누계|누적/u.test(text);
    const separateQuarter = /(?:매출(?:액)?|영업\s*이익|순\s*이익)\s*(?:과|와|및)\s*(?:반기\s*)?(?:누계|누적)/u.test(text);
    const current = !cumulative || separateQuarter || asksForPriorQuarter(text) ||
      /당해|당기\s*(?:실적|매출|영업\s*이익)|3\s*개월|각각|나란히/u.test(text);
    if (current) { keys.add('period'); for (const measure of measures) keys.add(measure); }
    if (cumulative) { keys.add('cumulativePeriod'); for (const measure of measures) keys.add(measure + 'Cumulative'); }
  }
  if (topic === 'annual_result_change') {
    const scopes = requestedBasis === '별도' ? ['separate'] : requestedBasis === '연결' ? ['consolidated'] : ['separate','consolidated'];
    if (asksForAnnualFinancialNotes(text) && filing.role === 'business') return annualNoteRows(filing,text,scopes);
    if (asksForAnnualEquity(text) && !asksForFinancialRevisionNotes(text)) {
      const measures = equityPatterns.filter(([,pattern]) => pattern.test(text)).map(([key]) => key);
      return filing.rows.filter(row => scopes.some(scope => measures.some(key => row.key === scope + 'Equity' + key)));
    }
    if (filing.role === 'audit' || filing.role === 'business') {
      if (asksForFinancialRevisionNotes(text)) return filing.rows.filter(row => row.key.startsWith('revisionScope'));
      const expenses = annualExpenseMeasures(text);
      for (const scope of scopes) {
        for (const key of annualIncomeMeasures(text,!expenses.length)) keys.add(scope + key[0].toUpperCase() + key.slice(1));
        for (const {key} of expenses) keys.add(scope + key);
        if (/감사\s*의견/u.test(text)) keys.add(scope + 'Opinion');
        if (/단위/u.test(text)) keys.add(scope + 'Unit');
      }
      if (/수령\s*일|언제/u.test(text)) keys.add('auditReceived');
      if (/승인|확정/u.test(text)) keys.add('approvalNotice');
      return filing.rows.filter(row => keys.has(row.key));
    }
    if (asksOnlyForAnnualNoticePeriod(text)) return filing.rows.filter(row => row.key === 'annualStart' || row.key === 'annualEnd');
    for (const key of annualIncomeMeasures(text)) keys.add(key);
    if (/주요\s*원인|변동.{0,6}(?:원인|사유)|이유|왜/u.test(text)) keys.add('cause');
    if (/이사회|결의일/u.test(text)) keys.add('boardDate');
    if (/자산\s*총계|자산\s*규모/u.test(text)) keys.add('totalAssets');
    if (/대규모\s*법인/u.test(text)) keys.add('largeIssuer');
    if (filing.issuer !== filing.subject) keys.add('reporter');
  }
  return filing.rows.filter(row => keys.has(row.key));
}

export function eventStatementBasis(filing) {
  const wording = filing?.rows.find(row => row.key === 'statementBasis')?.value;
  if (wording?.includes('연결')) return '연결';
  if (wording?.includes('별도') || wording?.includes('개별')) return '별도';
}

export function requestedStatementBases(text) {
  const basis = text.match(/(?:별도|개별|연결)(?=\s*(?:기준|재무|주석|손익|자본\s*변동표|실적|잠정|매출|영업\s*(?:이익|수익)|(?:당기\s*)?순(?:이익|손익|익)|판매비|판관비|경상연구개발비|법인세비용|수치|인지|[·/]\s*(?:별도|개별|연결)|[과와]))/gu) ?? [];
  const equityBasis = asksForAnnualEquity(text) ? text.match(/(?:별도|개별|연결)(?=\s*자기\s*주식(?:의)?\s*(?:열|취득))/gu) ?? [] : [];
  const noteBasis = asksForAnnualFinancialNotes(text) ? text.match(/(?:별도|개별|연결)(?=\s*(?:기타\s*자본|우발\s*부채|법인세\s*부담액))/gu) ?? [] : [];
  return [...new Set([...basis,...equityBasis,...noteBasis].map(word => word === '개별' ? '별도' : word))];
}

export function requestedStatementBasis(text) {
  const basis = requestedStatementBases(text);
  return basis.length === 1 && !/(?:별도|개별|연결)\s*(?:기준\s*)?(?:인지|여부|맞는지)/u.test(text) ? basis[0] : undefined;
}

export function annualComparisonBasis(lookup, issuer, filings) {
  return requestedStatementBasis(lookup.text) ?? (lookup.annualMode === 'compare' || lookup.annualMode === 'compare_business'
    ? eventStatementBasis(filings.find(filing => filing.issuer === issuer && !filing.role)) : undefined);
}

function applyStatementBasis(filings, {text,topic}) {
  const requested = requestedStatementBasis(text);
  if (!requested) return {state:'evidence',filings};
  const scope = requested === '별도' ? 'separate' : 'consolidated';
  const matching = filings.filter(filing => filing.role === 'audit' || filing.role === 'business'
    ? filing.rows.some(row => row.key === scope + 'Sales') : eventStatementBasis(filing) === requested);
  const basisMismatches = filings.filter(filing => !matching.includes(filing));
  const supplementary = requested === '별도' && topic === 'annual_result_change' && /매출/u.test(text)
    ? basisMismatches.filter(filing => !filing.role).flatMap(filing => filing.rows.filter(row => row.key === 'separateSales')
      .map(row => ({filing,row}))) : [];
  return {state:matching.length || supplementary.length ? 'evidence' : 'no_verified_fact',
    filings:matching,requestedBasis:requested,basisMismatches,supplementary};
}

function annualSubsidiaryFiling(text) {
  return /자회사|종속회사/u.test(text) ||
    /종근당\s*홀딩스(?:가|에서)\s*(?:경보제약|종근당(?!\s*홀딩스))\s*(?:에\s*대해(?:서)?|에\s*대한)\s*(?:(?:kind|거래소)(?:에|에서)?\s*)?(?:낸|제출한|공개한|공시한)/iu.test(text);
}

function annualFilingIssuer(filing, text, companies, hasReceipt) {
  if (hasReceipt) {
    return companies.every(company => company === filing.issuer || company === filing.subject);
  }
  const subsidiary = annualSubsidiaryFiling(text);
  if (!subsidiary) return companies.includes(filing.issuer) && filing.issuer === filing.subject;
  const subjects = companies.filter(company => company !== 'hold');
  if (filing.issuer !== 'hold') return false;
  if (filing.subject === 'hold') return /자체|자사|지주사\s*자체/u.test(text) && /비교|각각|나란히|와|과/u.test(text);
  return !subjects.length || subjects.includes(filing.subject);
}

function annualVersions(candidates, lookup, receipts, years, periods) {
  const {text} = lookup;
  if (receipts.length) return applyStatementBasis(candidates,lookup);
  const latest = /최신|가장\s*최근|마지막\s*판본/u.test(text);
  let filings = candidates;
  const periodsFound = new Set(filings.map(filing => filing.periodEnd));
  if (periodsFound.size > 1 && years.length < 2 && periods.length < 2) {
    if (!latest) return {state:'ambiguous_period',filings};
    filings = filings.filter(filing => !candidates.some(other => other.issuer === filing.issuer &&
      other.subject === filing.subject && other.periodEnd > filing.periodEnd));
  }
  const compareVersions = comparesAnnualBusinessEditions(text);
  const initial = /최초\s*본|최초\s*(?:제출|공시|사업\s*보고서)|정정\s*전/u.test(text);
  const amended = /정정\s*본|정정된\s*사업\s*보고서|기재\s*정정|정정\s*(?:표|신고)/u.test(text);
  if (!compareVersions && initial !== amended) filings = filings.filter(filing => filing.role !== 'business' ||
    (initial ? filing.edition !== 'amended' : filing.edition === 'amended'));
  if (!filings.length) return {state:'no_evidence',filings};
  if (!compareVersions) {
    const businesses = filings.filter(filing => filing.role === 'business');
    const sameReport = (a,b) => a.issuer === b.issuer && a.periodEnd === b.periodEnd;
    if (latest) filings = filings.filter(filing => filing.role !== 'business' || !businesses.some(other =>
      sameReport(filing,other) && other.publishedOn > filing.publishedOn));
    const versions = filings.filter(filing => filing.role === 'business');
    const choices = versions.filter(filing => versions.some(other => other !== filing && sameReport(filing,other)));
    if (choices.length) return {state:'choose_revision',filings:choices};
  }
  return applyStatementBasis(filings,lookup);
}

function marketingApprovalVersions(candidates, text, receipts) {
  if (receipts.length) return candidates;
  if (/정정\s*(?:이력|전\s*(?:[·와과/]\s*)?후)|두\s*판본|(?:최초|원본).{0,12}(?:와|과|·|및)\s*정정/u.test(text)) return candidates;
  const initial = /최초|원본|정정\s*전/u.test(text);
  const amended = /정정\s*(?:본|판|공시|사유|후)|변경\s*판본/u.test(text);
  if (initial && amended) return candidates;
  if (initial || amended) return candidates.filter(filing => filing.edition === (initial ? 'original' : 'amended'));
  return candidates.filter(filing => !candidates.some(other => other.issuer === filing.issuer && other.publishedOn > filing.publishedOn));
}

function directorWorkflowFilings(ordered, text, exact) {
  if (exact) return ordered;
  const names = directorWorkflowNames(text);
  const resultMatches = filing => !names.length || filing.rows.some(row => names.includes(row.director.name));
  const scoped = ordered.filter(filing => filing.role === 'director_agm_result' ? resultMatches(filing) :
    directorResolutions.some(result => result.directorNotice === filing.receipt && resultMatches(result)));
  const latestByIssuer = new Map(scoped.map(filing => [filing.issuer,filing.publishedOn]));
  return scoped.filter(filing => filing.publishedOn === latestByIssuer.get(filing.issuer)).sort((a,b) =>
    Number(b.role === 'director_agm_result') - Number(a.role === 'director_agm_result'));
}

export function missingDirectorStages(filings, lookup) {
  const missing = [];
  for (const issuer of new Set(filings.map(filing => filing.issuer))) {
    const own = filings.filter(filing => filing.issuer === issuer && eventAnswerRows(filing,lookup).length);
    const resolutions = own.filter(filing => filing.role === 'director_agm_result');
    const notices = own.filter(filing => filing.role !== 'director_agm_result');
    if (!resolutions.length || notices.some(notice => !resolutions.some(result => result.directorNotice === notice.receipt)))
      missing.push({issuer,field:'director_resolution',label:'정기주총 의결 결과'});
    if (!notices.length || resolutions.some(result => !notices.some(notice => result.directorNotice === notice.receipt)))
      missing.push({issuer,field:'director_notice',label:'별도 독립이사 선임 신고'});
  }
  return missing;
}

export function eventFilingScope(lookup, companies, receipts, asOf) {
  const {text, topic, publicationDates, contractLifecycle, debtUse, authority, kindMinute} = lookup;
  const inputReceipts = receipts;
  receipts = resolvePublicEventReceipts(receipts);
  const scope = disclosureQueryScope(text);
  if (scope.invalidReportTitlePeriod) return {state:'no_evidence',filings:[]};
  const comparison = /두\s*회사|양사|비교|각각|나란히/u.test(text);
  const contract = topic === 'contract_termination' || topic === 'contract_signing';
  const submittingCompany = contract && !/두\s*(?:회사|제출회사)|양사|각\s*회사/u.test(text) ? kyongboReportingIssuer(text) : undefined;
  const directOnly = /직접\s*(?:공시|제출)/u.test(text) && !comparison && submittingCompany !== 'hold';
  const debt = topic === 'debt_offering';
  const trust = topic === 'treasury_trust';
  const bonus = topic === 'bonus_issue';
  const director = topic === 'director_change';
  const subsidiary = topic === 'separate_investment_note';
  const namedBonds = debt ? bondSeries(text) : [];
  const series = namedBonds.map(([major]) => major);
  const bondCodes = debt ? holdBondCodes(text) : [];
  if (bondCodes.length && namedBonds.length !== bondCodes.length ||
      namedBonds.length && !namedBonds.some(parts => catalog.filings.some(filing => filing.topic === 'debt_offering' &&
      filing.rows.some(row => row.key === 'amount' + parts.join(''))))) return {state:'no_evidence',filings:[]};
  const quarterly = topic === 'provisional_results';
  const annual = topic === 'annual_result_change';
  const convocation = topic === 'agm_convocation';
  const acquisition = topic === 'asset_acquisition';
  const rumor = topic === 'investment_rumor';
  const marketingApproval = topic === 'marketing_approval';
  const issuerOnly = (acquisition || marketingApproval) && /자체|자사(?:의)?|본사(?:의)?/u.test(text);
  const annualRoles = {audit:['audit'],business:['business'],compare:['notice','audit'],compare_business:['notice','audit','business'],
    compare_filed:['audit','business']};
  if (quarterly && /하반기/u.test(text) && !/[34]\s*분기/u.test(text)) return {state:'no_evidence',filings:[]};
  const periods = quarterly ? [...text.matchAll(/[1-4]\s*분기|상반기|(?<!하)반기|사업보고서|연간|결산/gu)]
    .map(([term]) => quarterEnds[term.replace(/\s+/gu, '')]) : [];
  const years = [...new Set([...text.matchAll(/\b(20\d{2})\s*년(?!\s*\d{1,2}\s*월)/gu)].map(([,year]) => year))];
  const bonusQuarter = bonus && /([1-4])\s*분기\s*보고서/u.exec(text)?.[1];
  const bonusReport = bonus && (/분기\s*보고서/u.test(text) ? 'bonus_quarter'
    : /사업\s*보고서/u.test(text) ? 'business' : undefined);
  const candidates = catalog.filings.filter(filing => {
    if ((bonus ? !filing.bonusYear : contractLifecycle ? !filing.contractReference : filing.topic !== topic) || filing.publishedOn > asOf ||
        !((marketingApproval || rumor || contract || debt || trust || bonus) && receipts.length) && !matchesRevisionPublication(filing.publishedOn, publicationDates) ||
        receipts.length && !receipts.includes(filing.receipt) || directOnly && filing.issuer !== filing.subject ||
        series.length && !series.includes(filing.series)) return false;
    if ((quarterly || annual && !lookup.annualMode || topic === 'treasury_disposal_decision') && !receipts.length &&
        /그날|당일|해당\s*일/u.test(text) && filing.publishedOn !== asOf) return false;
    if (authority) {
      const officialReceipt = authorityReceipt(filing,authority);
      if (!officialReceipt || inputReceipts.length && !inputReceipts.includes(officialReceipt)) return false;
      if (kindMinute && filing.publishedOn === asOf) {
        const publishedAt = filing.primaryAuthority === 'KIND' ? filing.publishedAt :
          publicEventKindReceipt(officialReceipt)?.kindPublishedAt;
        if (!publishedAt || publishedAt > kindMinute) return false;
      }
    }
    const issuerMatches = acquisition && receipts.length ? companies.every(company => company === filing.issuer || company === filing.subject) :
      annual ? annualFilingIssuer(filing,text,companies,Boolean(receipts.length)) :
      submittingCompany ? filing.issuer === submittingCompany : !companies.length || companies.includes(filing.issuer);
    if (!issuerMatches || issuerOnly && filing.issuer !== filing.subject) return false;
    if (director && filing.role === 'director_agm_result' && !lookup.directorWorkflow && !receipts.length) return false;
    if (debt && (debtUse ? !['issued','funds_usage'].includes(filing.role) : filing.role === 'funds_usage')) return false;
    if (trust && (asksForTrustSigningFiling(text) || asksForTrustLimit(text) || asksForTrustFractionalShares(text)) &&
        filing.role !== 'trust_signed') return false;
    if (annual && !receipts.length && !(annualRoles[lookup.annualMode] ?? ['notice']).includes(filing.role ?? 'notice')) return false;
    const date = filing.periodEnd ?? filing.publishedOn;
    if (convocation) return scope.periodEnds.length ? scope.periodEnds.includes(date) :
      !years.length || years.some(year => filing.publishedOn.startsWith(year + '-'));
    if (bonus) return (!years.length || years.includes(filing.bonusYear) ||
      filing.role === 'business' && (bonusReport === 'business' || receipts.length) && years.includes(date.slice(0,4))) &&
      (!bonusReport || filing.role === bonusReport) && (!bonusQuarter || date.endsWith(quarterEnds[bonusQuarter + '분기'])) &&
      (!scope.periodEnds.length || scope.periodEnds.includes(date));
    if (years.length && !contractLifecycle && !years.some(year => date.startsWith(year + '-') || trust && filing.contractStart?.startsWith(year + '-'))) return false;
    if (acquisition) return !/(?:사업|반기|분기)\s*보고서/u.test(text);
    if (debtUse) return !scope.periodEnds.length || (filing.role === 'issued' ? coversBondUsePeriod(filing,scope.periodEnds) : scope.periodEnds.includes(date));
    if (subsidiary) return !scope.periodEnds.length || scope.periodEnds.includes(date);
    if (topic === 'land_progress') return !scope.periodEnds.length || scope.periodEnds.includes(date);
    if (!quarterly && !annual) return !scope.periodEnds.length;
    const issuerPeriod = scope.issuerPeriods?.[disclosureCompanyNames[filing.issuer]];
    return issuerPeriod ? date === issuerPeriod : scope.periodEnds.length ? scope.periodEnds.includes(date) :
      !periods.length || periods.includes(date.slice(5));
  });
  if (!candidates.length) return {state:'no_evidence',filings:candidates};
  if (convocation && !receipts.length) {
    const pair = candidates.some(filing => candidates.some(row => row.corrects?.kind === filing.receipt));
    const compare = /정정\s*전\s*(?:(?:[·/→-]|과|및)\s*)?후|(?:최초|원본).{0,12}정정.{0,12}(?:비교|대조|나란히)/u.test(text);
    const stage = compare ? undefined : /최초|첫\s*공시|정정\s*전(?!\s*(?:후|[·/→-]))/u.test(text) ? 'original' :
      /정정\s*(?:본|후|표|공시|주주|주총)|\[정정\]/u.test(text) ? 'amended' : undefined;
    const filings = !stage ? candidates : candidates.filter(filing => (filing.edition ?? 'original') === stage);
    return {state:!filings.length ? 'no_evidence' : pair && !stage && !compare ? 'choose_revision' : 'evidence',filings};
  }
  if (bonus) {
    const filings = candidates.filter(filing => eventAnswerRows(filing,lookup).length)
      .sort((a,b) => a.publishedOn.localeCompare(b.publishedOn));
    return {state:filings.length ? 'evidence' : 'no_evidence',filings};
  }
  if (debt) {
    const filings = debtVersions(candidates,text,receipts.length > 0,debtUse);
    return {state:filings.length ? 'evidence' : 'no_evidence',filings};
  }
  if (trust) {
    const filings = trustVersions(candidates,text,receipts);
    return {state:filings.length ? 'evidence' : 'no_evidence',filings};
  }
  if (subsidiary) {
    const filings = receipts.length || comparesSubsidiaryEditions(text) ? candidates : /최초|원본|정정\s*전/u.test(text) ?
      candidates.filter(filing => filing.edition === 'original') : /정정\s*(?:본|후|공시)/u.test(text) ?
        candidates.filter(filing => filing.edition === 'amended') : candidates.filter(filing => !candidates.some(row => row.subsidiaryNoteOriginal === filing.receipt));
    return {state:filings.length ? 'evidence' : 'no_evidence',filings};
  }
  if (director) {
    const ordered = [...candidates].sort((a,b) => a.publishedOn.localeCompare(b.publishedOn) || a.receipt.localeCompare(b.receipt));
    if (lookup.directorWorkflow) {
      const filings = directorWorkflowFilings(ordered,text,receipts.length > 0);
      return {state:filings.length ? 'evidence' : 'no_evidence',filings};
    }
    const history = receipts.length || years.length > 1 || publicationDates?.length > 1 || /(?:선임|신고|공시)\s*(?:이력|연혁)|(?:두|여러)\s*(?:건|판본)/u.test(text);
    const latestByIssuer = new Map(ordered.map(filing => [filing.issuer,filing]));
    return {state:'evidence',filings:history ? ordered : [...latestByIssuer.values()]};
  }
  if (contractLifecycle) return {state:'evidence',filings:[...candidates].sort((a,b) =>
    a.publishedOn.localeCompare(b.publishedOn) || a.receipt.localeCompare(b.receipt))};
  if (annual) return annualVersions(candidates,lookup,receipts,years,scope.periodEnds);
  if (rumor) {
    const filings = [...candidates].sort((a,b) => a.publishedOn.localeCompare(b.publishedOn));
    const byEdition = receipts.length || /이력|시간\s*순|연혁|각\s*판본/u.test(text);
    return {state:'evidence',filings:byEdition ? filings : /최초|첫\s*공시|처음/u.test(text) ? filings.slice(0,1) : filings.slice(-1)};
  }
  if (marketingApproval) {
    const filings = marketingApprovalVersions(candidates,text,receipts);
    return {state:filings.length ? 'evidence' : 'no_evidence',filings};
  }
  if (!quarterly) return {state:'evidence',filings:candidates};
  if (receipts.length) return applyStatementBasis(candidates,lookup);
  if (/최신|가장\s*최근/u.test(text) && !scope.periodEnds.length && !periods.length) {
    return applyStatementBasis(candidates.filter(filing => !candidates.some(other =>
      other.issuer === filing.issuer && other.publishedOn > filing.publishedOn)),lookup);
  }
  const multiplePeriods = new Set(candidates.map(filing => filing.periodEnd)).size > 1;
  const statedPeriods = scope.periodEnds.length > 1 || years.length === 1 && new Set(periods).size > 1;
  if (multiplePeriods && !statedPeriods) return {state:'ambiguous_period',filings:candidates};
  return applyStatementBasis(candidates,lookup);
}
