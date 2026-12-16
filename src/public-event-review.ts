import catalog from "./public-disclosure-events.json";
import {disclosureCompanyNames} from "./disclosure-query-base.mjs";
import {asksForAnnualNoticePeriod, asksForBoardGenderTotal, asksForFundDifference, asksForFundRealization, asksForPostBondUse, asksForPriorQuarter,
  asksForPreliminaryTax, asksForTrustFractionalShares, bondSeries, debtFundDifference, eventAnswerRows, eventFilingScope, eventStatementBasis, individualDirectorSelection, missingDirectorStages, publicEventKindReceipt,
  missingSubsidiaryNote, publicEventLookup, publicEventRowForReceipt, publicEventSourceReceipts, publicEventTopics, requestedEventKindReceipt,
  convocationVoteRequested, requestedConvocationFields, resolvePublicEventReceipts, subsidiaryInvestmentText, usesPairedDartReceipt} from "./public-event-query.mjs";
import {annualAuditDetails} from "./annual-audit-review";
import {publicEventDartSource,publicEventKindSource} from "./public-event-sources";
import {asksForBondRegistry, holdBondRegistryEvidence} from "./hold-bond-registry.mjs";

export {publicEventLookup} from "./public-event-query.mjs";
import type {ChatCompany, ChatDetail, ChatSource} from "./disclosure-library";

type Filing = (typeof catalog.filings)[number];
type Lookup = NonNullable<ReturnType<typeof publicEventLookup>>;

export const publicEventCheckedThrough = catalog.checkedThrough;

function reportedChange(rate: string, flag = "-") {
  return /^[+-]?\d+(?:\.\d+)?$/u.test(rate) ? `${/^[+-]/u.test(rate) ? rate : "+" + rate}%` :
    rate !== "-" ? rate : flag === "-" ? "증감률 미기재" : flag;
}

