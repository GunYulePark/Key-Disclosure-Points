import type {ChatCompany, ChatEvidence} from "./disclosure-library";
import governance from "./governance-krx.json";
import dividends from "./dividend-evidence.json";
import preparation from "./company-preparation.json";
import mergerCases from "./merger-filing-cases.json";
import merger from "../research/merger-rag/corpus.json";
import {nextAnnualDividendReference} from "./governance-dates";
import {groupAssetEvidence} from "./group-assets";

const source = (label: string, url: string) => ({label, url});
const dart = (receipt: string) => "https://dart.fss.or.kr/dsaf001/main.do?rcpNo=" + receipt;
const priorGovernance = {
  availableOn: "2025-12-08", effectiveOn: "2025-12-15", effectiveBefore: "2026-11-06",
};
export const governanceRevision = {availableOn: "2026-11-05", effectiveOn: priorGovernance.effectiveBefore};
export const electronicMeetingRule = {availableOn: "2026-07-21", effectiveOn: "2027-01-01", showUpcoming: true};
export const mergerTransition = {
  availableOn: "2026-09-08", effectiveOn: merger.effectiveOn,
  source: source("법률 제21908호 부칙 제1·2조 · 시행일과 이사회 결의 적용례", merger.sources.act.url),
};
const oldMerger = {availableOn: "2024-11-26", effectiveOn: "2024-11-26", effectiveBefore: merger.effectiveOn};
const newMerger = {availableOn: merger.effectiveOn, effectiveOn: merger.effectiveOn};
const meetingAct = source("상법 시행령 제42조의2 · 2027.01.01 시행",
  "https://www.law.go.kr/LSW/lsInfoP.do?ancYnChk=0&chrClsCd=010202&efYd=20270101&joNo=004202&lsiSeq=288205&urlMode=lsInfoP");

