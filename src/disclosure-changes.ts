type ChangeSource = { label: string; url: string };
type ChangeStep = { title: string; detail: string; source?: ChangeSource };

export type DisclosureChange = {
  id: string;
  topic: string;
  company: string;
  title: string;
  status: string;
  steps: [ChangeStep, ChangeStep, ChangeStep, ChangeStep];
  followUp: string;
  detailHref: string;
};

const dividendNotice = {
  label: "DART 배당 사전 안내 · 2. 주요내용",
  url: "https://dart.fss.or.kr/report/viewer.do?rcpNo=20251212801226&dcmNo=10921978&eleId=0&offset=0&length=0&dtd=HTML",
};

export const disclosureChanges: [DisclosureChange, ...DisclosureChange[]] = [
  {
    id: "treasury",
    topic: "자기주식보고서",
    company: "종근당홀딩스 · 2026년 반기보고서",
    title: "반기보고서에 자기주식보고서를 첨부",
    status: "정정 반영 확인",
    steps: [
      {
        title: "반기 말 보유분의 첨부 의무 확인",
        detail: "기준일에 남아 있는 자기주식이 개정 기준의 보고 대상인지 확인해야 했다.",
      },
      {
        title: "1% 요건 삭제",
        detail: "2026.06.30 시행령 개정으로 반기 말·사업연도 말에 자기주식을 보유한 상장회사까지 자기주식보고서 작성 대상이 확대됐다.",
        source: { label: "시행령 제176조의2 제6항", url: "https://www.law.go.kr/LSW/lsInfoP.do?lsiSeq=287509&efYd=20260630&ancYnChk=0&joNo=017602&urlMode=lsInfoP" },
      },
      {
        title: "자기주식보고서 미첨부",
        detail: "2026.08.14 최초 반기보고서의 첨부 목록에 자기주식보고서가 없었다.",
        source: { label: "DART 최초 반기보고서", url: "https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260814003989" },
      },
      {
        title: "별도 첨부 추가",
        detail: "2026.10.12 정정표에서 미첨부 상태가 첨부로 바뀌었고, 본문 ‘주식의 총수 등’도 함께 보완됐다.",
        source: { label: "DART 정정표 · 첨부 변경", url: "https://dart.fss.or.kr/report/viewer.do?rcpNo=20261012000414&dcmNo=11610440&eleId=1&offset=892&length=71768&dtd=dart4.xsd" },
      },
    ],
    followUp: "첨부 반영은 확인했다. 상세표 합계 행의 주식 종류와 교환사채 권리행사 종료일은 원문과 별도로 대조한다.",
    detailHref: "#cases-treasury",
  },
  {
    id: "dividend",
    topic: "결산배당 기준일",
    company: "종근당홀딩스 · 제71기 결산배당",
    title: "배당과 주총의 기준일을 각각 공시",
    status: "후속 공시 확인",
    steps: [
      {
        title: "연말 기준일을 두 권리에 적용할지 확인",
        detail: "12월 31일 기준일 신고는 정기주총 의결권 행사를 위한 것이었다. 결산배당의 기준일은 별도로 확인해야 했다.",
        source: { label: "DART 기준일 신고 · 3. 설정 사유", url: "https://dart.fss.or.kr/report/viewer.do?rcpNo=20251212801213&dcmNo=10921946&eleId=0&offset=0&length=0&dtd=HTML" },
      },
      {
        title: "결산기 말에서 이사회 결정일로",
        detail: "정관 제42조 제2항이 바뀌어 결산배당 기준일을 매 결산기 말에서 이사회가 별도로 정하는 날짜로 변경했다.",
        source: dividendNotice,
      },
      {
        title: "배당기준일은 추후 결정 예정",
        detail: "2025.12.12에는 제71기 배당기준일을 추후 이사회에서 결정한다고 사전 안내했다. 주총 의결권 기준일은 같은 날 별도로 신고했다.",
        source: dividendNotice,
      },
      {
        title: "3월 31일을 배당기준일로 별도 공시",
        detail: "2026.02.25 배당 결정 공시에서 배당기준일 2026.03.31을 확인했다. 주총 의결권 기준일은 2025.12.31이었다.",
        source: { label: "DART 현금·현물배당 결정 · 6번", url: "https://dart.fss.or.kr/report/viewer.do?rcpNo=20260225800635&dcmNo=11054070&eleId=0&offset=0&length=0&dtd=HTML" },
      },
    ],
    followUp: "다음 결산에도 배당기준일 결정·공고, 배당안 공시, 주총 결과를 각각 확인한다.",
    detailHref: "#cases-dividend",
  },
  {
    id: "merger",
    topic: "합병가액 공시",
    company: "메디포스트·이뮤니크 · 회사합병 결정",
    title: "합병 공시에 공정가액 산정 근거를 기재",
    status: "개정 서식 적용 예시",
    steps: [
      {
        title: "개정 전 결의의 공시와 새 서식 대조",
        detail: "2026.12.07 이사회에서 결의한 합병을 종전 제출 사례로 삼아, 개정 이후 결의에 필요한 기재 항목을 확인했다.",
      },
      {
        title: "공정가액 산정과 공시 기준 변경",
        detail: "2026.12.09부터 이사회에서 결의하는 대상 합병에는 주식가격·자산가치·수익가치 등을 종합한 공정가액 기준을 적용한다.",
        source: { label: "금융위 고시 제2026-50호", url: "https://www.fsc.go.kr/po040200/88327" },
      },
      {
        title: "기준시가와 본질가치로 합병비율 산정",
        detail: "종전 제출본은 메디포스트에 기준시가, 이뮤니크에 본질가치를 적용한 산출 근거를 5번에 기재했다.",
        source: { label: "DART 기존 회사합병 결정 · 5번", url: "https://dart.fss.or.kr/report/viewer.do?rcpNo=20261207000380&dcmNo=11693071&eleId=2&offset=3377&length=36480&dtd=dart4.xsd" },
      },
      {
        title: "회사별 고려 요소와 미반영 사유를 명시",
        detail: "새로 결의하는 대상 합병은 개정 서식 5번에 회사별 고려 가치, 산정 방법·시점, 미반영 사유와 합병비율의 연결 근거를 기재한다.",
        source: { label: "금감원 개정 별지 · PDF 558쪽", url: "https://www.fss.or.kr/fss/cmmn/file/fileDown.do?atchFileId=a3df6e23f8f1439690258d8165baf444&fileSn=5#page=558" },
      },
    ],
    followUp: "메디포스트 공시는 종전 기준 적용 사례다. 개정 서식 적용 여부는 대상 거래의 이사회 결의일로 판단한다.",
    detailHref: "#rules-merger-fair-value",
  },
];
