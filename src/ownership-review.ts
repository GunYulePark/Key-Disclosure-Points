import type {ChatCompany, ChatDetail, ChatSource} from "./disclosure-library";
import evidence from "./ownership-review-sources.json";

export const ownershipReviewThrough = evidence.checkedThrough;

export function asksForOwnershipTransferReview(text: string) {
  return /지분|주식|보통주|우선주|특정\s*증권/u.test(text) && /매도|매수|양수|양도|장외\s*거래/u.test(text) &&
    /공시|신고|보고|서식/u.test(text) && /임원|상무|이사|대표|주요\s*주주|최대\s*주주|특별\s*관계|특수\s*관계|계열사|홀딩스|거래계획/u.test(text) &&
    !/자기\s*주식|자사주|신탁\s*계약/u.test(text);
}

const rule = (label: string, url: string): ChatSource => ({label, url});
const fragment = (text: string) => "#:~:text=" + encodeURIComponent(text);
const advance = rule("자본시장법 제173조의3", "https://www.law.go.kr/LSW/lsLinkCommonInfo.do?chrClsCd=010202&lsJoLnkSeq=1033319025");
const advanceDecree = rule("시행령 제200조의3 · 거래기간·규모·예외", "https://www.law.go.kr/LSW/lsInfoR.do?lsiSeq=292487&chrClsCd=010202&efYd=20261209&ancYnChk=0&urlMode=lsInfoP" +
  fragment("제200조의3(임원 등의 특정증권등 거래계획 보고)"));
const sizeRule = rule("금융위 고시 제2026-44호 제9조의5 · 거래규모 산정", "https://www.law.go.kr/LSW/admRulLsInfoR.do?admRulSeq=2100000286662&chrClsCd=010202&joTpYn=Y&languageType=KO" +
  fragment("제9조의5(거래규모 산정방법)"));
const notice = rule("금융위 2024-07-09 안내 · 2024-07-24 시행", "https://www.fsc.go.kr/no010101/82635");
export const ownershipPlanSources = [notice, advanceDecree, sizeRule] as const;
const ownership = rule("자본시장법 제173조", "https://www.law.go.kr/LSW/lsLinkCommonInfo.do?chrClsCd=010202&lsJoLnkSeq=1033310385");
const ownershipDecree = rule("시행령 제200조 제4·5항 · 변동일과 경미한 변동", "https://www.law.go.kr/법령/자본시장과금융투자업에관한법률시행령/제200조");
const largeHolding = rule("자본시장법 제147조 제1·4항", "https://www.law.go.kr/lsLinkCommonInfo.do?chrClsCd=010202&lsJoLnkSeq=1032039837");
const holdingDecree = rule("시행령 제153조 제3항 · 장외 보고기준일", "https://www.law.go.kr/lsLinkCommonInfo.do?chrClsCd=010202&lsJoLnkSeq=1033690103");
const issuerRegister = rule("유가증권시장 상장규정 제83조", "https://law.krx.co.kr/las/LawBon.jsp?lawid=000015");
const acquisition = rule("유가증권시장 공시·상장 업무해설서 · 타법인 주식 취득 결정", "https://kind.krx.co.kr/external/dst/reference/10827/%EC%9C%A0%EA%B0%80%EC%A6%9D%EA%B6%8C%EC%8B%9C%EC%9E%A5%20%EA%B3%B5%EC%8B%9C_%EC%83%81%EC%9E%A5%20%EC%97%85%EB%AC%B4%ED%95%B4%EC%84%A4%EC%84%9C.pdf#page=31");
const assetReport = rule("자본시장법 시행령 제171조 제2항 제5호", "https://law.go.kr/lsLinkCommonInfo.do?lspttninfSeq=62197");
const boardApproval = rule("상법 제398조 · 이사 등과 회사 간 거래", "https://www.law.go.kr/LSW/lsLinkCommonInfo.do?chrClsCd=010202&lsJoLnkSeq=1028615911");
const insideInformation = rule("자본시장법 제172조~제174조 · 금융위 유의사항", "https://www.fsc.go.kr/no010101/86910");

type EvidenceKey = keyof typeof evidence.rows;

