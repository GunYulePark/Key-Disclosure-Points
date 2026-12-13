import raw from "./treasury-transition-evidence.json";
import {treasuryExerciseDetails, treasuryExerciseEvidence} from "./treasury-exercise";
import {treasuryRatioOriginals} from "./treasury-ratio";
import {groupAssetCompanies} from "./group-assets";
import {treasuryProcedureQuestion} from "./treasury-procedure";
import type {ChatCompany, ChatDetail, ChatSource} from "./disclosure-library";

type Proof = {url: string; excerpt: string};
type Periodic = {companyId: string; receipt: string; publishedOn: string; periodEnd: string; version: string; shares: number;
  holdings: (Proof & {class: string; shares: number; limit: string})[]; statement?: Proof & {field: string}};
type Historical = {companyId: string; receipt: string; role: string; publishedOn: string; source: Proof; note?: Proof; quantity?: Proof;
  paidOn?: string; shares?: number; endOn?: string; disposalLabel?: string};
const periodic: Periodic[] = raw.periodic;
const historical: Historical[] = raw.historical;
const quantity = new Intl.NumberFormat("ko-KR");
const effective = "2026-03-06";
export const treasuryTransitionThrough = raw.checkedThrough;

const lawBase = "https://www.law.go.kr/LSW/lsInfoR.do?ancYnChk=0&chrClsCd=010202&efYd=20260910&lsiSeq=273629";
const guidePdf = "https://www.immigration.go.kr/bbs/moj/182/491790/download.do";
export const treasuryTransitionSources = {
  bill: {label: "법무부 국회 본회의 의결 안내 · 2026.02.25", url: "https://www.immigration.go.kr/bbs/moj/182/491049/download.do#page=1"},
  law: {label: "상법 제341조의4 · 법률 제21448호", url: lawBase + "#:~:text=" + encodeURIComponent("제341조의4(자기주식의 소각의무 등)")},
  transition: {label: "법률 제21448호 부칙 제2조 제1항 제1호 나목",
    url: lawBase + "#:~:text=" + encodeURIComponent("채권이 소멸된 날 또는 교환ㆍ상환 기간이 도과한 날")},
  guide: {label: "법무부 개정 상법 길라잡이 · PDF 17쪽", url: guidePdf + "#page=17"},
  report: {label: "금감원 작성기준 공지 · 2026.06.30", url: "https://dart.fss.or.kr/info/selectGuide.do?seqno=444"},
  form: {label: "금감원 작성기준 제3-4-2조 신구대조 · PDF 7쪽",
    url: "https://www.fss.or.kr/fss/cmmn/file/fileDown.do?atchFileId=9aca93e00afc41eca6b564f4c1f58804&fileSn=3#page=7"},
} satisfies Record<string, ChatSource>;

export function asksForTreasuryTransition(question: string) {
  return treasuryProcedureQuestion(question).length > 0 || /자기\s*주식|자사주|교환\s*사채|\beb\b/iu.test(question) &&
    /소각\s*(?:기한|의무|언제)|언제.{0,10}소각|부칙|경과\s*조치|기산점|실제\s*처분(?:일|시점)/u.test(question);
}

export function treasuryTransitionRule(asOf: string): ChatDetail[] {
  const {bill, law, transition, guide, report, form} = treasuryTransitionSources;
  if (asOf < effective) return [{label: "당시 법률", text: "2026년 개정 상법의 공포·시행 전입니다. 해당 개정에 따른 회사별 소각기한은 이 조회일에 미확인입니다.",
    source: asOf >= "2026-02-25" ? bill : undefined}];
  return [{label: "소각·보유처분의 기준", text: "2026년 3월 6일 개정 상법 시행. 새 취득분의 원칙은 취득일부터 1년 이내 소각입니다. 법정 예외로 보유·처분하는 경우 매년 주주총회에서 계획을 승인받습니다.", source: law},
    {label: "시행 전 발행한 교환사채와 관련된 주식", text: "기존 직접취득 주식에 부칙 요건이 해당하면 시행 후 확인된 채권 소멸일 또는 교환·상환 기간 도과일로부터 1년 이내가 기준입니다. 시행 당시 보유 상태와 관련 사채 조건을 확인해야 합니다.",
      source: transition, alternative: asOf >= "2026-03-11" ? guide : undefined},
    ...(asOf >= "2026-06-30" ? [{label: "반기·사업 공시 서식", text: "6월 30일 금감원 개정 서식은 시행 전 발행 교환사채의 미교환 자기주식을 보유현황에 별도의 행으로 기재하도록 안내합니다. 보고서 첨부와 보유처분계획서 조건도 확인합니다.",
      source: report, alternative: form}] : [])];
}

function sourceFor(receipt: string, label: string, row: Proof): ChatSource {
  return {label: `DART ${label} · ${receipt}`, url: row.url, excerpt: row.excerpt};
}

