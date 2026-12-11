import {matchesRevisionPublication} from "./revision-query-base.mjs";

const kind = "https://kind.krx.co.kr/external/";
const dartViewer = "https://dart.fss.or.kr/report/viewer.do?rcpNo=";
const dartCorrections = new Map([
  ["20260202800827", "dcmNo=10991189&eleId=0&offset=0&length=0&dtd=HTML"],
  ["20260831001253", "dcmNo=11560937&eleId=1&offset=620&length=3214&dtd=dart4.xsd"],
  ["20260930000336", "dcmNo=11596500&eleId=1&offset=620&length=3792&dtd=dart4.xsd"],
  ["20260930800443", "dcmNo=11596619&eleId=0&offset=0&length=0&dtd=HTML"],
]);

export const kyongboKindVersions: ReadonlyMap<string, string> = new Map([
  ["20240814803549", kind + "2024/08/14/003549/20240814011249/61361.htm"],
  ["20260202800827", kind + "2026/02/02/000827/20260202002418/61361.htm"],
  ["20250612000379", kind + "2025/06/12/000419/20250612001116/11303.htm"],
  ["20250618000387", kind + "2025/06/18/000623/20250618001565/11303.htm"],
  ["20250709000454", kind + "2025/07/09/000560/20250709001494/11303.htm"],
  ["20260831001253", kind + "2026/08/31/000457/20260831001125/11303.htm"],
  ["20260930000336", kind + "2026/09/30/000430/20260930001094/11303.htm"],
  ["20240814803572", kind + "2024/08/14/003572/20240814011328/61361.htm"],
  ["20260202800837", kind + "2026/02/02/000837/20260202002743/61361.htm"],
  ["20250612800448", kind + "2025/06/12/000448/20250612001200/11303.htm"],
  ["20250618800633", kind + "2025/06/18/000633/20250618001597/11303.htm"],
  ["20250709800571", kind + "2025/07/09/000571/20250709001528/11303.htm"],
  ["20260831800474", kind + "2026/08/31/000474/20260831001167/11303.htm"],
  ["20260930800443", kind + "2026/09/30/000443/20260930001131/11303.htm"],
]);

