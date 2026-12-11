import audit from "./ckd510-filing-evidence.json";
import type {ChatCompany, ChatDetail, ChatSource} from "./disclosure-library";

type Proof = {url: string; excerpt: string};
type Base = {companyId: string; receipt: string; publishedOn: string; sha256: string};
type Contract = Base & {role: "contract"; signedOn: string; counterparty: string; totalUsd: number;
  upfrontUsd: number; conditionalUsd: number; terms: Proof};
type Invoice = Base & {role: "invoice"; amountUsd: number; invoiceOn: string; expected: Proof; dateRow: Proof; invoiceNote: Proof};
type Periodic = Base & {role: "periodic"; periodEnd: string; upfrontUsd: number; milestoneUsd: number | null;
  received: Proof; reportedDate: Proof | null};
type Filing = Contract | Invoice | Periodic;
const filings = audit.filings as Filing[];
const money = new Intl.NumberFormat("en-US");
export const ckd510ReviewedThrough = audit.checkedThrough;

export function asksForCkd510Filings(question: string) {
  if (!/\bckd[\s\-–‑]*510\b/iu.test(question) ||
      !/마일\s*스톤|지급|수령|수취|기술\s*수출|기술\s*이전|계약\s*(?:금|총액)|관련\s*공시/u.test(question)) return false;
  return /(?<!\d)\d{14}(?!\d)/u.test(question) ||
    /실제|입금|수취|수령\s*(?:완료|일|금액)|최초|기술\s*수출|기술\s*이전|공시\s*이력|계약\s*(?:금|총액)|원문/u.test(question) &&
    !/가정|시나리오|받으면|수령하면|받을\s*경우|공시(?:를)?\s*해야|공시\s*권고|공시\s*기준|공시해도/u.test(question);
}

function cite(filing: Base, name: string, row: Proof): ChatSource {
  return {label: `DART ${name} · ${filing.receipt}`, url: row.url, excerpt: row.excerpt};
}

function issuerText(filing: Periodic) {
  return filing.companyId === "hold" ? "종근당홀딩스 연결 공시의 종속회사 종근당" : "종근당";
}

function filingDetails(filing: Filing, includeSubtotal: boolean, distinguishEdition = false): ChatDetail[] {
  if (filing.role === "contract") return [{label: "2023년 최초 계약", text: `${filing.signedOn} ${filing.counterparty}와 체결했습니다. 공시 계약 총액 USD ${money.format(filing.totalUsd)}, 계약금 USD ${money.format(filing.upfrontUsd)}, 조건부 마일스톤 USD ${money.format(filing.conditionalUsd)}입니다. 순매출에 따른 로열티는 별도입니다.`,
    source: cite(filing, "최초 기술수출 계약 금액", filing.terms)}];
  if (filing.role === "invoice") return [
    {label: "자율공시 본문", text: `개발 마일스톤 USD ${money.format(filing.amountUsd)} 수령 예정으로 기재했습니다.`,
      source: cite(filing, "마일스톤 수령 예정 행", filing.expected)},
    {label: "당시 결정·확인일", text: `${filing.invoiceOn}은 청구서 발행일입니다. 이 판본에서 실제 입금일 미확인입니다.`,
      source: cite(filing, "결정·확인일 행", filing.dateRow), alternative: cite(filing, "청구서 발행일 주석", filing.invoiceNote)},
  ];
  const edition = distinguishEdition ? ` · ${filing.receipt}` : "";
  const {upfrontUsd, milestoneUsd} = filing;
  const statedReceipt = cite(filing, "정기보고서 수취금액 행", filing.received);
  return [
    {label: "정기보고서 수취금액 행" + edition,
      text: `${issuerText(filing)} · 기준일 ${filing.periodEnd}. 계약금 USD ${money.format(upfrontUsd)}${milestoneUsd === null
        ? "을 기재했습니다. 이 판본에서 마일스톤 수취액 미확인입니다." : `, 개발 마일스톤 USD ${money.format(milestoneUsd)}를 수취금액에 기재했습니다.`}`,
      source: statedReceipt},
    ...(filing.reportedDate ? [{label: "수취일·환율 주석" + edition,
      text: `정기보고서는 '${filing.reportedDate.excerpt}'로 기재했습니다. 실제 입금일 미확인입니다.`,
      source: cite(filing, "정기보고서 환율 환산 근거", filing.reportedDate)}]
      : milestoneUsd === null ? [] : [{label: "실제 입금일" + edition, text: "이 공시의 수취금액은 확인했습니다. 실제 입금일 미확인입니다."}]),
    ...(includeSubtotal ? [{label: "공개 항목 소계" + edition,
      text: `이 판본에서 확인된 수취액 소계 USD ${money.format(upfrontUsd + (milestoneUsd ?? 0))}. 계약의 다른 수취액은 미확인입니다.`,
      source: statedReceipt}] : []),
  ];
}

