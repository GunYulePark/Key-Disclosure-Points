import {annualAuditReplacementRows, annualComparisonBasis, asksForAnnualReplacementAmounts, asksForBoardGenderTotal, asksForFundDifference,
  asksForFundRealization, asksForPostBondUse, asksForTrustFractionalShares, asksForTrustLimit, asksOnlyForAnnualNoticePeriod,
  asksForPreliminaryTax, convocationVoteRequested, debtFundDifference, eventAnswerRows, individualDirectorSelection, missingDirectorStages,
  missingSubsidiaryNote, requestedConvocationFields} from '../../src/public-event-query.mjs';

const fields = {
  facility_investment: {
    project:/사업\s*(?:명|내용)|투자\s*(?:대상|목적)/u, amount:/투자\s*(?:금액|액|규모)|설비\s*금액/u,
    equity:/자기\s*자본(?:금액|총액)/u, equityRatio:/자기\s*자본\s*대비|비율/u,
    start:/개시|시작|착공\s*예정|집행\s*기간|투자\s*기간/u,
    end:/종료|종료\s*예정|완공\s*예정|집행\s*기간|투자\s*기간/u,
    boardDate:/이사회|결의일/u, caveat:/변동\s*가능|변경\s*가능|실제\s*(?:완공|준공)/u,
    landScope:/토지|용지/u,
  },
  contract_termination: {
    amount:/(?:해지\s*(?:액|금액|잔액)|잔여\s*계약액|미이행\s*잔액)(?!\s*(?:산정|계산))/u, party:/상대|계약처|거래처/u,
    reason:/이유|사유|원인/u, noticeDate:/해지\s*일|통지\s*일|통보\s*일|공문\s*접수/u,
    noticeMeaning:/공문\s*접수|해지\s*일.{0,12}(?:의미|뜻|구분)|통보\s*받/u,
    calculation:/산정|계산|환율|미이행\s*잔액/u,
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
  land_progress:/소유권|등기|지급했|실제\s*잔금|잔금.{0,18}(?:실제|지급\s*여부)/u,
  facility_investment:/실제\s*(?:준공|완공|집행액)|손익효과/u,
  regulatory_milestone:/품목허가|임상\s*결과/u,
  contract_termination:/배상|손실|위약|수금|(?:최종|실제)\s*이행/u,
  provisional_results:/확정\s*실적|감사\s*확정/u,
};

function annualComparisonPlan(filings, lookup) {
  const replacementRows = lookup.annualReplacement ? filings.flatMap(filing => annualAuditReplacementRows(filing,filings)
    .map(row => ({id:filing.receipt + ':' + row.key, field:row.key}))) : [];
  const replacementUnavailable = lookup.annualReplacement && !replacementRows.some(row => row.field === 'replacementNotice')
    ? ['audit_replacement'] : [];
  if (lookup.annualReplacement && !asksForAnnualReplacementAmounts(lookup.text)) {
    return {ids:replacementRows.map(row => row.id),count:replacementRows.length,unavailable:replacementUnavailable};
  }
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
  if (lookup.annualReplacement) ids.push(...replacementRows.filter(row => row.field !== 'warning').map(row => row.id));
  const unavailable = [...replacementUnavailable,...((preAudit || auditBusiness) && !filings.some(filing => filing.role === 'audit') ? ['audit_notice'] : []),
    ...(auditBusiness && !filings.some(filing => filing.role === 'business') ? ['business_statement'] : [])];
  return {ids,count:ids.length,unavailable};
}

export function eventEvidencePlan(filings, lookup) {
  const {topic,text} = lookup;
  if (lookup.annualMode) return annualComparisonPlan(filings,lookup);
  if (topic === 'agm_convocation') {
    const selected = filings.flatMap(filing => eventAnswerRows(filing,lookup).map(row => ({id:filing.receipt + ':' + row.key,key:row.key})));
    const unavailable = requestedConvocationFields(text).filter(({key}) => !selected.some(row => row.key === key)).map(({key}) => key);
    if (convocationVoteRequested(text)) unavailable.push('convocation_vote');
    return {ids:selected.map(row => row.id),count:selected.length,unavailable};
  }
  if (topic === 'treasury_disposal_result') {
    const ids = filings.flatMap(filing => eventAnswerRows(filing,lookup).map(row => filing.receipt + ':' + row.key));
    return {ids,count:ids.length,unavailable:['treasury_disposal_execution']};
  }
  if (topic === 'separate_investment_note') {
    const ids = filings.flatMap(filing => eventAnswerRows(filing,lookup).map(row => filing.receipt + ':' + row.key));
    return {ids,count:ids.length,unavailable:missingSubsidiaryNote(filings,lookup)};
  }
  if (topic === 'debt_offering') {
    const ids = filings.flatMap(filing => eventAnswerRows(filing,lookup).map(row => filing.receipt + ':' + row.key));
    const unavailable = [
      ...(lookup.debtUse && !filings.some(filing => filing.role === 'funds_usage') ? ['bond_usage'] : []),
      ...(lookup.debtUse && asksForPostBondUse(text) ? ['debt_post_report_use'] : []),
      ...(lookup.debtUse && asksForFundRealization(text) ? ['funds_realization'] : []),
      ...(lookup.debtUse && asksForFundDifference(text) && !filings.some(filing => debtFundDifference(filing,text)) ? ['funds_difference'] : []),
      ...(/실제\s*상장/u.test(text) ? ['exchange_listing'] : []),
      ...(/실제\s*발행|발행\s*실적|납입|상장/u.test(text) && !filings.some(filing => filing.role === 'issued') ? ['issued_report'] : []),
    ];
    return {ids,count:ids.length,unavailable};
  }
  if (topic === 'contract_signing' || lookup.contractLifecycle) {
    const ids = filings.flatMap(filing => eventAnswerRows(filing,lookup).map(row => filing.receipt + ':' + row.key));
    const presentTopics = new Set(filings.map(filing => filing.topic));
    const unavailable = lookup.contractLifecycle
      ? ['contract_signing','contract_termination'].filter(required => !presentTopics.has(required))
      : [];
    if (lookup.contractLifecycle && unsupported[topic]?.test(text)) unavailable.push('unverified_claim');
    return {ids,count:ids.length,unavailable};
  }
  if (topic === 'treasury_trust') {
    const ids = filings.flatMap(filing => eventAnswerRows(filing,lookup).map(row => filing.receipt + ':' + row.key));
    const unavailable = [
      ...(!asksForTrustLimit(text) && /결과|최종/u.test(text) && !filings.some(filing => filing.role === 'trust_result') ? ['trust_result'] : []),
      ...(asksForTrustFractionalShares(text) ? ['trust_fractional_quantity'] : []),
      ...(/입고|실제\s*반환/u.test(text) ? ['trust_account_receipt'] : []),
      ...(/소각\s*기한/u.test(text) ? ['trust_legal_deadline'] : []),
    ];
    return {ids,count:ids.length,unavailable};
  }
  if (topic === 'director_change') {
    const rows = filings.flatMap(filing => eventAnswerRows(filing,lookup).map(row => ({id:filing.receipt + ':' + row.key, key:row.key})));
    const genderTotal = asksForBoardGenderTotal(text);
    const individual = filings.flatMap(filing => individualDirectorSelection(filing,text) ?? []);
    if (lookup.directorWorkflow || genderTotal || individual.length || rows.some(row => row.key.startsWith('director'))) {
      const unavailable = new Set(individual.flatMap(selection => selection.missing.map(item => item.field)));
      if (genderTotal) unavailable.add('director_board_gender_total');
      if (lookup.directorWorkflow) for (const stage of missingDirectorStages(filings,lookup)) unavailable.add(stage.field);
      return {ids:rows.map(row => row.id),count:rows.length,unavailable:[...unavailable]};
    }
  }
  if (topic === 'bonus_issue') {
    const ids = filings.flatMap(filing => eventAnswerRows(filing,lookup).map(row => filing.receipt + ':' + row.key));
    const unavailable = [
      ...(/추가\s*상장/u.test(text) && !filings.some(filing => filing.role === 'bonus_listing') ? ['bonus_listing'] : []),
      ...(/(?:시장\s*)?실제\s*(?:시장\s*)?거래|실제\s*시초가/u.test(text) ? ['market_trade'] : []),
      ...(/실제.{0,15}(?:현금|대금)\s*지급/u.test(text) ? ['fractional_payment'] : []),
    ];
    return {ids,count:ids.length,unavailable};
  }
  if (['asset_acquisition','land_progress','investment_rumor','marketing_approval','regulatory_milestone','value_plan'].includes(topic)) {
    const ids = filings.flatMap(filing => eventAnswerRows(filing,lookup).map(row => filing.receipt + ':' + row.key));
    return {ids,count:ids.length,unavailable:unsupported[topic]?.test(text) ? ['unverified_claim'] : []};
  }
  if (topic === 'annual_result_change' && asksForPreliminaryTax(text)) return {ids:[],count:0,unavailable:['income_tax']};
  if (topic === 'annual_result_change' && asksOnlyForAnnualNoticePeriod(text)) {
    const ids = filings.flatMap(filing => eventAnswerRows(filing,lookup).map(row => filing.receipt + ':' + row.key));
    return {ids,count:ids.length,unavailable:filings.some(filing => filing.periodReference) ? ['annual_notice_dates'] : []};
  }
  const annualText = topic === 'annual_result_change' ? text.replace(/매출액\s*또는\s*손익구조/gu,'손익구조') : text;
  const requested = Object.entries(fields[topic] ?? {}).filter(([,pattern]) => pattern.test(annualText)).map(([key]) => key);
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
