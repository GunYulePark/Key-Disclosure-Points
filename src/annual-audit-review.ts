import {disclosureCompanyNames} from "./disclosure-query-base.mjs";
import {annualAuditReplacementRows, annualComparisonBasis, annualExpenseMeasures, annualIncomeMeasures, annualNoteMeasures,
  asksForAnnualEquity, asksForAnnualFinancialNotes, asksForAnnualIncomeReconciliation, asksForAnnualReplacementAmounts, asksForFinancialRevisionNotes,
  comparesAnnualBusinessEditions, eventAnswerRows, publicEventLookup, requestedStatementBases,
  type eventFilingScope} from "./public-event-query.mjs";
import {annualNetIncomeReconciliation, compareAnnualAmounts, filedEquityValues, filedNoteValue, financialNoteCaption,
  reconcileAnnualNetIncome, sameFiledWon} from "./filing-financial-comparison";
import {verifiedAnnualApproval} from "./dividend-review";
import {publicEventKindSource} from "./public-event-sources";
import type {ChatCompany, ChatDetail} from "./disclosure-library";

type Selection = ReturnType<typeof eventFilingScope>;
type Lookup = NonNullable<ReturnType<typeof publicEventLookup>>;
type Filing = Selection["filings"][number];
type AmountRow = Filing["rows"][number] & {note?: Parameters<typeof filedNoteValue>[1]};
type Basis = ReturnType<typeof annualComparisonBasis>;

const measureLabels = {sales:"매출액", profit:"영업이익", pretax:"법인세차감전순이익", netIncome:"당기순이익"};
const editions = {notice:"감사 전 손익구조 변경", audit:"감사보고서 제출", business:"사업보고서 손익계산서"};
const current = (row: AmountRow) => row.value.split(" · ",1)[0];
const sourceRow = (filing: Filing | undefined, key: string) => filing?.rows.find(row => row.key === key);
const basisKey = (basis: Basis) => basis === "연결" ? "consolidated" : "separate";
const companyName = (issuer: string) => disclosureCompanyNames[issuer as ChatCompany];
const bothBases = ["연결","별도"] as const;

function sameEquityRow(before: AmountRow, after: AmountRow) {
  if (!("table" in before) || !before.table || !("table" in after) || !after.table) return false;
  const left: Record<string,string | undefined> = before.table.columns;
  const right: Record<string,string | undefined> = after.table.columns;
  return Object.keys(left).length === Object.keys(right).length &&
    Object.keys(left).every(key => Object.hasOwn(right,key) && left[key] === right[key]);
}

function formatAmount(issuer: string, filing: Filing, row: AmountRow, request?: string): ChatDetail {
  const role = filing.role === "audit" || filing.role === "business" ? filing.role : "notice";
  const monetary = /^(?:separate|consolidated)?(?:[Ss]ales|[Pp]rofit|[Pp]retax|[Nn]etIncome|CostOfSales|SellingAndAdmin|ResearchExpenses|IncomeTax)$/u.test(row.key);
  const [amount,prior] = row.value.split(" · ");
  const unit = role === "notice" ? "천원" : "원";
  const edition = filing.edition === "amended" ? "사업보고서 정정본" : filing.edition === "original" ? "사업보고서 최초본" : editions[role];
  if ("table" in row && row.table) return {label:`${companyName(issuer)} · ${edition} · ${row.label}`,
    source:row.source,text:filedEquityValues(row.table,request)};
  if (row.note) return {label:`${companyName(issuer)} · ${edition} · ${row.label}`,
    source:row.source,text:`${financialNoteCaption(row.note)} · ${filedNoteValue(row.value,row.note)}`};
  const note = row.key === "revisionScopeSeparate" ? "별도 자본변동표와 재무제표 주석의 수정 범위를 기재했습니다."
    : row.key === "revisionScopeConsolidated" ? "연결 손익계산서, 연결 자본변동표와 연결재무제표 주석의 수정 범위를 기재했습니다."
    : undefined;
  return {label:`${companyName(issuer)} · ${edition} · ${row.label}`,source:row.source,
    alternative:publicEventKindSource(filing,row),text:monetary ? `${amount}${unit} · 직전 ${prior}${unit}` : note ?? row.value};
}