function displayValue(filing: Filing, row: Filing["rows"][number], question: string) {
  if (row.key === "bonusTotals") return row.value.split(" · ").map(value => value + "주").join(" → ");
  if (row.key.startsWith("bonus") && row.label.endsWith("(주)")) return row.value + "주";
  if (filing.topic === "treasury_trust") {
    const [first,second,third] = row.value.split(" · ");
    if (row.key === "trustProgress") return `보고 시점 누적 취득 ${first}주 · ${second}원`;
    if (row.key === "trustResult") return `실제 취득 ${first}주 · ${second}원 · 원문 비율 ${third}%`;
    if (row.label.endsWith("(주)")) return `${row.value}주`;
    if (row.key === "trustAmounts") {
      const difference = BigInt(first.replaceAll(",","")) - BigInt(second.replaceAll(",",""));
      return `취득예정 ${first}원 · 실제 취득 ${second}원 · 산술 차액 ${difference.toLocaleString("ko-KR")}원 · 원문 미달여부 칸은 ‘${third}’입니다.`;
    }
    if (row.key.startsWith("trustLimit") && row.value === "-") return "원문 금액 칸 ‘-’";
    if (row.key === "trustFractionalNote") return "미확인 · 해당 단주 매입분은 체결 전 자기주식 보유현황 집계에서 제외됐습니다.";
  }
  if (filing.topic === "debt_offering") {
    const [first, second, note] = row.value.split(" · ");
    if (row.key.startsWith("pendingCoupon")) return "이자율은 원문에 ‘-’로 표시됐습니다.";
    if (row.key.startsWith("usePlan")) return `발행 당시 계획 · ${row.value}`;
    if (row.key === "useBasis") return `${first} 기준 · ${second} · 조달금액과 사용금액을 대조했습니다.`;
    if (["useDebt41","useOperations42","useAcquisition42"].includes(row.key)) return `계획 ${first}백만원 · 실제 사용 ${second}백만원`;
    if (["useBalance","useMMF","useOcio","useKodex","useRP"].includes(row.key)) return `운용 원금 ${first}백만원 · 평가금액 ${second}백만원`;
    if (row.key === "useBondRedemption41" || row.key === "useBankRedemption41") {
      const [, , borrowed, maturity, remark] = row.value.split(" · ");
      const hasDates = [borrowed,maturity].every(date => /^\d{4}\.\d{2}\.\d{2}$/u.test(date ?? ""));
      const dates = /날짜|차입\s*일|만기\s*일|언제/u.test(question) ? hasDates
        ? ` · 차입일 ${borrowed} · 만기일 ${maturity}` : " · 차입일·만기일 미확인" : "";
      const comment = hasDates ? remark : note;
      return `${first} · 상환 대상 ${second}백만원${dates}${comment ? ` · ${comment}` : ""}`;
    }
  }
  if (row.key === "revisedTotal") return row.value.replace(" · "," → ");
  if (filing.topic === "provisional_results" && /^(sales|profit|netIncome)(Cumulative)?$/u.test(row.key)) {
    const [amount, yearOverYear, change] = row.value.split(" · ");
    const yearly = `전년 동기 대비 ${reportedChange(yearOverYear,change)}`;
    if (row.key.endsWith("Cumulative") || !asksForPriorQuarter(question)) return `${amount}백만원 · ${yearly}`;
    const cells = row.source.excerpt?.split(" | ") ?? [];
    const [, period, current, previous, rate, flag] = cells;
    if (![7,9].includes(cells.length) || period !== "당해실적" || current !== amount || !/^-?\d[\d,]*$/u.test(previous ?? "")) {
      return `${amount}백만원 · 전기 실적 미확인 · ${yearly}`;
    }
    const quarterly = reportedChange(rate,cells.length === 9 ? flag : undefined);
    return `${amount}백만원 · 전기 ${previous}백만원 · 전기 대비 ${quarterly} · ${yearly}`;
  }
  if (filing.topic === "annual_result_change") {
    const [current,prior,difference,rate,flag] = row.value.split(" · ");
    if (["sales","profit","pretax","netIncome"].includes(row.key)) {
      return `${current}천원 · 직전 ${prior}천원 · 공시 증감액 ${difference}천원 · 전년 대비 ${reportedChange(rate,flag)}`;
    }
    if (row.key === "separateSales" || row.key === "totalAssets") return `${current}천원 · 직전 ${prior}천원`;
    if (row.key === "unit") return `단위 천원 · ${row.value}`;
    if (row.key === "statementBasis") return `공시 표기 ${row.value}`;
  }
  if (row.key === "statementBasis") {
    const basis = eventStatementBasis(filing);
    return basis ? `공시 표기 ${basis} · ${row.value}` : `별도·연결 구분은 미확인 · ${row.value}`;
  }
  if (filing.topic === "treasury_disposal_result" && row.key === "reportedResult") {
    const [date, kind, shares, unitPrice, total] = row.value.split(" · ");
    return `${date} · ${kind} ${shares}주 · 1주당 ${unitPrice}원 · 총 ${total}원`;
  }
  if (row.label.endsWith("(원)")) return row.value + "원";
  if (row.label.endsWith("(명)")) return row.value + "명";
  if (row.label.endsWith("(%)")) return row.value + "%";
  return row.value;
}

function redemptionComparison(rows: Filing["rows"], question: string): ChatDetail[] {
  if (!/합계|차액|차이/u.test(question)) return [];
  const keys = ["useDebt41","useBondRedemption41","useBankRedemption41"];
  const amounts = keys.map(key => rows.find(row => row.key === key)?.value.split(" · ")[1]?.replaceAll(",",""));
  if (!amounts.every((amount): amount is string => /^\d+$/u.test(amount ?? ""))) return [];
  const [used,bond,loan] = amounts.map(BigInt);
  const total = bond + loan;
  const difference = total - used;
  return [{label:"제4-1회 사용액과 상환 대상 합계",text:`위 세 원문 행을 계산하면 상환 대상 합계 ${total.toLocaleString("ko-KR")}백만원, ` +
    `회사채 사용액 ${used.toLocaleString("ko-KR")}백만원, 상환 대상 합계에서 사용액을 뺀 차이 ${difference.toLocaleString("ko-KR")}백만원입니다.`}];
}

