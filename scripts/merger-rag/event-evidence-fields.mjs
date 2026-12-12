import {annualComparisonBasis, asksOnlyForAnnualNoticePeriod, asksForPreliminaryTax, bondSeries, eventAnswerRows} from '../../src/public-event-query.mjs';

const fields = {
  investment_rumor: {
    scale:/전체\s*(?:사업|규모)|총\s*투자|사업\s*규모|투자\s*규모/u,
    land:/토지\s*(?:대|매입|취득)|용지\s*매입/u, redisclosure:/재\s*공시|후속\s*공시|다음\s*공시/u,
    uncertain:/확정|구체적\s*(?:계획|금액)/u,
  },
  facility_investment: {
    project:/사업\s*(?:명|내용)|투자\s*(?:대상|목적)/u, amount:/투자\s*(?:금액|액|규모)|설비\s*금액/u,
    equity:/자기\s*자본(?:금액|총액)/u, equityRatio:/자기\s*자본\s*대비|비율/u,
    start:/개시|시작|착공\s*예정|집행\s*기간|투자\s*기간/u,
    end:/종료|종료\s*예정|완공\s*예정|집행\s*기간|투자\s*기간/u,
    boardDate:/이사회|결의일/u, caveat:/변동\s*가능|변경\s*가능|실제\s*(?:완공|준공)/u,
    landScope:/토지|용지/u,
  },
  regulatory_milestone: {
    milestone:/신청\s*단계|승인\s*단계|제목|완료\s*여부/u, applicationDate:/신청\s*일|신청.{0,8}(?:날짜|언제)/u,
    approvalDate:/승인\s*일|승인.{0,8}(?:날짜|언제)|승인\s*완료/u,
    confirmDate:/사실\s*확인.{0,10}(?:일자|날짜)|확인\s*일이/u,
    confirmationWording:/사실\s*확인.{0,10}(?:표현|문구|설명|문장)/u,
  },
  contract_termination: {
    amount:/(?:해지\s*(?:액|금액)|잔여\s*계약액|미이행\s*잔액)(?!\s*(?:산정|계산))/u, party:/상대|계약처|거래처/u,
    reason:/이유|사유|원인/u, noticeDate:/해지\s*일|통지\s*일|통보\s*일|공문\s*접수/u,
    calculation:/산정|계산|환율|미이행\s*잔액/u,
  },
  value_plan: {
    objectives:/목표|핵심\s*(?:내용|과제)|계획\s*본문/u, attachment:/첨부|별첨/u,
    forward:/실제\s*완공|실현\s*여부|예정|장래|전망/u,
  },
  director_change: {
    appointment:/임기|시작|종료|신규|재선임/u,
    totalBefore:/(?:총수|이사\s*수).{0,10}전|전.{0,10}(?:총수|이사\s*수)/u,
    totalAfter:/(?:총수|이사\s*수).{0,10}후|후.{0,10}(?:총수|이사\s*수)/u,
    outsideBefore:/사외\s*이사\s*수.{0,10}전|전.{0,10}사외\s*이사\s*수/u,
    outsideAfter:/사외\s*이사\s*수.{0,10}후|후.{0,10}사외\s*이사\s*수/u,
    ratioBefore:/비중|비율/u, ratioAfter:/비중|비율/u,
  },
  annual_result_change: {
    sales:/매출/u, profit:/영업\s*이익/u, pretax:/법인세|세전/u, netIncome:/순이익|순손익|순익/u,
    cause:/원인|사유|왜/u, boardDate:/이사회|결의일/u, totalAssets:/자산\s*총계|자산\s*규모/u,
    largeIssuer:/대규모\s*법인/u, annualStart:/시작|개시|결산\s*기간/u, annualEnd:/종료|결산\s*기간/u,
    warning:/감사|확정/u, reporter:/자회사|종속회사/u,
  },
};

const unsupported = {
  investment_rumor:/실제\s*(?:준공|완공)|확정.{0,8}시설금액/u,
  facility_investment:/실제\s*(?:준공|완공|집행액)|손익효과/u,
  regulatory_milestone:/품목허가|임상\s*결과/u,
  contract_termination:/배상|손실|위약/u,
  provisional_results:/확정\s*실적|감사\s*확정/u,
};

