import type {ChatCompany, ChatDetail, ChatSource} from "./disclosure-library";

const fragment = (text: string) => "#:~:text=" + encodeURIComponent(text);
const application = "CP 등급평가 신청";
const marchApplication = "공정거래위원회 CP 등급평가 신청";
const previousGrade = "CP등급평가 ‘AA등급’ 획득";
const cpRule = "https://www.law.go.kr/admRulInfoP.do?admRulSeq=2100000258072";
const viewer = "https://dart.fss.or.kr/report/viewer.do?";
const annualNotice = "eleId=0&offset=0&length=0&dtd=HTML";
const kindReport = "https://kind.krx.co.kr/external/2026/11/16/002562/20261116006074/11013.htm";
const checkedOn = "2026-12-14";

export const ckdCpSources = {
  rule: cpRule,
  periodRule: cpRule + fragment("평가신청 다음연도 1월 1일부터 2년"),
  certificateRule: cpRule + fragment("평가연도, 평가등급, 유효기간이 기재된"),
  forum: "https://www.kofair.or.kr/home/board/brdDetail.do?menu_cd=000043&num=2362" + fragment("18시 이후 배포"),
  ftcPress: "https://www.ftc.go.kr/www/selectBbsNttList.do?bordCd=3&key=12&searchCtgry=01%2C02&searchCnd=all&searchKrwd=%ED%8F%89%EA%B0%80%EC%A6%9D",
  designation2024: "https://www.ftc.go.kr/www/downloadBbsFile.do?atchmnflNo=47984#page=8",
  certificate2024: "https://www.ckdpharm.com/images/pc/csm/img_ww03_01.jpg",
  companyCertificates: "https://www.ckdpharm.com/esg/csm_ww08.do",
  dartQuarterHistory: viewer + "rcpNo=20261116002243&dcmNo=11662807&eleId=7&offset=65855&length=9928&dtd=dart4.xsd" +
    fragment("6회 연속 AA등급 획득"),
} as const;