export function ckd510FilingDecision(question: string, companies: ChatCompany[], externalCompanies: string[], asOf: string, receipts: string[]):
  {title: string; details: ChatDetail[]} {
  const unknown = (text: string) => ({title: "미확인 · CKD-510 기술수출 원문 범위", details: [{label: "조회 범위", text}]});
  const requestedHoldings = companies.includes("hold");
  const subsidiary = requestedHoldings && /연결|종속\s*회사|자회사/u.test(question) && !companies.includes("kb");
  if (externalCompanies.length || companies.includes("kb") || requestedHoldings && !subsidiary) {
    return unknown("등록된 기술수출 계약은 종근당 건입니다. 요청하신 회사 자체의 동일 계약 원문은 미확인입니다.");
  }
  const company = subsidiary ? "hold" : "ckd";
  const inScope = filings.filter(filing => filing.companyId === company && filing.publishedOn <= asOf);
  const includeSubtotal = /소계|누적\s*(?:수령|수취|받은)/u.test(question);
  if (receipts.length) {
    const exact = inScope.filter(filing => receipts.includes(filing.receipt));
    if (exact.length !== receipts.length || receipts.length > 2) return unknown("지정한 접수의 회사와 공개 여부를 확인해 주세요.");
    if (exact.length === 1) return {title: "CKD-510 · 지정 접수의 실제 공시", details: filingDetails(exact[0], includeSubtotal)};
    if (exact[0].role !== "periodic" || exact[1].role !== "periodic" || exact[0].periodEnd !== exact[1].periodEnd) {
      return unknown("동일 보고기간의 원문 두 건을 지정해 주세요.");
    }
    return {title: "CKD-510 · 지정한 두 판본의 공시", details: [
      ...exact.flatMap(filing => filingDetails(filing, includeSubtotal, true)),
      {label: "주요계약 절 대조", text: exact[0].sha256 === exact[1].sha256 ? "두 판본의 원문 절 해시 일치."
        : "두 판본의 원문 절 해시가 다릅니다. 위의 확인된 행을 기준으로 대조합니다."},
    ]};
  }
  const phases = [...question.matchAll(/(?:(20\d{2})\s*년\s*)?([1-4]\s*분기|반기|상반기|사업\s*보고서|결산)/gu)];
  const [phase] = phases;
  const report = phase?.[2]?.replaceAll(" ", "");
  if (phases.length > 1 || report === "4분기") return unknown("등록된 단일 보고기간이나 접수번호를 지정해 주세요.");
  const phaseEnd = report && (report === "반기" || report === "상반기" || report === "2분기" ? "06-30"
    : report === "1분기" ? "03-31" : report === "3분기" ? "09-30" : "12-31");
  const reports = inScope.filter((filing): filing is Periodic => filing.role === "periodic" &&
    (!phaseEnd || filing.periodEnd.endsWith(phaseEnd) && (!phase?.[1] || filing.periodEnd.startsWith(phase[1]))));
  const newest = reports.at(-1);
  const first = !phase && inScope.find(filing => filing.role === "contract");
  const expected = !phase && inScope.find(filing => filing.role === "invoice");
  const compareInvoice = /대조|전후|청구서|실제|입금/u.test(question);
  if (phase && !newest) return unknown("조회 범위에 해당 기간의 수취금액 원문이 미확인입니다.");
  if (!first && !expected && !newest) return unknown("조회일까지 공개된 기술수출 계약 또는 수취금액 원문은 미확인입니다.");
  const asksFirst = /최초.{0,10}계약|계약.{0,10}총액|조건부.{0,10}마일스톤/u.test(question);
  return {title: "CKD-510 · 계약·청구와 공시 수취금액", details: [
    ...(first && (asksFirst || !newest && !expected) ? filingDetails(first, false) : []),
    ...(expected && (!newest || compareInvoice) ? filingDetails(expected, false) : []),
    ...(newest && (!asksFirst || compareInvoice) ? filingDetails(newest, includeSubtotal) : []),
  ]};
}