const ruleVersions: ChatEvidence[] = [
  {id: "governance-prior-dividend", kind: "rule", topic: "dividend", relatedTopics: ["governance"], ...priorGovernance,
    title: "종전 KRX 핵심지표 · 현금배당 예측가능성", location: "핵심지표 표 PDF 11쪽 · 세부원칙 1-4 PDF 21쪽",
    text: "현금배당 예측가능성은 배당액을 먼저 알리고 이후 배당기준일을 정했는지 실제 이행을 확인한다. 정관 반영과 이행 여부를 각각 대조한다.",
    action: "이미 제출한 보고서는 당시 판본의 핵심지표 O/X와 그 근거를 확인하세요.",
    links: [source("KIND 종전 핵심지표 표 PDF 11쪽", governance.supplementary[2].url + "#page=11"),
      source("KIND 종전 세부원칙 1-4 PDF 21쪽", governance.supplementary[2].url + "#page=21")]},
  {id: "governance-current-dividend", kind: "rule", topic: "dividend", relatedTopics: ["governance"], ...governanceRevision,
    title: "개정 KRX 기준 · 배당 핵심지표와 6주 전 공시", location: "핵심지표 표 PDF 11쪽 · 세부원칙 1-4(3)·(4) PDF 21쪽",
    keywords: ["배당", "6주", "예측가능성"],
    text: "현금배당 예측가능성 O/X는 공시된 핵심지표 표를 먼저 대조한다. 세부원칙 1-4의 정기배당 결정 6주 전 공시 여부와 표 1-4-1의 예측가능성 제공일을 따로 기재한다.",
    action: "6주 전 공시 여부는 해당 세부 항목에 실제대로 기재하세요. 과거 핵심지표의 정정은 당시 적용 기준과 중요 누락·오기를 대조해 판단하세요.",
    links: [source("KIND 개정 전문 PDF 21쪽 · 세부원칙 1-4", governance.guide + "#page=21"),
      source("KIND 개정 전문 PDF 11쪽 · 핵심지표 표", governance.guide + "#page=11"),
      source("KIND 개정 통보 · 시행일 및 적용대상", governance.kindNotice)]},
  {id: "governance-current-format", kind: "rule", topic: "governance", ...governanceRevision,
    title: "개정 기업지배구조보고서 · 핵심지표 O/X와 작성 항목", location: "개정 전문 PDF 11·14–23쪽",
    text: "2026년 11월 6일 이후 제출분은 핵심지표 표의 비교 열을 직전 보고서로 작성한다. 세부원칙에는 사업보고서 제출과 주총, 전자주총, 배당과 자기주식의 작성 항목이 추가·보완됐다.",
    action: "회사별 핵심지표는 실제 제출본의 O/X를 사용하고, 새 작성 항목은 적용되는 제출본에 반영하세요.",
    links: [source("KIND 개정 전문 PDF 11쪽 · 핵심지표 표", governance.guide + "#page=11"),
      source("KIND 개정 통보 · 적용대상", governance.kindNotice)]},
  {id: "electronic-meeting-act", kind: "rule", topic: "electronic-meeting", relatedTopics: ["asset-threshold"], ...electronicMeetingRule,
    title: "전자주주총회 · 시행일과 2조 원 요건", location: "상법 제542조의14 제1·2항 · 상법 시행령 제42조의2",
    keywords: ["시행일", "2조", "의무"],
    text: "전자주주총회 제도 시행일은 2027년 1월 1일이다. 해당 제도에서 최근 사업연도 말 자산총액 2조 원 이상 상장회사는 병행 개최 의무 대상이다.",
    action: "정관의 개최방식, 소집통지, 전자 출석과 표결을 준비하세요.",
    links: [meetingAct]},
  {id: "electronic-meeting-first-agm", kind: "rule", topic: "electronic-meeting", relatedTopics: ["asset-threshold"], ...electronicMeetingRule,
    availableOn: "2026-11-25", title: "별도 자산 2조 원 · 전자주총 최초 적용 회의", location: "법무부 가이드라인 PDF 8쪽 · 의무개최 대상 판단",
    keywords: ["별도", "최초", "승인", "첫", "2조"],
    text: "법무부는 별도·개별 자산을 사용하고, 처음 2조 원에 도달한 결산 재무제표를 승인한 정기주총 이후의 첫 주총부터 적용한다고 안내한다.",
    action: "분기 수치는 준비에 활용하고 확정 결산의 별도·개별 자산과 승인 주총일을 확보하세요. 그 이후 첫 주총 소집공고와 원격 출석·표결·장애 대응을 점검하세요.",
    links: [source("법무부 가이드라인 PDF 8쪽 · 의무개최 대상 판단", "https://www.moj.go.kr/bbs/moj/495/502356/download.do#page=8"),
      source("법무부 가이드라인 게시문", merger.sources.meeting.url), meetingAct]},
  {id: "merger-final-form", kind: "rule", topic: "merger-fair-value", ...newMerger,
    title: "개정 회사합병 결정 · 공정가액 및 제38-44호",
    location: "법률 제21908호 부칙 제2·3조 · 별지 제38-44호 5·6·13·14·15번",
    keywords: ["서식", "주요사항보고서", "공정가액", "12월 9일"],
    text: "2026년 12월 9일 이후 결의한 대상 합병은 공정가액을 적용한다. 제38-44호의 5번 합병비율, 6번 외부평가, 13번 매수가격 평가, 14번 이사회 의견, 15번 특수관계인 이해관계를 해당 조건별로 작성한다.",
    action: "이사회 의견서와 해당 외부평가보고서를 첨부하세요. 계열 거래에서 외부평가를 받으면 감사·감사위원회의 선정 의견서도 확인하세요.",
    links: [mergerTransition.source, merger.sources["filing-form"], merger.sources["fsc-final"]]},
  {id: "merger-prior-form", kind: "rule", topic: "merger-fair-value", ...oldMerger,
    availableOn: "2026-11-13", effectiveOn: "2026-11-13",
    title: "종전 회사합병 결정 · 11월 13일 시행 서식",
    location: "금감원 2026.11.13 시행 별지 제38-44호 · 5·6·14번",
    keywords: ["서식", "주요사항보고서", "제38-44호", "첨부"],
    text: "종전 제출본의 합병비율 산출근거, 외부평가, 이사회 결의일과 별도 첨부를 당시 서식으로 대조한다.",
    action: "기제출 공시를 정정할 때는 결의일의 적용 규정과 실제 정정 대상 항목·첨부를 확인하세요.",
    links: [source("금감원 11월 13일 기업공시서식 작성기준 · 별지서식", "https://dart.fss.or.kr/info/selectGuide.do?seqno=452")]},
  {id: "merger-final-appraisal", kind: "rule", topic: "merger-fair-value", ...newMerger,
    title: "개정 합병 · 외부평가와 완전자회사 예외", location: "시행령 제176조의5 제10항 제1호 · 제38-44호 주9·주12",
    keywords: ["외부평가", "완전자회사", "면제", "신주", "무증자"],
    text: "외부평가가 원칙이다. 기업인수목적회사를 제외한 상장법인이 발행주식 전부를 보유한 회사를 신주 발행 없이 합병하는 경우 예외를 검토할 수 있다.",
    action: "전부 보유와 무신주를 함께 확인하세요. 평가를 받지 않았다면 해당 평가 항목에 근거와 사유를 기재하세요.",
    links: [merger.sources.decree, merger.sources["filing-exemption"]]},
];