function queryDebtFields(text) {
  const series = bondSeries(text).map(parts => parts.join(''));
  const named = series.length ? series : ['41','42'];
  const kinds = [
    ['amount',/발행\s*(?:조건|예정\s*금액)|모집\s*금액/u],
    ['coupon',/이자율|금리|쿠폰/u],
    ['issued',/발행\s*실적|실제\s*발행|발행\s*금액/u],
    ['payment',/납입/u],
  ];
  return [...kinds.filter(([,pattern]) => pattern.test(text)).flatMap(([key]) => named.map(number => key + number)),
    ...(/상장/u.test(text) ? ['listed'] : [])];
}

function annualComparisonPlan(filings, lookup) {
  const preAudit = lookup.annualMode === 'compare' || lookup.annualMode === 'compare_business';
  const auditBusiness = lookup.annualMode === 'compare_filed' || lookup.annualMode === 'compare_business';
  const ids = filings.flatMap(filing => {
    const basis = annualComparisonBasis(lookup,filing.issuer,filings.filter(row => row.periodEnd === filing.periodEnd));
    if (preAudit && (filing.role === 'audit' || filing.role === 'business') && !basis) return [];
    return eventAnswerRows(filing,lookup,basis).filter(row => row.table || row.note || /(?:sales|profit|income|pretax|opinion|sellingandadmin|researchexpenses|incometax)$/iu.test(row.key) ||
      row.key.startsWith('revisionScope') || row.key === 'auditReceived' || row.key === 'approvalNotice' ||
      /단위/u.test(lookup.text) && /unit$/iu.test(row.key))
      .map(row => filing.receipt + ':' + row.key);
  });
  const unavailable = [...((preAudit || auditBusiness) && !filings.some(filing => filing.role === 'audit') ? ['audit_notice'] : []),
    ...(auditBusiness && !filings.some(filing => filing.role === 'business') ? ['business_statement'] : [])];
  return {ids,count:ids.length,unavailable};
}

export function eventEvidencePlan(filings, lookup) {
  const {topic,text} = lookup;
  if (lookup.annualMode) return annualComparisonPlan(filings,lookup);
  if (topic === 'asset_acquisition' || topic === 'marketing_approval') {
    const ids = filings.flatMap(filing => eventAnswerRows(filing,lookup).map(row => filing.receipt + ':' + row.key));
    return {ids,count:ids.length,unavailable:[]};
  }
  if (topic === 'annual_result_change' && asksForPreliminaryTax(text)) return {ids:[],count:0,unavailable:['income_tax']};
  if (topic === 'annual_result_change' && asksOnlyForAnnualNoticePeriod(text)) {
    const ids = filings.flatMap(filing => eventAnswerRows(filing,lookup).map(row => filing.receipt + ':' + row.key));
    return {ids,count:ids.length,unavailable:filings.some(filing => filing.periodReference) ? ['annual_notice_dates'] : []};
  }
  const annualText = topic === 'annual_result_change' ? text.replace(/매출액\s*또는\s*손익구조/gu,'손익구조') : text;
  const requested = topic === 'debt_offering' ? queryDebtFields(text) :
    Object.entries(fields[topic] ?? {}).filter(([,pattern]) => pattern.test(annualText)).map(([key]) => key);
  if (topic === 'annual_result_change') {
    requested.push('statementBasis');
    if (filings.length === 1 || /단위/u.test(text)) requested.push('unit');
  }
  const unverified = unsupported[topic]?.test(text) ?? false;
  const candidates = filings.flatMap(filing => {
    const rows = requested.length && topic !== 'provisional_results' ? filing.rows : eventAnswerRows(filing,lookup);
    return rows.filter(({key}) => {
      if (requested.length) return requested.includes(key);
      if (topic === 'provisional_results') {
        if (key === 'statementBasis') return /별도|개별|연결|회계\s*기준|작성\s*기준|재무\s*제표\s*범위/u.test(text);
        return ['unit','sales','salesCumulative','profit','profitCumulative','netIncome','netIncomeCumulative'].includes(key) &&
          (!unverified || /잠정|매출|영업\s*이익|순이익/u.test(text));
      }
      return !unverified;
    }).map(row => ({id:filing.receipt + ':' + row.key, key:row.key}));
  });
  const missing = requested.filter(key => !candidates.some(candidate => candidate.key === key));
  return {ids:candidates.map(({id}) => id), count:requested.length || topic === 'provisional_results' ? candidates.length : Math.min(candidates.length,5),
    unavailable:[...missing,...(unverified ? ['unverified_claim'] : [])]};
}
