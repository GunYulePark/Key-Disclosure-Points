import precedents from "../research/agm-commercial-act-precedents.json";
import electronicGuide from "./electronic-agm-guide.json";

export const agmCommercialActRoute = "#changes-ckd-agm-commercial-act";

export type AgmReviewEvidence = {label: string; url: string; anchor?: string};
type Topic = {
  label: string;
  effectiveOn: string;
  rule: {clause: string; change: string; sources: AgmReviewEvidence[]};
  prior: {title: string; publishedOn: string; receipt: string; detail: string; source: AgmReviewEvidence};
  draft: {location: string; condition: string; text: string};
  unverified: string[];
};
type Field = typeof precedents.filings[number]["rows"][number]["field"];

const ckdNotice = "https://kind.krx.co.kr/external/2026/03/11/001286/20260311003182/00591.htm";
const ckdGovernance = "https://kind.krx.co.kr/external/2026/06/01/000818/20260601001339/99667.htm";
const act20991 = "https://www.law.go.kr/LSW/lsInfoR.do?lsiSeq=272919&chrClsCd=010202&efYd=20260723&ancYnChk=0&urlMode=lsInfoP";
const act21044 = "https://www.law.go.kr/LSW/lsInfoR.do?lsiSeq=273629&chrClsCd=010202&efYd=20260910&ancYnChk=0&urlMode=lsInfoP";
const electronicAct = "https://www.law.go.kr/LSW/lsInfoR.do?lsiSeq=284143&chrClsCd=010202&efYd=20270101&ancYnChk=0&urlMode=lsInfoP";
const transition20991 = "https://www.law.go.kr/LSW/lsRvsDocInfoR.do?lsiSeq=272919&chrClsCd=010202&efYd=20260723&lsRvsGubun=Doc";
const transition21044 = "https://www.law.go.kr/LSW/lsRvsDocInfoR.do?lsiSeq=273629&chrClsCd=010202&efYd=20260910&lsRvsGubun=Doc";
const decree = "https://www.law.go.kr/LSW/lsInfoR.do?lsiSeq=288205&chrClsCd=010202&efYd=20260723&ancYnChk=0&urlMode=lsInfoP";
const electronicDecree = "https://www.law.go.kr/LSW/lsInfoR.do?lsiSeq=288205&chrClsCd=010202&efYd=20270101&ancYnChk=0&urlMode=lsInfoP";
const priorNotice = {title: "제13기 정기주주총회 소집공고", publishedOn: "2026-03-11", receipt: "20260311001286"};
const auditNotice = {
  ...priorNotice,
  detail: "안건표 제4호는 상근감사 선임으로 공고했습니다.",
  source: {label: "종근당 소집공고 제4호", url: ckdNotice, anchor: "감사 선임의 건(상근감사 후보 이우람)"},
};