type Filing = {receipt: string; source: ChatSource};
type CPDisclosure = {
  year: string; publishedOn: string; label: string; text: string; dart: Filing; kind: Filing;
};
const noticeXPath = "/html/body/div/div/table/tbody/tr[2]";
const firstQuarter: CPDisclosure = {
  year:"2026", publishedOn:"2026-05-15", label:"1분기보고서의 신청 이력", text:"2026년 3월 신청을 기재했습니다.",
  dart:{receipt:"20260515002659",source:{
    label:"DART 1분기보고서 · 준법지원인 활동",
    url:viewer + "rcpNo=20260515002659&dcmNo=11387501&eleId=117&offset=4610185&length=16826&dtd=dart4.xsd" + fragment(marchApplication),
    xpath:"/html/body/table[6]/tbody/tr[10]", excerpt:"3월 " + marchApplication,
    sha256:"c3a51db213128e75e452530b17bd195fdbadbd1132087eb262f9ce078d4e714b",
  }},
  kind:{receipt:"20260515002893",source:{
    label:"KIND 1분기보고서 · 준법지원인 활동",
    url:"https://kind.krx.co.kr/external/2026/05/15/002893/20260515006586/11013.htm" + fragment(marchApplication),
    xpath:"/html/body/table[1502]/tbody/tr[10]", excerpt:"3월 " + marchApplication,
    sha256:"fadc9a886c9f00bf864a8b35191fb3de86e3b9e765d11259c4e157d7bf361e34",
  }},
};
const summerNotice: CPDisclosure = {
  year:"2026", publishedOn:"2026-07-22", label:"7월 CP 안내공시", text:"CP 등급평가 신청을 기재했습니다.",
  dart:{receipt:"20260722800459",source:{
    label:"DART CP 안내공시 · 대외 인증 및 활동",
    url:viewer + "rcpNo=20260722800459&dcmNo=11489477&" + annualNotice + fragment(application),
    xpath:noticeXPath, excerpt:application, sha256:"a70fa2bf3b824e744299b2473b5f01896482002efce5e8bed1ae6394111bc8b0",
  }},
  kind:{receipt:"20260722000459",source:{
    label:"KIND CP 안내공시 · 대외 인증 및 활동",
    url:"https://kind.krx.co.kr/external/2026/07/22/000459/20260720000060/99752.htm" + fragment(application),
    xpath:noticeXPath, excerpt:application, sha256:"8cd84baa05c94b82579a70c5d0b5bddfbdaedfec79b5840c6deaa2c62dba4a0e",
  }},
};
const correctedQuarter: CPDisclosure = {
  year:"2026", publishedOn:"2026-11-16", label:"정정 3분기보고서의 신청 이력", text:"2026년 3월 신청을 기재했습니다.",
  dart:{receipt:"20261116002243",source:{
    label:"DART 정정 3분기보고서 · 준법지원인 활동",
    url:viewer + "rcpNo=20261116002243&dcmNo=11662807&eleId=117&offset=5261194&length=25910&dtd=dart4.xsd" + fragment(marchApplication),
    xpath:"/html/body/table[6]/tbody/tr[18]", excerpt:"3월 " + marchApplication,
    sha256:"b90244fa0a12c27e5462316ad997ea6a8eec1b208632534d719d11dbc195eb7c",
  }},
  kind:{receipt:"20261116002562",source:{
    label:"KIND 정정 3분기보고서 · 준법지원인 활동",
    url:kindReport + fragment(marchApplication),
    xpath:"/html/body/table[1518]/tbody/tr[18]", excerpt:"3월 " + marchApplication,
    sha256:"e370c962e25f3c28b788079f12bb731723910c9ed67361afa2f3a8e8395c6c49",
  }},
};
const previousNotice: CPDisclosure = {
  year:"2024", publishedOn:"2025-01-23", label:"2024년 평가등급", text:"2024년 CP 평가에서 AA 등급을 받았습니다.",
  dart:{receipt:"20250123800202",source:{
    label:"DART 2025년 1월 안내공시 · 2024년 하반기 운영 실적",
    url:viewer + "rcpNo=20250123800202&dcmNo=10274255&" + annualNotice + fragment(previousGrade),
    xpath:noticeXPath, excerpt:previousGrade, sha256:"4b2c7c91480715af69bd7fc5ba29c456ad77134ff6368fe64d794b6c54f0a673",
  }},
  kind:{receipt:"20250123000202",source:{
    label:"KIND 2025년 1월 안내공시 · 2024년 하반기 운영 실적",
    url:"https://kind.krx.co.kr/external/2025/01/23/000202/20250120000781/99752.htm" + fragment(previousGrade),
    xpath:noticeXPath, excerpt:previousGrade, sha256:"fd6d931aaf20b182db99760409b77ea8945323603bce5b7320336da0bd2be01f",
  }},
};

export const ckdCpFilings = {firstQuarter, summerNotice, correctedQuarter, previousNotice};
const disclosures = Object.values(ckdCpFilings);
const unknown = (label: string): ChatDetail => ({label,text:"해당 조회 범위에서 확인되는 원문 근거는 미확인입니다."});

export function cpReviewQuestion(text: string) {
  return /공정거래\s*자율준수|\bcp(?=$|[^\da-z])/iu.test(text) &&
    /평가|등급|결과|유효\s*기간|우수기업|지정|포럼|안내공시/u.test(text);
}

function filingDetail(filing: CPDisclosure, receipt?: string): ChatDetail {
  return {label:filing.label,text:filing.text,
    source:receipt === filing.kind.receipt ? filing.kind.source : filing.dart.source,
    ...(!receipt && {alternative:filing.kind.source})};
}