function followUp(lookup: Lookup, filings: Filing[], receipts: string[], asOf: string): ChatDetail[] {
  const text = lookup.text;
  const paymentProof = /소유권|등기|지급했|실제\s*(?:잔금|취득)|잔금.{0,18}(?:실제|지급\s*여부)/u.test(text);
  const actualSettlement = paymentProof || /취득\s*(?:완료|했)/u.test(text);
  switch (lookup.topic) {
    case "agm_convocation":
      return [
        ...requestedConvocationFields(text).flatMap(({key,label}) => filings.filter(filing => !filing.rows.some(row => row.key === key) &&
          !(key.startsWith("agendaCorrection") && filings.some(other => other.rows.some(row => row.key === key))))
          .map(filing => ({label:filings.length === 1 ? label : `${disclosureCompanyNames[filing.issuer as ChatCompany]} · ${label}`,
            text:"이 소집결의 공시의 등록 원문에서 미확인입니다."}))),
        ...(convocationVoteRequested(text)
          ? [{label:"정기주총 실제 의결 결과",text:"소집결의 공시는 개최와 상정 안건을 알립니다. 실제 가결 또는 승인 여부는 이 공시에서 미확인입니다."}] : []),
      ];
    case "treasury_disposal_decision":
      return /실제|확정|교환\s*권\s*행사/u.test(text) ? [{label:"실제 교환권 행사 여부",
        text:"처분결정 공시는 예정 조건을 설명합니다. 이 접수에서 실제 교환권 행사는 미확인입니다."}] : [];
    case "treasury_disposal_result":
      return [{label:"실제 교환청구·처분 여부",
        text:"표의 수량과 가액은 교환청구를 가정한 보고 수치입니다. 이 공시에서 실제 교환청구일·처분수량은 미확인입니다."}];
    case "investment_rumor":
      return [{label:"시설 투자 확정 여부",text:"이 해명 공시에서는 구체적인 시설 투자계획이 미확정입니다."},
        ...(/토지\s*(?:매매\s*)?계약.{0,24}(?:실제|체결|확인)/u.test(text) && !filings.some(filing => filing.rows.some(row => row.key === "landContract"))
          ? [{label:"실제 토지매매계약",text:"실제 토지매매계약 체결일은 미확인입니다."}] : []),
        ...(actualSettlement ? [{label:"실제 취득 완료",text:"실제 잔금 지급과 소유권 이전은 미확인입니다."}] : [])];
    case "facility_investment":
      return /준공|완공|실제\s*(?:종료|착공)/u.test(text) ? [{label:"실제 준공일",text:"공시의 투자 종료일은 예정일입니다. 실제 준공일은 미확인입니다."}] : [];
    case "asset_acquisition":
      return actualSettlement ? [{label:"실제 취득 완료",text:"실제 잔금 지급과 소유권 이전은 미확인입니다."}] : [];
    case "land_progress":
      return paymentProof ? [{label:"잔금과 소유권 자료",text:"실제 잔금 지급과 소유권 이전은 미확인입니다."}] : [];
    case "regulatory_milestone":
      return [...(filings.some(row => row.role === "approval") ? [{label:"승인 판본의 사실확인일",text:"승인 제목과 완료일을 확인했습니다. 사실확인일 설명에는 신청을 확인한 날짜라고 기재돼 있어 날짜 설명의 정정 여부는 미확인입니다."}]
        : /승인|완료/u.test(text) ? [{label:"임상시험계획 승인 완료",text:"조회 범위에서 확인한 자료는 신청 단계입니다. 승인 완료는 미확인입니다."}] : []),
      ...(/품목허가/u.test(text) ? [{label:"국내 품목허가",text:"공시의 임상시험계획과 구분합니다. 국내 품목허가 승인 여부는 미확인입니다."}] : [])];
    case "marketing_approval":
      return [
        ...(/실제\s*(?:출시|판매|진출)/u.test(text) ? [{label:"실제 출시 확인",text:"실제 출시일은 미확인입니다."}] : []),
        ...(/임상.{0,8}결과/u.test(text) && !filings.some(filing => filing.edition === "amended")
          ? [{label:"임상 결과 기재",text:"이 판본에서 임상 3상 결과 기재는 미확인입니다."}] : []),
        ...(/신청\s*공시.{0,7}(?:원문|접수|번호)/u.test(text)
          ? [{label:"신청 당시의 별도 제출본",text:"2024년 신청 공시의 별도 접수 원문은 미확인입니다."}] : []),
      ];
    case "contract_termination":
      return [
        ...(lookup.contractLifecycle && !filings.some(filing => filing.topic === "contract_termination")
          ? [{label:"계약 해지 원문",text:"해지 공시의 미이행 잔액은 미확인입니다."}] : []),
        ...(lookup.contractLifecycle && !filings.some(filing => filing.topic === "contract_signing")
          ? [{label:"계약 체결 원문",text:"최초 계약금액은 미확인입니다."}] : []),
        ...(/손실|배상|위약/u.test(text) ? [{label:"손해배상과 실제 회계 손실",
          text:(filings.some(filing => filing.topic === "contract_termination") ? "해지금액은 공시상 계약 미이행 잔액입니다. " : "") +
            "손해배상과 실제 확정 손실은 미확인입니다."}] : []),
        ...(/수금|(?:최종|실제)\s*이행/u.test(text) ? [{label:"실제 수금과 이행",text:"실제 수금액과 최종 이행액은 미확인입니다."}] : []),
        ...(/발송\s*(?:일|날짜|시점)|(?:공문|통보서).{0,10}보낸\s*(?:날짜|날)/u.test(text)
          ? [{label:"상대방의 공문 발송일",text:"이 공시에서 상대방의 공문 발송일은 미확인입니다."}] : []),
      ];
    case "treasury_trust":
      return [
        ...(!filings.some(filing => filing.rows.some(row => row.key === "trustResult")) && /결과|최종(?!\s*(?:자기\s*주식\s*)?취득\s*(?:금액\s*)?한도)/u.test(text)
          ? [{label:"해지 결과보고",text:"이 조회 범위에서 해지 결과보고서의 최종 실제 취득액은 미확인입니다."}] : []),
        ...(asksForTrustFractionalShares(text) && !filings.some(filing => eventAnswerRows(filing,lookup)
          .some(row => row.key === "trustFractionalNote"))
          ? [{label:"무상증자 단주 매입 수량",text:"조회한 판본에서 질문의 단주 매입 수량은 미확인입니다."}] : []),
        ...(/입고|실제\s*반환/u.test(text) ? [{label:"계좌 입고",text:"실제 계좌 입고일은 미확인입니다."}] : []),
        ...(/소각\s*기한/u.test(text) ? [{label:"법정 소각기한",text:"법정 소각기한은 이 공시에서 미확인입니다."}] : []),
      ];
    case "bonus_issue":
      return [
        ...(/추가\s*상장/u.test(text) && !filings.some(filing => filing.role === "bonus_listing")
          ? [{label:"거래소 공지",text:"조회 범위의 추가상장 공지는 미확인입니다."}] : []),
        ...(/추가\s*상장|상장\s*일/u.test(text) && asOf < "2025-01-22" && filings.some(filing => filing.role === "bonus_listing")
          ? [{label:"공지에 기재된 상장일",text:"거래소 공지의 상장일은 조회 기준일보다 뒤입니다."}] : []),
        ...(/실제\s*(?:시장\s*)?거래|실제\s*시초가/u.test(text) ? [{label:"시장 거래",text:"실제 시장 거래는 미확인입니다."}] : []),
        ...(/실제.{0,15}(?:현금|대금)\s*지급/u.test(text) ? [{label:"개별 단주대금",text:"실제 단주대금 지급일은 미확인입니다."}] : []),
      ];
    case "debt_offering": {
      if (lookup.debtUse) return [
        ...(!filings.some(filing => filing.role === "funds_usage") ? [{label:"공모자금 실제 사용",text:"이 조회 범위에서 실제 사용액은 미확인입니다."}] : []),
        ...(asksForPostBondUse(text) ? [{label:"집계 기준일 이후의 사용",text:"이 자료로 집계 기준일 이후의 실제 사용액은 미확인입니다."}] : []),
        ...(asksForFundRealization(text) ? [{label:"실제 현금화·실현액",
          text:"미확인 · 운용표의 원금과 평가금액만으로 실제 매도·환매 또는 회수한 금액은 확인할 수 없습니다."}] : []),
        ...(filings.some(filing => filing.rows.some(row => row.key === "useBankRedemption41")) && /대출|신한은행/u.test(text)
          ? [{label:"대출별 조달 원천",text:"대출별 회사채 자금 배분액은 미확인입니다."}] : []),
        ...(filings.some(filing => filing.role === "funds_usage") && /미사용|운용/u.test(text)
          ? [{label:"표의 범위",text:"미사용자금 운용표는 보고회사 전체 기준입니다. 상품별 회차 구분은 미확인입니다."}] : []),
      ];
      const corroboration = holdBondRegistryEvidence(lookup,filings,receipts,asOf,bondSeries(text));
      return [
        ...(/납입|상장|발행\s*실적|실제\s*발행/u.test(text) && !filings.some(row => row.role === "issued")
          ? [{label:"실제 발행과 납입",text:"조회 범위에서 증권발행실적보고서 원문은 미확인입니다. 실제 발행금액과 납입기일은 미확인입니다."}] : []),
        ...corroboration.map(({series,isin,listedOn,listing}) => ({label:`제${series}회 · 예탁결제원 상장 기록`,
          text:`한국예탁결제원 종목 기록의 상장일은 ${listedOn}입니다. 표준코드 ${isin}.`,
          source:{label:`한국예탁결제원 상장일 · ${isin}`,...listing}})),
        ...(corroboration.length ? [{label:"확인 범위",text:"한국거래소 자체 원문과 예탁결제원 기록의 당일 공개 시각은 미확인입니다."}]
          : !receipts.length && asksForBondRegistry(text) ? [{label:"실제 상장 확인",text:"조회 범위의 실제 상장 확인은 미확인입니다."}] : []),
      ];
    }
    case "value_plan":
      return /완공|완료|확정/u.test(text) ? [{label:"실제 완공 여부",text:"공시는 완공 목표를 기재했습니다. 실제 완공은 미확인입니다."}] : [];
    case "provisional_results":
      return [{label:"확정 실적",text:"공정공시의 당해실적은 외부감사인의 검토를 받기 전 잠정치입니다. 확정 실적은 이 공시에서 미확인입니다."}];
    case "annual_result_change":
      return [{label:"감사 후 수치",text:"공시는 회사가 작성한 결산자료입니다. 감사 후 확정 수치는 이 공시에서 미확인입니다."}];
    case "director_change":
      return [
        ...(lookup.directorWorkflow ? missingDirectorStages(filings,lookup).map(({issuer,label}) => ({
          label:filings.some(filing => filing.issuer !== issuer) ? `${disclosureCompanyNames[issuer as ChatCompany]} · ${label}` : label,
          text:"미확인 · 조회한 접수와 공개 기준에 맞는 원문을 확인하지 못했습니다.",
        })) : []),
        ...filings.flatMap(filing => (individualDirectorSelection(filing,text)?.missing ?? []).map(({name,label}) => ({
          label:`${name} · ${label}`,text:"미확인 · 이 선임 신고의 해당 이사 행에 요청하신 항목이 따로 기재돼 있지 않습니다.",
        }))),
        ...(asksForBoardGenderTotal(text) ? [{label:"이사회 전체 여성 이사 수",
          text:"미확인 · 이 선임 신고의 이사별 정보는 신고 대상에 한정됩니다. 변경 후 전체 등기이사 수로 여성 이사 수를 알 수 없습니다."}] : []),
      ];
    case "separate_investment_note": {
      const missing = missingSubsidiaryNote(filings,lookup);
      return [
        ...(missing.includes("amended_note") ? [{label:"기재정정 별도 주석 11",text:"지정한 접수와 조회 시점에서 정정 주석은 미확인입니다."}] : []),
        ...(missing.includes("initial_note") ? [{label:"최초 별도 주석 11",text:"지정한 접수와 조회 시점에서 최초 주석은 미확인입니다."}] : []),
        ...(missing.includes("subsidiary_note_row") ? [{label:"지정 종속기업 원문 행",text:"확인한 별도 주석에서 요청한 회사의 투자정보는 미확인입니다."}] : []),
      ];
    }
    case "contract_signing":
      return [];
  }
}

