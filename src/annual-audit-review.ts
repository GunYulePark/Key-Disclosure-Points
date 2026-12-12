import {disclosureCompanyNames} from "./disclosure-query-base.mjs";
import {annualComparisonBasis, annualIncomeMeasures, eventAnswerRows, publicEventLookup,
  type eventFilingScope} from "./public-event-query.mjs";
import {compareAnnualAmounts, sameFiledWon} from "./filing-financial-comparison";
import {verifiedAnnualApproval} from "./dividend-review";
import type {ChatCompany, ChatDetail} from "./disclosure-library";

type Selection = ReturnType<typeof eventFilingScope>;
type Lookup = NonNullable<ReturnType<typeof publicEventLookup>>;
type Filing = Selection["filings"][number];
type AmountRow = Filing["rows"][number];
type Basis = ReturnType<typeof annualComparisonBasis>;

const measureLabels = {sales:"매출액", profit:"영업이익", pretax:"법인세차감전순이익", netIncome:"당기순이익"};
const editions = {notice:"감사 전 손익구조 변경", audit:"감사보고서 제출", business:"사업보고서 손익계산서"};
const current = (row: AmountRow) => row.value.split(" · ",1)[0];
const sourceRow = (filing: Filing | undefined, key: string) => filing?.rows.find(row => row.key === key);
const basisKey = (basis: Basis) => basis === "연결" ? "consolidated" : "separate";
const companyName = (issuer: string) => disclosureCompanyNames[issuer as ChatCompany];

function formatAmount(issuer: string, filing: Filing, row: AmountRow): ChatDetail {
  const role = filing.role === "audit" || filing.role === "business" ? filing.role : "notice";
  const monetary = /^(?:separate|consolidated)?(?:[Ss]ales|[Pp]rofit|[Pp]retax|[Nn]etIncome)$/u.test(row.key);
  const [amount,prior] = row.value.split(" · ");
  const unit = role === "notice" ? "천원" : "원";
  return {label:`${companyName(issuer)} · ${editions[role]} · ${row.label}`,source:row.source,
    text:monetary ? `${amount}${unit} · 직전 ${prior}${unit}` : row.value};
}

export function annualAuditDetails(lookup: Lookup, selection: Selection, companies: ChatCompany[], receipts: string[], asOf: string) {
  const {filings, basisMismatches = [], supplementary = [], requestedBasis} = selection;
  const compare = lookup.annualMode === "compare" || lookup.annualMode === "compare_business";
  const rows: ChatDetail[] = [];
  const measures = annualIncomeMeasures(lookup.text);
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
    if (!compare) {
      for (const filing of found) {
        const role = filing.role === "business" ? "business" : "audit";
        rows.push({label:`${companyName(issuer)} · ${editions[role]}`,text:`${filing.periodEnd?.slice(0,4)}년 결산 · ${filing.publishedOn} 공개 · 접수번호 ${filing.receipt}` +
          (filing.edition === "amended" ? " · 기재정정" : filing.edition === "original" ? " · 최초 제출" : "")});
        rows.push(...eventAnswerRows(filing,lookup).map(row => formatAmount(issuer,filing,row)));
      }
      if (excluded.length) rows.push({label:`${companyName(issuer)} · 재무제표 범위`,text:`요청한 ${requestedBasis} 수치는 미확인입니다.`});
      continue;
    }
    const business = found.find(filing => filing.role === "business");
    const audited = found.find(filing => filing.role === "audit");
    const notice = found.find(filing => !filing.role);
    const supplemental = supplementary.find(match => match.filing.issuer === issuer && match.filing.periodEnd === period);
    for (const measure of measures) {
      const auditedKey = financialScope + measure[0].toUpperCase() + measure.slice(1);
      const preFiling = notice ?? (measure === "sales" ? supplemental?.filing : undefined);
      const pre = sourceRow(notice, measure) ?? (measure === "sales" ? supplemental?.row : undefined);
      const post = basis ? sourceRow(audited,auditedKey) : undefined;
      const published = basis ? sourceRow(business,auditedKey) : undefined;
      const label = `${companyName(issuer)} · ${period?.slice(0,4)}년 결산 ${basis ?? "재무제표 범위 미확인"} ${measureLabels[measure]}`;
      if (pre && preFiling) rows.push(formatAmount(issuer,preFiling,pre));
      else rows.push({label,text:`감사 전 ${basis ? basis + " " : ""}${measureLabels[measure]}은 미확인입니다.`});
      if (audited && post) rows.push(formatAmount(issuer,audited,post));
      else rows.push({label,text:"조회 범위에서 감사보고서 제출 공시의 수치는 미확인입니다."});
      if (lookup.annualMode === "compare_business") {
        if (business && published) rows.push(formatAmount(issuer,business,published));
        else rows.push({label,text:"조회 범위에서 사업보고서의 수치는 미확인입니다."});
      }
      const difference = pre && post && compareAnnualAmounts(current(pre),current(post));
      if (difference) rows.push({label,text:difference.sameAtThousandWon ? "두 공시의 수치는 천원 반올림 기준 일치합니다."
        : `감사보고서의 원 단위 수치에서 감사 전 천원 표시값을 환산해 빼면 ${difference.displayedDifferenceWon.toLocaleString("ko-KR")}원입니다. 차이가 생긴 원인은 미확인입니다.`});
      if (post && published) rows.push({label,text:sameFiledWon(current(post),current(published))
        ? "사업보고서와 감사보고서 제출 공시의 원 단위 값이 일치합니다."
        : "사업보고서와 감사보고서 제출 공시의 원 단위 값이 다릅니다. 차이가 생긴 원인은 미확인입니다."});
    }
  }
  if (/주주\s*총회|주총|승인|확정/u.test(lookup.text)) {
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
  const title = compare ? "결산 수치 · 감사 전후 원문 대조" : lookup.annualMode === "business" ? "사업보고서 손익계산서" : "감사보고서 제출 공시";
  return {title,details:rows};
}