export function agmEvidenceHref(evidence: AgmReviewEvidence) {
  if (!evidence.anchor) return evidence.url;
  const fragment = encodeURIComponent(evidence.anchor).replace(/[-!'()*]/gu, char =>
    "%" + char.charCodeAt(0).toString(16).toUpperCase());
  return evidence.url + "#:~:text=" + fragment;
}

export const agmReviewTopics = {
  "audit-separate-election": {
    label: "감사위원 분리선출",
    effectiveOn: "2026-09-10",
    rule: {
      clause: "상법 제542조의11 제1항·제542조의12 제2항",
      change: "최근 사업연도 말 자산총액 2조원 이상인 상장회사의 감사위원 분리선출 최소 인원이 1명에서 2명으로 늘었습니다.",
      sources: [
        {label: "상법 제542조의12 제2항", url: act21044, anchor: "감사위원회위원 중 2명"},
        {label: "시행령 제37조 · 2조원 기준", url: decree, anchor: "제37조(감사위원회)"},
      ],
    },
    prior: auditNotice,
    draft: {
      location: "정관의 감사기구 조항, 소집공고의 회의 목적사항과 후보자 표",
      condition: "감사위원회 전환 및 분리선출 적용이 확인되면 분리선출 후보별로 의안을 구분합니다.",
      text: "제○호 의안. 감사위원회 위원이 되는 독립이사 선임의 건(분리선출) · 후보자 [성명] · 임기 [기간]",
    },
    unverified: ["2026년 말 확정 자산과 감사위원회 전환 여부", "분리선출 후보·임기 및 실제 가결 여부"],
  },
  "audit-voting-cap": {
    label: "감사위원 3% 제한",
    effectiveOn: "2026-07-23",
    rule: {
      clause: "상법 제542조의12 제4항",
      change: "적용 대상 감사위원의 선임·해임에서 독립이사 여부와 관계없이 최대주주와 특수관계인 등의 보유분을 합산해 3% 제한을 적용합니다.",
      sources: [{label: "상법 제542조의12 제4항", url: act20991, anchor: "최대주주인 경우에는 그의 특수관계인"}],
    },
    prior: auditNotice,
    draft: {
      location: "정관의 감사위원 의결권 제한 조항, 소집공고의 의결권 안내와 의결권 산정표",
      condition: "감사위원 선임·해임 안건에 적용할 조항과 기준일 주주명부를 확인한 뒤 사용합니다.",
      text: "감사위원 선임 의안의 의결권은 상법 제542조의12 제4항에 따라 제한됩니다. 최대주주와 특수관계인 등의 보유분은 합산하여 산정합니다.",
    },
    unverified: ["감사위원 선임·해임 안건의 실제 적용 여부", "기준일 보유분과 합산 범위·제한 주식 수"],
  },
  "independent-director": {
    label: "독립이사 구성",
    effectiveOn: "2026-07-23",
    rule: {
      clause: "상법 제542조의8 제1항·법률 제20991호 부칙 제2조",
      change: "일반 적용 대상은 독립이사를 이사 총수의 3분의 1 이상으로 둡니다. 인원 요건은 시행 후 1년 이내에 갖춥니다. 대규모 상장회사에는 3명 이상이면서 과반수 요건을 적용합니다.",
      sources: [
        {label: "상법 제542조의8 제1항", url: act20991, anchor: "이사 총수의 3분의 1 이상을 독립이사"},
        {label: "제20991호 부칙 제2조", url: transition20991, anchor: "상장회사는 이 법 시행 이후 1년 이내에"},
      ],
    },
    prior: {
      ...priorNotice,
      detail: "종전 소집공고의 이사 선임 후보자 표에는 사외이사 용어가 쓰였습니다.",
      source: {label: "종근당 이사 선임 후보자 표", url: ckdNotice, anchor: "사외이사후보자 등 여부"},
    },
    draft: {
      location: "정관의 이사 수·결원 조항, 이사회 구성표와 소집공고 후보자 표",
      condition: "일반 기준 적용 시 예시입니다. 대규모 기준 적용과 기존 이사의 잔여 임기를 먼저 확인합니다.",
      text: "회사는 이사 총수의 3분의 1 이상을 독립이사로 둔다.",
    },
    unverified: ["2026년 말 확정 자산과 적용 규모 기준", "2027년 선임 후 이사 총원·독립이사 수와 후보 임기"],
  },
  "cumulative-voting": {
    label: "집중투표",
    effectiveOn: "2026-09-10",
    rule: {
      clause: "상법 제542조의7 제3항·법률 제21044호 부칙 제2조",
      change: "최근 사업연도 말 자산총액 2조원 이상인 대상 상장회사는 개정 시행 후 최초 이사 선임 주총 소집부터 정관으로 집중투표를 배제할 수 없습니다.",
      sources: [
        {label: "상법 제542조의7 제3항", url: act21044, anchor: "정관으로 집중투표를 배제할 수 없다"},
        {label: "제21044호 부칙 제2조", url: transition21044, anchor: "제2조(집중투표에 관한 적용례)"},
        {label: "시행령 제33조 · 2조원 기준", url: decree, anchor: "제33조(집중투표에 관한 특례의 대상 회사)"},
      ],
    },
    prior: {
      title: "기업지배구조보고서",
      publishedOn: "2026-06-01", receipt: "20260601000818",
      detail: "종근당은 정관 제27조 제4항에 따라 집중투표제를 채택하지 않았다고 공시했습니다.",
      source: {label: "종근당 집중투표 기재 문단", url: ckdGovernance, anchor: "집중투표제는 채택하고 있지 않습니다"},
    },
    draft: {
      location: "정관 제27조 제4항과 이사 선임 주총 소집공고의 의결권 안내",
      condition: "대상 여부와 이사 선임 주총의 소집 시점을 확인해 배제 조항의 단서 또는 삭제를 검토합니다.",
      text: "다만, 회사가 상법 제542조의7 제2항의 상장회사에 해당하는 경우 집중투표를 배제할 수 없다.",
    },
    unverified: ["2026년 말 확정 자산과 적용 여부", "최초 적용 이사 선임 주총 소집일과 실제 청구 여부"],
  },
  "electronic-agm": {
    label: "전자주총",
    effectiveOn: electronicGuide.effectiveOn,
    rule: {
      clause: "상법 제542조의14 제2항·시행령 제42조의2",
      change: "최근 사업연도 말 별도·개별 자산이 2조원 이상인 상장회사는 병행 개최 대상입니다. 첫 기준 충족 결산을 승인한 정기주총 이후 처음 열리는 주총부터 적용합니다.",
      sources: [
        {label: "상법 제542조의14 제2항", url: electronicAct, anchor: "전자주주총회를 개최하여야 한다"},
        {label: "시행령 제42조의2 · 2조원 기준", url: electronicDecree, anchor: "제42조의2(전자주주총회를 개최해야 하는 상장회사)"},
        {label: "법무부 적용 시점 안내 · PDF 8쪽", url: electronicGuide.guide.url + "#page=8"},
      ],
    },
    prior: {
      ...priorNotice,
      detail: "2026년 소집공고에는 총회 전에 실시하는 전자투표와 전자위임장 안내가 있습니다.",
      source: {label: "종근당 사전 전자투표 안내", url: ckdNotice, anchor: "나. 전자투표에 관한 사항"},
    },
    draft: {
      location: "정관 제17조·제23조, 소집공고의 주총 개최 방식과 의결권 행사 안내",
      condition: "병행 개최가 확정되면 실제 접속·신청·출석·실시간 표결 방법을 기재합니다.",
      text: "본 주주총회는 현장과 전자 방식으로 병행 개최합니다. 전자출석 신청은 [신청 방법·기간], 당일 접속과 표결은 [접속 주소·절차]를 참고하시기 바랍니다.",
    },
    unverified: ["2026년 말 별도 자산과 의무 적용 개시 주총", "실제 개최 방식·접속 주소·전자출석 절차"],
  },
} satisfies Record<Field, Topic>;

export type AgmReviewTopic = keyof typeof agmReviewTopics;

export function agmPeerEvidence(topic: AgmReviewTopic) {
  return precedents.filings.flatMap(filing => filing.rows.filter(row => row.field === topic).map(row => ({
    ...row,
    source: {label: "한세실업 " + row.label, url: filing.url, anchor: row.anchor},
    role: filing.role, publishedOn: filing.publishedOn, receipt: filing.receipt,
  })));
}