export function publicEventDetails(lookup: Lookup, companies: ChatCompany[], receipts: string[], asOf: string) {
  const scoped = eventFilingScope(lookup, companies, receipts, asOf);
  const exactSources = new Map<string,ChatSource>();
  const requestedMissing: ChatDetail[] = [];
  const positionKey = (source: ChatSource) => source.url + "\n" + (source.xpath ?? "");
  function originalRows<T extends Filing>(filing: T): T {
    const sourceReceipts = publicEventSourceReceipts(filing,lookup,receipts);
    const target = requestedEventKindReceipt(filing,sourceReceipts)?.kindReceipt ?? (usesPairedDartReceipt(filing,sourceReceipts) ? filing.dartReceipt : undefined);
    if (!target) return filing;
    const asked = new Set(eventAnswerRows(filing,lookup).map(row => row.key));
    const rows = filing.rows.filter(row => {
      const source = publicEventRowForReceipt(filing,row,sourceReceipts);
      if (source) exactSources.set(positionKey(row.source),source);
      else if (asked.has(row.key)) requestedMissing.push({label:row.label,text:`지정 접수 ${target}의 해당 원문 위치는 미확인입니다.`});
      return Boolean(source);
    });
    return {...filing,rows};
  }
  const selection = {...scoped,filings:scoped.filings.map(originalRows),
    basisMismatches:scoped.basisMismatches?.map(originalRows),
    supplementary:scoped.supplementary?.filter(({filing,row}) => publicEventRowForReceipt(filing,row,publicEventSourceReceipts(filing,lookup,receipts)))};
  const {state, filings, requestedBasis, basisMismatches = [], supplementary = []} = selection;
  if (state === "no_evidence") return {title:"미확인 · 지정 범위의 원문",details:[{label:"제출회사·접수·조회일",
    text:lookup.authority ? `지정한 회사와 조회일의 ${lookup.authority} 공시 원문과 요청 항목은 미확인입니다.`
      : "미확인 · 지정한 회사와 접수, 조회 기준일에서 요청 항목의 공시 원문 행을 확인하지 못했습니다."}]};
  if (state === "choose_revision") {
    const convocation = lookup.topic === "agm_convocation";
    const label = convocation ? "주주총회 소집결의" : "사업보고서";
    return {title:`조회할 ${label} 선택`,details:[
      {label:`${label} 접수`,text:"공개일과 접수번호를 확인해 선택해 주세요."}],
      receiptChoices:filings.map(filing => ({receipt:convocation && lookup.authority === "DART"
        ? filing.dartReceipt ?? filing.receipt : filing.receipt,publishedOn:filing.publishedOn,title:filing.title,
        ...(convocation && lookup.authority !== "DART" && "publishedAt" in filing && {publishedAt:filing.publishedAt})}))};
  }
  if (state === "ambiguous_period") return {title:`보고기간 확인 · ${publicEventTopics[lookup.topic].title}`,details:[
    {label:"조회할 보고기간",text:lookup.topic === "annual_result_change" ? "질문에 결산 연도 또는 접수번호를 넣어 주세요."
      : "질문에 연도와 분기 또는 접수번호를 넣어 주세요."},
    ...filings.map(filing => ({label:`${disclosureCompanyNames[filing.issuer as ChatCompany]} · ${filing.periodEnd}`,
      text:`${filing.publishedOn} 공개 · 접수번호 ${filing.receipt}`}))]};
  const aliasDetails = (filing: Filing): ChatDetail[] => {
    const mirror = requestedEventKindReceipt(filing,publicEventSourceReceipts(filing,lookup,receipts));
    return mirror ? [{label:"KIND에서 확인한 접수",
      text:`${mirror.kindReceipt} · ${mirror.publishedOn} ${mirror.kindPublishedAt} · 대응 DART ${filing.receipt}`}] : [];
  };
  if (lookup.annualMode) {
    const result = annualAuditDetails(lookup,selection,companies,resolvePublicEventReceipts(receipts),asOf);
    const details = result.details.map(detail => {
      const exact = detail.source && exactSources.get(positionKey(detail.source));
      return exact ? {...detail,source:exact,alternative:detail.source} : detail;
    });
    return {...result,details:[...filings.flatMap(aliasDetails),...details,...requestedMissing]};
  }
  if (lookup.topic === "annual_result_change" && asksForPreliminaryTax(lookup.text)) return {
    title:"감사 전 공시 · 법인세비용",details:[{label:"법인세비용 원문",text:"감사 전 법인세비용의 별도 기재액은 미확인입니다."}],
  };

  const details: ChatDetail[] = basisMismatches.flatMap(filing => {
    const company = disclosureCompanyNames[filing.issuer as ChatCompany];
    const originalBasis = filing.rows.find(row => row.key === "statementBasis");
    const separatelyStated = supplementary.find(match => match.filing === filing);
    const otherMissing = separatelyStated ? [["영업이익",/영업\s*이익/u],["순이익",/순이익|순손익|순익/u],
      ["자산총계",/자산\s*총계/u],["세전이익",/법인세|세전/u]] as const : [];
    return [...(separatelyStated ? [{label:`${company} · ${separatelyStated.row.label}`,
      text:displayValue(filing,separatelyStated.row,lookup.text),source:separatelyStated.row.source},
      ...otherMissing.flatMap(([label,pattern]) => pattern.test(lookup.text) ? [{label,text:`별도 ${label}은 미확인입니다.`}] : [])]
      : [{label:`${company} · 조회한 재무제표 범위`,text:`요청한 ${requestedBasis} 수치는 미확인입니다.`}]),
      ...(originalBasis ? [{label:`${company} · 원문에 적힌 범위`,text:displayValue(filing,originalBasis,lookup.text),source:originalBasis.source}] : [])];
  });
  for (const filing of filings) {
    const issuer = disclosureCompanyNames[filing.issuer as ChatCompany];
    const subject = disclosureCompanyNames[filing.subject as ChatCompany];
    const sourceReceipts = publicEventSourceReceipts(filing,lookup,receipts);
    const showDart = usesPairedDartReceipt(filing,sourceReceipts);
    const kindMirror = requestedEventKindReceipt(filing,sourceReceipts);
    const publication = kindMirror ? `${kindMirror.publishedOn} ${kindMirror.kindPublishedAt} 공개 · KIND 접수번호 ${kindMirror.kindReceipt}`
      : showDart ? `${filing.publishedOn} 공개 · DART 접수번호 ${filing.dartReceipt} · 대응 KIND ${filing.receipt}`
      : filing.primaryAuthority === "KIND" ? `${filing.publishedOn} ${filing.publishedAt} 공개 · KIND 접수번호 ${filing.receipt}`
      : `${filing.publishedOn} 공개 · 접수번호 ${filing.receipt}`;
    const publicationSubject = lookup.topic === "bonus_issue" && filing.primaryAuthority === "KIND" ? "한국거래소 공지" :
      issuer === subject ? `${issuer} 직접 제출` : `자회사 ${subject}의 주요경영사항`;
    details.push({label:`${issuer} · ${filing.title}`, text:publication + " · " + publicationSubject +
      (filing.role === "funds_usage" ? ` · 사용 내역 기준일 ${filing.periodEnd}` : "")});
    if (!lookup.kindMinute) details.push(...aliasDetails(filing));
    const answerRows = eventAnswerRows(filing,lookup);
    for (const row of answerRows) {
      const kind = publicEventKindSource(filing,row);
      const dart = publicEventDartSource(row);
      const useKind = kind && requestedEventKindReceipt(filing,sourceReceipts);
      const investment = "investment" in row ? row.investment : undefined;
      const label = "director" in row && row.director ? `${row.director.name} · ${row.label}` : investment ? `${investment.name} · ${row.label}` : row.label;
      const text = investment ? subsidiaryInvestmentText(investment,lookup.text,filing.periodEnd) : row.key === "initialNoteHeading" ?
        "최초 별도 주석 11에는 제목만 기재돼 있습니다. 이 주석의 지분율·취득원가·장부금액은 미확인입니다." : displayValue(filing,row,lookup.text);
      details.push({label:filings.length > 1 ? `${issuer} · ${label}` : label,text,
        source:useKind ? kind : showDart ? dart : row.source,
        alternative:lookup.kindMinute ? undefined : useKind || showDart ? row.source : dart ?? kind});
    }
    if (filing.role === "funds_usage" && lookup.debtUse) details.push(...redemptionComparison(answerRows,lookup.text));
    if (filing.role === "funds_usage" && lookup.debtUse && asksForFundDifference(lookup.text)) {
      const difference = debtFundDifference(filing,lookup.text);
      details.push({label:difference?.spread ? "두 상품 평가금액 차이" : difference?.portfolio ? "전체 운용표 평가차액" : "지정 상품 평가차액 합계",
        text:difference ? `${difference.total.toLocaleString("ko-KR")}백만원 · ${difference.spread
          ? "위 두 원문 행의 평가금액 중 큰 값에서 작은 값을 뺐습니다."
          : "위 원문 행의 평가금액에서 각각 원금을 뺀 값을 합산했습니다."}`
          : "미확인 · 합산할 상품별 원금과 평가금액이 같은 판본에서 모두 확인되어야 합니다."});
    }
    if (filing.periodReference && asksForAnnualNoticePeriod(lookup.text)) {
      details.push({label:`${issuer} · 공시 본문의 사업연도`,text:"이 표에는 당해·직전 사업연도만 적혀 있습니다. 원문에서 사업연도 시작일과 종료일은 미확인입니다."});
    }
    if (filing.topic === "provisional_results" && /누계.{0,15}기간|누적.{0,15}(?:시작일|종료일)/u.test(lookup.text) &&
        !filing.rows.some(row => row.key === "cumulativePeriod")) {
      details.push({label:`${issuer} · 누계 날짜`,text:"이 공시에서 누계 시작일과 종료일은 미확인입니다."});
    }
  }
  const checked = [...filings,...basisMismatches];
  const includesSubject = lookup.topic === "annual_result_change";
  for (const company of companies.filter(company => !checked.some(filing => filing.issuer === company || includesSubject && filing.subject === company))) {
    details.push({label:`${disclosureCompanyNames[company]}의 원문`,text:"지정 범위에서 제출본의 근거는 미확인입니다."});
  }
  for (const receipt of receipts.filter(receipt => !checked.some(filing => resolvePublicEventReceipts([receipt]).includes(filing.receipt)))) {
    details.push({label:`접수 ${receipt}의 원문`,text:"지정 범위에서 해당 접수의 근거는 미확인입니다."});
  }
  if (filings.length) details.push(...followUp(lookup,filings,receipts,asOf));
  return {title:state === "no_verified_fact" ? "미확인 · 요청한 재무제표 범위" :
    lookup.directorWorkflow ? "정기주총 의결과 독립이사 선임 신고" : publicEventTopics[lookup.topic].title,
    details:[...details,...requestedMissing]};
}