const formerMergerRules: ChatEvidence[] = merger.nodes.filter(node => node.era === "old").map(node => ({
  id: "merger-" + node.id, kind: "rule", topic: "merger-fair-value", ...oldMerger,
  title: node.title, text: node.text, keywords: node.terms,
  location: node.location,
  action: "이사회 결의일과 실제 접수·정정일을 대조하고, 결의일에 시행 중인 규정을 확인하세요.",
  links: [merger.sources.old,
    source("금융위원회 종전 합병제도 안내", "https://www.fsc.go.kr/no010101/83426")],
}));

function dividendAt(cutoff: string): ChatEvidence[] {
  return dividends.filter(item => item.dividend.disclosedOn <= cutoff).map(item => {
    const paid = item.dividend;
    const confirmed = paid.confirmedOn <= cutoff;
    const date = confirmed ? paid.confirmedOn : paid.disclosedOn;
    return {id: "dividend-dated-" + item.id, kind: "fact", topic: "dividend", company: item.company,
      date, availableOn: date, relatedTopics: ["governance"],
      title: confirmed ? "2025년 결산배당 · 확정과 기준일" : "2025년 결산배당 · 결정 공시",
      location: confirmed ? "정기주총 결과 · 이익배당" : "현금·현물배당 결정 · 1주당 배당금",
      text: "1주당 " + paid.perShareWon.toLocaleString("ko-KR") + "원. 배당결정 공시일 " + paid.disclosedOn
        + (confirmed ? ", 주총 확정일 " + paid.confirmedOn + ", 배당기준일 " + paid.recordDate + "." : ". 주총 확정은 별도로 확인합니다."),
      action: confirmed && cutoff >= governanceRevision.effectiveOn && cutoff < "2027-03-26"
        ? "2027년 제출 준비 · 직전 정기주총일(" + governance.pastAgmOn + ")을 기준으로 6주 전 확인일은 "
          + nextAnnualDividendReference(governance.pastAgmOn) + "입니다. 다음 결산배당 결정의 실제 공시일을 확인하세요."
        : "배당액 공시·확정과 배당기준일을 각각 증빙하세요.",
      links: [source("DART 배당결정", paid.decisionUrl),
        ...(confirmed ? [source("DART 주주총회 결과", paid.meetingUrl)] : []),
        ...(paid.recordNoticeUrl ? [source("DART 배당기준일 결정 공시", paid.recordNoticeUrl)] : [])]};
  });
}

