const kind = "https://kind.krx.co.kr/external/";

export const kbKindVersions: ReadonlyMap<string, string> = new Map([
  ["20240814803549", kind + "2024/08/14/003549/20240814011249/61361.htm"],
  ["20260202800827", kind + "2026/02/02/000827/20260202002418/61361.htm"],
  ["20250612000379", kind + "2025/06/12/000419/20250612001116/11303.htm"],
  ["20250618000387", kind + "2025/06/18/000623/20250618001565/11303.htm"],
  ["20250709000454", kind + "2025/07/09/000560/20250709001494/11303.htm"],
  ["20260831001253", kind + "2026/08/31/000457/20260831001125/11303.htm"],
  ["20260930000336", kind + "2026/09/30/000430/20260930001094/11303.htm"],
]);

function textDirective(part: string) {
  return encodeURIComponent(part).replace(/[()'-]/g, char => "%" + char.charCodeAt(0).toString(16).toUpperCase());
}

export function kbKindRow(receipt: string, parts: readonly string[], prefix?: string, anchor = "") {
  const document = kbKindVersions.get(receipt);
  if (!document) throw new Error(`Unregistered KIND receipt ${receipt}`);
  const directive = (prefix ? textDirective(prefix) + "-," : "") + parts.map(textDirective).join(",");
  return document + "#" + anchor + ":~:text=" + directive;
}

function row(receipt: string, label: string, location: string, parts: readonly string[], excerpt = parts.join(" ")) {
  return {label, location, excerpt, url: kbKindRow(receipt, parts)};
}

function investmentBodyRow(label: string, location: string, parts: readonly [string, string], prefix: string) {
  return {label: "KIND 경보제약 " + label, location: "2026.02.02 · " + location, excerpt: parts.join(" "),
    url: kbKindRow(investmentCorrection, parts, prefix, "XFormD1_Form0_Table0")};
}

const investmentOriginal = "20240814803549";
const investmentCorrection = "20260202800827";
const suspensionAugust = "20260831001253";
const suspensionSeptember = "20260930000336";

export const kbInvestment = {
  original: row(investmentOriginal, "KIND 경보제약 최초본", "2024.08.14 · 본문 2. 투자내역 · 원",
    ["투자금액(원)", "85,460,000,000"]),
  reason: row(investmentCorrection, "KIND 경보제약 정정본", "2026.02.02 · 정정신고 3. 정정사유",
    ["투자금액 변경"]),
  amount: row(investmentCorrection, "KIND 경보제약 투자금액 정정표", "2026.02.02 · 정정 전 85,460,000,000원 → 정정 후 96,000,000,000원",
    ["2. 투자내역-투자금액(원)", "96,000,000,000"], "2. 투자내역-투자금액(원) 85,460,000,000 96,000,000,000"),
  ratio: row(investmentCorrection, "KIND 경보제약 자기자본 대비 비율 정정표", "2026.02.02 · 정정 전 59.19% → 정정 후 66.49%",
    ["2. 투자내역-자기자본대비(%)", "66.49"], "2. 투자내역-자기자본대비(%) 59.19 66.49"),
  bodyAmount: investmentBodyRow("투자금액 본문", "본문 2. 투자내역 · 원", ["투자금액(원)", "96,000,000,000"], "2. 투자내역"),
  bodyRatio: investmentBodyRow("자기자본 대비 비율 본문", "본문 2. 투자내역 · %", ["자기자본대비(%)", "66.49"], "144,381,421,229"),
  deadline: investmentBodyRow("투자기간 본문", "본문 4. 투자기간 · 종료일", ["종료일", "2026-12-31"], "2024-08-14"),
};

export const kbSuspension = {
  original: row("20250612000379", "KIND 경보제약 영업정지 최초본", "2025.06.12 · 본문 1. 영업정지 분야",
    ["1. 영업정지 분야", "전문의약품 일부 품목허가취소"]),
  august: row(suspensionAugust, "KIND 경보제약 8월 정정본", "2026.08.31 · 5. 향후대책 · 정정 후",
    ["당사는 제1심 판결에 대해 항소를 제기하였고", "집행정지를 신청할 예정임."]),
  september: row(suspensionSeptember, "KIND 경보제약 9월 정정본", "2026.09.30 · 5. 향후대책 · 정정 후",
    ["법원의 집행정지 인용이 결정되어 2026년 9월 30일", "이를 최종 확인하였습니다."]),
  condition: row(suspensionSeptember, "KIND 경보제약 집행정지 종료 조건", "2026.09.30 · 본문 5. 향후대책 · 주문",
    ["항소심 본안) 사건의 판결 선고일로부터 30일이 되는 날까지"]),
};
