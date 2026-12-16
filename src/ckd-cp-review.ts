import type {ChatCompany, ChatDetail} from "./disclosure-library";
import {ckdCpCheckedThrough, cpFilingSelection} from "./ckd-cp-query.mjs";

const fragment = (text: string) => "#:~:text=" + encodeURIComponent(text);
const cpRule = "https://www.law.go.kr/LSW/admRulLsInfoR.do?admRulSeq=2100000258072&chrClsCd=010202&joTpYn=Y&languageType=KO";
const viewer = "https://dart.fss.or.kr/report/viewer.do?";

export const ckdCpSources = {
  amendmentNotice: "https://www.ftc.go.kr/www/selectBbsNttView.do?key=12&bordCd=3&searchCtgry=01%2C02&nttSn=46025",
  rule: cpRule,
  assessmentRule: cpRule + fragment("제12조(평가기준)"),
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
export const ckdCpPreviousCertificateSha256 = "2c0a4199c29a9726dd3b50e129f7d51ff165332f0fff0305e7908f188a1d828f";
export const ckdCpDraft = "당사는 2026년 3월 공정거래 자율준수평가를 신청했습니다. 평가 대상은 2025년 1월 1일부터 12월 31일까지의 CP 운영 실적입니다.";
export const ckdCpUnconfirmed = "2026년 평가 결과, 지정 시작일 및 종료일은 미확인입니다.";

const unknown = (label: string): ChatDetail => ({label,text:"해당 조회 범위에서 확인되는 원문 근거는 미확인입니다."});

export function ckdCpReviewDetails({text, companies, outsideCompany, receipts, asOf = ckdCpCheckedThrough}: {
  text: string; companies: ChatCompany[]; outsideCompany: boolean; receipts: string[]; asOf?: string;
}) {
  const {state,year,receipt,filings} = cpFilingSelection(text,companies,receipts,asOf);
  if (outsideCompany || state !== "in_scope") {
    return {title:"미확인 · 지정 범위의 CP 평가",details:[unknown("회사·평가연도·접수")]};
  }
  const details: ChatDetail[] = filings.map(({label,text,dart,kind}) => ({label,text,
    source:receipt === kind.receipt ? kind.source : dart.source, ...(!receipt && {alternative:kind.source})}));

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
    if (!receipt && asOf > ckdCpCheckedThrough) {
      details.push({label:"공개자료 확인 범위",text:ckdCpCheckedThrough + "까지 대조했습니다. 이후 발표나 제출은 새 원문을 확인해야 합니다."});
    }
  } else {
    if (!receipt && asOf >= "2024-12-12") {
      details.unshift({label:"2024년 우수기업 지정",text:"공정위가 공개한 2024년 우수기업 명단에 종근당이 기재돼 있습니다.",
        source:{label:"공정위 보도자료 붙임 3 · 8쪽",url:ckdCpSources.designation2024}});
    }
    if (!filings.length) details.push(unknown("2024년 평가등급"));
    details.push(!receipt && asOf >= ckdCpCheckedThrough ? {label:"2024년 지정 유효기간",
      text:"종근당이 공개한 제2024-1030호의 유효기간은 2025년 1월 1일~2026년 12월 31일입니다.",
      source:{label:"종근당 공개 평가증 제2024-1030호",url:ckdCpSources.certificate2024,
        sha256:ckdCpPreviousCertificateSha256}}
      : unknown("2024년 지정 유효기간"));
  }
  return {title:`종근당 · ${year}년 공정거래 자율준수평가`,details};
}
