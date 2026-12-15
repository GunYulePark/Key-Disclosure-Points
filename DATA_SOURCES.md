# 데이터 조사·샘플 이관 dry-run

조사일 2026-11-24 / 실제 업로드 0건. 상세 inventory는 민감한 파일명 가능성 때문에 `.local/task00/inventory.json`에만 보관하며 Git/Pages에 올리지 않는다.

## 공시 파싱에 사용한 PDF 원문

2026-12-10 대표 표본에서 아래 PDF 4개를 공식 링크에서 임시로 받았다. 이 시점의 개발 브랜치에 추적된 PDF 원본은 0개다. 집 PC에서는 링크에서 다시 열 수 있다. Git의 [자료 식별 목록](src/reference-catalog.json)에는 프로젝트의 다른 참고 자료가, [연구 원문 목록](research/priority-case-pack-v2.json)에는 공개 연구 원문의 링크와 판본·해시가 기록되어 있다.

| 이번 작업에 사용한 PDF | 확인한 PDF 쪽 |
|---|---|
| [금감원 기업공시서식 작성기준 · 2026.11.13 시행본](https://www.fss.or.kr/fss/cmmn/file/fileDown.do?atchFileId=ec1655e433d04a708565d4faa646b394&fileSn=4) | 94·96·410 |
| [금감원 2026년 3분기 기업공시 설명회](https://www.fss.or.kr/fss/cmmn/file/fileDown.do?atchFileId=dafd3c349b224fa6813346e772240a62&fileSn=1#page=17) | 17 |
| [DART 종근당 개정 정관 · 2026.03.26](https://dart.fss.or.kr/report/download.do?dcmNo=11413140&flNm=%EC%B2%A8%EB%B6%801.+%EC%A0%95%EA%B4%80.pdf) | 15·17 |
| [법무부 전자주주총회 가이드라인](https://www.immigration.go.kr/bbs/moj/182/502351/download.do#page=8) | 8 |

쪽 번호는 PDF 파일의 첫 페이지부터 센다. 이전 파일럿의 6.30 신구조문대비표는 [종근당 자기주식보고서 파싱 결과](RAG_DESIGN.md#종근당-자기주식보고서-파싱-결과)에 있다.

## 2026-12-08 — 합병 등 공정가액과 공시

금융위의 9월 개정예고 PDF(9.15 배포·9.16 보도) 4쪽과 상장협 시행 안내 3쪽을 대조했다. 금융위 게시물 첨부와 제공본의 SHA-256이 일치했다. [자료 식별 목록](src/reference-catalog.json)에 두 판본을, [공통 기준](src/common-rule-guide.json)에 법조문·PDF 쪽수와 적용사항을 기록했다. [금융위원회 개정예고](https://www.fsc.go.kr/no010101/87715)

법률 제21908호 부칙 제2·3조와 대통령령 제36924호(12.8 공포)에서 12.9 시행과 이사회 결의 적용례를 확인했다. 12.1 금융위 설명의 평가 가정·한계, 주식연계보상·겸직·지분 변동과 9월 예고의 서류 위치는 제출 전 고시·서식 확인 항목으로 뒀다. 확인일의 국가법령정보센터 고시 본문은 11.13 시행본이다. [개정 법률](https://law.go.kr/LSW/lsRvsDocListP.do?chrClsCd=010202&lsId=010513&lsRvsGubun=all) · [개정 시행령](https://www.law.go.kr/LSW/lsRvsDocListP.do?chrClsCd=010202&lsId=010817&lsRvsGubun=all) · [금융위 12.1 설명](https://m.korea.kr/briefing/pressReleaseView.do?newsId=156791724)

엔피·위지윅스튜디오의 5.27 정정 증권신고서의 일반주주 보호방안 요약표에서 4.8 결의, 기준시가 비율, 자발적 외부평가와 겸직 이사의 의결권 불행사를 확인했다. 종전 기준 사례로 등록했다. [KIND 정정 신고서](https://kind.krx.co.kr/external/2026/05/27/000393/20260527000944/10081.htm)

## 2026-12-07 — 상장협 전자주주총회 표준규정

사용자가 제공한 공문 상장협법제 26-771(1쪽)과 첨부 3종을 대조했다. 새 전자주총 운영규정 PDF 1–6쪽에서 소집·출석·표결·장애·기록 절차를 확인했다. 기존 표준주총 운영규정 PDF 9–13쪽에서 개정 요지와 신구조문을 확인했다. 표준정관 PDF 29·56–57쪽에서 제20조 제1·2항 문구 유지, 의장 연기·속행 권한 주석 신설, 부칙 예시를 확인했다. PDF 쪽은 표지부터 센다. 원본 식별값 4건은 [자료 식별 목록](src/reference-catalog.json), 공개 요약과 조문별 인용 위치는 [공통 기준](src/common-rule-guide.json)에 기록했다. 원본 및 추출 전문은 로컬에 둔다. [상장협 표준규정 회원 게시판](https://www.klca.or.kr/sub/law/standards.asp)

시행령 제42조의2–제42조의9, 법무부 가이드라인 인쇄 5–6쪽(개최 기준과 시기)을 대조했다. 회사 적용에는 3분기 수치와 승인 결산을 구분하고, 공개 주총 소집공고와 유한양행의 정관 부칙 사례를 연결했다. [상법 시행령](https://www.law.go.kr/LSW/lsInfoP.do?ancYnChk=0&chrClsCd=010202&efYd=20270101&joNo=004202&lsiSeq=288205&urlMode=lsInfoP) · [법무부 가이드라인](https://www.moj.go.kr/bbs/moj/495/612621/artclView.do)

## 2026-12-04 — CKD-510 마일스톤 챗봇 근거

종근당 2025년 사업보고서(20260318001376)의 [연결 재무상태표](https://dart.fss.or.kr/report/viewer.do?rcpNo=20260318001376&dcmNo=11142292&eleId=20&offset=425596&length=58608&dtd=dart4.xsd)에서 자산총액 1,800,298,497,462원, 자본총계 1,006,355,957,106원, 자본금 34,506,950,000원을, [연결 손익계산서](https://dart.fss.or.kr/report/viewer.do?rcpNo=20260318001376&dcmNo=11142292&eleId=21&offset=484204&length=20759&dtd=dart4.xsd)에서 매출액 1,692,403,987,134원을 확인했다. 결산 후 조정 전 공시 수치다.

[2023년 최초 기술이전 공시](https://dart.fss.or.kr/report/viewer.do?rcpNo=20231106800224&dcmNo=9483150&eleId=0&offset=0&length=0&dtd=HTML)와 [2025년 첫 개발 마일스톤 자율공시](https://dart.fss.or.kr/report/viewer.do?rcpNo=20250522800261&dcmNo=10655815&eleId=0&offset=0&length=0&dtd=HTML)를 실제 작성례로 연결했다. [2026년 3분기보고서](https://dart.fss.or.kr/report/viewer.do?rcpNo=20261116002243&dcmNo=11662807&eleId=17&offset=274968&length=163242&dtd=dart4.xsd)에서 계약 총액·계약금·기수취 개발 마일스톤을 대조했다. 금액 기준과 최종 단계는 KIND 11925 PDF 18쪽, 작성 항목은 22쪽, 포괄공시 원칙은 4쪽을 참조한다.

## 2026-12-04 — KIND 제약·바이오 포괄공시 가이드라인

[유가증권시장 게시물 11925](https://kind.krx.co.kr/disclosureinfo/searchmaterials.do?method=searchMaterialsSubDetail&forward=searchmaterials_detail&contnId=11925)은 2026.12.03에 게시됐다. KIND 게시물과 첨부 PDF에서 별도의 시행일 또는 경과조치는 확인되지 않았다. [공식 PDF](https://kind.krx.co.kr/external/dst/reference/11925/%EC%9C%A0%EA%B0%80%EC%A6%9D%EA%B6%8C%EC%8B%9C%EC%9E%A5%20%EC%A0%9C%EC%95%BD%EB%B0%94%EC%9D%B4%EC%98%A4%20%ED%8F%AC%EA%B4%84%EA%B3%B5%EC%8B%9C%20%EA%B0%80%EC%9D%B4%EB%93%9C%EB%9D%BC%EC%9D%B8%282026.12%29.pdf)와 사용자가 제공한 PDF 22쪽의 SHA-256은 모두 `3a02d583c31fa74412586527a8d2d55c731c4e148f21ccec597fbcd2226c0527`이다. 코스닥 자료는 별도 게시물 11926이다.

PDF 2, 6–12, 14–18, 20–22쪽의 노란색 변경 표시를 지면에서 확인했다. [페이지별 적용 근거와 3사 점검](src/bio-december-guide.json), [접수 PDF 일치 판별](src/reference-catalog.json)을 등록했다. 페이지 번호는 파일에서 바로 이동할 수 있도록 표지부터 센 PDF 기준이다. 다운로드 원본과 지면 이미지는 로컬 검증용이며 저장소에는 공식 링크와 요약을 저장한다.

## 2026-11-30 — KIND 기업지배구조보고서 작성 자료

KIND 게시물 11906의 시행일과 적용대상, 전문 PDF 81쪽, 개정 내용 PDF 17쪽을 확인했다. 전문은 SHA-256 `40e4f11ff516e2a472c26251808f167cd38c7496058710740e59fbfbe7bb1cdd`, 개정 내용은 `aab5291fd749a192271a518845863cec35a473f515f432d2a4d705c182410a41`이다. 개발판에는 [쪽별 연결 데이터](src/governance-krx.json)를 저장했다. [개정 통보](https://kind.krx.co.kr/disclosureinfo/searchmaterials.do?method=searchMaterialsSubDetail&forward=searchmaterials_detail&contnId=11906) · [전문](https://kind.krx.co.kr/external/dst/reference/11906/%EA%B8%B0%EC%97%85%EC%A7%80%EB%B0%B0%EA%B5%AC%EC%A1%B0%20%EB%B3%B4%EA%B3%A0%EC%84%9C%20%EA%B0%80%EC%9D%B4%EB%93%9C%EB%9D%BC%EC%9D%B8%20%28%EC%A0%84%EB%AC%B8%29.pdf) · [개정 내용](https://kind.krx.co.kr/external/dst/reference/11906/%EA%B8%B0%EC%97%85%EC%A7%80%EB%B0%B0%EA%B5%AC%EC%A1%B0%EB%B3%B4%EA%B3%A0%EC%84%9C%20%EA%B0%80%EC%9D%B4%EB%93%9C%EB%9D%BC%EC%9D%B8%20%EA%B0%9C%EC%A0%95%20%EB%82%B4%EC%9A%A9.pdf)

자료실 11823은 신규 중복상장 절차, 11635는 유가증권시장 공시·상장 업무해설서의 지배구조 공시 절(PDF 195~196쪽), 11618은 2025년 12월 비교판이다. 11212와 11197은 2025년 당시의 중점점검과 핵심지표 확인 자료로 사용한다. 2026년 11월 이후 보고서 작성 항목은 11906을 기준으로 확인한다.

## 2026-12-11 — 회사별 수집과 타사 사례의 범위

종근당, 종근당홀딩스, 경보제약의 공시를 회사별로 정기 수집한다. 종근당바이오를 포함한 범위 밖 회사는 작성·정정 판단에 도움이 되는 개별 사례를 선정한다. 사례의 이유와 적용 조건, 회사명, 접수번호와 판본, 관련 원문 발췌·위치, 공식 링크를 보관한다. 답변의 회사별 결론에는 질문한 회사의 직접 근거가 필요하다.

## 2026-12-15 — 공시 규정 판본, 검색 인덱스와 저장량 실측

서울 개발 Supabase의 계획은 Free이며 상태는 `ACTIVE_HEALTHY`이다. 읽기 전용 SQL에서 Postgres DB **12,900,019바이트**(500MB 기준 약 2.6%), 비공개 원본 버킷 **679,729바이트**(1GB 기준 약 0.07%)를 확인했다. 승인된 workspace에 법령 문서·판본·원본 각 2건, 원문 인용과 위치 각 4건, 참고 사이트 9건이 있다. `vector` 확장, 규정 전문 검색용 청크 테이블과 임베딩 테이블은 조회되지 않았다. SQL의 DB 크기는 호스팅 디스크 전체와 구분한다. [Supabase 요금제](https://supabase.com/pricing) · [DB·디스크 구분](https://supabase.com/docs/guides/platform/database-size)

같은 날 보완 후 활성 로컬 Hybrid 인덱스 7개에서 **3,035청크·29,200,807바이트**를 확인했다. 기존 공시·기관자료 1,269개, 금감원 서식 156개, KRX 제약·바이오 15개, 법령·금융위 고시 1,595개다. 이 크기는 임베딩을 포함한 활성 검색 파일의 합계다. HTML·PDF 원본과 모델 캐시는 별도 저장한다. 중앙 SQL과 Storage 수치는 읽기 전용 실측치다.

| 12월 15일 재확인 후 검색 범위 | 판본과 원문 위치 |
|---|---|
| 금감원 기업공시서식 작성기준 | 9월 30일·11월 13일·12월 9일 시행본. 공통 5개와 12월 9일 신설 7개 조항을 검색한다. 최신 PDF 418쪽에서 본문 조항 360개의 제목·시작 쪽을 확인했다. 검증 본문은 12개 조항에 수록하고 나머지 조항은 원문 위치와 본문 검토 미확인을 표시한다. [금감원 공지](https://dart.fss.or.kr/info/selectGuide.do?seqno=453) |
| KRX 유가증권시장 제약·바이오 포괄공시 가이드라인 | 12월 3일 게시본의 11개 주제와 15개 검증 위치. 탑라인·CSR은 8쪽, 기술이전 계약의 금액 기준은 17쪽이다. 별도 시행일은 미확인이다. [KIND 11925](https://kind.krx.co.kr/disclosureinfo/searchmaterials.do?method=searchMaterialsSubDetail&forward=searchmaterials_detail&contnId=11925) |
| 금융위원회 고시와 법령 4종 | 고시 2개, 자본시장법 시행령 7개, 자본시장법 1개, 상법 시행령 2개 시행 판본. 지정된 조문과 본문·항·호, SHA-256, XPath, 공식 링크를 기록한다. [금융위 확정 고시](https://www.fsc.go.kr/po040200/88327) · [등록 범위와 조문 해시](research/statutory-search-sources.json) |

금감원 신설 조항의 표 8개는 원본의 표와 단위 표시 영역을 직접 열도록 저장했다. 제12-2-6조의 PDF 273쪽은 예측치·실적치 각 1~3차년도와 단위 `백만원, %`를 공식 지면에서 확인한다. 별지와 부칙의 전체 본문 검증은 남아 있다. [금감원 PDF 273쪽](https://www.fss.or.kr/fss/cmmn/file/fileDown.do?atchFileId=a3df6e23f8f1439690258d8165baf444&fileSn=4#page=273)

2026-12-16에는 KRX 법무포털에서 유가증권시장 공시규정 제2481호(7월 31일 공포·8월 3일 시행), 시행세칙 제2504호(9월 11일 공포·9월 14일 시행)의 공식 목록과 HTML 본문·동일 판본 HWP를 대조했다. 공시규정 9개와 시행세칙 5개 조항에서 207개 발췌를 적재했다. 원문 HWP의 SHA-256과 해당 조문 위치를 저장한다. 개발판에서 원문 발췌 행 강조, 공식 HWP, 법무포털을 열 수 있다. 등록 시행일 이전 판본과 검증 범위 밖의 조항은 미확인으로 표시한다. [KRX 법무포털](https://rule.krx.co.kr/out/index.do)

이후 활성 로컬 인덱스는 **8개·3,242청크·31,002,053바이트**로 실측했다. 규정 검색 4개 인덱스는 1,973청크·18,877,045바이트다. Supabase는 같은 날 읽기 전용 재조회에서 DB 12,900,019바이트, 비공개 원본 2건 679,729바이트, 인용과 위치 각 4건이었다.

상법 본문 5개 시행본의 지정 15개 조항과 법률 제21448호 부칙 4개 조항을 추가했다. 상법 본문의 현재 제542조의14는 자기주식 신탁계약, 2027년 1월 1일 시행 예정인 동일 번호 조문은 전자주주총회다. 부칙 제2조제1항제1호나목은 기존 교환·상환 대상 자기주식의 경과조치다. 개정문을 열면 해당 문단을 바로 확인할 수 있다. 이 단계의 규정 검색은 **2,482청크·23,594,909바이트**, 활성 로컬 전체는 **3,751청크·35,719,971바이트**이다. [상법 연혁과 제21448호 개정문](https://www.law.go.kr/LSW/lsRvsDocListP.do?chrClsCd=010202&lsId=001702&lsRvsGubun=all)

이어서 금감원 공식 목록에서 3월 1일~12월 9일 시행본 11개의 첨부 33개 PDF SHA-256을 대조했다. 8월 14일 당시의 작성기준은 8월 3일 시행본이며 제3-4-2조 작성지침은 PDF 94쪽(인쇄 88쪽)에 있다. 10월 22일에는 9월 30일 시행본 PDF 94쪽, 12월 16일에는 12월 9일 시행본 PDF 96쪽을 인용한다. 확인한 33개 PDF 원본의 합계는 41,984,614바이트다. 로컬 검색은 전체 **4,085청크·40,658,059바이트**, 규정 부분 **2,816청크·28,533,051바이트**를 기록했다. [8월 3일 금감원 공지](https://dart.fss.or.kr/info/selectGuide.do?seqno=448) · [9월 30일 금감원 공지](https://dart.fss.or.kr/info/selectGuide.do?seqno=450)

12월 16일 지면 순서로 11개 판본을 다시 분석했다. 최신판 360개 조항의 제목과 시작 쪽에 더해 18개 조항의 본문을 검색한다. 예를 들어 `a2a4314740874909620306da`는 제8-1-2조의 193쪽 원래 33번 줄을 지정한다. 규정 검색 **2,873청크·29,169,594바이트**, 로컬 전체 **4,142청크·41,294,602바이트**를 실측했다. 승인된 개발 Supabase의 00:52 재조회는 법령 원본 2건·679,729바이트, 인용과 위치 각각 4건, DB 12,900,019바이트였다. [금감원 PDF 193쪽](https://www.fss.or.kr/fss/cmmn/file/fileDown.do?atchFileId=a3df6e23f8f1439690258d8165baf444&fileSn=4#page=193)

자기주식 서식의 판본별 표 77개에는 읽기 순서가 보존된 다단 머리글, 단위, PDF 쪽과 사각형이 있다. 9월 30일 시행본의 단기계획 이행현황 `42387637837ae78fad97cb50`은 PDF 93쪽의 `전기계획수량(A)`, `당기이행수량(B)`, `이행률(B/A)`과 `주, %`를 연결한다. 이 단계에서 규정 검색 **2,935청크·29,547,728바이트**, 활성 전체 **4,204청크·41,672,736바이트**를 다시 측정했다. [9월 30일 금감원 공지](https://dart.fss.or.kr/info/selectGuide.do?seqno=450)

KRX는 11월 5일에 기업지배구조보고서 가이드라인을 게시했다. 11월 6일 이후 제출하는 보고서에 적용된다. 전문 81쪽·990,144바이트와 개정 내용 17쪽·510,107바이트를 공식 첨부 링크에서 다시 받아 동일 해시를 확인했다. 시행판의 원문 23개 구간을 넣어 현재 규정 검색 **2,958청크·29,757,672바이트**, 활성 전체 **4,227청크·41,882,680바이트**를 실측했다. [KRX 개정 통보](https://kind.krx.co.kr/disclosureinfo/searchmaterials.do?method=searchMaterialsSubDetail&forward=searchmaterials_detail&contnId=11906)

공개 기관 참고자료도 12월 16일에 다시 확인했다. 법무부 전자주총 가이드라인의 PDF 8쪽·23쪽 구간 4개는 기존 업무 공시 인덱스에 포함된다. 12월 15일 자료는 발표한 가이드라인에 따른 시범 행사 안내다. 금감원 8월 28일 제약·바이오 정기보고서 공시 모범사례는 HWP 123,904바이트의 SHA-256 `7ac2e07cdc41…`와 텍스트를 확인했다. 별도 검색 적재 전이다. [법무부 가이드라인](https://www.moj.go.kr/bbs/moj/495/612621/artclView.do) · [12월 15일 시범 안내](https://www.moj.go.kr/bbs/moj/182/613279/artclView.do) · [금감원 모범사례](https://dart.fss.or.kr/info/selectGuide1.do?seqno=449)

자산 2조원 관련 상법 시행령의 독립이사·감사위원회·이해관계자 거래와 자본시장법의 이사회 성별 구성 조항을 현행판에서 확인했다. 전자주총 개최와 운영 조항은 2027년 1월 1일 시행 예정판의 원문 위치를 보존한다. 현재 규정 검색 **3,488청크·34,600,472바이트**, 로컬 전체 **4,757청크·46,725,480바이트**다. [상법 시행령 현행판](https://www.law.go.kr/LSW/lsInfoP.do?lsiSeq=288205&efYd=20260723) · [2027년 시행 예정판](https://www.law.go.kr/LSW/lsInfoP.do?lsiSeq=288205&efYd=20270101) · [자본시장법 제165조의20](https://www.law.go.kr/법령/자본시장과금융투자업에관한법률/제165조의20)

금감원 제약·바이오 정기보고서 모범사례 HWP는 Rhwp로 인쇄 지면을 대조한 뒤 10개 청크를 적재했다. `e2dfb02644bffde1c0ad7954`는 2026년 8월 28일 게시, 인쇄 13쪽, 3년 이력관리 지침, 원문 SHA-256 `7ac2e07cdc41…`와 해당 좌표를 보존한다. 최신 실측은 규정 **3,498청크·34,690,775바이트**, 활성 전체 **4,767청크·46,815,783바이트**다. [금감원 449](https://dart.fss.or.kr/info/selectGuide1.do?seqno=449) · [Rhwp](https://github.com/edwardkim/rhwp)

금감원 PDF 33개, KRX PDF 3개·HWP 2개, 법령·고시 HTML 18개와 금감원 모범사례 HWP 1개의 로컬 파일 합계는 **81,894,766바이트**다. 공시 회사별 원문, 미리보기와 실험 자료는 이 합계에서 제외했다. 로컬 모델 캐시 135,392,674바이트는 여러 인덱스가 공유한다.

저장 예로 `cd-36756`의 제176조의2 제6항은 시행일 `2026-10-13`, 원문 XPath `/html/body/div/div/div[3]/div[262]/div/p[25]`, 원문과 조문 해시를 가진다. 발췌문은 “사업연도 개시일부터 6개월이 되는 날 및 사업연도 말일”의 기준, 자기주식보고서 작성과 이사회 승인을 포함한다. 원문 링크에서 해당 문단으로 이동하는 것을 브라우저로 확인했다. 같은 조문은 등록한 6월 30일~12월 9일 자본시장법 시행령 7개 판본에서 동일했다. [국가법령정보센터 10월 13일 시행본](https://www.law.go.kr/LSW/lsInfoR.do?lsiSeq=291081&chrClsCd=010202&efYd=20261013&ancYnChk=0&urlMode=lsInfoP)

| 저장·검증 경로 | 실제 데이터 |
|---|---|
| Supabase Postgres·비공개 Storage | 상법 개정문·부칙 모음과 상법 시행령 제33조 원본. 제33조 판본 라벨 `2026.07.23 시행/대통령령 제36511호`, HTML 14,867바이트, SHA-256 접두 `e6904b7bed3f`, 인용 `2조원 이상`의 정규화 위치 229–234. 해당 두 판본의 구조화된 `published_on`·`effective_from`은 NULL이다. |
| 금감원 서식 원본 및 로컬 검증표 | 9월 30일, 11월 13일, 12월 9일 시행본의 PDF 9개를 다시 받아 해시를 확인했다. 12월 15일 목록에 새 대기 공지는 0건이다. 12월 9일 제12-2-1조는 PDF 266–267쪽이며 11월판과 조문 해시가 다르다. 지정 5개 조항의 판본과 위치를 기록한다. |
| 별도 합병 규정 검색 파일럿 | 18개 노드·14개 관계에 금융위 고시와 금감원 별지의 요약·링크·조문·쪽수를 수록한다. 12월 8일 종전판, 9일 개정판을 검색했다. 15일 질의는 확인 기간이 9일까지여서 `outside_snapshot`을 반환했다. |
| 개발판 주제별 Hybrid 인덱스 | 자기주식 45, 배당 90, 정정 123, 회사 업무·일부 기관자료 1,011개로 총 1,269청크·12,125,008바이트. 384차원 벡터, 공개일과 보고기간, 원문 해시·위치를 사용한다. 마지막 확인일은 자기주식 12월 11일, 배당·업무 12일, 정정 15일이다. |

예를 들어 종근당 정정 반기보고서의 상세 합계 청크 `14ce6f27b8444b43b3b58f6b`는 종목코드 `185750`, 공개일 `2026-10-22`, 결산기 `2026-06-30`, 접수 `20261022000500`, 정정판 표시, 원문 SHA-256, XPath `/html/body/table[8]/tbody/tr[7]`를 보존한다. [DART 합계 행](https://dart.fss.or.kr/report/viewer.do?rcpNo=20261022000500&dcmNo=11624747&eleId=9&offset=132305&length=59337&dtd=dart4.xsd#:~:text=%EC%B4%9D%EA%B3%84,4.54)

초기 실사에서 12월 3일 KRX 제약·바이오 가이드라인은 [프로젝트 요약](src/bio-december-guide.json)에 있었으며 당시 업무 인덱스에서 기관 자료 ID로 일치한 청크는 0개였다. 당시 업무 인덱스에는 기업지배구조 가이드라인 11906과 법무부 전자주총 가이드라인 일부가 있었다. 금감원 목록 확인 명령과 로컬 정정 인덱스 갱신 명령은 별도다. 공시 규정 전반의 새 판본 탐지·검증·적재 자동화가 남아 있다. [금감원 작성기준](https://dart.fss.or.kr/info/selectGuide.do?seqno=453) · [금융위 확정 고시](https://www.fsc.go.kr/po040200/88327) · [KIND 가이드라인 자료실](https://kind.krx.co.kr/disclosureinfo/searchmaterials.do?method=searchMaterialsSub)

공시 질문의 라이브러리 실행을 대조했다. 금감원 제12-2-1조를 직접 물었을 때 후보 4개 중 정확한 266–267쪽 링크는 없었다. KRX 제약·바이오 12월 가이드라인을 물었을 때 후보 3개는 모두 회사 공시였으며 가이드라인 11925 원문은 없었다. KRX 지배구조 가이드라인 11906은 후보에 들어왔고, 홀딩스 전자주총 소집공고 질문은 법무부 가이드라인 23쪽과 당시 공시 위치를 같이 확인했다.

같은 날 금감원 지정 5개 조항에 독립적인 규정 검색을 연결했다. 원문 PDF 3개를 판본별로 파싱해 발췌 134개, 임베딩 134개, 강조 좌표 5,064개를 기록했다. 인덱스는 로컬 1,951,551바이트다. 제12-2-1조의 12월 9일 시행본은 `general-453`, PDF 266–267쪽, 원본 SHA-256 접두 `aad320bdcc22`로 저장된다. 예시 청크 `2a74985d7d5091996fb712a4`의 266쪽은 52개 좌표를 가지며 개발판으로 원본 PDF를 열어 확인했다. 11월 13일판 266–268쪽과의 본문 해시 차이도 표시한다. [12월 9일 시행본 PDF](https://www.fss.or.kr/fss/cmmn/file/fileDown.do?atchFileId=a3df6e23f8f1439690258d8165baf444&fileSn=4#page=266)

KRX 11925는 PDF 일부 쪽에서 그림 위주의 원문 때문에 일반 텍스트 추출이 불완전하다. OCR은 쪽과 구간을 찾는 데 활용했다. 임상 결과·기술이전·마일스톤 등 11개 검토 항목의 15개 원문 구간을 렌더링과 대조해 요약 및 강조 위치를 검색 인덱스에 연결했다. 로컬 인덱스는 131,949바이트다. 게시일은 12월 3일이며 별도 시행일은 미확인이다. 예를 들어 임상 결과의 PDF 8쪽은 Topline Data 또는 CSR 수령 구간에 연결한다. 기술이전 금액은 17쪽, 단계별 최종 마일스톤은 18쪽, 누적액·잔액 예시는 22쪽을 연결한다. [KIND 공식 공지](https://kind.krx.co.kr/disclosureinfo/searchmaterials.do?method=searchMaterialsSubDetail&forward=searchmaterials_detail&contnId=11925)

## 2026-11-27 — 사례 발췌와 규정 전문 저장 기준

경쟁사·타사 사례 및 연구용 회사 공시는 필요한 원문 발췌·표 위치·접수번호·판본·공식 링크를 보관한다. 전체 회사 공시와 첨부의 이관은 파일별 보관 근거와 별도 승인 예외가 있는 경우에만 준비한다. 공시 검색 화면은 링크와 필요한 목록 정보만 남긴다. 법령·공시 작성기준·공식 지침은 전문 텍스트를 판본별로 저장하고, 조항 및 원문의 쪽·표·문단 위치를 연결한다. 허락이 확인된 규정 원본은 페이지·각주 대조에 필요한 범위에서 비공개 Storage에 둔다.

서울 개발 Supabase에서 DB 전체 12,760,755바이트, 프로젝트 테이블·인덱스 720,896바이트, 비공개 버킷의 법령 원본 2개 679,729바이트를 읽기 전용으로 확인했다. DB 전문 저장에 따른 실제 추가량은 후속 적재에서 별도로 측정한다. [Supabase Free 한도](https://supabase.com/pricing)

연구 캐시 76개를 해시와 인용 위치로 검증했다. 회사 사례 자료 63개 원본은 16,759,666바이트였고, 이미 선정된 텍스트 구절만 합치면 UTF-8 2,144바이트다. 사례 63개와 검색 목록 6개의 발췌·위치·링크·문서 정보는 압축 없는 JSON으로 약 39.4KB다. 규정·지침 7개는 추출 본문 약 1.49MB로 집계했다. 추출 크기는 스캔·표·첨부 이용권한 검증 결과나 DB 사용량과 구분한다. 이번 작업은 로컬 계획 검증이며 추가 중앙 데이터 쓰기는 0건이다.

```powershell
python scripts/research_retention.py --cache .local/case-research/originals
# 필요한 경우 --out .local/retention/<새-파일>.json으로 저장 계획을 확인
```

## 2026-11-26 — 연구 원본 첫 배치

연구 캐시 76개를 다시 검증했다. 국가법령정보센터의 제정·개정문과 상법 시행령 제33조 HTML 2개(679,729바이트)는 공식 이용정책과 저작권법 제7조를 근거로 개발 전용 비공개 버킷에 이관했다. 출처 URL, 버전, 해시, 기존 ID와 4개 인용 위치를 DB에 연결했다. [국가법령정보센터 이용정책](https://www.law.go.kr/LSW/legalCopyright.do?menuId=803&subMenuId=79) · [저작권법 제7조](https://www.law.go.kr/lsLinkCommonInfo.do?chrClsCd=010202&lsJoLnkSeq=1029423769)

남은 연구 캐시 74개는 DART 65개, 금감원 PDF·HWP 3개, KIND 3개, 기업 사이트 3개다. Open DART는 원문 API 활용을 안내한다. 이번 캐시에 있는 뷰어 HTML·첨부 이미지·PDF에는 해당 파일의 출처와 사용 범위를 대조하고 이관한다. 아래 별도 3.06MB 샘플은 별개의 후보로 유지한다. [Open DART 서비스 소개](https://opendart.fss.or.kr/intro/main.do) · [Open DART 이용약관](https://opendart.fss.or.kr/intro/terms.do)

## 2026-11-26 — 74개 원본의 파일별 보관 근거 확인

[`research/original-retention-review.json`](research/original-retention-review.json)에 74개 원본의 ID·출처 URL·형식·SHA-256과 적용한 권리 확인 항목을 기록했다. 이번 확인에서 해당 파일의 비공개 중앙 보관 근거가 확인된 추가 원본은 0개다. 원본과 기록은 그대로 유지하고 권리가 확인되면 해당 SHA의 결정만 갱신한다.

| 항목 | 파일 수 | 결정 근거 |
|---|---:|---|
| DART 기업 제출 공시·첨부 | 57 | 제출인 작성물과 첨부에 제3자 권리가 포함될 수 있다. Open DART API 공개·접근 허용 범위만으로 이 HTML·이미지·PDF 파일 전체 보관 근거를 확인할 수 없었다. |
| DART 공시목록 화면 응답 | 6 | 공공데이터포털의 공시검색 API 이용허락 범위는 해당 API 데이터에 적용한다. 현재 해시에 해당하는 DART 웹 검색 HTML의 별도 저장 근거는 확인되지 않았다. |
| 금융감독원 게시 안내 HTML·원본 첨부 | 5 | 안내 HTML 2개는 금감원 권리 표시가 있고, 작성기준 PDF·설명회 PDF·모범사례 HWP 3개에서 파일 보관을 뒷받침하는 공공누리 표기를 확인하지 못했다. |
| KIND 내 회사 제출 HTML | 3 | 공시의 공개 열람을 확인했다. 제출인 원본의 별도 보관 허락은 미확인이다. |
| 삼성전자 IR HTML | 2 | 보관한 HTML의 저작권 고지에서 무단 복사·배포 제한을 확인했다. |
| 종근당 IR HTML | 1 | 사이트 및 보관 사본의 저작권 표시는 확인했으며 이 HTML의 중앙 보관 허락은 미확인이다. |

API 이용조건이 확인된 결과가 필요하면 기존 웹 HTML을 그대로 대체하지 말고 공공데이터 API에서 받은 응답을 새 출처로 등록한다. 출처나 파일 버전이 바뀌면 해시와 인용 위치를 다시 확인한다. [공공데이터포털 금감원 공시검색](https://www.data.go.kr/data/3075133/openapi.do) · [Open DART 이용약관](https://opendart.fss.or.kr/intro/terms.do) · [삼성전자 주주총회 IR](https://www.samsung.com/sec/ir/governance-csr/general-meeting-of-shareholders/)

## 저장 위치

| 위치 | 내용 | 동기화/권리 상태 |
|---|---|---|
| 이 저장소 `src/*.json` | 회사/공통 기준/현재 9건·과거 11건 검토·근거 | Git으로 복구 가능, 법적 승인 데이터 아님 |
| `monitoring/`, `public/data/` | 목록·큐·수집 이력·AI 캐시/호출 장부 | Git에 존재, 중복 파일은 용도별 보존 |
| 작업환경 상위 `data/evidence` | PDF/HWP/HTML/텍스트·페이지 이미지 | 로컬에만 존재, 공식 출처/권리/해시 확인 후 샘플 승인 필요 |
| 작업환경 상위 `data/*.json` | legacy 표 대사·수집·정정·근거 manifest | 공개/비공개/권리 분류 필요, 자동 이전 금지 |
| 공개 사이트 origin의 IndexedDB | `disclosure-reference-documents` v1 / `documents` | PC·프로필별 원본/텍스트. 내용·용량은 이번 파일 조사로 알 수 없음 |
| 상위 `sites/disclosure-desk` | 비공개 검토/메일 코드, D1 schema·로컬 cache | 별도 저장소. remote D1 행/용량 미조회, 사용자 기록 자동 이관 금지 |
| 외부 첨부/OneDrive 등 | 이전 대화에서 언급한 제공 PDF | 작업 루트 밖은 조사하지 않음. 별도 동의/선택 필요 |

`.git`, dependencies, Pages 산출물, `.next/.vinext/.wrangler`, vendor, tmp, 비밀파일과 symlink/junction은 제외했다. 따라서 아래 수치는 디스크 전체/모든 DB의 총용량이 아니다.

## 첫 로컬 조사 실측

선정 경로 745파일 / 45,347,804 bytes, hash 기준 687종 / 43,140,802 bytes, 중복 사본 58개, 읽기 실패 0개. 생성 시점의 조사 결과이며 이후 문서 추가로 재실행 수치는 달라진다.

| 분류 | 파일 | bytes | 처리 |
|---|---:|---:|---|
| 공식 URL·SHA 일치, 권리/이관 승인 대기 | 54 | 20,253,679 | 출처 확인일 뿐 자동 전송 승인 아님 |
| legacy 자료 추가 검토 | 472 | 21,822,325 | 출처/접근 수준/파생물 관계 확인 |
| private 앱/데이터 | 137 | 1,815,320 | 이전 대상 제외 |
| private 또는 미분류 | 24 | 908,357 | 이전 대상 제외 |
| 소스/문서 | 47 | 474,662 | 별도 비밀정보 점검 후 선택 Git 관리 |
| 테스트 자료 | 11 | 73,461 | fixture, 실제 정답과 구분 |

공식 근거 hash 참조 87회는 반복 출현을 포함한다. 이번 스캔의 파일 hash와 매칭되지 않은 참조는 0회였지만, 이를 전체 원문 확보/인용 의미 검증/평가 완료로 해석하지 않는다. 자동 검사로 정정 관계와 참조 무결성 전체를 증명한 것은 아니다.

## 샘플 후보 (dry-run, 승인 전)

| 종류 | 기존 ID / 실제 로컬 사본 | 크기 | SHA-256 |
|---|---|---:|---|
| 금감원 PDF | `current-body`, 기존 작업자료 `data/evidence/2026-10-16/form-0930-4.pdf` | 3,046,810 | `776d455811672520dd5e27591c6bc8c9258230ecd704baf2622f22abeeb6113b` |
| DART HTML | `20260831800474-body`, 접수번호 `20260831800474` | 14,010 | `94be587f63adfac08132ff193b4539e77186d2c53165b916596d87fa3d22b6e6` |

합계 3,060,820 bytes, missing sample type 없음. URL과 기존 ID는 `.local/task00/sample-dry-run.json`에서 재확인한다. 샘플은 최초 발견 순서로 선택한 **과거 버전 검증용 후보**이며 최신 현행 규정/현재 공시로 등록하지 않는다. HTML을 원문 ZIP/XML을 받았다고 표시하지 않는다. 실제 승인 평가 레코드는 확인되지 않았으므로 TASK 01에서 합성 fixture를 `unverified`로 표시해 인터페이스만 검증한다.

## TASK 01 샘플 E2E 인수 기준

1. 대상 개발 ref와 프로젝트 용도·무료 상태·권한, 두 파일의 외부 저장/보관 권리와 이관 승인을 확인한다.
2. 기존 사본을 백업하고 manifest/기존 ID/URL/해시/길이를 고정한다. 공개 repo에 원본을 추가하지 않는다.
3. staging DB 레코드와 immutable private 경로를 만든다. 원본 업로드 후 다른 실행 환경에서 내려받아 SHA/길이를 확인한다.
4. PDF 한 문장과 HTML 한 표/문단을 기존 근거 ID alias와 연결한다. 페이지/원문 일치와 FK를 확인한다. 좌표 뷰어의 완성은 TASK 02에서 별도 인수한다.
5. 원본/근거 검증 실패 시 ready 전환 차단. 승인 없는 QA는 평가 점수 분모에서 제외. 같은 idempotency key 재실행 시 문서/객체 증가 없음.
6. 다른 workspace/anon/미승인 사용자 접근 거부, editor 동시 revision 충돌, holdout 접근 차단을 **실 DB**에서 검증한다.
7. 회사 PC·두 번째 깨끗한 환경이 같은 version/object hash를 읽는지 검증하고 실제 집 PC 확인 여부를 별도 기록한다.
8. DB+Storage 백업을 분리 저장하고 복원한다. 기존 로컬 파일과 운영 데이터는 삭제하지 않는다.

재현 명령은 `OPERATIONS.md` 참조. 상세 inventory·개인 업로드·임시 secret 값은 인수인계용 공개 문서에 복사하지 않는다.