function textDirective(part: string) {
  return encodeURIComponent(part).replace(/[()'-]/g, char => "%" + char.charCodeAt(0).toString(16).toUpperCase());
}

export function kyongboDartCorrectionRow(receipt: string, parts: readonly string[]) {
  const section = dartCorrections.get(receipt);
  if (!section) return;
  return {label: "DART 정정표 행", url: dartViewer + receipt + "&" + section + "#:~:text=" + parts.map(textDirective).join(",")};
}

export function kyongboKindRow(receipt: string, parts: readonly string[], prefix?: string, anchor = "") {
  const document = kyongboKindVersions.get(receipt);
  if (!document) throw new Error(`Unregistered KIND receipt ${receipt}`);
  const directive = (prefix ? textDirective(prefix) + "-," : "") + parts.map(textDirective).join(",");
  return document + "#" + anchor + ":~:text=" + directive;
}

function row(receipt: string, label: string, location: string, parts: readonly string[], excerpt = parts.join(" ")) {
  return {label, location, excerpt, url: kyongboKindRow(receipt, parts)};
}

function correctionRow(receipt: string, label: string, location: string, parts: readonly string[], excerpt?: string) {
  return {...row(receipt, label, location, parts, excerpt), alternative: kyongboDartCorrectionRow(receipt, parts)};
}

function investmentBodyRow(label: string, location: string, parts: readonly [string, string], prefix: string) {
  return {label: "KIND 경보제약 " + label, location: "2026.02.02 · " + location, excerpt: parts.join(" "),
    url: kyongboKindRow(investmentCorrection, parts, prefix, "XFormD1_Form0_Table0")};
}

const investmentOriginal = "20240814803549";
const investmentCorrection = "20260202800827";
const suspensionAugust = "20260831001253";
const suspensionSeptember = "20260930000336";

function suspensionBody(receipt: typeof suspensionAugust | typeof suspensionSeptember, field: string) {
  const section = receipt === suspensionAugust
    ? "dcmNo=11560937&eleId=3&offset=6654&length=5986"
    : "dcmNo=11596500&eleId=3&offset=7207&length=5919";
  return dartViewer + receipt + "&" + section + "&dtd=dart4.xsd#:~:text=" + textDirective(field);
}

export const kbInvestment = {
  original: row(investmentOriginal, "KIND 경보제약 최초본", "2024.08.14 · 본문 2. 투자내역 · 원",
    ["투자금액(원)", "85,460,000,000"]),
  reason: row(investmentCorrection, "KIND 경보제약 정정본", "2026.02.02 · 정정신고 3. 정정사유",
    ["투자금액 변경"]),
  amount: correctionRow(investmentCorrection, "KIND 경보제약 투자금액 정정표", "2026.02.02 · 정정 전 85,460,000,000원 → 정정 후 96,000,000,000원",
    ["2. 투자내역-투자금액(원)", "96,000,000,000"], "2. 투자내역-투자금액(원) 85,460,000,000 96,000,000,000"),
  ratio: correctionRow(investmentCorrection, "KIND 경보제약 자기자본 대비 비율 정정표", "2026.02.02 · 정정 전 59.19% → 정정 후 66.49%",
    ["2. 투자내역-자기자본대비(%)", "66.49"], "2. 투자내역-자기자본대비(%) 59.19 66.49"),
  bodyAmount: investmentBodyRow("투자금액 본문", "본문 2. 투자내역 · 원", ["투자금액(원)", "96,000,000,000"], "2. 투자내역"),
  bodyRatio: investmentBodyRow("자기자본 대비 비율 본문", "본문 2. 투자내역 · %", ["자기자본대비(%)", "66.49"], "144,381,421,229"),
  deadline: investmentBodyRow("투자기간 본문", "본문 4. 투자기간 · 종료일", ["종료일", "2026-12-31"], "2024-08-14"),
};

export const kbSuspension = {
  original: row("20250612000379", "KIND 경보제약 영업정지 최초본", "2025.06.12 · 본문 1. 영업정지 분야",
    ["1. 영업정지 분야", "전문의약품 일부 품목허가취소"]),
  august: correctionRow(suspensionAugust, "KIND 경보제약 8월 정정본", "2026.08.31 · 5. 향후대책 · 정정 후",
    ["당사는 제1심 판결에 대해 항소를 제기하였고", "집행정지를 신청할 예정임."]),
  september: correctionRow(suspensionSeptember, "KIND 경보제약 9월 정정본", "2026.09.30 · 5. 향후대책 · 정정 후",
    ["법원의 집행정지 인용이 결정되어 2026년 9월 30일", "이를 최종 확인하였습니다."]),
  condition: {label: "DART 경보제약 집행정지 종료 조건", location: "20260930000336 · 본문 5. 향후대책 · 주문",
    excerpt: "항소심 본안) 사건의 판결 선고일로부터 30일이 되는 날까지 그 효력을 정지한다.",
    url: suspensionBody(suspensionSeptember, "항소심 본안) 사건의 판결 선고일로부터 30일이 되는 날까지")},
  priorPlan: {label: "DART 경보제약 8월 본문", location: "20260831001253 · 5. 향후대책",
    excerpt: "당사는 제1심 판결에 대해 항소를 제기하였고, 항소심 재판부에 품목허가취소처분에 대한 집행정지를 신청할 예정임.",
    url: suspensionBody(suspensionAugust, "5. 향후대책")},
  updatedPlan: {label: "DART 경보제약 9월 본문", location: "20260930000336 · 5. 향후대책",
    excerpt: "법원의 집행정지 인용이 결정되어 2026년 9월 30일 결정문을 송달받아 이를 최종 확인하였습니다.",
    url: suspensionBody(suspensionSeptember, "5. 향후대책")},
  priorImpact: {label: "DART 경보제약 8월 본문", location: "20260831001253 · 6. 영업정지영향",
    excerpt: "집행정지 신청 및 행정처분 취소 소송을 통해 영업활동 및 유통 업무 피해를 최소하기 위한 대책을 마련 중임.",
    url: suspensionBody(suspensionAugust, "6. 영업정지영향")},
  updatedImpact: {label: "DART 경보제약 9월 본문", location: "20260930000336 · 6. 영업정지영향",
    excerpt: "행정처분 취소 소송을 통해 영업활동 및 유통 업무 피해를 최소하기 위한 대책을 마련 중임.",
    url: suspensionBody(suspensionSeptember, "6. 영업정지영향")},
};

export const kyongboEventPairs = {
  investment: {
    title: "ADC 공장 신규시설투자등",
    rows: [
      {date: "2024-08-14", original: true, direct: "20240814803549", parent: "20240814803572", detail: "투자금액 854.6억 원 · 자기자본 대비 59.19%",
        anchor: ["투자금액(원)", "85,460,000,000"]},
      {date: "2026-02-02", original: false, direct: "20260202800827", parent: "20260202800837", detail: "투자금액 960억 원 · 자기자본 대비 66.49%로 정정",
        anchor: ["2. 투자내역-투자금액(원)", "96,000,000,000"]},
    ],
  },
  suspension: {
    title: "품목허가취소 관련 영업정지",
    rows: [
      {date: "2025-06-12", original: true, direct: "20250612000379", parent: "20250612800448", detail: "일부 품목허가취소 및 대응 예정 공시",
        anchor: ["1. 영업정지 분야", "전문의약품 일부 품목허가취소"]},
      {date: "2025-06-18", original: false, direct: "20250618000387", parent: "20250618800633", detail: "처분 효력의 일시 정지 결정 반영",
        anchor: ["2025년 6월 18일 법원으로부터 품목허가취소처분에 대한 효력을 일시 정지하는 결정을 받았음"]},
      {date: "2025-07-09", original: false, direct: "20250709000454", parent: "20250709800571", detail: "1심 단계 집행정지 인용 반영",
        anchor: ["2025년 7월 9일 법원으로부터 품목허가취소처분에 대한 본 집행정지인용 결정을 받았음."]},
      {date: "2026-08-31", original: false, direct: "20260831001253", parent: "20260831800474", detail: "1심 결과 확인 · 항소 제기 · 집행정지 신청 예정",
        anchor: ["당사는 제1심 판결에 대해 항소를 제기하였고", "집행정지를 신청할 예정임."]},
      {date: "2026-09-30", original: false, direct: "20260930000336", parent: "20260930800443", detail: "항소심 집행정지 인용 · 본안 선고일 + 30일 조건",
        anchor: ["법원의 집행정지 인용이 결정되어 2026년 9월 30일", "이를 최종 확인하였습니다."]},
    ],
  },
} as const;
export type KyongboEvent = keyof typeof kyongboEventPairs;

export function kyongboFilingRows(event: KyongboEvent, through: string, publications: string[] | null = []) {
  return kyongboEventPairs[event].rows.filter(row => row.date <= through && matchesRevisionPublication(row.date, publications));
}

export function kyongboEventIn(question: string): KyongboEvent | undefined {
  const investment = /신규\s*시설\s*투자|ADC\s*공장/iu.test(question);
  const suspension = /영업\s*정지|품목\s*허가\s*취소/u.test(question);
  if (investment !== suspension) return investment ? "investment" : "suspension";
}