export function reviewOwnershipTransfer({text, companies, outside, asOf, receipts}: {
  text: string; companies: readonly ChatCompany[]; outside: boolean; asOf: string; receipts: readonly string[];
}) {
  const title = "임원·주요주주 주식 양수도 공시 검토";
  const caseScope = !outside && companies.includes("ckd") && !companies.includes("kb");
  const namedSeller = caseScope && /이\s*주\s*원/u.test(text);
  const holdingsBuyer = caseScope && companies.includes("hold") &&
    /종근당\s*홀딩스\s*(?:[)）]\s*)?(?:에게|에(?!서)|로|(?:가|는)\s*[^.!?]{0,25}(?:매수|취득|양수))/u.test(text);
  const registered = new Set<EvidenceKey>(["planExample", "saleExample", "acquisitionExample"]);
  if (namedSeller) {
    registered.add("priorSeller");
    registered.add("periodicRole");
    registered.add("collateral");
    registered.add("issuerRegister");
  }
  if (holdingsBuyer) {
    registered.add("priorBuyer");
    registered.add("jointReport");
  }
  function filed(key: EvidenceKey, label: string, explanation: string): ChatDetail[] {
    const row = evidence.rows[key];
    const dart = "dartReceipt" in row ? row.dartReceipt : undefined;
    const primary = receipts.includes(row.receipt) || !receipts.length;
    if (!registered.has(key) || row.publishedOn > asOf || !primary && (!dart || !receipts.includes(dart))) return [];
    if (!primary && !("alternative" in row)) return [{label, text: "미확인 · 지정된 DART 접수의 행 링크는 확인되지 않았습니다."}];
    return [{label, text: explanation, source: primary ? row.source : "alternative" in row ? row.alternative : undefined,
      alternative: !receipts.length && "alternative" in row ? row.alternative : undefined}];
  }

  const publicFacts = [
    ...filed("priorSeller", "매도인 · 종근당 과거 소유상황", "10월 8일 공개한 제173조 보고서에서 10월 2일 수증으로 204,813주에서 733,620주(5.32%)가 된 것을 확인했습니다. 직전 보고 수량 참고값이며 실제 양도 수량과 거래일 보유량은 미확인입니다."),
    ...filed("periodicRole", "매도인 · 임원과 보고 기준일", "11월 16일 공개된 정정 3분기보고서의 VIII.1은 9월 30일 기준 미등기 상무 및 204,813주를 기재합니다. 10월 2일 변동은 10월 8일 소유상황보고서에서 확인합니다."),
    ...filed("priorBuyer", "매수인 · 종근당홀딩스 과거 신고", "종근당홀딩스가 종근당의 10% 이상 주요주주로서 직접 낸 신고입니다. 장내매수 행은 수량, 단가, 직전 및 변동 후 주식을 작성하는 예시입니다."),
    ...filed("jointReport", "5% 보고 · 종근당홀딩스의 대표보고", "10월 8일 공시에서 종근당홀딩스가 종근당 주식의 최대주주이자 대표보고자로 보고했습니다. 새 거래일에 연명 범위, 합산 수량, 보유 목적과 주요계약의 변경을 다시 확인합니다."),
    ...filed("collateral", "서명 전 · 주식담보 확인", "공개 이력에 94,044주의 담보계약과 2026년 12월 21일까지의 계약기간이 있습니다. 담보 해제·연장 및 양도 가능 수량은 미확인입니다."),
  ];
  if (asOf < "2026-12-09") return {title, details: [
    {label:"조회 시점의 적용 규정", text:"미확인 · 이 검토에는 2026-12-09 시행 법령의 대조 결과를 사용합니다. 해당 기준일의 규정 판본은 별도 확인이 필요합니다."},
    ...publicFacts,
  ]};
  const procedures: ChatDetail[] = [
    {label:"가장 먼저 · 양쪽의 30일 전 보고", text:"매도인과 매수인이 각각 발행회사의 임원·주요주주에 해당하는지 확인합니다. 거래 개시일 기준 과거 6개월과 예정분을 당사자별로 합산해 특정증권등 총수량의 1% 이상 또는 50억원 이상이면 원칙적으로 개시일 30일 전까지 거래계획을 보고합니다. 규모 면제는 각 당사자의 수량과 금액이 모두 기준 미만일 때 검토합니다. 거래유형·보고자 예외도 확인합니다.", source:advance, alternative:advanceDecree},
    {label:"합산 범위와 시행 안내", text:"1%의 분모는 고시 제9조의5 제2항의 특정증권등 총수량입니다. 자기주식을 포함한 발행주식과 규정에 따라 환산한 수량을 대조합니다. 장외계약의 구속력 발생일과 결제 예정일이 다르면 사전보고에 적용할 거래 개시일을 계약 서명 전에 확인합니다. 월만 정해졌으면 개시일과 30일 전 제출일은 미확인입니다.", source:notice, alternative:sizeRule},
    {label:"거래 후 · 매도인과 매수인 각각", text:"제173조 대상자는 각자 소유상황 변동보고를 합니다. 장외매도는 대금 수령일과 주식 인도일 중 빠른 날, 장외매수는 대금 지급일과 주식 인수일 중 빠른 날이 기준입니다. 토요일·공휴일·근로자의 날을 제외해 5일 이내로 계산합니다. 경미한 변동은 규정에 따라 산정한 수량이 1천주 미만이고 금액도 1천만원 미만일 때 검토합니다.", source:ownership, alternative:ownershipDecree},
    {label:"별도 · 대량보유 5% 보고", text:"대표보고자와 특별관계자 합산기준으로 최초 5%, 직전 보고 대비 1%포인트 이상 변동, 보유 목적 또는 주요계약의 변경을 확인합니다. 같은 연명집단 안에서 주식이 이동하고 합산 보유가 그대로라도 구성원, 보유형태, 계약 변동을 별도로 확인합니다. 장외취득의 보고기준일은 의무 발생 시 계약체결일이 될 수 있어 결제까지 기다리면 기한을 놓칠 수 있습니다.", source:largeHolding, alternative:holdingDecree},
    {label:"발행회사 · 최대주주등 소유주식변동", text:"최대주주와 특수관계인의 소유 변동을 대조하고 지체 없이 제출할 신고를 준비합니다. 동일한 변동의 제147조 또는 제173조 보고가 사유 발생일부터 2일 이내 이행된 경우에는 거래소 규정상 생략 가능 여부를 확인합니다. 매도·매수 두 행이 모두 포괄되는지도 확인합니다.", source:issuerRegister},
    {label:"매수회사 · 취득결정 수시공시와 주요사항보고", text:"타법인 주식 취득 결정은 코스피 자기자본 5%(대규모법인은 2.5%) 기준과 사유 발생 당일 신고를 검토합니다. 기존 주식의 양수는 중요 자산 양수 요건도 따로 검토합니다. 원칙상 장부가액과 거래금액 중 큰 금액을 최근 사업연도말 자산총액 10% 기준과 비교하고 적용 재무제표와 예외를 확인합니다.", source:acquisition, alternative:assetReport},
    {label:"거래 전 · 이해관계와 내부통제", text:"매수회사 이사·주요주주와 매도인의 관계가 상법 제398조 범위에 드는지 확인합니다. 해당하면 중요사실을 공개하고 이사 3분의 2 이상 사전 승인 및 가격·절차의 공정성을 확인합니다. 양쪽의 미공개중요정보 이용 금지, 단기매매차익, 사내 거래 제한도 함께 점검합니다.", source:boardApproval, alternative:insideInformation},
  ];
  const drafts: ChatDetail[] = [
    {label:"초안 1 · 특정증권등 거래계획보고서", text:"보고자 [매도인 또는 매수인별 작성] · 발행회사 [주식 발행 회사] · 거래목적 [실제 목적] · 거래방법 [장외매도(-) 또는 장외매수(+)] · 보통주 [수량]주 · 예상 단가 [단가]원 · 예상 금액 [총액]원 · 거래기간 [개시일]~[종료일, 30일 이내] · 제출 시/완료 예상 소유 수량 [전]주/[후]주."},
    ...filed("planExample", "초안 1 근거 · 타사 작성 선례", "거래계획 보고서의 개시·종료와 장외매도, 주식 수·단가·금액이 나오는 행입니다."),
    {label:"초안 2 · 특정증권등 소유상황보고서 3.다", text:"[매도인] 장외매도(-) / [변동일] / 보통주 / [거래 전]주 / -[수량]주 / [거래 후]주 / [단가]원 / 비고 매수인 [법인명]. [매수인] 장외매수(+) / [변동일] / 보통주 / [거래 전]주 / +[수량]주 / [거래 후]주 / [단가]원 / 비고 매도인 [성명]."},
    ...filed("saleExample", "초안 2 근거 · 타사 장외매도 선례", "장외매도 변동 수량의 부호, 실제 단가, 비고의 매수인 표기 행입니다."),
    {label:"초안 3 · 대량보유상황보고서 일반서식", text:"보고구분 [신규/변동/변경] · 보고사유 [확인된 의무 발생 사유] · 보고의무발생일 [해당 기준일] · 직전/이번 합산 [수량·비율] · 특별관계자별 세부변동 [각 수량] · 주요계약 [계약 당사자·계약일·대상 수량·조건] · 취득자금 [확인된 조성 내역]. 해당 시 작성합니다."},
    {label:"초안 4 · 최대주주등 소유주식변동신고서", text:"4. 개인별 세부변동사항에 [매도인] 장외매도(-)와 [매수인] 장외매수(+)를 각 행에 기재합니다. 각 행에 변경일·종류·변경 전/증감/변경 후 수량을 넣고 5. 총괄현황과 대조합니다."},
    ...filed("issuerRegister", "초안 4 근거 · 종근당의 실제 신고 위치", "종근당 신고서의 4. 개인별 세부변동사항 행입니다. 해당 원문의 변동 원인은 수증입니다."),
    {label:"초안 5 · 타법인 주식 및 출자증권 취득결정", text:"발행회사 [회사명] · 취득수량 [수량]주 · 취득금액 [총액]원 · 자기자본 [적용 금액]원 · 자기자본대비 [비율]% · 취득 후 [수량]주/[지분율]% · 방법 [계약에 따른 장외매수] · 목적 [확인된 목적] · 예정일 [결제 예정일] · 결정일 [결의·결정일] · 기타 [거래상대방·선행조건·가격 산정·관련 공시]. 해당 시 작성합니다."},
    ...filed("acquisitionExample", "초안 5 근거 · 타사 취득결정 본문", "정정표 아래 본문 2. 취득내역의 자기자본 행입니다. 같은 표에서 금액·비율·대규모법인 적용 여부를 대조할 수 있습니다."),
  ];
  const missing: ChatDetail = {label:"미확인 · 제출 일정 확정에 필요한 항목", text:"발행회사와 실제 매매 방식, 수량·단가·총액, 구속력 있는 계약일, 최초 지급일과 주식 인도일, 두 당사자의 과거 6개월 거래, 현재 보유·담보, 최신 합산 지분과 주요계약, 매수회사 이사회 승인 및 적용 재무수치가 필요합니다. 실제 제출 여부와 기한은 이 자료를 대조한 뒤 확정합니다."};
  const unmatched = receipts.length > 0 && ![...publicFacts,...drafts].some(item => item.source?.xpath);
  const details: ChatDetail[] = [
    {label:"검토 범위", text:outside ? "해당 회사의 역할과 실제 거래 조건은 미확인입니다. 공통 규정과 공개 서식 예시를 제공합니다."
      : "상장회사 보통주를 당사자 간 계약으로 매매한다고 가정했습니다. 거래계획의 공개·접수 여부는 미확인입니다."},
    ...procedures, ...publicFacts, ...drafts, missing,
  ];
  if (unmatched) details.splice(1,0,{label:"지정 접수", text:"미확인 · 조회 기준일과 회사 범위에서 지정 접수의 인용 행이 확인되지 않았습니다."});
  if (asOf > ownershipReviewThrough) details.splice(1,0,{label:"공개 원문 확인 범위", text:`${ownershipReviewThrough}까지 확인했습니다. 이후 새로 공개된 법령·공시와 실제 계약은 미확인입니다.`});
  return {title, details};
}