export function dividendRecordEvidence(cutoff: string, company?: ChatCompany): ChatEvidence[] {
  const currentRules = cutoff >= "2026-09-10";
  const caseEvidence: ChatEvidence[] = [];
  const yearEndFilingDay = "2025-12-12";
  if (cutoff >= yearEndFilingDay) {
    caseEvidence.push({id: "dividend-record-hold-december", kind: "example", topic: "dividend", company: "종근당홀딩스",
      date: yearEndFilingDay, title: "종근당홀딩스 · 2025년 12월 12일 사전 안내와 의결권 기준일",
      location: "자율공시 2·4번 · 주주명부 기준일 설정 1~4번",
      text: "자율공시는 정관 제42조 제2항에 따라 이사회가 2025년 결산배당 기준일을 추후 정한다고 안내했다. 같은 날 별도 신고에서 정관 제11조에 따른 제71기 정기주총 의결권 기준일을 2025년 12월 31일로, 공시상 명의개서정지기간을 2026년 1월 1~7일로 표시했다.",
      links: [source("DART · 기타경영사항(자율공시) · 배당기준일 변경 안내 2·4번",
          "https://dart.fss.or.kr/report/viewer.do?rcpNo=20251212801226&dcmNo=10921978&eleId=0&offset=0&length=0&dtd=HTML"),
        source("DART · 주주명부폐쇄기간 또는 기준일 설정 1~4번",
          "https://dart.fss.or.kr/report/viewer.do?rcpNo=20251212801213&dcmNo=10921946&eleId=0&offset=0&length=0&dtd=HTML")]});
  }
  const handbook = "https://kind.krx.co.kr/external/dst/reference/11635/%EC%9C%A0%EA%B0%80%EC%A6%9D%EA%B6%8C%EC%8B%9C%EC%9E%A5%20%EA%B3%B5%EC%8B%9C_%EC%83%81%EC%9E%A5%20%EC%97%85%EB%AC%B4%ED%95%B4%EC%84%A4%EC%84%9C.pdf";
  const rule: ChatEvidence = {id: "dividend-record-disclosures", kind: "rule", topic: "dividend",
    title: "결산배당 기준일 · 거래소 공시와 상법상 공고",
    location: "상법 제354조 제4항 · 유가증권시장 공시규정 제7조 제1항 제2호 마목 (5) · 거래소 해설서 96~97쪽",
    text: "정관에 따라 이사회가 별도 기준일을 정하면 그 결정과 배당금액 결정을 각각 공시한다. 별도 지정한 기준일은 정관이 정한 방법으로 기준일 2주 전에 공고한다. 정관이 특정일을 직접 정한 경우에는 해당 기준일 결정공시와 상법상 별도 공고의 예외를 확인한다.",
    links: [source("국가법령정보센터 · 상법 제354조 제4항", "https://www.law.go.kr/LSW/lsSideInfoP.do?docCls=jo&joBrNo=00&joNo=0354&lsiSeq=273629&urlMode=lsScJoRltInfoR"),
      source("한국거래소 · 공시규정 제7조·예외 (해설서 96쪽)", handbook + "#page=96"),
      source("한국거래소 · 공시 시점과 의사록 (해설서 97쪽)", handbook + "#page=97"),
      source("한국거래소 · 주주총회 결과와 변경 (해설서 126쪽)", handbook + "#page=126")]};
  const yearEndRule: ChatEvidence = {id: "dividend-record-year-end", kind: "rule", topic: "dividend",
    title: "연말 확인 · 배당기준일 사전 안내와 주총 의결권 기준일 신고",
    location: "유가증권시장 공시규정 제28조 · 거래소 해설서 176쪽, 307쪽",
    text: "연말 보유만으로 결산배당 권리가 생기는지 혼선이 있다면 연말 전에 기타경영사항(자율공시)으로 안내하는 방안을 검토한다. 정기주총 의결권 기준일이나 명부폐쇄에 관한 결의·결정은 거래소 신고 대상으로 지체 없이 신고한다. 의결권 기준일과 배당기준일을 각각 확인한다.",
    links: [source("한국거래소 · 자율공시 (해설서 176쪽)", handbook + "#page=176"),
      source("한국거래소 · 주권상장법인의 기준일 신고 (해설서 307쪽)", handbook + "#page=307")]};
  const holder = dividends.find(item => item.id === "hold")!;
  const paid = holder.dividend;
  if (cutoff >= paid.disclosedOn) {
    const approved = cutoff >= paid.confirmedOn;
    caseEvidence.push({id: "dividend-record-hold-example", kind: "example", topic: "dividend", company: holder.company,
      date: approved ? paid.confirmedOn : paid.disclosedOn, title: "종근당홀딩스 · 2026년 3월 배당기준일 사례",
      location: approved ? "기준일 결정공시 2~5번 · 배당결정 3·6·10번 · 정기주주총회 결과" : "기준일 결정공시 2~5번 · 배당결정 3·6·10번",
      text: "2026년 2월 25일 이사회에서 3월 31일을 기준일로 정했다. 같은 날 기준일 결정공시와 전자공고를 게시하고, 주당 1,400원의 배당결정도 별도 공시했다."
        + (approved ? " 3월 26일 정기주총에서 승인했다." : " 배당안은 정기주총 승인 전이다."),
      links: [source("DART · 현금·현물배당을 위한 주주명부폐쇄(기준일) 결정", paid.recordNoticeUrl!),
        source("종근당홀딩스 · 제71기 결산배당 기준일 전자공고",
          "https://ckd-holdings.com/invest/IR_detail.do?articleNo=58573&boardCode=B0011&boardType=HDS_IR_ELEC_NOTI&num=34&page=1&searchCategory=ARTICLE_TITLE&searchKeyword="),
        source("DART · 현금·현물배당 결정", paid.decisionUrl),
        ...(approved ? [source("DART · 정기주주총회 결과", paid.meetingUrl)] : [])]});
  }
  if (!currentRules) return caseEvidence;
  const result = [yearEndRule, rule, ...caseEvidence];
  const companyInfo = dividends.find(item => item.id === company);
  if (companyInfo) {
    const links = [source(companyInfo.charter.label, companyInfo.charter.url)];
    const differentQuarterText = cutoff >= "2026-11-16" && companyInfo.charter.method !== companyInfo.quarter.method;
    if (differentQuarterText) links.push(source("DART · 2026년 3분기 배당에 관한 사항", companyInfo.quarter.url));
    result.push({id: "dividend-record-company", kind: "fact", topic: "dividend", company: companyInfo.company,
      title: "회사 정관의 기준일 결정 권한", location: companyInfo.charter.label,
      text: "확인한 공개 자료에는 이사회가 결산배당 기준일을 따로 결정할 수 있는 근거가 있다."
        + (differentQuarterText ? " 2026년 3분기보고서에는 결산기말 기준 문구가 있어 최종 정관과 보고서 인용을 대조해야 한다." : ""),
      links});
  }
  const guidance = ruleVersions.find(item => item.id === "governance-current-dividend");
  if (guidance?.effectiveOn && cutoff >= guidance.effectiveOn) result.push(guidance);
  return result;
}

