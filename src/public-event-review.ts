import catalog from "./public-disclosure-events.json";
import {disclosureCompanyNames} from "./disclosure-query-base.mjs";
import {matchesRevisionPublication, revisionPublicationScope} from "./revision-query-base.mjs";
import type {ChatCompany, ChatDetail} from "./disclosure-library";

const topics = {
  investment_rumor: {title:"시흥 배곧 투자 해명", match:/풍문|보도.{0,10}해명/u,
    context:/시흥|배곧/u, fields:["scale","land","redisclosure","uncertain"]},
  facility_investment: {title:"시흥 배곧 신규시설투자", match:/투자|시설/u,
    context:/시흥|배곧/u, fields:["reporter","project","amount","start","end","caveat"]},
  regulatory_milestone: {title:"CKD-339 공시의 신청·승인 단계", match:/ckd\s*-?\s*339/iu,
    context:/신청|승인|품목허가|사실확인/u, fields:["reporter","milestone","applicationDate","approvalDate","confirmDate","confirmationWording"]},
  contract_termination: {title:"판매·공급계약 해지", match:/계약.{0,14}해지|해지.{0,12}계약/u,
    context:/판매|공급|원료|해지금액|해지액|상대방/u, fields:["reporter","party","amount","reason","noticeDate","calculation"]},
  debt_offering: {title:"회사채 발행조건과 발행실적", match:/회사채|채무증권|증권발행실적|무보증\s*사채/u,
    context:/이자율|금리|발행|납입|상장/u, fields:["amount41","amount42","coupon41","coupon42","issued41","issued42","payment41","payment42","listed"]},
  value_plan: {title:"기업가치 제고 계획 공시", match:/기업\s*가치\s*제고/u,
    context:/계획|공시|목표|첨부/u, fields:["objectives","attachment","forward"]},
  director_change: {title:"독립·사외이사 선임 신고", match:/사외이사|독립이사/u,
    context:/신규|재선임|변경|임기|총수|비율|구성/u, fields:["appointment","totalBefore","outsideBefore","ratioBefore","totalAfter","outsideAfter","ratioAfter"]},
  provisional_results: {title:"분기 영업 잠정실적", match:/잠정\s*실적|영업\s*\(?잠정|공정공시/u,
    context:/영업이익|실적|증감률/u, fields:["unit","warning"]},
};
type Topic = keyof typeof topics;
type Filing = (typeof catalog.filings)[number];
const byReceipt = new Map(catalog.filings.map(filing => [filing.receipt, filing]));
export const publicEventCheckedThrough = catalog.checkedThrough;

export function publicEventLookup(text: string, receipts: string[]) {
  const talkedAbout = (Object.keys(topics) as Topic[]).find(topic => {
    const patterns = topics[topic];
    return patterns.match.test(text) && patterns.context.test(text);
  });
  const exact = receipts.flatMap(receipt => (byReceipt.get(receipt)?.topic as Topic | undefined) ?? []);
  if (!talkedAbout && (!exact.length || /배당\s*기준일|자기\s*주식|교환\s*사채|영문\s*공시|2\s*조/u.test(text))) return;
  if (talkedAbout === "facility_investment" && /공시\s*(?:기준|의무)|대규모\s*법인/u.test(text) && !exact.length) return;
  const topic = talkedAbout ?? exact[0];
  return {topic, text, publicationDates:revisionPublicationScope(text)};
}

type Lookup = NonNullable<ReturnType<typeof publicEventLookup>>;

function selectedFields(filing: Filing, {text, topic}: Lookup) {
  const keys = new Set(topics[topic].fields);
  if (topic === "facility_investment") {
    if (/자기\s*자본|비율/u.test(text)) { keys.add("equity"); keys.add("equityRatio"); }
    if (/이사회|결의/u.test(text)) keys.add("boardDate");
    if (/토지/u.test(text)) keys.add("landScope");
  }
  if (topic === "provisional_results") {
    const measures = [...(/매출/u.test(text) ? ["sales"] : []), ...(/순이익|순손익|순익|당기손익/u.test(text) ? ["netIncome"] : [])];
    if (!measures.length || /영업\s*이익/u.test(text)) measures.push("profit");
    const cumulative = /누계|누적/u.test(text);
    const current = !cumulative || /당해|당기\s*실적|3\s*개월|각각|나란히/u.test(text);
    if (current) { keys.add("period"); for (const measure of measures) keys.add(measure); }
    if (cumulative) { keys.add("cumulativePeriod"); for (const measure of measures) keys.add(measure + "Cumulative"); }
  }
  const series = topic === "debt_offering" ? bondSeries(text).map(([major,minor]) => major + minor) : [];
  return filing.rows.filter(row => keys.has(row.key) &&
    (!series.length || !/\d$/u.test(row.key) || series.some(number => row.key.endsWith(number))));
}

function displayValue(filing: Filing, row: Filing["rows"][number]) {
  if (filing.topic === "provisional_results" && /^(sales|profit|netIncome)(Cumulative)?$/u.test(row.key)) {
    const [amount, yearOverYear, change] = row.value.split(" · ");
    const comparison = yearOverYear === "-" ? change === "-" ? "증감률 미기재" : change :
      `${yearOverYear.startsWith("-") || yearOverYear.startsWith("+") ? yearOverYear : "+" + yearOverYear}%`;
    return `${amount}백만원 · 전년 동기 대비 ${comparison}`;
  }
  if (row.label.endsWith("(원)")) return row.value + "원";
  if (row.label.endsWith("(명)")) return row.value + "명";
  if (row.label.endsWith("(%)")) return row.value + "%";
  return row.value;
}

function followUp(lookup: Lookup, filings: Filing[]): ChatDetail[] {
  const text = lookup.text;
  switch (lookup.topic) {
    case "investment_rumor":
      return [{label:"시설 투자 확정 여부",text:"이 해명 공시에서는 구체적인 시설 투자계획이 미확정입니다."}];
    case "facility_investment":
      return /준공|완공|실제\s*(?:종료|착공)/u.test(text) ? [{label:"실제 준공일",text:"공시의 투자 종료일은 예정일입니다. 실제 준공일은 미확인입니다."}] : [];
    case "regulatory_milestone":
      return [...(filings.some(row => row.role === "approval") ? [{label:"승인 판본의 사실확인일",text:"승인 제목과 완료일을 확인했습니다. 사실확인일 설명에는 신청을 확인한 날짜라고 기재돼 있어 날짜 설명의 정정 여부는 미확인입니다."}]
        : /승인|완료/u.test(text) ? [{label:"임상시험계획 승인 완료",text:"조회 범위에서 확인한 자료는 신청 단계입니다. 승인 완료는 미확인입니다."}] : []),
      ...(/품목허가/u.test(text) ? [{label:"국내 품목허가",text:"공시의 임상시험계획과 구분합니다. 국내 품목허가 승인 여부는 미확인입니다."}] : [])];
    case "contract_termination":
      return /손실|배상|위약|확정/u.test(text) ? [{label:"손해배상과 실제 회계 손실",text:"해지금액은 공시상 계약 미이행 잔액입니다. 손해배상과 실제 확정 손실은 미확인입니다."}] : [];
    case "debt_offering":
      return /납입|상장|발행실적/u.test(text) && !filings.some(row => row.role === "issued") ?
        [{label:"실제 발행과 상장",text:"조회 범위에서 증권발행실적보고서 원문은 미확인입니다."}] : [];
    case "value_plan":
      return /완공|완료|확정/u.test(text) ? [{label:"실제 완공 여부",text:"공시는 완공 목표를 기재했습니다. 실제 완공은 미확인입니다."}] : [];
    case "provisional_results":
      return [{label:"확정 실적",text:"공정공시의 당해실적은 외부감사인의 검토를 받기 전 잠정치입니다. 확정 실적은 이 공시에서 미확인입니다."}];
    case "director_change":
      return [];
  }
}

function bondSeries(text: string) {
  return [...text.matchAll(/(?:제\s*)?(\d+)\s*[-–－]\s*(\d+)\s*회/gu)].map(([,major,minor]) => [major,minor]);
}

export function publicEventDetails(lookup: Lookup, companies: ChatCompany[], receipts: string[], asOf: string,
  requestedYear: string, requestedPeriods: string[], reportEnds: string[]) {
  const {topic, text} = lookup;
  const directOnly = /직접\s*(?:공시|제출)/u.test(text) && !/비교|각각|나란히/u.test(text);
  const namedSeries = topic === "debt_offering" ? bondSeries(text).map(([major]) => major) : [];
  const termsOnly = topic === "debt_offering" && /발행\s*조건\s*확정/u.test(text) && !/실적|납입|상장/u.test(text);
  const quarters: Record<string,string> = {"03-31":"1분기","06-30":"반기","09-30":"3분기","12-31":"사업"};
  const candidates = catalog.filings.filter(filing => filing.topic === topic && filing.publishedOn <= asOf &&
      matchesRevisionPublication(filing.publishedOn,lookup.publicationDates) &&
      (!companies.length || companies.includes(filing.issuer as ChatCompany)) &&
      (!receipts.length || receipts.includes(filing.receipt)) && (!directOnly || filing.issuer === filing.subject) &&
      (!requestedYear || (filing.periodEnd ?? filing.publishedOn).startsWith(requestedYear + "-")) &&
      (!namedSeries.length || namedSeries.includes(filing.series ?? "")) &&
      (!termsOnly || filing.role === "terms") &&
      (!filing.periodEnd || !requestedPeriods.length || requestedPeriods.includes(quarters[filing.periodEnd.slice(5)])) &&
      (!reportEnds.length || !!filing.periodEnd && reportEnds.includes(filing.periodEnd)));
  const filings = topic === "provisional_results" && !receipts.length && /최신|가장\s*최근/u.test(text)
    ? candidates.filter(filing => !candidates.some(other => other.issuer === filing.issuer && other.publishedOn > filing.publishedOn))
    : candidates;
  if (!filings.length) return {title:"미확인 · 지정 범위의 원문",details:[{label:"제출회사·접수·조회일",
    text:"이 범위에서 요청한 항목을 확인할 수 있는 공시 원문 행이 없습니다."}]};

  const details: ChatDetail[] = [];
  for (const filing of filings) {
    const issuer = disclosureCompanyNames[filing.issuer as ChatCompany];
    const subject = disclosureCompanyNames[filing.subject as ChatCompany];
    details.push({label:`${issuer} · ${filing.title}`, text:`${filing.publishedOn} 공개 · 접수번호 ${filing.receipt} · ` +
      (issuer === subject ? `${issuer} 직접 제출` : `자회사 ${subject}의 주요경영사항`)});
    for (const row of selectedFields(filing,lookup)) details.push({label:filings.length > 1 ? `${issuer} · ${row.label}` : row.label,
      text:displayValue(filing,row),source:row.source});
  }
  for (const company of companies.filter(company => !filings.some(filing => filing.issuer === company))) {
    details.push({label:`${disclosureCompanyNames[company]}의 원문`,text:"지정 범위에서 제출본의 근거는 미확인입니다."});
  }
  details.push(...followUp(lookup, filings));
  return {title:topics[topic].title, details};
}