function historicalDetail(filing: Historical): ChatDetail {
  if (filing.role === "decision") return {label: "발행 결정의 교환 조건",
    text: `${filing.publishedOn} 공시. 교환대상 ${quantity.format(filing.shares!)}주. 공시에 기재된 교환청구 종료 예정일 ${filing.endOn}.`,
    source: sourceFor(filing.receipt, "발행 결정 교환청구기간", filing.source),
    alternative: filing.quantity && sourceFor(filing.receipt, "발행 결정 교환대상 주식수", filing.quantity)};
  if (filing.role === "issuance") return {label: "2025년 교환사채 납입 완료", text: `${filing.paidOn} 납입을 공시했습니다.`,
    source: sourceFor(filing.receipt, "발행결과 납입일", filing.source)};
  return {label: "2025년 자기주식처분결과 공시",
    text: `처분내용 행의 ${filing.disposalLabel} · 보통주 ${quantity.format(filing.shares!)}주. ${filing.note
      ? "보고서는 교환을 간주해 작성했으며 실제 처분은 교환청구 시점에 확정된다고 기재했습니다. " : ""}실제 처분일과 실제 소각일은 미확인입니다.`,
    source: sourceFor(filing.receipt, "처분내용 수량 행", filing.source),
    alternative: filing.note && sourceFor(filing.receipt, "실제 처분 시점 주석", filing.note)};
}

function periodicDetails(company: ChatCompany, filing: Periodic, asOf: string): ChatDetail[] {
  const stock = filing.statement;
  if (stock?.field === "stock_absent") return [{label: "공시에 적힌 보유 상태",
    text: `${filing.periodEnd} 기준 자기주식 항목에 ‘해당사항 없습니다’로 기재했습니다. 공개 범위에서 적용할 개별 사채·소각기한은 미확인입니다.`,
    source: sourceFor(filing.receipt, "자기주식 미보유 문구", stock)}];
  if (!filing.holdings.length) return [{label: "소각기한 표",
    text: stock ? "상세 보유현황을 생략한 판본입니다. 소각기한은 미확인입니다." : "이 제출본의 상세 소각기한은 미확인입니다.",
    source: stock && sourceFor(filing.receipt, "상세표 생략 문구", stock)}];
  const limits = [...new Set(filing.holdings.map(row => row.limit))];
  const terms = treasuryExerciseEvidence(company, [filing.receipt], [], "", asOf, false);
  const dates = treasuryExerciseDetails(terms).slice(0, 2);
  const deem = treasuryRatioOriginals(filing.receipt)?.stock_deemed_ratio;
  return [
    {label: "정기보고서 보유현황", text: `${filing.periodEnd} 기준 보통주 ${quantity.format(filing.shares)}주. 소각기한 열 ${limits.join(" · ")}. 정확한 월일은 미확인입니다.`},
    ...filing.holdings.map(row => ({label: `소각기한 · ${row.class}`, text: `${quantity.format(row.shares)}주 · ${row.limit}`,
      source: sourceFor(filing.receipt, `${row.class} 보유현황 행`, row)})),
    ...dates,
    ...(terms.length === 2 && terms[0].text !== terms[1].text ? [{label: "교환권 기간 대조", text: "두 주석의 종료일이 다릅니다. 이 판본에서 확정 종료일은 미확인입니다."}] : []),
    ...(deem ? [{label: "처분간주 주석", text: "발행일에 처분한 것으로 본 주석의 기재입니다. 실제 처분일은 미확인입니다.", source: sourceFor(filing.receipt, "처분간주 주석", deem)}] : []),
  ];
}

export function treasuryTransitionReview(company: ChatCompany, asOf: string, {
  periodEnd, receipt, correction = false, initial = false, latest = false,
}: {periodEnd?: string; receipt?: string; correction?: boolean; initial?: boolean; latest?: boolean} = {}) {
  const history = historical.filter(record => record.companyId === company && record.publishedOn <= asOf);
  const reports = periodic.filter(filing => filing.companyId === company && filing.publishedOn <= asOf && (!periodEnd || filing.periodEnd === periodEnd));
  if (receipt) {
    const event = !periodEnd && history.find(record => record.receipt === receipt);
    const filed = reports.find(record => record.receipt === receipt);
    return {details: event ? [historicalDetail(event), ...(event.role === "disposition" ? [] : [{label: "실제 소각", text: "소각기한의 확정 월일과 실제 소각 여부는 지정한 공시에서 미확인입니다."}])]
      : filed ? periodicDetails(company, filed, asOf)
      : [{label: "접수 확인", text: "미확인 · 지정 회사·접수·보고기간·조회일에서 확인한 원문이 없습니다."}]};
  }
  const current = reports.filter(row => (!correction || row.version === "correction") && (!initial || row.version === "initial"))
    .sort((left, right) => right.periodEnd.localeCompare(left.periodEnd) || right.receipt.localeCompare(left.receipt));
  const filing = current[0];
  const sameDate = filing ? current.filter(row => row.version === "correction" &&
    row.publishedOn === filing.publishedOn && row.periodEnd === filing.periodEnd) : [];
  if (!latest && sameDate.length > 1) return {details: [], receiptChoices: sameDate.map(({receipt, publishedOn}) => ({receipt, publishedOn})).reverse()};
  return {details: [
    ...history.map(historicalDetail),
    ...(filing ? periodicDetails(company, filing, asOf) : [{label: `${groupAssetCompanies[company]} 소각기한`, text: "미확인 · 해당 조회일과 보고기간의 소각기한 원문이 없습니다."}]),
    ...(filing?.holdings.length ? [{label: "담당자 확인", text: "미교환 잔량, 채권 소멸 또는 실제 기간 도과 시점, 이사회·주총 승인과 소각 이행을 대사합니다. 실제 소각일과 확정 소각기한의 월일은 미확인입니다."}] : []),
  ]};
}