export function datedAssetEvidence(cutoff: string): ChatEvidence[] {
  return preparation.companies.flatMap(item => {
    const {annual, approval, quarter} = groupAssetEvidence(item.id as ChatCompany, cutoff);
    if (!annual) return [];
    const date = quarter?.separate.publishedOn ?? approval?.date ?? annual.separate.publishedOn;
    return [{id: "assets-dated-" + item.id, kind: "fact", company: item.name, topic: "asset-threshold",
      relatedTopics: ["electronic-meeting"], date, availableOn: date,
      title: "별도 자산 2조 원 · 확인된 결산과 준비사항", location: "DART 2025년 사업보고서 · 별도 재무상태표 ‘자산총계’",
      text: `2025년 말 자산은 별도 ${annual.separate.display}원입니다. ` +
        (approval ? `${approval.date} 재무제표 승인 확인.` : "정기주총 승인 원문 미확인.") +
        (annual.consolidated ? ` 같은 결산기 연결 자산 ${annual.consolidated.display}원.`
          : annual.noConsolidated ? " 연결재무제표는 공시에서 해당사항 없음으로 기재했습니다." : "") +
        (quarter ? ` 2026년 3분기 별도 자산 ${quarter.separate.display}원은 결산 전 준비 수치입니다.` : ""),
      action: cutoff >= "2026-11-25"
        ? item.actions.find(action => action.case === "electronic-meeting")?.action
        : "다음 결산의 자산총계가 확정되면 해당 조항의 산정 기준과 적용 시점을 확인하세요.",
      links: [annual.separate.source, ...(approval ? [approval.evidence] : []), ...(quarter ? [quarter.separate.source] : []),
        ...(annual.consolidated ? [annual.consolidated.source] : annual.noConsolidated ? [annual.noConsolidated] : [])]}];
  });
}

export const mergerKnowledgeDate = merger.verifiedThrough;
export const disclosureKnowledgeDate = "2026-12-09";

function compactName(text: string) {
  return text.normalize("NFKC").toLowerCase().replace(/\s+/g, "");
}

function namedMergerCases(text: string) {
  const compact = compactName(text);
  return mergerCases.filter(item => item.company.split(" · ").some(name => compact.includes(compactName(name))));
}

export function observedMergerDate(text: string, cutoff: string) {
  const matching = namedMergerCases(text);
  return matching.length === 1 && matching[0].firstFiledOn <= cutoff ? matching[0].decisionDate : undefined;
}

export function mergerFilingsAt(cutoff: string, question: string): ChatEvidence[] {
  const named = namedMergerCases(question);
  return mergerCases.flatMap((item, index) => {
    if (item.firstFiledOn > cutoff || (named.length && !named.includes(item))) return [];
    const corrected = cutoff >= item.followupFiledOn;
    const date = corrected ? item.followupFiledOn : item.firstFiledOn;
    const links = item.evidence.filter(link => (link.publishedOn ?? item.firstFiledOn) <= cutoff);
    return [{id: "merger-observed-" + index, kind: "example", topic: "merger-fair-value",
      company: item.company, date, availableOn: date,
      title: item.company + (corrected ? " · " + item.status : " · 최초 합병 공시"),
      location: links[0]?.location,
      text: "이사회 결의일 " + item.decisionDate + ". " + (corrected ? item.summary : item.firstSummary ?? item.summary),
      action: corrected ? item.action : "최초 공시의 결의일, 합병가액, 의견서와 해당 평가 첨부를 확인하세요.",
      links}];
  });
}

export function datedDisclosureEvidence(cutoff: string, question: string): ChatEvidence[] {
  const rules = [...ruleVersions, ...formerMergerRules].map(rule => {
    if (rule.topic !== "merger-fair-value" || cutoff < mergerTransition.availableOn ||
        rule.links.some(link => link.url === mergerTransition.source.url)) return rule;
    return {...rule, links: [...rule.links, mergerTransition.source]};
  });
  return [...rules, ...dividendAt(cutoff), ...datedAssetEvidence(cutoff), ...mergerFilingsAt(cutoff, question)];
}