export function annualAuditDetails(lookup: Lookup, selection: Selection, companies: ChatCompany[], receipts: string[], asOf: string) {
  const {filings, basisMismatches = [], supplementary = [], requestedBasis} = selection;
  const preAudit = lookup.annualMode === "compare" || lookup.annualMode === "compare_business";
  const auditBusiness = lookup.annualMode === "compare_filed" || lookup.annualMode === "compare_business";
  const compare = preAudit || auditBusiness;
  const editComparison = lookup.annualMode === "business" && !receipts.length && comparesAnnualBusinessEditions(lookup.text);
  const revisionNotes = asksForFinancialRevisionNotes(lookup.text);
  const notes = lookup.annualMode === "business" && asksForAnnualFinancialNotes(lookup.text);
  const equity = asksForAnnualEquity(lookup.text) && !revisionNotes;
  const rows: ChatDetail[] = [];
  const expenses = notes ? [] : annualExpenseMeasures(lookup.text);
  const measures = annualIncomeMeasures(lookup.text,!expenses.length);
  const checked = [...filings,...basisMismatches];
  const selectedIssuers = [...new Set([...companies,...checked.map(filing => filing.issuer)])];
  const scopes = selectedIssuers.flatMap(issuer => {
    const periods = [...new Set(checked.filter(filing => filing.issuer === issuer).map(filing => filing.periodEnd))];
    return (periods.length ? periods : [undefined]).map(period => ({issuer,period}));
  });
  for (const {issuer,period} of scopes) {
    const found = filings.filter(filing => filing.issuer === issuer && filing.periodEnd === period);
    const excluded = basisMismatches.filter(filing => filing.issuer === issuer && filing.periodEnd === period);
    if (!found.length && !excluded.length) {
      rows.push({label:`${companyName(issuer)}의 원문`,text:"지정 범위에서 제출본의 근거는 미확인입니다."});
      continue;
    }
    const basis = annualComparisonBasis(lookup,issuer,found);
    const financialScope = basisKey(basis);
    if (lookup.annualReplacement) {
      let hasStatement = false;
      for (const filing of found) for (const row of annualAuditReplacementRows(filing,found)) {
        hasStatement ||= row.key === "replacementNotice";
        if (row.key !== "warning" || !asksForAnnualReplacementAmounts(lookup.text)) rows.push(formatAmount(issuer,filing,row));
      }
      if (!hasStatement) rows.push({label:"정정을 갈음한다는 기재",text:"정정을 갈음했다는 원문은 미확인입니다."});
      if (/별도\s*정정/u.test(lookup.text)) rows.push({label:"별도로 낸 정정 접수",text:"별도로 제출된 정정 공시의 접수는 미확인입니다."});
      if (!asksForAnnualReplacementAmounts(lookup.text)) continue;
    }
    if (!compare) {
      const verifiedRows: AmountRow[] = [];
      for (const filing of found) {
        const role = filing.role === "business" ? "business" : "audit";
        rows.push({label:`${companyName(issuer)} · ${equity ? "사업보고서 자본변동표" : notes ? "사업보고서 주석" : editions[role]}`,text:`${filing.periodEnd?.slice(0,4)}년 결산 · ${filing.publishedOn} 공개 · 접수번호 ${filing.receipt}` +
          (filing.edition === "amended" ? " · 기재정정" : filing.edition === "original" ? " · 최초 제출" : "")});
        const evidence = eventAnswerRows(filing,lookup);
        verifiedRows.push(...evidence);
        rows.push(...evidence.map(row => formatAmount(issuer,filing,row,lookup.text)));
      }
      if (excluded.length) rows.push({label:`${companyName(issuer)} · 재무제표 범위`,text:`요청한 ${requestedBasis} 수치는 미확인입니다.`});
      for (const {label} of expenses.filter(({key}) => !verifiedRows.some(row => row.key.endsWith(key)))) {
        rows.push({label,text:`${basis ? basis + " " : ""}${label}의 원문 행은 미확인입니다.`});
      }
      if (revisionNotes && !verifiedRows.some(row => row.key.startsWith("revisionScope"))) {
        rows.push({label:"정정신고 변경 범위",text:"조회 범위에서 정정신고의 변경 범위 원문은 미확인입니다."});
      }
      if (equity && !verifiedRows.length) {
        rows.push({label:"자본변동표",text:"요청한 자본변동표 항목의 원문 행은 미확인입니다."});
      }
      if (notes && !verifiedRows.length) {
        rows.push({label:"재무제표 주석",text:"요청한 재무제표 주석 행은 미확인입니다."});
      } else if (notes) {
        for (const {key,label} of annualNoteMeasures(lookup.text)) {
          if (!verifiedRows.some(row => row.key.endsWith(key))) {
            rows.push({label,text:`요청한 ${label}의 재무제표 주석 행은 미확인입니다.`});
          }
        }
      }
      if (editComparison) {
        const prior = found.find(filing => filing.edition === "original");
        const amended = found.find(filing => filing.edition === "amended");
        const label = `${companyName(issuer)} ${period?.slice(0,4)}년 결산 · 사업보고서 대조`;
        if (!amended) rows.push({label,text:"조회 범위에서 정정본의 원문은 미확인입니다."});
        if (prior && amended) {
          const earlier: AmountRow[] = eventAnswerRows(prior,lookup);
          const later: AmountRow[] = eventAnswerRows(amended,lookup);
          for (const afterRow of later) {
            const beforeRow = earlier.find(row => row.key === afterRow.key);
            if (beforeRow && equity && sameEquityRow(beforeRow,afterRow)) {
              rows.push({label:afterRow.label,text:"같은 결산기 원문 행의 열 값이 두 판본에서 일치합니다."});
            }
            if (notes && afterRow.note && beforeRow?.value && beforeRow.note?.year === afterRow.note.year &&
                beforeRow.value === afterRow.value) {
              rows.push({label:afterRow.label,text:`${afterRow.note.year}년 원문의 공시금액이 두 판본에서 일치합니다.`});
            }
            if (beforeRow && !equity && !notes && sameFiledWon(current(beforeRow),current(afterRow))) {
              rows.push({label:afterRow.label,text:"최초본과 정정본의 원문 당기 금액이 일치합니다."});
            }
          }
          if ((expenses.length || equity || (notes && verifiedRows.length)) && /왜|이유|원인|실제\s*거래/u.test(lookup.text)) {
            rows.push({label,text:"두 공시의 표기는 확인했습니다. 표기가 달라진 구체적 원인은 미확인입니다."});
          }
        }
      }
      continue;
    }
    const business = found.find(filing => filing.role === "business");
    const audited = found.find(filing => filing.role === "audit");
    const notice = found.find(filing => !filing.role);
    const supplemental = supplementary.find(match => match.filing.issuer === issuer && match.filing.periodEnd === period);
    const reconcile = preAudit && asksForAnnualIncomeReconciliation(lookup.text);
    if (reconcile && !found.length && requestedBasis) {
      rows.push({label:"재무제표 범위",text:`요청한 ${requestedBasis} 수치는 미확인입니다.`});
      continue;
    }
    const requestedBases = requestedStatementBases(lookup.text);
    const filedBases = requestedBases.length ? requestedBases : bothBases.filter(item =>
      found.some(filing => sourceRow(filing,basisKey(item) + "Sales")));
    for (const scope of preAudit ? [basis] : filedBases) for (const measure of measures) {
      const auditedKey = (preAudit ? financialScope : basisKey(scope)) + measure[0].toUpperCase() + measure.slice(1);
      const preFiling = notice ?? (measure === "sales" ? supplemental?.filing : undefined);
      const pre = sourceRow(notice, measure) ?? (measure === "sales" ? supplemental?.row : undefined);
      const post = scope ? sourceRow(audited,auditedKey) : undefined;
      const published = scope ? sourceRow(business,auditedKey) : undefined;
      const label = `${companyName(issuer)} · ${period?.slice(0,4)}년 결산 ${scope ?? "재무제표 범위 미확인"} ${measureLabels[measure]}`;
      if (preAudit) {
        if (pre && preFiling) rows.push(formatAmount(issuer,preFiling,pre));
        else rows.push({label,text:`감사 전 ${basis ? basis + " " : ""}${measureLabels[measure]}은 미확인입니다.`});
      }
      if (audited && post) rows.push(formatAmount(issuer,audited,post));
      else rows.push({label,text:"조회 범위에서 감사보고서 제출 공시의 수치는 미확인입니다."});
      if (auditBusiness) {
        if (business && published) rows.push(formatAmount(issuer,business,published));
        else rows.push({label,text:"조회 범위에서 사업보고서의 수치는 미확인입니다."});
      }
      const difference = preAudit && pre && post && compareAnnualAmounts(current(pre),current(post));
      if (difference) rows.push({label,text:difference.sameAtThousandWon ? "두 공시의 수치는 천원 반올림 기준 일치합니다."
        : `감사보고서의 원 단위 수치에서 감사 전 천원 표시값을 환산해 빼면 ${difference.displayedDifferenceWon.toLocaleString("ko-KR")}원입니다. 차이가 생긴 원인은 미확인입니다.`});
      if (post && published) rows.push({label,text:sameFiledWon(current(post),current(published))
        ? "사업보고서와 감사보고서 제출 공시의 원 단위 값이 일치합니다."
        : "사업보고서와 감사보고서 제출 공시의 원 단위 값이 다릅니다. 차이가 생긴 원인은 미확인입니다."});
    }
    if (reconcile && basis) {
      const beforePretax = sourceRow(notice,"pretax");
      const beforeNet = sourceRow(notice,"netIncome");
      const afterPretax = sourceRow(audited,financialScope + "Pretax");
      const afterNet = sourceRow(audited,financialScope + "NetIncome");
      const bridge = beforePretax && beforeNet && afterPretax && afterNet && reconcileAnnualNetIncome(
        current(beforePretax),current(beforeNet),current(afterPretax),current(afterNet));
      if (bridge) {
        const description = annualNetIncomeReconciliation(bridge);
        rows.push({label:"세전이익과 순이익의 차이",text:description.gaps},
          {label:"순이익 차액의 산식",text:description.combined},
          {label:"감사 전 법인세비용과 조정 사유",text:description.unconfirmed});
      }
      const tax = expenses.length ? sourceRow(business,financialScope + "IncomeTax") : undefined;
      if (business && tax) rows.push(formatAmount(issuer,business,tax));
    }
  }
  if (/주주\s*총회|주총/u.test(lookup.text) || !notes && /승인|확정/u.test(lookup.text)) {
    if (receipts.length) rows.push({label:"주주총회 승인",text:"주주총회 승인 여부는 이 공시에서 미확인입니다."});
    else {
      const knownPeriods = new Map([...filings,...basisMismatches].filter(filing => filing.issuer === filing.subject && filing.periodEnd)
        .map(filing => [filing.issuer + ':' + filing.periodEnd,filing]));
      for (const filing of knownPeriods.values()) {
        const approval = verifiedAnnualApproval(filing.issuer as ChatCompany,filing.periodEnd!.slice(0,4),asOf);
        rows.push({label:`${companyName(filing.issuer)} · 주주총회 승인`,text:approval
          ? `${approval.date} 정기주총 재무제표 승인 확인` : "조회 범위에서 주주총회 승인 여부는 미확인입니다.",source:approval?.evidence});
      }
      if (!knownPeriods.size) rows.push({label:"주주총회 승인",text:"조회 범위에서 주주총회 승인 여부는 미확인입니다."});
    }
  }
  for (const receipt of receipts.filter(receipt => ![...filings,...basisMismatches].some(filing => filing.receipt === receipt))) {
    rows.push({label:`접수 ${receipt}`,text:"지정 범위에서 해당 접수의 원문은 미확인입니다."});
  }
  const title = lookup.annualReplacement ? "감사보고서 제출에서 확인한 정정" : preAudit
    ? "결산 수치 · 감사 전후 원문 대조" : auditBusiness ? "감사보고서 제출과 사업보고서 대조" : lookup.annualMode === "business"
    ? equity ? "사업보고서 자본변동표" : notes ? "사업보고서 재무제표 주석" : "사업보고서 손익계산서" : "감사보고서 제출 공시";
  return {title,details:rows};
}