export function ckdCpReviewDetails({text, companies, outsideCompany, receipts, asOf = checkedOn}: {
  text: string; companies: ChatCompany[]; outsideCompany: boolean; receipts: string[]; asOf?: string;
}) {
  const [receipt] = receipts;
  const exact = receipt ? disclosures.find(item => item.dart.receipt === receipt || item.kind.receipt === receipt) : undefined;
  const years = [...text.matchAll(/(?<!\d)(20\d{2})\s*년(?:도)?(?!\s*\d{1,2}\s*월)/gu)];
  const evaluationYears = years.filter(match =>
    /^\s*(?:평가|등급|(?:종근당(?:의)?\s*)?(?:cp\b|공정거래))/iu.test(text.slice(match.index + match[0].length)));
  const requestedYears = [...new Set((evaluationYears.length ? evaluationYears : years).map(match => match[1]))];
  const [year = exact?.year ?? "2026"] = requestedYears;
  const invalidIssuer = outsideCompany || companies.some(item => item !== "ckd") || !companies.length && !exact;
  const invalidReceipt = receipts.length > 1 || receipt && (!exact || exact.year !== year || exact.publishedOn > asOf);
  if (invalidIssuer || invalidReceipt || requestedYears.length > 1 || !["2024","2026"].includes(year)) {
    return {title:"미확인 · 지정 범위의 CP 평가",details:[unknown("회사·평가연도·접수")]};
  }
  const details: ChatDetail[] = [];
  const filings = (exact ? [exact] : disclosures).filter(item => item.year === year && item.publishedOn <= asOf);
  details.push(...filings.map(item => filingDetail(item,receipt)));

  if (year === "2026") {
    if (!filings.length) details.push(unknown("2026년 평가 신청"));
    details.push(unknown("2026년 지정·평가등급"),unknown("2026년 지정 유효기간"));
    if (!receipt && asOf >= "2025-04-23") {
      details.push({label:"고시 제17조 일반 기준",text:"2026년 신청을 기준으로 일반 기간은 2027년 1월 1일~2028년 12월 31일입니다. 구체적인 기간은 서면 통보로 확인합니다.",
        source:{label:"국가법령정보센터 · 고시 제17조",url:ckdCpSources.periodRule}});
    }
    if (!receipt && asOf >= "2026-11-18") {
      details.push({label:"수여식 일정과 기사·홍보자료 배포",text:"한국공정거래조정원은 12월 17일 15시 수여식·포럼을 예고했습니다. 평가등급 등 관련 기사와 홍보자료 배포는 당일 18시 이후로 안내했습니다.",
        source:{label:"조정원 2026년 11월 18일 공지",url:ckdCpSources.forum}});
    }
    if (!receipt && asOf > checkedOn) {
      details.push({label:"공개자료 확인 범위",text:checkedOn + "까지 대조했습니다. 이후 발표나 제출은 새 원문을 확인해야 합니다."});
    }
  } else {
    if (!receipt && asOf >= "2024-12-12") {
      details.unshift({label:"2024년 우수기업 지정",text:"공정위가 공개한 2024년 우수기업 명단에 종근당이 기재돼 있습니다.",
        source:{label:"공정위 보도자료 붙임 3 · 8쪽",url:ckdCpSources.designation2024}});
    }
    if (!filings.length) details.push(unknown("2024년 평가등급"));
    details.push(!receipt && asOf >= checkedOn ? {label:"2024년 지정 유효기간",
      text:"종근당이 공개한 제2024-1030호의 유효기간은 2025년 1월 1일~2026년 12월 31일입니다.",
      source:{label:"종근당 공개 평가증 제2024-1030호",url:ckdCpSources.certificate2024,
        sha256:"2c0a4199c29a9726dd3b50e129f7d51ff165332f0fff0305e7908f188a1d828f"}}
      : unknown("2024년 지정 유효기간"));
  }
  return {title:`종근당 · ${year}년 공정거래 자율준수평가`,details};
}
