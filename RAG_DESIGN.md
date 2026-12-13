# 합병 공시 RAG 시범

확장 개발의 필수 기준은 [RAG 개발 기준](PROJECT_REQUIREMENTS.md#80-rag-필수-개발-기준)과 [평가 기준](PROJECT_REQUIREMENTS.md#13-evaluation-lab--자동-비교-및-평가)을 따른다. 아래 실측은 기존 합병 시범의 범위다.

2026년 12월 9일 기준으로 기존 사이트의 개발 챗봇에 일반 주권상장법인의 합병 검토를 추가했다. 12월 1~9일 이사회 결의를 대상으로 공정가액, 이사회 의견서, 외부평가와 완전자회사 예외, 계열 거래의 이해관계, 주식매수청구 자료를 찾는다. 조건은 사용자가 입력한다. 12월 8일과 9일에는 같은 질문으로 다른 규정 판본을 확인할 수 있다.

## 경보제약의 시설투자와 금융위 정책자금

금융위의 8월 28일 홈페이지 게시와 첨부 보도자료 1쪽의 8월 27일 배포 표기를 확인했다. PDF 12쪽과 HTML의 같은 회사 문단에는 정책자금 지원 승인, 200억원의 대출 신청, 406억원의 전체 공장 투자금액 표기가 나온다. 회사는 기존 설정의 85,460,000,000원을 2026년 2월 2일에 96,000,000,000원으로 바꿨고, 반기와 3분기보고서에 960억원 계획을 유지했다. 406억원이 960억원을 대체하는지와 두 금액이 각각 포함한 비용은 미확인이다. 실제 대출의 금리·실행액·실행일과 투자 집행·준공은 미확인이다. [금융위 보도자료](https://www.fsc.go.kr/no010101/87609) · [회사 정정](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260202800827) · [3분기 공시](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261116001891)

회사 공시 네 건의 접수·본문·해시와 공식 자료의 두 PDF 쪽을 검증했다. Brave에서 금융위와 반기보고서의 해당 문단으로 이동했다. 공개일을 앞뒤로 바꿔 근거의 최초 표시를 확인했다. 고정 12문항은 0/12에서 12/12였고, 사실 19/19, 주 인용 10/10, 외부 모델 호출 0건이다. 새 자료는 해당 정정 검토의 후속 근거와 확인 상태에 반영한다.

사례의 반기 접수 `20260814003323`와 3분기 접수 `20261116001891` 각각에 검토를 저장할 수 있다. 금융위 근거는 8월 28일 조회부터 별도 공지로 분리한다. 공지의 두 HTML 문단은 공백·표기 정규화 후 지문을 검증한다. 별도의 PDF 링크는 12쪽과 PDF 파일 지문을 보여 준다. 8월 27일에 같은 접수를 검토한 기록은 보존되고, 28일 목록에서는 새 근거를 재대조할 대상으로 표시된다. [개발판 반기 접수](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-kb-facility-funding?asOf=2026-08-28&receipt=20260814003323)

업무 공시 검색에는 회사 공시 4개 본문과 금융위의 2개 문단을 넣었다. 정기보고서는 DART 표지의 보고기간과 본문의 투자계획 문단을 함께 검증한다. 금융위 문단에는 기관 문서 ID, 홈페이지 게시일, 원문 XPath와 문단 지문이 있고, 동일 문단의 승인·신청·금액은 질문에 해당하는 위치 링크를 각각 제공한다. DART 접수를 지정하면 그 접수의 회사 근거로 범위를 제한한다. [반기 표지](https://dart.fss.or.kr/report/viewer.do?rcpNo=20260814003323&dcmNo=11536681&eleId=1&offset=833&length=4532&dtd=dart4.xsd) · [3분기 표지](https://dart.fss.or.kr/report/viewer.do?rcpNo=20261116001891&dcmNo=11661801&eleId=1&offset=892&length=4531&dtd=dart4.xsd)

검색과 답변을 함께 평가한 고정 15문항은 0/15에서 15/15로 개선됐다. 사실 23/23, 인용 11/11이고, 근거가 있는 9문항은 상위 5개에서 모두 찾았다. 근거가 없는 6문항은 선택 문맥이 0개였다. 첫 HTTP 검색은 약 7.8초였고 워밍업 후 p95는 17ms다. 외부 모델 호출은 없었다. [검증 명령](NEXT_TASK.md#경보제약-정책자금-검색-복원)

경보제약의 거래소 반기·3분기보고서를 KIND 공식 목록과 연결 문서, 표지의 보고기간, DART와 동일한 본문 문단으로 독립 확인했다. 대응 KIND 접수번호를 고르면 그 접수로 검색·인용·검토 기록을 분리한다. 지정 접수 평가 8개는 4/8에서 8/8이다. 다섯 근거 질문이 모두 상위 5개에서 통과했고, 조회 전·다른 기간·제출회사인 세 질문의 선택 결과는 0개였다. [KIND 반기](https://kind.krx.co.kr/external/2026/08/14/002750/20260814009631/11012.htm) · [KIND 3분기](https://kind.krx.co.kr/external/2026/11/16/002174/20261116005204/11013.htm)

```powershell
python -X utf8 scripts/check_kyongbo_facility_funding.py --cache .local/kb-funding --refresh
node scripts/evaluate-public-review.mjs .local/six-hour-qa-2026-12-13/kb-funding/frozen.json 4188
node scripts/evaluate-public-review.mjs .local/six-hour-qa-2026-12-13/kb-funding/exact-frozen.json 4188
```

## 경보제약의 기관 안내와 공시 날짜 대조

건강보험심사평가원은 2025년 6월 20일 잠정 집행정지에 따른 급여중지 해제와 대전지방법원 `2025아1293`을 안내했다. 2026년 9월 30일 경보제약의 정정 공시는 항소심 결정문을 받은 날을 기재했다. 대한병원협회는 10월 6일 대전고등법원의 9월 29일 인용을, 대한약사회는 10월 12일 본안 사건번호 `2026누331`과 적용 22품목을 안내했다. 회사 공시가 보고한 허가취소 23개 품목과 범위를 구분한다. 본안 판결과 실제 효력정지 종료일은 미확인이다. [심사평가원 안내](https://www.hira.or.kr/bbsDummy.do?pgmid=HIRAA020002000100&brdScnBltNo=4&brdBltNo=11569&pageIndex=1&pageIndex2=1) · [회사 정정](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260930000336) · [병원협회 안내](https://www.kha.or.kr/kha_home/notice_list.do?articleNo=47617&mode=view) · [약사회 안내](https://kpanet.or.kr/board.cm?boardSeq=227171&menuCd=1002010000&tabYn=Y)

공지 제목과 게시일, 문단의 XPath와 이동 위치를 검증한다. 지문은 변동 가능한 조회수와 페이지 공통 메뉴를 제외하고 해당 원문 문단·제목·등록일을 정규화해 계산한다. 후속 기관의 근거는 그 안내가 공개된 조회일에 사례, 답변, 정정 검토표에 포함한다. 지정 DART 접수의 판본만 묻는 질문은 해당 정정본의 송달일과 원문만 인용한다. 고정 질문은 1/10에서 10/10, 사실 15/15와 주 인용 8/8이다. 로컬 답변은 처음 99ms, 이후 1–8ms였고 외부 모델 호출은 0건이다.

```powershell
python -X utf8 scripts/check_kyongbo_court_notices.py --cache .local/kb-appeal-notices --refresh
node scripts/evaluate-public-review.mjs .local/six-hour-qa-2026-12-13/kb-appeal-notices/frozen.json 4188
```

## 종근당 보유 자기주식의 신탁 체결부터 만기 해지까지

2026년 반기 정정본이 과거 기록으로 인용한 2024년 1월 23일 체결과 2025년 1월 24일 결과보고를 양쪽 공개 시스템에서 확인했다. 4월 취득상황보고의 50,297주·5,272,343,800원은 중간 집계다. 만기 해지 공시는 1월 22일 16:19에 나왔고 보통주 149,997주의 반환을 예정했다. 결과보고는 1월 24일 13:29에 실제 취득 149,997주와 14,999,884,200원을 기재했다. [체결 결정](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20240123000240) · [중간 취득](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20240425000457) · [해지 결정](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20250122000377) · [해지 결과](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20250124000375)

계획 15,000,000,000원과 실제 취득액의 산술 차액은 115,800원이다. `100.00%`와 미달여부의 `-`는 원문 기재를 그대로 보존했다. 531,021주는 신탁 취득분 149,997주와 기존 381,024주를 합산한 보유상황 A다. 실제 계좌 입고일과 보유예상기간을 넘는 법적 판단은 미확인이다. [KIND 실제 취득과 금액 대조](https://kind.krx.co.kr/external/2025/01/24/000306/20250124000975/00693.htm)

4건 16개 행의 양쪽 문서·제목·해시를 대조했다. 비교표의 주 인용은 KIND `table[7]/tbody/tr`이고 브라우저는 같은 표의 직전 위치 `p[20]`로 이동한다. 결과 합계 `table[6]/tbody/tr[14]`도 화면에 직접 표시됐다. 고정 질문 10개는 0/10에서 10/10, 사실 17/17과 주 인용 12/12를 통과했다. 외부 모델 호출은 0건이다.

```powershell
node scripts/evaluate-public-review.mjs .local/six-hour-qa-2026-12-13/ckd-trust/frozen.json 4188 .local/six-hour-qa-2026-12-13/ckd-trust/baseline.json
```

## 홀딩스 회사채 발행 계획과 실제 자금 사용

7월 1일 증권발행실적보고서 `20260701000582`의 제4회 사용 계획을 11월 16일 3분기보고서 `20261116002123`의 9월 30일 실제 사용과 대조한다. 채무상환 32,000백만원은 계획과 실제가 같다. 운영과 타법인증권 취득은 계획 15,000·30,000백만원, 실제 각각 0이다. 3분기보고서는 상환 대상 대출 및 자체자금 사용 설명도 기재했다. 대출별 회사채 자금 배분액과 9월 30일 이후 사용액은 미확인이다. [7월 발행 계획](https://dart.fss.or.kr/report/viewer.do?rcpNo=20260701000582&dcmNo=11458939&eleId=8&offset=37929&length=22252&dtd=dart4.xsd) · [11월 DART 원문](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261116002123)

파싱은 계획·실제 금액 열과 백만원 단위, 회차와 용도, 대상 보고기간을 대조한다. 미사용자금 운용표는 회사 전체 원금 45,000백만원과 평가금액 45,291백만원을 따로 보존한다. Brave로 제4-2회 운영자금에서 DART의 `table[30]/tbody/tr[2]`와 KIND의 `table[537]/tbody/tr[2]`에 직접 이동했다. 보고서의 KIND 게시 시각은 17:27이다. 근거를 먼저 고정한 10문항은 3/10에서 10/10, 실제 답변 사실은 15/15, 주 인용은 9/9를 충족했다. 응답은 측정에서 첫 요청 102ms, 나머지 1–4ms였다. 외부 모델 호출은 0회였다. [KIND 보고서](https://kind.krx.co.kr/external/2026/11/16/002430/20261116005774/11013.htm)

```powershell
python -X utf8 scripts/prepare_public_event_evidence.py --cache .local/event-search/official --output .local/event-search/checked.json
node scripts/evaluate-public-review.mjs .local/six-hour-qa-2026-12-13/hold-uses/frozen.json 4188 .local/six-hour-qa-2026-12-13/hold-uses/baseline.json
```

## 세 회사 정기주총의 표결 비율과 주식수

금융위원회의 2025년 11월 17일 개선방안과 2026년 1월 28일 개정 의결을 연결했다. 고시 제2026-6호 제4-3조 및 부칙 제2조의 표결 수 기재는 3월 1일 이후 개최되는 주총부터 적용한다. 거래소 결과 공시의 안건별 찬반 비율과 정기보고서에 기재할 구체적인 주식수를 각각 확인한다. [개선방안](https://www.fsc.go.kr/no010101/85650) · [의결 공지](https://www.fsc.go.kr/no010101/86150) · [시행 판본](https://www.law.go.kr/LSW/admRulLsInfoP.do?admRulSeq=2100000274042)

2025년과 2026년의 세 회사 당일 DART 결과 6판본을 확인했다. 2026년 당일 19개 의안의 발행주식 대비 찬성률, 행사 주식 대비 찬성률, 행사 주식 대비 반대·기권 등 비율을 보존했다. 5월 15일 DART 1분기보고서와 6월 1일 KIND 기업지배구조보고서는 두 결산기 33개 의안씩 발행·행사·찬성·그 밖의 주식수를 기재했다. 서로의 주식수는 33건 모두 일치했고, 당일 비율 19건도 원문과 계산 결과가 일치했다. [종근당 KIND 보고서](https://kind.krx.co.kr/external/2026/06/01/000818/20260601001339/99667.htm#DetailedPrinciple_1-2) · [홀딩스 KIND 보고서](https://kind.krx.co.kr/external/2026/06/01/001195/20260601001962/99667.htm#DetailedPrinciple_1-2) · [경보제약 KIND 보고서](https://kind.krx.co.kr/external/2026/06/01/001393/20260601002280/99667.htm#DetailedPrinciple_1-2)

근거를 먼저 고정한 12문항에서 기존 결과 1개, 개편 결과 12개가 통과했다. 1분기보고서의 추가 문제 8개는 3개에서 8개로 개선됐다. 홀딩스의 2026년 제2호는 DART 원문에 `2,747,232,`로 찍혀 있고 KIND에는 `2,747,232`로 나온다. 두 집계는 일치하며 표기 정정 필요 여부는 미확인이다. 경보제약의 2025년 제1호는 반대·기권 등 5,356주가 두 판본에서 일치하며 행사 대비 찬성이 DART에는 99.96%, KIND에는 100.0%로 표시된다. 자료가 공개되기 전 조회와 지정 접수에서는 해당 판본에서 확인할 수 있는 값만 답한다. 정형 값의 검색과 대조에는 로컬 발췌를 사용하며 외부 모델 호출이 없다. [홀딩스 DART 정관 안건 행](https://dart.fss.or.kr/report/viewer.do?rcpNo=20260515002752&dcmNo=11387789&eleId=125&offset=2206903&length=41033&dtd=dart4.xsd#:~:text=%EC%A0%95%EA%B4%80%20%EC%9D%BC%EB%B6%80%20%EB%B3%80%EA%B2%BD%EC%9D%98%20%EA%B1%B4%28%EC%A0%9C28%EC%A1%B0%20%EC%9D%B4%EC%82%AC%EC%9D%98%20%EC%9E%84%EA%B8%B0%29) · [DART 분기 원문 명세](research/agm-vote-quarter-sources.json)

```powershell
python -X utf8 scripts/agm_vote_evidence.py --daily-cache .local/annual-dividend-originals --governance-cache .local/krx-threshold --quarter-cache .local/agm-vote-cases-2026-12-12 --output .local/agm-vote/checked.json
```

## 거래소 영문공시와 신규시설투자의 자산 기준

2026년 12월 11일 공개 원문 기준. 금융위원회의 2025년 11월 17일 개선방안과 2026년 1월 28일 의결 뒤 한국거래소가 1월 30일 제2407호 시행세칙을 개정했다. 주주총회 결의는 3월 1일, 나머지 확대 항목은 5월 1일 적용이다. 영문공시 제출 범위와 기한은 거래소 법무포털의 `유가증권시장 공시규정` 제48조 및 `유가증권시장 공시규정 시행세칙` 제18조의4·제2407호 부칙에서 확인했다. 법무포털에서 규정명을 검색해 조문을 연다. [개선방안](https://www.fsc.go.kr/no010101/85650) · [개정 의결](https://www.fsc.go.kr/no010101/86150) · [한국거래소 최종 조문](https://rule.krx.co.kr/out/index.do)

국내 12월 결산 세 회사는 공시규정 제3조와 시행세칙 제18조의4의 재무 기준을 적용한다. 일반 수시공시 기준의 결산 전환일은 4월 1일이고 영문공시 기준의 전환일은 5월 1일이다. 신규시설투자는 일반법인 자기자본 대비 10%, 대규모법인 5% 이상을 대조한다. 종근당과 홀딩스는 연결, 경보제약은 연결 해당 없음과 개별 자산을 확인했다. 2027년 3월 전체 코스피 영문공시 확대는 의결 공지의 추진 계획으로 표시한다. [거래소 업무해설서 61쪽](https://kind.krx.co.kr/external/dst/reference/11635/%EC%9C%A0%EA%B0%80%EC%A6%9D%EA%B6%8C%EC%8B%9C%EC%9E%A5%20%EA%B3%B5%EC%8B%9C_%EC%83%81%EC%9E%A5%20%EC%97%85%EB%AC%B4%ED%95%B4%EC%84%A4%EC%84%9C.pdf#page=61)

기관 원문과 실제 회사 공개자료를 바탕으로 11문항과 금액 경계 3개를 구현 전에 고정했고 전부 통과했다. 2026년 4월 1일 홀딩스 시설투자는 2025년 연결 자산을, 같은 날 영문공시는 2024년 연결 자산을 선택한다. 경보제약 영어 제출 내역은 공시에 적힌 대상 기간까지만 답한다. 검토실의 숫자와 원문 연결은 검증된 표의 단위와 결산기에서 가져오며 외부 모델 호출 비용은 없다.

6개 KIND 원문과 XPath·해시는 [출처 명세](research/krx-threshold-sources.json)에 있다. 다음 코드로 신규 다운로드와 재사용을 각각 검증할 수 있다.

```powershell
python -X utf8 scripts/krx_threshold_evidence.py --cache .local/krx-threshold --output .local/krx-threshold/checked.json --refresh
python -X utf8 scripts/krx_threshold_evidence.py --cache .local/krx-threshold --output .local/krx-threshold/checked.json
```

## 세 회사 이사회와 감사기구의 2조원 준비

11월 16일 DART 3분기보고서에서 세 회사의 이사 수 표와 등기임원 현황을 대조했다. 독립이사 수는 종근당 6명 중 2명, 홀딩스 4명 중 2명, 경보제약 5명 중 2명이다. 같은 정원을 유지하고 과반과 3명 이상을 적용하면 최소 인원은 4명·3명·3명이다. 등기이사 행으로 집계한 남녀 구성은 각각 5·1명, 4·0명, 5·0명이다. 모두 분기보고서에서 집중투표 배제와 전자투표 도입을 기재했다. 종근당은 제출일 현재, 홀딩스와 경보제약은 분기 말 현재 감사위원회 미설치·상근감사 1명을 기재했다. [종근당 DART 투표제도 도입여부 행](https://dart.fss.or.kr/report/viewer.do?rcpNo=20261116002243&dcmNo=11662807&eleId=118&offset=5287108&length=37771&dtd=dart4.xsd#:~:text=%EB%8F%84%EC%9E%85%EC%97%AC%EB%B6%80) · [홀딩스 DART 이사회 인원 표](https://dart.fss.or.kr/report/viewer.do?rcpNo=20261116002123&dcmNo=11662425&eleId=122&offset=2330064&length=28958&dtd=dart4.xsd#:~:text=%EB%8F%85%EB%A6%BD%28%EC%82%AC%EC%99%B8%29%EC%9D%B4%EC%82%AC%2A%20%EC%88%98) · [세 회사 원문 명세](research/governance-preparation-sources.json)

일반 상장사의 독립이사 요건은 2026년 7월 23일 시행과 1년 경과조치를 적용한다. 2조원 도달의 검토에는 독립이사 3명 이상·과반, 후보추천위, 감사위원회의 구성·분리선임·합산 의결권 제한과 집중투표의 첫 이사 선임 주총 소집 적용례를 각각 사용한다. 전자주총은 법무부 가이드가 설명한 결산 승인 뒤 최초 주총 시점을 별도로 대조한다. 감사위원 선임의 3% 제한은 임원 현황의 상근감사 1명과 다른 선임 안건에 적용되는 요건이다. [법무부 순차 시행 안내](https://www.moj.go.kr/bbs/moj/182/608732/artclView.do) · [법률 제20991호·제21044호 개정문](https://www.law.go.kr/LSW/lsRvsDocListP.do?chrClsCd=010102&lsId=001702) · [감사위원 선임 조문](https://www.law.go.kr/lsLinkCommonInfo.do?chrClsCd=010202&lsJoLnkSeq=1026974751) · [이사회 성별 조문](https://www.law.go.kr/법령/자본시장과금융투자업에관한법률/제165조의20)

원문과 검증 항목을 구현 전에 고정한 15문항에서 0개에서 15개로 개선했다. 다룬 항목은 확인한 원문과 해당 조문 범위다. 정관·후보 요건과 차기 결산의 실제 적용 및 구성 충족 여부는 추가 원문으로 판단한다. 빈 폴더에 메인 3개와 절 12개를 다시 받아 데이터 해시가 일치했다. Python 가상환경에서 아래 명령으로 재확인한다.

```powershell
python -X utf8 scripts/governance_preparation_evidence.py --main-cache .local/governance-prep --cache .local/governance-prep --output .local/governance-prep/checked.json --refresh
```

## 배당·자기주식·정정 원문 링크 검증

같은 회사의 같은 판본 안에서도 표 제목이 주석에 반복된다. 종근당 반기 최초본은 총수 표 `4.54%`와 바로 아래 처분간주 주석 `0%`를 각각 적었다. 홀딩스 최초본의 대응 값은 `4.98%`와 `0%`다. 정정본에는 총수 표의 비율을 확인했고, 지정 접수에서 확인할 수 없는 처분간주 주석이나 실제 처분일은 미확인으로 둔다. 종근당 최초본에서 표 링크는 제목과 숫자를 함께 가리키고 주석 링크는 문장을 가리킨다. [DART 표 4.54 행](https://dart.fss.or.kr/report/viewer.do?rcpNo=20260814003547&dcmNo=11537548&eleId=7&offset=58685&length=34364&dtd=dart4.xsd#:~:text=%E2%85%A6.%20%EC%9E%90%EA%B8%B0%EC%A3%BC%EC%8B%9D%20%EB%B3%B4%EC%9C%A0%EB%B9%84%EC%9C%A8,4.54) · [DART 처분간주 0% 주석](https://dart.fss.or.kr/report/viewer.do?rcpNo=20260814003547&dcmNo=11537548&eleId=7&offset=58685&length=34364&dtd=dart4.xsd#:~:text=%EC%B2%98%EB%B6%84%ED%95%9C%20%EA%B2%83%EC%9C%BC%EB%A1%9C%20%EB%B3%B4%EB%A9%B0%2C%20%EC%9D%B4%EC%97%90%20%EB%94%B0%EB%A5%B8%20%27%E2%85%A6.%20%EC%9E%90%EA%B8%B0%EC%A3%BC%EC%8B%9D%20%EB%B3%B4%EC%9C%A0%EB%B9%84%EC%9C%A8%27%EC%9D%80%200%25%20%EC%9E%85%EB%8B%88%EB%8B%A4.)

공식 원본을 기준으로 고정한 9문항에서 검색과 답변은 각각 3·2개에서 모두 9개로 개선됐다. 10월 22일의 명시적 정정 질문은 세 접수를 보여주고 선택한 판본에서는 없는 주석의 근거를 반환하지 않는다. 기존 자기주식 14문항은 유지됐다. 같은 PC의 HTTP에서 이 경로 3건을 검증했고 최초 검색 2.773초, 두 후속 요청 10ms·28ms였다. 외부 모델 호출 없이 두 원본의 주석을 구조 청크로 추가해 총 38개로 평가했다.

원문 복원 후 아래 명령으로 접수번호, SHA-256, 기록된 XPath와 각 텍스트 지시어의 로컬 HTML 대상이 맞는지 확인한다. 배당 123개, 자기주식 78개, 정정 71개가 확인됐다. 이 수치는 로컬 원문 기준 지시어 검증 결과다. 종근당 표와 주석 등 대표 링크는 Chrome에서도 강조 위치를 직접 확인했다.

```powershell
$release = (Get-Content -Raw -Encoding UTF8 .local/revision-review/current.json | ConvertFrom-Json).release
.venv\Scripts\python.exe -X utf8 scripts/check_public_citation_targets.py --dividend-cache .local/annual-dividend-originals --treasury-cache .local/treasury-search/official --treasury-index .local/treasury-search/index.json --revision-cache .local/revision-search/official --revision-corpus ".local/revision-review/releases/$release/corpus.json" --output .local/citation-targets.json
```

CKD-510, 임원 보수, 교환사채 소각기한 원본까지 복원했으면 앞 명령에 `--ckd510-cache .local/ckd510/official --pay-cache .local/compensation-originals --transition-cache .local/treasury-transition/official`을 추가한다. 기존 272개와 추가 109개의 원본 해시·XPath·링크 대상을 확인했다. 반복하는 13개 앵커는 행이나 시작·종료 문구를 좁혀 고쳤다. 조회 위치의 로컬 대조와 Chrome의 실제 강조 검증은 따로 기록한다.

## 임원 보수 공시의 개정과 실제 판본

금융위 2025년 11월 17일 개선방안 및 2026년 1월 28일 의결, 금감원 4월 27일 작성기준과 고시 제2026-6호 부칙을 확인했다. 5월 1일 시행 기준은 12월 결산사의 2026년 반기부터 적용한다. 제9-2-1조의 최근 3년 보수·성과와 주식기준보상 지급 및 미지급 평가 항목을 구분하고, 별지 제35호 PDF 391쪽은 분기에서 이 절을 생략할 수 있도록 정한다. [금융위 개선방안](https://www.fsc.go.kr/no010101/85650) · [금융위 의결](https://www.fsc.go.kr/no010101/86150) · [금감원 작성기준 게시물](https://dart.fss.or.kr/info/selectGuide.do?seqno=443) · [고시와 부칙](https://www.law.go.kr/LSW/admRulLsInfoR.do?admRulSeq=2100000283270&chrClsCd=010201) · [분기 기재 생략의 원문](https://www.fss.or.kr/fss/cmmn/file/fileDown.do?atchFileId=4f6a4647bbc745e8b1b3c4335023047c&fileSn=5#page=391)

공개 접수 13건의 원본 SHA-256과 서식 내 XPath를 확인했다. 종근당 3분기는 임원 보수 절 생략을 명시하고 홀딩스와 경보제약은 해당 표를 공개했다. 같은 2025년의 종근당 이사·감사 전체 보수총액은 사업보고서 1,685백만원·반기 전기 1,684백만원, 홀딩스 이사 보수 성과표는 반기 2,751백만원·3분기 2,841백만원, 경보제약 TSR은 반기 -14.9%·3분기 -6.4%다. 변경 경위와 확정값은 미확인이다. 반기 비교의 기본 판본은 8월 최초 제출이며 지정 정정 접수의 고유 URL을 유지한다. [DART 본문 출처 명세](research/compensation-review-sources.json)

공개일, 정확 접수, 작성기준 및 수치 범위를 고정한 15문항에서 0개에서 15개로 개선됐다. 같은 공식 원문을 빈 캐시에 다시 받아 해시 일치도 확인했다. Python 가상환경에서 아래 명령으로 재현한다.

```powershell
.venv\Scripts\python.exe -X utf8 scripts/compensation_review_evidence.py --cache .local/compensation-originals --output .local/compensation-verified.json --refresh
```

### 공개 근거를 이용한 2025년 TSR 검산

각 회사 반기의 주식기준보상 시장가치 각주에서 2024년 12월 30일과 2025년 12월 30일 종가를 읽는다. 경보제약·홀딩스의 3분기 각주에서도 같은 종가를 확인했다. 사업보고서의 보통주 주당 현금배당금은 주총의 결산 승인 금액과 일치할 때 사용한다. 서식의 산식으로 계산하고 소수점 한 자리로 반올림한다. [금감원 성과표와 산식, PDF 202쪽](https://www.fss.or.kr/fss/cmmn/file/fileDown.do?atchFileId=4f6a4647bbc745e8b1b3c4335023047c&fileSn=4#page=202) · [판본·절·원본 해시](research/compensation-review-sources.json)

| 회사 | 기초 종가 | 기말 종가 | 주당 배당 | 검산 |
| --- | ---: | ---: | ---: | ---: |
| 종근당 | 89,000원 | 82,900원 | 500원 | −6.3% |
| 종근당홀딩스 | 47,700원 | 46,250원 | 1,400원 | −0.1% |
| 경보제약 | 6,220원 | 5,770원 | 50원 | −6.4% |

경보제약 검산은 3분기 성과표와 일치한다. 반기 성과표에는 −14.9%가 적혀 있다. 회사가 실제로 대입한 값과 정정 필요 여부는 미확인이다. 접수 하나를 지정하면 그 판본의 공개 수치만 인용한다. 8월 13일 조회에서는 배당 근거만 확인되고, 종가와 검산은 미확인이다.

같은 명령으로 배당 절 3개와 각주를 함께 복원한다. 빈 캐시에서 13개 메인, 보수 절 13개, 배당 절 3개를 다시 받아 동일한 스냅샷 SHA-256 `a417c7b087642cbb548fd69eb4b4adb6a84edf0a5b18501b949d6ca192cb6655`를 확인했다. 고정 질문 12개의 조회일·회사·연도·접수·산식과 원문 인용을 검증했고 Chrome에서 경보제약 반기 종가 각주와 사업보고서 배당 행의 강조 위치를 확인했다. 검산 경로에서 외부 모델 호출은 0건이다.

## 종근당 CKD-510 청구서와 공시 수취액

2023년 최초 계약의 총액은 USD 1,305,000,000, 계약금 USD 80,000,000, 조건부 마일스톤 USD 1,225,000,000이다. 로열티는 별도다. 공개일 기준으로 2025년 5월 22일의 수령 예정 본문과 청구서 발행일, 8월 14일 반기의 수취금액 표, 11월 14일 3분기의 수취일·환율 주석을 따로 인용한다. 이후 보고서가 ‘마일스톤 수취일(2025.05.22)’이라 기재한 점을 표시하고 실제 입금일은 미확인으로 둔다. [최초 계약](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20231106800224) · [청구 관련 자율공시](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20250522800261) · [반기 계약 절](https://dart.fss.or.kr/report/viewer.do?rcpNo=20250814002097&dcmNo=10766846&eleId=15&offset=210166&length=128890&dtd=dart4.xsd)

2026년 3분기 최초본·정정본의 주요계약 절은 같은 해시이고, 각 접수의 개별 위치를 인용한다. 홀딩스가 제출한 연결 보고서는 종속회사 종근당의 계약으로 표시한다. 공개 수취액 소계는 한 보고서의 수취금액 행에서 중복을 제거한 USD 85,000,000이다. 다른 수취액은 미확인이다.

```powershell
.venv\Scripts\python.exe -X utf8 scripts/ckd510_filing_evidence.py --cache .local/ckd510/official --output .local/ckd510/verified.json --refresh
```

메인과 계약 절을 빈 캐시에 다시 내려받아 SHA-256 `057a03e1635203fb6cf34a451731c1b5105e7824e4b3edb2f555c954d7dc2ace`인 동일 스냅샷을 생성했다. 실제 원문에서 조건을 정한 질문 12개를 검증했으며, 별도의 단일 가정 금액 검산 테스트를 유지했다. 원문 발췌 XPath는 생성 단계에서 확인했다. [DART 판본·절 명세](research/ckd510-filing-sources.json)

## 금감원 공시서식 판본과 검토 영향

9월 30일, 11월 13일, 12월 9일 시행본에서 조문 제목으로 섹션을 나누고 PDF 줄바꿈·페이지 번호를 제외한 텍스트 해시를 대조했다. 11월에는 제2-1-3조 공모가격 결정, 12월에는 제12-2-1조 합병 등 가액·비율이 변경됐다. 제3-4-2조 자기주식, 제7-3-6조 주총 의사록, 제9-2-1조 임원 보수는 선택한 세 본문의 조문이 일치했다. 검증 범위는 이 5개 조문이다. [9월 공지 450](https://dart.fss.or.kr/info/selectGuide.do?seqno=450) · [11월 공지 452](https://dart.fss.or.kr/info/selectGuide.do?seqno=452) · [12월 공지 453](https://dart.fss.or.kr/info/selectGuide.do?seqno=453)

조회 기준일까지 게시된 문서 중 그날 시행된 판본을 기본 선택한다. 시행 전 게시된 판본을 고르면 시행 전으로 표시한다. 조문별 직전·선택 판본의 PDF와 연결된 업무 사례를 열 수 있다. 로컬 갱신은 최근 공식 게시 목록을 확인하고 미등록 개정 공지를 영향 미확인으로 분리한다. 확인한 첨부가 달라지면 다음 검토용으로 멈추고 이전 스냅샷을 유지한다.

```powershell
.\scripts\resume-dev.ps1 -Action RefreshFormReview
```

빈 캐시 두 곳에서 게시 목록과 PDF 9개를 다시 받아 스냅샷 SHA-256 `a2f53a47e96958c97996ed5904ca153b394e75f361d656ad61b5ed5f9fa1c4b8`를 확인했다. 날짜·조문·쪽 연결 20개 조건, 실제 Chrome에서 11월 12일 조회와 공지 번호 452를 확인했다. 미검토 공지와 소스 불일치에 따른 이전 정상본 유지에는 통제 입력을 사용했다. [문서 명세](research/form-revision-sources.json)

## 시행 전 교환사채와 자기주식 소각기한

법무부가 2026년 2월 25일 국회 의결을 안내했다. 3월 6일 시행 상법 제341조의4와 부칙 제2조는 소각의 원칙, 주총 승인 계획에 따른 보유·처분, 기존 직접취득 자기주식의 기산일을 구분한다. 요건에 맞는 시행 전 교환·상환 사채는 시행 뒤 채권이 소멸하거나 교환·상환 기간이 도과한 날부터 1년 이내를 기준으로 한다. 6월 30일 금감원 작성기준은 미교환분의 보유현황 표시를 안내한다. [법무부 2월 안내](https://www.immigration.go.kr/bbs/moj/182/491049/download.do#page=1) · [법률 제21448호 적용 조문과 부칙](https://www.law.go.kr/LSW/lsInfoR.do?ancYnChk=0&chrClsCd=010202&efYd=20260910&lsiSeq=273629) · [법무부 경과조치 PDF 17쪽](https://www.immigration.go.kr/bbs/moj/182/491790/download.do#page=17) · [금감원 6월 작성기준](https://dart.fss.or.kr/info/selectGuide.do?seqno=444)

2025년 종근당과 종근당홀딩스의 교환사채 납입일은 10월 14일과 10월 23일이다. 홀딩스의 처분결과보고서는 발행일 교환청구를 간주했고 실제 처분은 교환청구 시점에 확정한다고 기재했다. 세 회사의 2026년 반기·3분기에서 상세 보유와 소각기한을 비교한다. 두 보유 회사의 3분기 표는 2031년을 기재했으며 실제 처분일, 소각일과 소각기한의 확정 월일은 미확인이다. 홀딩스 10월 정정 반기의 기간 종료일은 2030년 9월 23일·30일 두 표기가 있다. 정확한 접수번호를 지정한 질문에서는 지정 판본의 기재만 인용한다. [2025년 원문 명세](research/treasury-transition-sources.json) · [정기보고서 원문 명세](research/treasury-search-sources.json)

```powershell
.venv\Scripts\python.exe -X utf8 scripts/treasury_transition_evidence.py --cache .local/treasury-transition/official --stock-cache .local/treasury-search/official --output .local/treasury-transition/verified.json --refresh
```

원문을 새로 받은 캐시에서 스냅샷 SHA-256 `b3db3d2ebac14cf3786b66a83727a56a68f6c897f483295f981a0c2a75a7264e`를 재현했다. 기존 공시와 규정으로 먼저 정한 질문 12개는 2개에서 12개로 개선했다. 같은 날 정정 선택, 3사 비교, 최초본 생략, 조회일 이전·다른 회사 접수도 점검했다.

## 공개 정정 인덱스 재현

`RestorePublicReview`는 [정정 접수 목록](research/revision-review-sources.json)의 접수·제출회사·판본 지문과 인덱스 해시를 사용한다. 검증된 로컬 원문은 SHA-256을 확인한 후 사용한다. 처음 복원하는 PC에서는 등록된 접수의 공식 원문을 받아 최초·정정 판본과 원문 행을 다시 대조한다. `RefreshRevisions`는 회사별 DART 목록에서 새 정정을 찾는다. 초기에 원문 조회나 인덱스 검증이 실패하면 완료된 공개본이 있을 때 기존 공개본을 계속 읽는다.

새 수집본을 이후 개발판의 복원 기준으로 삼을 때는 공개 원문 대조와 검색 평가를 한 뒤 로컬의 `python -X utf8 scripts/publish_revision_review.py --record-restore-manifest`를 실행한다. 목록에는 정정 접수의 공개 메타데이터와 지문을 기록한다.

## 공개 공시 검토의 로컬 회귀 평가

정정 답변은 개발 서버에서 현재 검토 스냅샷을 읽고 검토실과 같은 회사·접수·판본 선택에 적용한다. 선택 결과를 내려받는 Markdown 검토표로 만들어 사실, DART 접수와 XPath, 근거 없이 미확인으로 표시할 항목을 확인한다. 로컬 평가 입력의 `answer.kind`는 `revision_report`, `state`는 `evidence`, `choose_revision`, `unconfirmed` 중 하나다. 인용 확인이 필요한 항목은 `text`, `receipt`, `xpath`를 사용한다. 두 판본 중 고르는 질문은 `choices`에서 해당 접수만 대조한다.

[KIND 원문 위치 목록](src/revision-kind-rows.json)은 세 회사의 확인한 DART 행과 같은 내용을 담은 KIND 문서의 주소·해시·위치를 연결한다. DART의 접수, 원문 해시, 행 위치가 같을 때만 대체 링크를 노출한다. KIND의 접수 화면은 최초 접수를 열어도 정정 문서를 기본 선택할 수 있어, 검증에는 공시 목록에서 확인한 회사·접수와 조회 화면이 연결한 판본별 문서 주소를 사용했다. `check_public_citation_targets.py`의 `--kind-cache`로 보관한 KIND HTML도 대조할 수 있다.

후보 목록의 거래소 접수번호, 제출회사, 공개일이 일치하고 현재 DART 검토본의 정정표 행이 대조 목록에 있을 때만 후보에서 검토를 연다. 종근당 10월 22일 세 접수의 첨부·본문 변경 정정표 여섯 행에서 두 공시 원문과 링크 위치를 함께 확인했다. 세 판본 중 자기주식보고서가 처음 첨부된 접수는 미확인이다.

종근당의 10월 22일 세 반기 정정본을 직접 확인했다. 15:41 판본에서 확인한 가장 이른 정정표 표기, 10월 22일 누적 메뉴에 표시된 별도 문서 게시, 실제 처음 첨부된 접수나 시각의 확인 여부를 각각 표시한다. 본문 위치는 세 판본 각각의 DART 문서에서 같은 발췌가 한 번 나오는 구간에 연결했다. 평가에서 DART 정정표를 행 인용으로 확인하고 첨부 메뉴와 날인본은 해당 공식 URL 전체를 대조한다. 실제 질문 결과는 1/8에서 8/8이다. [가장 이른 DART 정정 접수](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261022000303)

경보제약과 홀딩스의 9월 30일 영업정지 정정은 각 회사가 제출한 8월 31일·9월 30일 원문에서 11개 행을 대조했다. 경보제약 8월 31일 향후대책 문구는 KIND의 두 위치에 나타나므로, 해당 항목의 정확한 행은 DART 링크로 확인한다. 두 회사의 후보와 내려받는 검토표에서 상대 제출회사의 원문이 섞이지 않는지 검사했다.

로컬 개발판의 동일 HTTP 검색과 챗봇에서 호출하는 결정 함수를 평가한다. 검색은 문서 접수, 원문 행의 필드, 필요한 판본 역할과 XPath로 확인한다. 답변은 같은 항목에서 확인된 문구와 인용을 함께 채점한다. 정답은 실행에서만 읽으며 HTTP로 보내는 값은 질문과 조회일이다.

```powershell
node scripts/evaluate-public-review.mjs .local/public-review-evaluation/suite.json 4187 > .local/public-review-evaluation/latest.json
node scripts/evaluate-public-review.mjs .local/public-review-evaluation/suite.json 4187 .local/public-review-evaluation/verified-baseline.json
```

질문 파일은 `schemaVersion: 1`과 `cases` 배열을 포함한다. 각 케이스에는 `id`, `question`과 필요시 `asOf`를 지정한다. `search`에는 `kind`와 필수 근거 그룹 배열 `required`를 둔다. 각 그룹에서 `[receipt, field, role, xpath]` 형태의 대안 하나가 일치해야 한다. 역할·XPath가 불필요한 경우 생략할 수 있다. `answer.required`에는 답변 항목의 `text`와 필요에 따라 `label`, `receipt`, 전체 `url`, `noCitation`을 지정한다. 답변의 조회일 비교는 질문에도 조회일을 명시한다. `forbiddenReceipts`, 검색의 `state`·`choices`, 답변의 `forbiddenText`로 근거 누락과 범위 오류를 확인한다.

| 검색 | 질문 | 답할 수 있는 질문 | Top 5 전체 근거 | Top 5 Recall | Top 20 전체 근거 | 선택 문맥 전체 근거 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 결산배당 | 34 | 29 | 27 | 98.08% | 29 | 29 |
| 자기주식 | 14 | 10 | 10 | 100% | 10 | 10 |
| 정정 | 12 | 8 | 6 | 91.67% | 8 | 8 |

표는 실제 접수·행을 사용한 개발 표본이다. 앞선 배당 집계에는 청크 메타데이터로 확인한 항목이 포함됐다. 이 평가는 당시 공식 근거의 대안과 행 위치·링크를 함께 검사해 Recall을 별도로 기록한다. 근거 부족 13건은 선택 0개였다. 검색 결과에 최대 20개의 ID와 접수번호·공개일을 기록하고, 답변 5건의 사실 조건 11/11과 인용 조건 11/11을 확인했다. 인용 조건에는 미확인 항목에 근거를 연결하지 않는 점검도 포함한다. 서버가 인덱스를 읽은 상태에서 검색 p95는 배당·자기주식·정정 각각 72·35·36ms였다. 외부 모델 호출은 0건이다. 담당자 승인과 실제 생성 모델 검증은 별도 단계다.

비교는 동일 질문 파일의 SHA-256이 맞을 때 수행한다. 다른 접수번호를 정답으로 넣은 음성 통제에서는 검색과 답변 오류를 각각 잡았다. 실제 평가 목록과 개별 정답은 `.local`에 둔다.

### 조회공시의 별도 후속 접수와 기준일

수집기는 고정한 접수·회사·원문 해시와 함께 본문에 나온 조회 요구와 응답의 실제 DART 링크를 검사한다. 2024년 7월 29일 정정 `20240729800789`의 재공시예정일은 2025년 1월 27일이다. 2024년 12월 27일의 후속 공시 두 건에서 각각 3월 27일의 조회 요구, 7월 29일 최초·정정 응답을 연결했다. 두 본문의 공소 제기 확인, 혐의금액, 금액의 판결에 따른 변동 가능성, 조회 응답 설명 및 접수 링크를 원문에서 검증했다. [경보제약 직접 제출](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20241227800787) · [홀딩스 자회사 공시](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20241227800836)

후속 관계는 정정 판본과 함께 복원한다. `follow_up` 청크는 경보제약과 홀딩스 각각의 공개일과 원문 행을 보존한다. 정정을 기준으로 물으면 경보제약 직접 제출을 선택한다. 후속 번호를 지정하면 해당 회사와 날짜의 원문만 선택한다. 기준일이 공개일 전이면 인용에서 제외한다. 실제 접수와 혐의금액 질문은 요청한 원문을 선택하고, 법원 최종 판결은 미확인으로 표시한다. 검토 화면과 현재 시점의 검토표에 두 접수를 표시한다. 후속 원문에 대한 별도 완료 상태는 각 제출회사의 접수와 원문 해시에 묶고 앞선 정정 검토와 메모는 보존한다.

포함할 근거 5개 질문과 보류 3개 질문을 고정했다. 종전 검색은 4/8, 후속 반영 뒤 8/8 통과했다. 근거가 있는 질문은 상위 5개 Recall 및 MRR이 모두 1.00이었다. 답변 사실과 인용·보류가 각각 15/15였고 HTTP 검색 p95는 23ms다. 외부 모델 호출 0건이다. 같은 PC에서 원문 복원은 `./scripts/resume-dev.ps1 -Action RestorePublicReview`, 로컬 검색·답변 검증은 `node scripts/evaluate-public-review.mjs .local/two-hour-2026-12-12/follow-up-answer-eval.json 4188`로 실행한다.

후속 접수 직접 조회 10개를 추가로 고정했다. 직접 제출·자회사 공시, 공개일과 조회 기준일의 충돌, 다른 제출회사 및 인용 보류를 포함한다. 같은 질문으로 검색·답변 0/10에서 10/10으로 개선됐다. 평가 명령은 `node scripts/evaluate-public-review.mjs .local/two-hour-2026-12-12/exact-inquiry-suite.json 4188`이다.

경보제약 영업정지 항소심의 3분기 원문은 공식 제재 절의 문단 하나와 두 품목군의 표 행을 `periodic_status`로 색인한다. 원문 접수, 공개일, 9월 말 보고기간과 세 행을 증명하는 위치를 보존한다. 날짜를 함께 묻는 질문의 9월 정정 송달일은 그 접수의 본문에서만 선택한다. 기준일 전과 다른 회사·접수·기간이 지정된 질문에서는 보류한다. 공개 원문을 고정한 검색·답변 검증은 `node scripts/evaluate-public-review.mjs .local/two-hour-2026-12-12/suspension-search-suite.json 4188`로 실행한다.

동일 보고기간의 우발부채 소송 표에는 경보제약 2심, 종근당홀딩스 1심으로 기재됐다. 두 양식의 같은 23개 품목 행을 직접 찾고 원본 해시·XPath·텍스트 위치를 검증했다. 비교 질문에서만 두 제출회사 원문을 한 답변에 사용한다. 홀딩스 접수만 지정하면 해당 보고서 인용만 표시한다. 실제 법원 심급과 본안 결과는 보류한다. 이 원문 두 건은 판본을 지정한 검토 화면, 내려받는 검토표와 구조화 답변에서 연결한다. `node scripts/evaluate-public-review.mjs .local/two-hour-2026-12-12/court-stage-suite.json 4188`로 8문항을 재현한다.

## 처음 비교한 업무 질문의 원문 보강

새 업무 질문 10개의 최초 채점과 이후의 개발 회귀를 별도로 보관한다. 이후 보강에서 DART 20건의 원본 SHA-256, 제목·접수·공개일, XPath, 고유 텍스트 지시어를 검증한 행 146개를 사용한다. 영업 잠정실적의 값은 `백만원, %` 단위와 `당해실적`·`누계실적` 열을 확인한 뒤 그대로 읽는다. 증감률 대신 흑자전환 등 공시된 표기가 있으면 원래 표현을 보존한다. 회사채 발행조건, 실제 발행·납입, 상장 예정은 해당 문서마다 나눈다.

같은 10문항을 보강 후 재실행한 결과는 사실 73/73, 원문 인용·보류 73/73이었다. 이 합계는 찾은 문제를 자세히 확인하기 위해 처음의 28개 사실 기준을 세분한 수치다. 추가한 잠정실적 등 12문항은 보강 전 3/12, 보강 후 12/12였고, 각각 23개 사실과 23개 인용·보류 조건을 확인했다. 실제 브라우저에서 같은 10문항을 다시 실행했고 경보제약 계약 해지의 링크를 따라가 원문 금액 행이 바로 열리는지 확인했다. 보강 경로는 검증된 공개 행을 읽으므로 외부 모델 호출은 없다. [공개 원문 목록](research/public-event-sources.json)

### 새 공개 공시의 로컬 검색 평가

공식 행 146개를 청크로 사용한다. 각 청크에 제출회사, 보고기간, 공개일, 접수번호, 원문 뷰어, XPath 및 SHA-256을 유지한다. 먼저 공개 범위를 확인하고 다국어 E5 의미 검색과 한국어 키워드 검색을 결합한다. 질문에 특정 항목이 있으면 확인된 해당 행을 다시 선택해 검색 결과 앞에 표시한다. 여러 회사의 단위와 필수 항목에 원문이 5개를 넘게 필요할 때는 확인에 필요한 행을 더 선택한다. 화면에서 최대 20개 후보와 선택 문맥의 원문 링크를 확인할 수 있다. 유형별 답변은 검증된 원문 값을 사용한다.

검색 개선 전 고정한 17문항에서 근거 질문은 11개, 보류는 6개다. 개선 전 상위 5개 평균 Recall은 65.9%, 항목 선택 뒤에는 98.5%였다. 상위 20개에서 모두 맞힌 질문은 10개에서 11개가 됐다. 개선 뒤 상위 5개 Hit Rate는 100%, MRR은 1.00이다. 근거가 없거나 회사·기간이 맞지 않는 보류 6개는 선택 근거가 0개였다. 첫 로컬 인덱스 준비는 약 6초였고, 인덱스 준비 후 이번 직접 검색 p95는 60ms였다. 외부 모델 호출은 0건이다. 이 표본에서 값이 여러 줄에 걸친 두 회사 잠정실적은 두 공시의 단위와 매출·영업이익·당기순이익을 포함해 8개 행이 필요했다.

개발 서버에서 `node scripts/evaluate-public-review.mjs .local/five-hour-qa-2026-12-12/event-http-suite.json 4189`로 원문과 보류를 평가할 수 있다. 재현 자료는 `.local`에 보관한다. [공개 원문 복원](HOME_PC_HANDOFF.md#공개-공시-검토실과-검색-인덱스-복원)

2025년 1·2분기의 원문 4건은 구서식의 당기·전기·전년 동기 열과 행 구조를 별도로 확인했다. 값 옆에 `적자전환`이 기재되면 그대로 인용하고 백만원 금액에 원문 증감률을 붙인다. 종근당의 별도 기준은 감사 전 작성 문구에서 확인한다. 경보제약 공정공시처럼 그 문구에 범위가 없으면 수치를 연결 또는 별도로 분류하지 않는다. 확장 결과는 공시 24건, 원문 행 194개이며 같은 검색 평가 17개와 새 과거 분기 질문 12개를 확인했다.

2025년 결산 손익구조 변경 공시 5건에는 시작일·종료일, 당해와 직전, 증감금액과 비율, 천원 단위, 연결·개별 및 감사 전 안내를 원문별로 연결했다. 종근당과 경보제약의 공시는 홀딩스가 제출한 자회사 공시와 따로 식별한다. 회사가 표에 기재한 증감액을 인용하며 같은 보고서의 별도 매출 보충표에는 확인되지 않는 영업이익을 보류한다. 전체 29건, 263개 행을 빈 캐시에 복원했다. 신규 결산 질문 14개는 사실·인용 또는 보류 각각 34개를 확인했다. 근거 질문 10개에서 Recall@20은 1.00이다.

뒤이어 등록한 감사보고서 제출과 사업보고서 6건은 조회일까지 공개된 별도·연결 손익의 원 단위 값과 당해·전기 열을 검증했다. 비교 계산은 원 단위 정수로 수행한다. 두 값이 천원 표기로 일치하는 경우에는 천원 반올림 기준으로 표시한다. 경보제약의 당기순이익처럼 차이가 남으면 차액을 표시하고 이유는 미확인으로 둔다. 사업보고서에서 동일 값이 반복된 당기순이익은 포괄손익계산서의 직전 세금 행에서 금액까지 이어지는 지시어를 검증했다. 경보제약의 링크를 Brave에서 열어 실제 손익계산서 당기순이익 행에 도달했다. 공식 원문 35건과 원문 행 327개를 대조했다. 감사 전후 평가 15개는 답변과 검색 모두 통과했고 선택 근거가 있는 10개의 상위 5개 Recall은 1.00이다.

2024년 감사·사업보고서 추가 뒤에는 공시 42건과 원문 399개 행이 있다. 같은 XPath가 연결과 별도 절에 반복될 수 있어 검색 평가의 원문 URL을 함께 고정한다. 종근당 2024년 최초본과 기재정정은 같은 금액을 기재한 경우에도 판본을 선택한다. 13개 평가의 답변과 검색을 통과했고, 근거 질문 8개는 상위 5개에서 모두 찾았다.

종근당의 2024년 연결 손익계산서에서 매출원가·판매비와관리비·경상연구개발비·법인세비용의 최초·정정 표기와 정정신고의 주1·주2를 각각 대조했다. 정정신고는 변경 대상 표와 주석을 식별하는 근거다. 실제 금액은 해당 판본의 본문 행에서 읽는다. 42건 409개 원문 행을 재현했고 관련 신규 질문 10개에서 사실과 인용·보류 각각 20개를 확인했다. 근거 질문 7개의 상위 5개 Recall은 1.00이다.

같은 두 접수의 자본변동표에서 당기 기초·기말자본, 무상증자, 자기주식 취득을 추가했다. 열의 병합 구조를 펼쳐 연결과 별도의 열 이름·순서를 확인하며, 검색 행에는 결산기와 원 단위, 전체 열과 공란을 보존한다. 업무 공시는 42건 425개 행이다. 사전에 고정한 추가 질문 10개는 변경 전 0개, 변경 후 10개가 통과했다. 근거 질문 8개는 상위 5개에서 전부 찾았고, 판본 선택과 미확인 2개에는 선택한 근거가 없었다. 이 평가의 외부 모델 호출은 0건이다.

### 종근당 사업보고서 정정의 연결·별도 주석

2024년 사업보고서의 3월 18일 최초본과 3월 25일 정정본에서 연결·별도 주석 네 절을 대조했다. 각 공시 목차의 절, 주석 제목, 표 제목, 당기·전기와 천원 단위, 행 이름 및 금액 열을 확인했다.

- 연결 법인세비용 주석의 2023년 전기 법인세부담액은 35,736,451천원에서 55,166,033천원으로 바뀌었다. 법인세비용 합계는 두 판본 모두 27,995,661천원이다.
- 연결 기타자본의 2024년 해외사업환산손익은 310,535천원에서 86,934천원으로 바뀌었고 기타자본구성요소 합계는 (8,222,339)천원이다.
- 별도 기타자본의 당기 공정가치 평가손실 적립금과 지분법자본변동은 최초본에서 공란이며 정정본은 (8,309,273)천원과 77,718천원으로 기재했다. 같은 표의 기타자본구성요소 합계는 (8,231,555)천원이다.
- 별도 결산 주석의 서울보증보험 제공 지급보증은 1,499,795천원에서 1,310,579천원으로 바뀌었다. 금액 표기가 달라진 구체적 원인은 미확인이다.

정답과 위치를 변경 전에 고정한 10개 질문은 0개에서 10개로 개선됐다. 사실과 인용·보류 조건은 각각 25개를 확인했다. 근거 질문 7개의 Recall@5는 0.95이며, 6행을 요청한 한 질문은 선택 범위를 6개로 늘렸다. Recall@20은 1.00이며, 범위가 맞지 않거나 등록하지 않은 항목을 물은 세 질문은 선택한 근거가 없었다. Brave에서 16개 링크와 390픽셀에서의 표 가로 이동을 확인했다. 업무 공시 42건에 검증한 원문 행은 모두 442개다. 외부 모델 호출은 0건이다. [최초 공시](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20250318001450) · [정정 공시](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20250325000403)

### 경보제약 감사 전후 순이익 차액

2025년 감사 전 공시는 세전이익 449,492천원과 순이익 108,045천원이다. 3월 16일 감사보고서 제출은 각각 449,492,218원과 182,293,090원이다. 같은 단위로 바꿔 비교하면 세전이익 표시값의 차이 218원과 세전이익·순이익 간격 감소 74,247,872원이 합해져 순이익 표시값 차이 74,248,090원이 된다. 이 산식에는 감사 전 공시의 천원 표시값을 사용한다. 감사 전 법인세비용의 별도 기재액과 구체적 조정 사유는 미확인이다.

3월 18일 사업보고서의 포괄손익계산서에서 법인세비용 행 267,199,128원과 당기 열을 확인했다. 링크를 Brave에서 열어 해당 행에 바로 이동했다. 조회일이 3월 16일이면 그때 공개된 세전이익과 순이익 행으로 답하며, 사업보고서 근거는 18일부터 읽는다. 업무 공시 전체 42건의 원문 행 426개를 각 위치에서 대조한다.

고정한 7문항은 변경 전 2개, 변경 후 7개가 통과했다. 근거 질문 4개의 상위 5개 Recall은 0.8571, 상위 20개 Recall은 1.00이다. 세 공시와 법인세비용을 함께 묻는 질문 한 개가 상위 5개로 부족해 답변에는 7개 행을 사용한다. 3개 보류 질문에는 선택 근거가 없었다. 사실과 인용·보류 조건 각각 24개를 확인했다. 외부 모델 호출은 0건이다. [2025년 사업보고서 DART](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260318001475)

### 공시 메타데이터 보강 비교

공개 행 409개와 로컬 E5·키워드 검색을 고정했다. 앞서 작성한 질문 69개에서는 근거가 있는 46개 질문의 102개 행을 대조했다. 하이브리드 상위 5개의 필수 행은 행 제목 없이 76개, 행 제목을 붙이면 86개, 기간·공시 단계·범위를 함께 붙이면 91개였다. 같은 질문의 MRR은 0.799에서 0.967로 높아졌다. 표현을 따로 고정한 질문 14개 중 근거 질문 12개에서는 각각 14/23, 18/23, 19/23이었다. 이 표본의 MRR은 0.517에서 0.736으로 높아졌다.

`순익` 표현의 공시 유형을 인식하도록 보완한 현재 원시 상위 20개는 새 표현 질문의 필수 행 23개를 모두 포함한다. 실제 개발 서버에서는 항목을 선택한 뒤 12개 근거 질문의 상위 5개가 필수 행을 모두 포함했고 두 보류 질문은 선택 근거가 없었다. 검색 텍스트에 메타데이터를 보강하며 답변의 원문 발췌와 URL은 그대로 유지한다. 외부 모델 호출은 0건이다.

## 공시 RAG Gap Analysis

2026-12-10 기준. 공시 원문과 규정 변경을 대조해 수정할 본문·첨부·표를 찾는 업무가 적용 범위다. 상태는 해당 행의 범위를 기준으로 판정한다. **Implemented**는 구현·검증, **Partial**은 일부 구현, **Unverified**는 구현 후 품질 미측정, **Missing**은 미구현, **Deferred**는 선행 검증 뒤 검토, **Not Applicable**은 현 업무 범위 밖이다.

| 기능 | 현재 상태 | 관련 파일 | 문제점 | 개선 방안 | 우선순위 |
|---|---|---|---|---|---|
| 문서 수집·원본 판본·인용 | Implemented — 승인 법령 2건과 인용 4개 복원 범위 | [case_pack.py](scripts/case_pack.py), [evidence_cloud.py](scripts/evidence_cloud.py), [원문 뷰어](EVIDENCE_VIEWER.md) | 신규 형식·미승인 원본·누락 문서는 별도 검증이 필요하다. | 기존 문서·판본·인용 ID, 원본 URL, 바이트 해시와 위치 검증을 재사용한다. | P0 |
| Parser | Partial | [collector.py](scripts/collector.py), [case_pack.py](scripts/case_pack.py), [case_followup.py](scripts/case_followup.py) | 현행 처리는 부분 발췌 검증에 사용한다. 병합 셀·각주·다단·스캔·차트의 구조 보존은 대표 문서에서 미측정이다. | DART HTML/XML의 현행 로직과 lxml, PDF의 현행 pypdf/PyMuPDF와 로컬 Docling을 비교한다. OCR은 이미지 전용 페이지에서 평가한다. | P0 |
| Chunking·문맥 복원·상위 문단 | Partial | [공개 근거 라이브러리](src/disclosure-library.ts), [합병 자료](research/merger-rag/corpus.json), [스키마 설계](DATA_SCHEMA.md) | 기존에는 선별한 발췌·요약과 합병 노드를 사용한다. 파서 출력에서 조문·본문·표 청크를 만드는 공통 모듈과 앞뒤 문단 복원, 청크 크기 비교는 없다. | 같은 파싱 결과에서 고정 길이 기준선과 구조 기반 분할을 비교한다. 제목·열 헤더·단위·각주 연결과 원문 역추적을 확인한다. | P0 |
| 메타데이터·정확 일치·별칭 | Partial | [disclosure-library.ts](src/disclosure-library.ts), [disclosure-cutoff.ts](src/disclosure-cutoff.ts), [case_followup.py](scripts/case_followup.py) | 회사·기간·접수번호·판본 필터와 도메인별 키워드가 있다. 문서·청크 공통 메타데이터와 검증된 약어·신약 코드 별칭 사전은 없다. | 공개일·판단일·보고기간을 구분한다. 종근당과 종근당홀딩스, 실적과 예상, 유사한 코드·조항의 오매칭을 테스트한다. 출처를 확인한 별칭만 표준 ID에 연결한다. | P0 필수 식별·일치 / P1 사전 확장 |
| Dense·키워드·Hybrid Search | Partial | [lab.mjs](scripts/merger-rag/lab.mjs), [합병 pgvector SQL](research/merger-rag/schema.sql) | 로컬 합병 시범에 384차원 다국어 E5, 키워드 문자열 점수와 RRF가 있다. 범용 공시 검색 및 BM25 기준선, 실제 문서 집합의 규모별 성능은 미검증이다. | 합병 모듈을 재사용해 동일 스냅샷에서 Dense·키워드·고정 RRF를 비교한다. 검색 모델·차원·입력·공개 기준일을 기록한다. | P0 기준선 / P1 모델·가중치 |
| 검색 Debugger | Partial | [check-disclosure-search.mjs](scripts/check-disclosure-search.mjs), [lab.mjs](scripts/merger-rag/lab.mjs) | 공개 검색 CLI의 ID·출처 검증 및 합병 순위 일부는 있다. 질의·필터·후보별 점수·최종 전달 문맥을 연결하는 Top 20 추적은 없다. | 기존 CLI에 단계별 후보·점수·제외 사유·청크와 원문 위치·문맥·처리시간을 기록한다. 디버그 출력에도 원본 권한을 적용한다. | P0 |
| Evaluation | Partial | [evaluate.mjs](scripts/merger-rag/evaluate.mjs), [업무 질문 후보](NEXT_TASK.md#rag-다음-작업--원문-연결과-검색-기준선) | 기존 합병 평가는 합성 질문의 Top 4 적중과 판본·상태를 측정한다. 업무 질문 후보 8개의 승인 정답과 독립 표본, Top 20 및 판단·인용·비용 실측이 남아 있다. | 검색 결과를 보기 전에 정답 판본·청크·위치와 근거 부족 사례를 확정한다. 검색 지표, 판정의 정확성, 인용 일치·뒷받침, 시간과 비용을 각각 기록한다. | P0 |
| 접근 권한과 저장·외부 전송 | Partial | [core RLS](supabase/migrations/20261124080839_kdp_central_core.sql), [회사용 접수 범위](supabase/migrations/20261127022626_kdp_company_intake_scope.sql), [출처 정책](DATA_SOURCES.md) | 중앙 원본 뷰어의 권한과 공개 자료만 쓰는 합병 시범은 서로 다른 연결이다. 중앙 비공개 청크·벡터 검색의 권한은 끝까지 검증되지 않았다. | 중앙 통합 시 문서에서 후보·인용·로그까지 동일 권한을 적용한다. 익명·타 회사·회원·권한 철회 사례를 확인한다. | P0 |
| 근거 연결·판단 보류·생성 | Unverified — 실제 업무 품질 | [chat_gemini.py](scripts/chat_gemini.py), [합병 초안](scripts/merger-rag/optional-draft.mjs), [비교 기록](DEVELOPMENT_STATUS.md) | 인용 ID 검사와 기준일·사실 충돌의 보류 처리가 있다. 승인된 실무 자료에서 판단 정확성, 근거의 뒷받침 여부와 비용은 미측정이다. | 같은 원문 집합으로 개발판과 일반 GPT를 비교하고, 주장별 인용·오판·보류·사람의 검토 시간도 확인한다. | P0 |
| 재무 조회와 계산 | Partial | [case_followup.py](scripts/case_followup.py), [회사별 준비사항](src/company-preparation.json) | 일부 자산 셀과 단위 환산 로직은 있다. 업무 질문의 SQL 조회를 위한 공통 모델은 없다. | 검증된 셀, 표 머리글, 단위, 기준연도, 연결·별도와 원문을 함께 저장한다. 검증된 입력으로 임계값을 계산한다. | P0 |
| 청크 선별·Binary Classifier | Missing | [연구 보관 분류](scripts/research_retention.py) | 기존 보관 분류는 자료 이용 범위를 다룬다. 검색 노이즈·중복 선별과 정답 청크 누락 검증은 없다. | 기준선에서 빈 블록·반복 머리말부터 확인한다. 제외 사유·복구 위치와 정답 누락률을 기록하고 경량 분류기는 효과를 보고 판단한다. | P1 |
| Contextual Retrieval | Deferred | [합병 임베딩](scripts/merger-rag/lab.mjs), [RAG 필수 기준](PROJECT_REQUIREMENTS.md#80-rag-필수-개발-기준) | 합병에서는 제목과 본문을 임베딩한다. 별도로 버전 관리하는 메타데이터·구조 맥락과 맥락 보강 전후 비교는 없다. | 원문 청크와 검색용 접두부를 분리한다. 기업·보고기간·상위 제목부터 Dense와 키워드 양쪽에 대조하고, 개선이 필요한 청크에 한해 LLM 방식의 비용을 검토한다. | P1 |
| Reranker | Missing | [합병 검색](scripts/merger-rag/lab.mjs) | RRF와 관계 확장을 사용한다. 질문·후보 쌍의 별도 재평가와 전후 실측은 없다. | 후보 단계에서 정답이 충분히 나오고 순위 문제가 반복될 때 같은 후보로 재정렬 실험을 한다. 지연·비용과 실패 시 기본 검색 복귀를 점검한다. | P1 |
| 증분·정정·회수 및 인덱스 버전 | Partial | [core migration](supabase/migrations/20261124080839_kdp_central_core.sql), [합병 스냅샷](scripts/merger-rag/lab.mjs), [정정 판본](src/disclosure-versions.ts) | 원본 해시·정정 판본·합병 스냅샷 지문이 있다. 공통 인덱스의 문서 단위 재처리, 철회·권한 변경 전파 및 복구는 미검증이다. | 파서·청커·임베딩 버전과 권한을 기록하고 변경된 판본부터 재처리한다. 기준일 조회와 이전 인덱스 복구를 검증한다. | P0 판본 / P1 증분·복구 |
| Late Chunking·동적 라우팅·Knowledge Graph·Agentic Search | Deferred | [합병 관계 SQL](research/merger-rag/schema.sql), [전체 설계](ARCHITECTURE.md) | 일부 합병 관계와 유형별 경로는 있다. 장문 맥락 손실이나 복합 질의에서 추가 구조의 개선 효과는 미측정이다. | P0·P1의 실패가 설명될 때 개별 실험으로 평가한다. 공시 조항은 정확 일치, 수치는 SQL·계산, 관계 확장은 사례와 규정 연결부터 검토한다. | P2 |
| 증권사 추정치·목표주가·투자분석 | Not Applicable | [프로젝트 목적](PROJECT_REQUIREMENTS.md#1-추진-목적-및-핵심-성과) | 이번 프로젝트의 검토 대상은 실제 공시 기재와 수정 의무다. | 실적·예상·가정 구분 원칙은 공시에 나타나는 경우에 적용한다. | 범위 외 |

### P0 첫 실험 — 종근당 자기주식 사례의 파싱

1. 금융위 입법예고·의결 안내, 시행령과 금감원 신구조문대비표, 종근당 8월 14일 최초 반기보고서와 10월 22일 정정본에서 확인할 문단·표 행을 먼저 표시한다. 원문 URL, 판본 또는 파일 해시, 물리 페이지 또는 절·표·행·셀, 확인할 값과 부호를 기록한다. 골라낸 판정 값은 승인된 비공개 경로에서 관리한다.
2. DART에는 기존 HTML 추출과 [lxml](https://github.com/lxml/lxml)을, PDF에는 현행 로컬 파서와 [Docling](https://github.com/docling-project/docling)을 적용한다. 문서별로 중요 근거의 추출·위치 재현, 정정 전후 열 연결, 다단 순서·표·각주 누락, 소요 시간과 오류를 비교한다. 차트나 스캔에서 읽지 못한 값은 사유를 기록한다.
3. 발췌·정정 전후 셀·단위·기준일 등 테스트에 지정한 중요 항목 전부가 원문과 일치해야 해당 표본을 통과한다. 같은 판본을 다시 열어 같은 위치에 도달하는지 확인한다. 자기주식 사례에서 절차가 재현되면 별도 자산 2조원 표, 공시서식, 법령, 배당·주총 사례를 포함한 10~20개 문서로 확장한다. 사용 가능한 스캔·다단 형식은 별도 결과를 남긴다.
4. Upstage Document Parse는 OCR과 레이아웃·표 추출을 제공하는 비교 후보로 기록한다. API는 원본 파일을 전송하는 방식이다. 이용 범위와 비용, 자료 전송이 승인된 표본이 갖춰지면 같은 정답 세트에서 비교한다. 이번 단계에서는 문서만 검토했다. [Upstage 파싱 안내](https://console.upstage.ai/docs/capabilities/parse) · [원본 전송·보존 정책](https://console.upstage.ai/docs/capabilities/parse/data-handling)

### 파싱 통과 후 비교 순서

1. 같은 원문·파서로 고정 길이와 구조 기반 청킹을 비교한다. 길이·overlap은 한 번에 하나씩 바꾼다. 긴 표의 제목·열 헤더·단위는 각 조각에 유지하고, 중요 각주와 앞뒤 문단은 같은 판본의 위치에 연결한다. 출력 원문으로부터 분리한 검색용 문맥은 인용에 쓰지 않는다.
2. 동일 인덱스에서 Dense, 키워드, RRF 순으로 비교한다. 질문별 Top 20을 검토하고 Hit Rate·Recall·Precision·MRR을 기록한다. 관련도를 등급별로 판정할 수 있을 때 nDCG도 기록한다. 비교용 스냅샷과 평가 표본을 고정하고, 정답을 결정한 담당자와 평가 범위를 기록한다. 가중치 조정용 문항과 독립 평가용 문항을 구분한다.
3. 원문 존재 → 파싱 → 청킹 → 후보 포함 → 순위·재정렬 → 전달 문맥 → 생성 순서로 최초 실패 지점을 기록한다. 기존보다 개선됐는지 확인할 때 같은 질문으로 단계별 시간과 인덱싱·질의 비용도 함께 비교한다. 자료 범위를 넓힐 때는 실제 운영 규모에 가까운 승인 자료에서도 다시 측정한다.

분석 시점에는 TypeScript 검사와 Node 41개·Python 123개 회귀 테스트를 실행했다. 앞선 로컬 파일럿에서 DART 원문 3곳의 대상 발췌와 DOM 위치를 확인했다. 이 수치는 각각 회귀 테스트 및 파일럿 결과다. 대표 문서 전수 파싱 비교, 승인 정답 기반 Top 20 비교, 새 중앙 검색의 권한 및 답변 품질은 미측정이다.

## 종근당 자기주식보고서 파싱 결과

2026-12-10. 변경의 순서는 금융위 입법예고와 국무회의 의결 안내, 6월 30일 시행령, 작성기준 대비표, 최초·정정 공시로 대조했다. 1% 문구 삭제는 국가법령정보센터의 **제36484호 개정문**에서 확인했다. [3월 31일 예고](https://www.fsc.go.kr/po040301/view?noticeId=4140) · [6월 23일 의결 안내](https://www.fsc.go.kr/no010101/87169) · [시행령 제정·개정문](https://law.go.kr/LSW/lsRvsDocListP.do?lsId=010817)

| 대상 | 기존 파서 | 비교 결과 |
|---|---|---|
| [8월 최초본](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260814003547) · [10월 정정본](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261022000500) | HTML 파서가 생략 문단, 첨부 및 본문 정정 전후 행, 행사기간 문단을 4/4 추적했다. | lxml도 동일한 항목 4/4를 문단 또는 표의 행·셀로 추적했다. |
| [금감원 대비표 PDF 7쪽](https://www.fss.or.kr/fss/cmmn/file/fileDown.do?atchFileId=9aca93e00afc41eca6b564f4c1f58804&fileSn=3#page=7) 본문 | pypdf는 중요 문구 2/2를 찾았다. PyMuPDF와 기존 뷰어가 오른쪽 지면 좌표까지 찾았다. | pdfplumber는 중요 문구 2/2를 같은 오른쪽 표 셀에서 확인했다. |
| 같은 페이지의 두 열 제목 | PDF 텍스트로 두 제목을 추출하지 못했다. | pdfplumber도 제목을 누락했다. Poppler 렌더링을 육안 확인하고 Windows 한국어 OCR로 제목·좌우 위치 2/2를 찾았다. |

이 표본에서는 기존 DART 뷰어 파서로 문단과 표 위치를 유지할 수 있다. PDF는 텍스트와 좌표를 먼저 확인하고 누락된 헤더에 로컬 OCR을 추가하는 방식을 확인했다. OCR은 지정한 상단 영역만 결과로 대조했고, 다른 지면에 공통 적용할 근거는 추가 표본에서 검증한다. Docling 2.157.0은 Windows 앱 제어에 의한 의존 DLL 로드 실패로 성능 값을 기록하지 않았다.

승인된 로컬 작업 경로의 manifest는 문서별 `id`, `url`, `sha256`, PDF의 `page`, 그리고 `checks`를 갖는다. HTML은 항목별 `text` 또는 `cells`와 `headers`, PDF는 `text`, `side` 및 헤더의 `role=header`를 사용한다. 해시가 다르면 검증된 판본으로 집계하지 않는다. 아래는 이번 PC에 설치한 파일럿 의존성을 사용한 재현 명령이다.

```powershell
$env:PYTHONPATH = ((Resolve-Path .local/rag-parser-pilot/vendor).Path,(Resolve-Path .local/rag-parser-pilot/pdfplumber-vendor).Path) -join [IO.Path]::PathSeparator
.\.venv\Scripts\python.exe -X utf8 scripts/check_rag_parsing.py .local/rag-parser-pilot/treasury-gold.json --pdfplumber --out .local/rag-parser-pilot/treasury-comparison.json
pdftoppm -f 7 -l 7 -r 125 -png -singlefile .local/rag-parser-pilot/treasury-form.pdf .local/rag-parser-pilot/treasury-page-7
powershell.exe -NoProfile -File scripts/check_pdf_header_ocr.ps1 -ImagePath .local/rag-parser-pilot/treasury-page-7.png -TopFraction 0.1 -BottomFraction 0.16
```

비교 버전은 lxml 6.1.1, pypdf 6.10.0, PyMuPDF 1.28.2, pdfplumber 0.11.11이다. PDF를 다시 렌더링할 때 공식 링크에서 받은 파일의 SHA-256을 manifest와 대조한다. 원본·정답·상세 결과는 Git에 추가하지 않는다.

## 종근당 별도 자산표 파싱과 SQL 검증

2026-12-10. DART 절 3곳의 판본 해시를 고정하고, 기존 `asset_rows`와 lxml에서 읽은 `자산총계` 행의 셀 5개를 대조했다. 표 앞의 절 제목과 단위, 열 제목과 기준일을 함께 검증했다. 분기 요약표의 열은 같은 판본 내 원 단위 재무상태표의 기준일에 연결하고, 백만원 반올림 결과가 일치하는지 확인했다.

| 근거 | 2025-12-31 별도 자산총계 | 2026-09-30 별도 자산총계 |
|---|---:|---:|
| [2025년 사업보고서 재무상태표](https://dart.fss.or.kr/report/viewer.do?rcpNo=20260318001376&dcmNo=11142292&eleId=62&offset=2897087&length=59760&dtd=dart4.xsd) | 1,786,937,713,807원 | |
| [2026년 3분기 별도 재무상태표](https://dart.fss.or.kr/report/viewer.do?rcpNo=20261116002243&dcmNo=11662807&eleId=61&offset=2736722&length=44267&dtd=dart4.xsd) | 1,786,937,713,807원 | 1,861,633,663,043원 |
| [2026년 3분기 요약표의 별도 재무정보](https://dart.fss.or.kr/report/viewer.do?rcpNo=20261116002243&dcmNo=11662807&eleId=20&offset=450747&length=22910&dtd=dart4.xsd) | 1,786,938백만원 | 1,861,634백만원 |

PGlite의 로컬 PostgreSQL에 수치 5개를 `numeric`과 원 표시 문자열로 저장했다. 접수번호·원문 해시·셀 위치로 다시 읽었고, 같은 입력을 재실행해도 행은 5개를 유지했다. 현재 표본으로 연결·별도, 단위, 해시, 비교열 기준일 불일치를 거부하는 것을 확인했다. 로컬 SQL 검증은 두 PC가 공유하는 Supabase로의 재무 데이터 이관을 포함하지 않는다. [중앙 저장 구조](DATA_SCHEMA.md#정형-재무-근거-저장)

```powershell
$env:PYTHONPATH = (Resolve-Path .local/rag-parser-pilot/vendor).Path
.\.venv\Scripts\python.exe -X utf8 scripts/check_asset_evidence.py .local/rag-parser-pilot/assets-gold.json --out .local/rag-parser-pilot/assets-verified.json
node scripts/merger-rag/check-asset-sql.mjs .local/rag-parser-pilot/assets-verified.json
```

로컬 확인 자료는 `.local/rag-parser-pilot/`에 둔다. `assets-gold.json`은 사전 표·셀 확인 기준, `assets-verified.json`은 대조된 위치와 셀 값, `assets-sql.json`은 SQL 재조회 결과다. 실제 로컬 DB 파일은 같은 폴더의 `financial-pg/`에 저장한다.

## 공시 RAG 모델 배치

2026-12-10. 작업별 API ID, 입력, 응답 계약을 확정했다. 기존 공시 파싱·청킹·정형 데이터 SQL 조회를 거친 결과에 적용한다. [Gemini 3.8 Flash 모델](https://aistudio.google.com/docs/models/gemini-3.8-flash) · [GPT-6.2 Sol 모델](https://developers.openai.com/api/docs/models/gpt-6.2-sol)

| 작업 | 모델 | 입력과 결과 |
|---|---|---|
| 대량 문서 인덱싱 보조 | `gemini-3.8-flash` | 검증된 청크에서 검색용 제목·주제·키워드를 추출한다. 반복 작업의 Batch 적용은 비용과 전송 범위가 승인된 뒤 비교한다. |
| Binary Classifier | `gemini-3.8-flash` | 규칙 기반 중복·빈 블록 검사 후 판단이 어려운 청크에 `keep`과 근거를 요청한다. 제외는 검토 가능하게 기록하고 정답 청크 누락률을 측정한다. |
| Contextual Retrieval | `gemini-3.8-flash` | 메타데이터·구조 기반 맥락으로 충분한지 먼저 평가한다. 보강이 필요한 경우 같은 판본의 검증된 청크에서 검색용 접두부와 근거 ID를 요청한다. |
| 일반 공시 답변 | `gpt-6.2-sol`, `low` | 승인된 질문과 원문 근거를 Responses API에 넣고 주장과 근거 ID를 받는다. |
| 분석 답변 | `gpt-6.2-sol`, `medium` | 승인된 질문, 기준일·판본이 확인된 근거와 검증된 정형 수치를 바탕으로 변경 내용·추가 확인 항목을 정리한다. 계산과 적용 기준은 기존 SQL·검토 로직에서 확인한다. |

의미 검색 벡터는 기존 로컬 다국어 E5를 첫 기준선으로 사용한다. 대량 인덱싱에서 Flash가 추가하는 제목·주제·키워드는 원문 위치와 연결한 파생 메타데이터로 관리한다. Gemini Batch는 이 모델의 유료 옵션이므로 초기 판형 검증과 분리한다. [Gemini 임베딩 명세](https://aistudio.google.com/docs/embeddings) · [Batch와 과금 조건](https://aistudio.google.com/docs/models/gemini-3.8-flash#pricing)

서버에서 검증한 공개 근거에 작업별 외부 전송 승인 정보를 붙인다. 모델에 전달할 내용은 필요한 근거 ID·판본·발췌와 승인된 질문으로 제한한다. 근거 부족 시 요청을 만들지 않으며, 준비한 OpenAI 요청의 `store`는 `false`다. 실제 전송 전 응답의 인용 ID·주장별 근거·응답 오류를 확인하고, 호출 횟수와 비용 상한을 승인된 실행 경로에서 적용한다.

현재 [요청 구성 모듈](scripts/rag-model-requests.mjs)은 위 다섯 작업의 API 요청 JSON을 로컬에서 구성한다. 호출과 배치는 연결 전이다. `node --test tests/rag-model-requests.test.mjs`로 모델 선택, Structured Output 형식, 근거 보류, 외부 전송 권한, 다른 판본 혼입 차단을 재현한다. `low` 및 `medium`은 초기 비교 설정이다. 응답 품질·시간·비용의 실측은 후속이다.

## 대표 공시 원문 파싱 비교

2026-12-10. 주총 소집·결과, 종근당 연구개발·배당, 종근당홀딩스의 서로 다른 기준일, 경보제약 연결 해당 여부, 법령·공시서식·가이드라인·정관을 포함해 16개를 선정했다. 기존 연구 목록의 해시·발췌·위치를 우선 사용하고, 금감원 PDF의 표 단위와 법무부 PDF의 각주를 지면에서 확인한 뒤 추가했다. [이번에 사용한 PDF 4개](DATA_SOURCES.md#공시-파싱에-사용한-pdf-원문)

| 범위 | 결과 |
|---|---|
| HTML 7개, 확인 항목 11개 | 기존 판본별 위치 검사로 11/11을 문단·표 위치에 연결했다. lxml은 같은 문구를 11/11 찾았고, 그중 5/11은 단일 구조 위치를 특정했다. 나머지 6개는 같은 문구가 여러 블록에 있었다. |
| PDF 4개, 확인 항목 11개 | pypdf와 PyMuPDF 모두 11/11을 읽었다. PyMuPDF로 11/11의 물리 페이지·좌표를 확인했다. pdfplumber는 11/11을 읽고 표 안의 두 항목의 셀 영역을 찾았다. 지면의 표 단위와 각주 위치도 대조했다. |
| HWP 1개 | 기등록 발췌 3개는 정규화 텍스트 위치가 일치했다. 물리 페이지·표 구조는 검증하지 않았다. |
| 정관 첨부 이미지 1개 | [DART의 정관 이미지 15쪽](https://dart.fss.or.kr/report/download.do?dcmNo=11142294&flNm=%EC%A2%85%EA%B7%BC%EB%8B%B9+%EC%A0%95%EA%B4%80_15.jpg)에서 제42조 제2항 해당 구절을 OCR과 지면으로 확인했다. 같은 줄의 다른 구절에는 OCR 문장부호 오독이 있었다. |
| 바이트 해시 불일치 HTML 3개 | 종근당 주총 결과, 상법 제정·개정문, 상법 시행령 제33조의 재조회 바이트가 매번 달랐다. 재조회 간 정규화 텍스트와 등록 위치의 발췌 6개는 일치했다. 등록한 원본 바이트를 재확인하기 전까지 판본 일치 집계에서 보류했다. |

다음 청킹 비교는 판본과 구조 위치가 확인된 HTML·PDF에서 시작한다. 반복 문구는 판본별 원래 위치를 연결한다. PDF는 물리 페이지와 페이지 좌표, 표의 제목·단위와 각주를 함께 유지한다. HWP 및 이미지 전반의 구조 추출 성능은 추가 표본이 필요하다.

로컬 재현 명령은 아래와 같다. 해시 차이 등 보류 항목이 있으면 JSON을 저장한 뒤 종료 코드 1을 반환한다. 실행에는 기존 로컬 lxml·pdfplumber 의존성을 사용한다. 원본과 정답 파일은 로컬에 두고 외부 API는 호출하지 않았다.

```powershell
$env:PYTHONPATH = ((Resolve-Path .local/rag-parser-pilot/vendor).Path,(Resolve-Path .local/rag-parser-pilot/pdfplumber-vendor).Path) -join [IO.Path]::PathSeparator
.\.venv\Scripts\python.exe -X utf8 scripts/check_rag_parsing.py .local/rag-parser-pilot/representative-gold.json --pdfplumber --out .local/rag-parser-pilot/representative-parsing.json
```

## 공시 원문 청킹 비교

2026-12-10. 앞선 검증에서 판본을 고정한 DART HTML 4곳과 PDF 2건의 같은 파싱 결과로 비교했다. 종근당 연간·분기 별도 자산표, 자기주식 정정표, 금감원 자기주식 서식, 법무부 전자주총 가이드라인에서 확인 항목 9개를 선정했다. 같은 판본 안에 있는 작성지침과 각주는 직접 대조해 연결했다. [자산표 원문](#종근당-별도-자산표-파싱과-sql-검증) · [PDF 원문 목록](DATA_SOURCES.md#공시-파싱에-사용한-pdf-원문)

두 방식에서 같은 파싱 결과와 문자 상한을 사용했다. 고정 길이는 겹침 15%로 잘랐다. 구조 기반은 문단·표 행을 유지하고 표 제목·단위·열 헤더를 반복했다. 길이가 긴 문단은 문장 경계에서 나눴다. 항목 적중은 같은 판본의 지정한 부분과 그 안의 범위가 포함될 때만 집계했다.

| 512자 기준 · 9개 항목 | 고정 길이 | 구조 기반 |
|---|---:|---:|
| 핵심 근거가 온전히 포함됨 | 9/9 | 9/9 |
| 필요한 문맥까지 같은 청크에 포함됨 | 4/9 | 7/9 |
| 같은 청크 또는 연결된 원문 근거에서 문맥 확인 | 4/9 | 9/9 |
| 청크 수 / 청크 전체 문자 수 | 25 / 10,951자 | 26 / 11,148자 |

종근당 별도 자산표는 세 곳 모두 수치와 단위·열 제목을 함께 보존했다. 금감원 표의 작성지침 및 법무부 가이드라인 각주는 같은 판본의 별도 위치로 연결했다. 384자와 640자에서도 구조 기반은 링크 포함 9/9였다. 고정 길이는 각각 4/9, 5/9였다. 이번 표본에서는 청크 수와 전체 문자 수를 함께 보면 512자 구조 기반을 첫 검색 기준선으로 사용할 수 있다.

리포트의 청크 ID는 출처·원본 해시·방식·범위에서 재현한다. 같은 원문 구간은 방식이 달라도 동일한 근거 범위 ID로 추적한다. DART는 표·행·셀 XPath를, PDF는 페이지·좌표를 함께 기록한다. 이번 결과는 청킹 문맥 보존 검증이다. 검색 순위·응답 품질의 평가는 후속이며 외부 API는 호출하지 않았다.

```powershell
$env:PYTHONPATH = ((Resolve-Path .local/rag-parser-pilot/vendor).Path,(Resolve-Path .local/rag-parser-pilot/pdfplumber-vendor).Path) -join [IO.Path]::PathSeparator
.\.venv\Scripts\python.exe -X utf8 scripts/check_disclosure_chunks.py .local/rag-parser-pilot/chunking-gold.json --size 512 --out .local/rag-parser-pilot/chunking-512.json
```

로컬의 `chunking-gold.json`은 선정 범위·정답 위치를, `chunking-384.json`, `chunking-512.json`, `chunking-640.json`은 검증 결과·청크와 원문의 위치를 보관한다. 보고서에는 청크 본문을 복제하지 않는다.

## 공시 로컬 검색 기준선

2026-12-10. 512자 구조 청크 26개, 판본 고정 출처 6개에 같은 검색 조건을 적용했다. 기존 합병 시범의 384차원 다국어 E5를 로컬 캐시에서 불러오고, PGlite pgvector 코사인 검색, 한국어 단어·두 글자 조각을 사용하는 BM25, 동일 가중치 RRF를 비교했다. 제목과 본문, 기준일까지 공개된 자료 필터, 후보 상위 20개 조건을 세 방식에 공통으로 사용했다.

실무 질문 후보 중 현재 자료에서 답할 수 있는 7개를 선정했다. 순위를 보기 전에 필요한 표·문단·각주 위치로 11개 근거 그룹을 고정했다. 같은 근거를 담은 대체 청크가 있으면 그룹 내 하나를 적중으로 센다. 질문별 필요한 근거의 비율을 Recall에 사용했다. 별도의 기준일 점검 2개는 기존 답변 질문 집계에서 제외했다.

| 검색 방식 | Top 5 전체 근거 충족 | Hit Rate@20 | Recall@20 | MRR@20 | 로컬 p95 |
|---|---:|---:|---:|---:|---:|
| E5 Dense | 6/7 | 100% | 100% | 0.738 | 17.7ms |
| 키워드 BM25 | 7/7 | 100% | 100% | 0.905 | 1.7ms |
| Hybrid RRF | 7/7 | 100% | 100% | 0.762 | 28.3ms |

p95는 질문 9개에서 초기 모델·인덱스 준비를 제외하고 이 PC에서 측정했다. Dense에 질의 임베딩 시간을 포함했고 Hybrid는 두 검색과 결합 시간을 합쳤다. 2025년 결산 자산표의 정답은 Dense 6위, BM25 1위, Hybrid 2위였다. 3분기 원 단위 상세표는 Dense와 Hybrid가 2위, BM25가 4위였다. 이 개발 표본에서는 BM25의 첫 정답 순위가 가장 좋았다. 청크가 26개라 Top 20 적중은 넓은 범위에서 다시 측정한다.

8월 14일 질문의 10월 반기 정정본, 11월 15일 질문의 11월 16일 3분기 문서는 후보에서 확인되지 않았다. 당시 답이 없는 질의에도 관련 후보가 반환될 수 있어, 이 점검으로 판단 보류 품질을 평가하지 않는다. 이번 실행에는 답변 생성과 외부 모델 API를 사용하지 않았다.

```powershell
$env:PYTHONPATH = ((Resolve-Path .local/rag-parser-pilot/vendor).Path,(Resolve-Path .local/rag-parser-pilot/pdfplumber-vendor).Path) -join [IO.Path]::PathSeparator
$searchInput = .\.venv\Scripts\python.exe -X utf8 scripts/build_disclosure_search.py .local/rag-parser-pilot/chunking-gold.json .local/rag-parser-pilot/search-questions.json
$searchInput | node scripts/merger-rag/benchmark-disclosure-search.mjs .local/rag-parser-pilot/disclosure-search-baseline.json
```

이 PC에 캐시된 E5 모델을 사용한다. 로컬 리포트는 스냅샷 해시, 방법별 순위·점수, 근거 그룹의 첫 순위와 원문 링크·판본·위치를 기록한다. 검증 형식과 집계만 Git에 남긴다. 다음에는 배당·주총, 제약 파이프라인 코드, 다른 공시 유형을 포함하는 독립 표본에서 같은 기준을 재검증한다.

## 공시 검색 평가 표본 확대

2026-12-10. 기존 검색 기준선에 DART 원문 18개 절을 추가해 총 24개 출처·80개 구조 청크로 비교했다. 종근당·종근당홀딩스·경보제약의 배당 및 주총 자료, 메디포스트·SK시그넷·카카오·HLB생명과학의 합병·정정 자료, 종근당과 계열사의 연구개발 표를 사용했다. 번호·회사가 비슷하거나 같은 제목으로 발행된 다른 판본도 후보에 함께 들어간다. 원문 해시와 행 위치 및 정답 그룹을 순위 실행 전에 고정했다. [배당 원문 목록](src/dividend-evidence.json) · [합병 원문 목록](src/merger-filing-cases.json)

| 검색 방식 | 새 질문 10개에서 Top 5 전체 근거 | Recall@5 | MRR@20 | Top 20 전체 근거 |
|---|---:|---:|---:|---:|
| E5 Dense | 8/10 | 92.5% | 0.767 | 10/10 |
| 키워드 BM25 | 9/10 | 97.5% | 0.858 | 10/10 |
| Hybrid RRF | 8/10 | 92.5% | 0.883 | 10/10 |

새 질문의 Top 20 Hit Rate·Recall은 세 방식 모두 100%였다. 확장 인덱스에 다시 실행한 기존 질문 7개는 별도 집계했고, MRR@20은 Dense 0.738, BM25 0.929, RRF 0.786이었다. 기존에 정한 모델·BM25 설정·RRF 가중치를 사용했다. 새 질문에서 하이브리드는 첫 근거 순위가 가장 좋았고 BM25는 Top 5 전체 근거가 가장 많이 모였다.

- 종근당홀딩스 배당의 주총 승인일 근거는 Dense 9위, BM25 6위, Hybrid 7위였다. 배당 금액 청크와 주총 날짜 청크가 서로 다른 순위에 있다. [배당 결정](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260225800635) · [주총 결과](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260326803185)
- SK시그넷의 다음 날 첨부정정은 Dense 6위, BM25 5위, Hybrid 7위였다. Dense와 Hybrid의 Top 5는 모두 최초본의 청크였다. [최초본](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261208000339) · [첨부정정](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261209000224)
- 종근당 기술이전 계약금액 질문에서 Dense 1위는 동일 계약을 인용한 종근당홀딩스 자료였다. 질문에서 지정한 종근당 3분기 원문 근거는 Dense 2위, BM25와 Hybrid 1위였다.
- 공개일을 넘는 자료를 제외하는 점검 5개가 통과했다. HLB생명과학 정정명령의 세부 수정 항목이 없는 질문에도 공개 명령문은 상위에 나왔다. 근거가 관련 있다는 사실과 필요한 판단을 뒷받침하는지를 별도로 확인해야 한다. [정정명령 원문](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261208100012)

금융위 개정예고와 확정고시의 게시글 HTML은 반복 조회에서 파일 해시가 달라 이번 고정 판본 집계에서 제외했다. 확장 표본은 순위를 보기 전에 고정했으며 담당자 승인 또는 배포 환경의 성능 평가 범위에는 해당하지 않는다. 외부 모델 호출은 0건이다. [금융위 개정예고](https://www.fsc.go.kr/no010101/87715) · [확정 고시](https://www.fsc.go.kr/po040200/88327)

```powershell
$env:PYTHONPATH = ((Resolve-Path .local/rag-parser-pilot/vendor).Path,(Resolve-Path .local/rag-parser-pilot/pdfplumber-vendor).Path) -join [IO.Path]::PathSeparator
$searchInput = .\.venv\Scripts\python.exe -X utf8 scripts/build_disclosure_search.py .local/rag-parser-pilot/chunking-expanded-gold.json .local/rag-parser-pilot/search-expanded-questions.json
$searchInput | node scripts/merger-rag/benchmark-disclosure-search.mjs .local/rag-parser-pilot/disclosure-search-expanded.json
```

질문별 순위·판본·행 위치와 근거 그룹, 기존·새 질문 별도 집계는 로컬 리포트에 있다.

## 여러 근거가 필요한 공시 검색의 후보 선택

2026-12-10. 직전과 같은 24개 출처·21개 판본·80개 청크, 같은 질문 23개와 스냅샷(`bae196d95178`)에서 후보 선택을 비교했다. DART는 접수번호를 판본으로 사용하므로 한 접수번호의 재무상태표·요약표·연구개발 절은 같은 판본이다. 순위 재배치는 공통 Hybrid 상위 20개 안에서만 수행했다.

- 판본 제한은 상위 5개에 같은 판본을 2개 또는 3개까지 우선 배치한다. 제한을 적용하고도 5개를 채우지 못하면 기존 순서로 채운다.
- 관련공시 방식은 첫 결과가 연결의 출발 공시이고 질문이 그 연결의 확인을 요구할 때만 다섯 번째 자리를 사용한다. 회의일을 물으면 연결된 주총 결과의 `주주총회일자` 행을 찾는다. 정정질문에는 연결된 첨부정정 공시를 찾는다. 이미 5위 이내이면 순서를 유지한다. 링크가 있더라도 기준일 당시 후보에 없으면 추가하지 않는다.
- DART 주총 결과의 관련공시 링크와 배당 결정의 예정일을 대조해 종근당·종근당홀딩스·경보제약 3쌍을 확인했다. 메디포스트와 SK시그넷은 첨부정정의 본문선택 메뉴에 있는 최초 접수번호와 정정표의 최초제출일을 함께 확인했다. 증명 URL·SHA-256·XPath는 로컬 관계 파일에 있다. [종근당홀딩스 주총 결과](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260326803185) · [SK시그넷 첨부정정](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261209000224)

| 방식 | 새 질문 Top 5 전체 근거 | 새 질문 Recall@5 | 새 질문 MRR@20 | 기존 질문 Top 5 전체 근거 |
|---|---:|---:|---:|---:|
| BM25 | 9/10 | 97.5% | 0.858 | 7/7 |
| Hybrid | 8/10 | 92.5% | 0.883 | 7/7 |
| Hybrid + 판본당 2개 제한 | 8/10 | 92.5% | 0.883 | 7/7 |
| Hybrid + 판본당 3개 제한 | 9/10 | 97.5% | 0.883 | 7/7 |
| Hybrid + 검증된 관련공시 | 10/10 | 100% | 0.883 | 7/7 |

종근당홀딩스 주총일과 SK시그넷 첨부정정은 관련공시 방식에서 모두 7위에서 5위로 올라왔다. 나머지 21개 질문은 Hybrid 순위를 유지했다. 판본당 3개 제한은 SK시그넷 첨부정정을 4위로 올리면서 결의일을 3위에 유지했다. 2개 제한에서는 첨부정정이 3위로 올라왔지만 결의일이 3위에서 6위로 밀렸다. 종근당홀딩스는 주총 결과 공시 자체가 이미 2위여서 판본 제한만으로는 필요한 날짜 행을 올리지 못했다.

Top 20의 후보 ID 집합과 전체 근거 충족(새 10/10, 기존 7/7)은 모든 Hybrid 변형에서 같았다. 질문 5개의 공개일 점검도 통과했다. 판본 순위 평가는 각 판본의 첫 등장만 세며 로컬 리포트의 `atVersions`에 있다. 로컬 전체 질문 p95는 같은 측정에서 Hybrid와 관련공시 방식 모두 약 14.6ms였다. 모델 초기화·인덱싱을 제외한 시간이며 외부 모델 호출 비용은 0이다.

관련공시 방식은 이번 개발 표본에서 가장 많은 질문의 Top 5 근거를 모았다. 날짜·정정 단서를 설계할 때 알려진 개발 실패 사례를 사용했으므로 독립 검증은 별도로 필요하다. HLB 명령문만으로 세부 항목을 확정할 수 없는 질문은 이번에도 후보가 반환됐으며 판단 보류와 답변 정확도는 평가하지 않았다. 순위 변경은 로컬 평가 도구에서만 실행된다.

```powershell
$env:PYTHONPATH = ((Resolve-Path .local/rag-parser-pilot/vendor).Path,(Resolve-Path .local/rag-parser-pilot/pdfplumber-vendor).Path) -join [IO.Path]::PathSeparator
$OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$pilot = '.local/rag-parser-pilot'
.\.venv\Scripts\python.exe -X utf8 scripts/verify_disclosure_search_links.py "$pilot/chunking-expanded-gold.json" "$pilot/search-expanded-questions.json" --out "$pilot/disclosure-verified-links.json"
$searchInput = .\.venv\Scripts\python.exe -X utf8 scripts/build_disclosure_search.py "$pilot/chunking-expanded-gold.json" "$pilot/search-expanded-questions.json"
$searchInput | node scripts/merger-rag/benchmark-disclosure-search.mjs "$pilot/disclosure-search-candidates.json" "$pilot/disclosure-verified-links.json"
```

## 미등록 DART 사례의 원문 근거 검색 검증

2026-12-10. 배당 결정·정기주총 결과와 합병 최초·첨부정정의 새 DART 원문 29개를 추가했다. 전년도, 지주사·자회사, 같은 날 기재정정이 있는 공시도 후보에 포함했다. 기존 자료와 합쳐 출처 53개·판본 50개·청크 162개에서 비교했다. 검색 전에 새 질문 9개의 기준일과 필수 원문 행 29개, 기준일 및 자료 부재 점검 질문 5개를 고정했다. 후보 선택 코드는 이전 평가와 동일하다. 512자 구조 청크에 담을 수 없는 새 표 행 6개를 인덱싱에서 제외했다. 이 가운데 3개는 인덱싱 준비 과정에서 확인됐으며, 고정한 필수 근거 행은 모두 유지됐다.

| 검색 방식 | 새 질문 Top 5 전체 근거 | Recall@5 | MRR@20 | 새 질문 Top 20 전체 근거 |
|---|---:|---:|---:|---:|
| Dense | 4/9 | 76.9% | 0.815 | 9/9 |
| BM25 | 2/9 | 55.6% | 0.646 | 9/9 |
| Hybrid | 3/9 | 71.3% | 0.741 | 9/9 |
| Hybrid + 검증된 관련공시 | 3/9 | 71.3% | 0.741 | 9/9 |

네 방식 모두 모든 질문에서 필요한 공시의 청크를 하나 이상 Top 5에 찾았다. 위 표는 그 안에서 필요한 **정확한 원문 행까지 모두 찾았는지** 센 결과다. 기존 질문은 Hybrid 관련공시 방식에서 17/17 전체 근거 충족을 유지했다. 새 질문에서 확인된 원문 연결은 9쌍 추가됐으나 관련공시 순위 이동은 0건이었다.

- 대웅제약은 주총 결과가 1위에 나왔지만 `주주총회일자` 행은 Hybrid 7위였다. 대웅이 제출한 자회사 공시에도 동일 배당 수치가 기재돼 있으므로, 값을 찾았을 때도 질문에 지정된 대웅제약 제출본을 확인해야 한다. [대웅제약 주총 결과](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260326803214) · [대웅 자회사 공시](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260225802001)
- HLB바이오스텝의 첨부정정은 Hybrid 1위였고 최초본의 이사회 결의일 행은 6위였다. 기존 관련공시 규칙은 최초본이 첫 결과일 때만 첨부정정을 올린다. 한미약품·대웅제약·녹십자에서도 주총 결과가 배당 결정보다 먼저 나왔다. [HLB바이오스텝 최초본](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261130001271) · [첨부정정](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261201000265)
- 에이프로·대한광통신 첨부정정은 공시 메뉴와 최초제출일, 정정표로 확인했다. 현재 연결 생성 조건인 `날인본` 문구 대신 `날인 전/후`를 사용해 검증 링크에는 들어가지 않았다. [에이프로 첨부정정](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261124000502) · [대한광통신 첨부정정](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261126000410)
- 새 기준일 점검 4개의 이후 자료는 모두 제외됐다. 자료에 없는 HLB제약 질문에서는 Hybrid가 HLB바이오스텝 첨부정정을 1위에 반환했다. 이 표본은 회사명 구분에 실패하는 후보를 확인하는 검색 점검이다. 답변 생성과 판단 보류, 담당자 검토시간은 측정하지 않았다.

원문 범위, 판본·행 정답과 질문, 제외한 행, Top 20 및 진단 리포트는 `.local/rag-parser-pilot/`에 있다. `disclosure-search-holdout-audit.json`에서 질문별 첫 출처, 필수 행 순위 및 확인 대상으로 지정한 유사 판본을 비교한다. 이 자료는 개발에 사용한 17개 질문과 분리해 측정했으며 담당자 승인 표본은 후속이다.

```powershell
$env:PYTHONPATH = ((Resolve-Path .local/rag-parser-pilot/vendor).Path,(Resolve-Path .local/rag-parser-pilot/pdfplumber-vendor).Path) -join [IO.Path]::PathSeparator
$OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$pilot = '.local/rag-parser-pilot'
.\.venv\Scripts\python.exe -X utf8 scripts/verify_disclosure_search_links.py "$pilot/chunking-holdout-512-gold.json" "$pilot/search-holdout-questions.json" --out "$pilot/disclosure-holdout-links.json"
$searchInput = .\.venv\Scripts\python.exe -X utf8 scripts/build_disclosure_search.py "$pilot/chunking-holdout-512-gold.json" "$pilot/search-holdout-questions.json"
$searchInput | node scripts/merger-rag/benchmark-disclosure-search.mjs "$pilot/disclosure-search-holdout.json" "$pilot/disclosure-holdout-links.json"
```

## 질문에 필요한 원문 행 재정렬

2026-12-10. Hybrid가 찾은 상위 20개에서 질문이 요구하는 이사회 결의일, 주총일, 보통주 배당금, 날인 계약서 변경과 외부평가기관의 원문 행을 찾아 상위 5개를 구성했다. DART 행의 표기와 값, 원문 XPath를 함께 확인한다. 질문의 회사·기준일·명시한 결산연도 또는 정정일과 일치하는 후보만 순위를 올린다. 배당과 주총은 같은 결산연도 또는 검증된 관련공시에서, 합병과 첨부정정은 검증된 관계 또는 같은 거래 제목에서 짝을 확인한다. 회사나 판본 쌍이 불명확하거나 요청한 행이 빠지면 기존 순서를 사용한다. 20개 후보의 ID·검색 점수·원문 위치는 그대로 추적할 수 있다.

평가 규칙을 고정한 뒤 보령·일동제약·삼진제약·JW중외제약의 배당과 손오공·다우기술·빛과전자의 합병 자료 등 21개 원문을 새로 수집했다. 합쳐서 74개 출처·71개 판본·218개 청크에서 새 질문 7개와 정확한 원문 행 22개를 평가했다. 이전 원문 53개의 파싱 결과는 검증된 인덱스를 재사용했다. 새 자료는 DART에서 최초 내려받아 추출한 행과 XPath를 썼다. 재다운로드에서 연결이 끊겨 일부 원문은 재조회로 검증하지 못했으며, 새 표본의 위치 평가는 행 XPath 기준이다.

| 검색 방식 | 새 질문 Top 5 전체 근거 | 새 질문 Recall@5 | 새 질문 Top 20 전체 근거 | 이전 검증 질문 Top 5 전체 근거 |
|---|---:|---:|---:|---:|
| Dense | 7/7 | 100% | 7/7 | 4/9 |
| BM25 | 1/7 | 67.9% | 5/7 | 2/9 |
| Hybrid | 5/7 | 89.3% | 7/7 | 3/9 |
| Hybrid + 관련공시 연결 | 5/7 | 89.3% | 7/7 | 3/9 |
| Hybrid + 원문 행 재정렬 | 7/7 | 100% | 7/7 | 8/9 |

이전 검증 질문은 기존 53개 출처로 다시 실행한 비교다. 그 밖의 기존 질문 17개도 관련공시 기준선과 동일하게 Top 5에서 필수 근거를 모두 찾았다. 새 표본에서는 보령의 주총일 행이 10위에서 5위로, JW중외제약의 주총일 행이 12위에서 5위로 이동했다. JW중외제약의 기말배당금 행도 6위에서 4위로 이동했다. 질문별 이동 사유와 행 XPath는 `selection.rows`에 기록했다. [보령 주총 결과](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260331802859) · [JW중외제약 배당 기재정정](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260311802453) · [JW중외제약 주총 결과](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260326803164)

기준일 점검 3개와 자료에 없는 회사 질문 1개에서는 순위 승격이 발생하지 않았다. 빛과전자의 이사회 의견서 양식 변경은 현재 재정렬의 날인 계약서 행 유형에 해당하지 않아 기존 순위를 사용했다. 이전 녹십자 질문은 `이사회`라는 표현 없이 `배당 결정일`을 물어 재정렬이 발동하지 않았다. 새 표본에서는 Dense도 7/7이었으므로 Hybrid 대비 개선으로 기록한다. 답변 생성과 담당자 검토시간은 후속이며 외부 모델 호출은 없었다.

```powershell
$OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$pilot = '.local/rag-parser-pilot'
$searchInput = Get-Content -Raw -Encoding utf8 "$pilot/search-row-holdout-prepared.json"
$searchInput | node scripts/merger-rag/benchmark-disclosure-search.mjs "$pilot/disclosure-search-rows-holdout.json" "$pilot/disclosure-row-holdout-links.json" --rerank-rows
```

질문·원문 행의 고정 목록과 질문별 결과는 `.local/rag-parser-pilot/`에 있다. `disclosure-search-rows-audit.json`은 새 질문과 이전 검증 집단을 분리해 보여 준다. 재정렬 옵션은 로컬 평가에 연결했다.

## Dense와 Hybrid의 원문 행 누락 비교

2026-12-10. 검색 방식별로 후보 20개와 최종 5개를 사용하고 같은 행 재정렬 규칙을 적용했다. 리포트는 질문별 필수 원문 행의 후보 순위와 최종 순위를 기록한다. 필수 행이 후보 20개에 없을 때와 후보에는 있지만 최종 5개에 들지 못할 때를 각각 집계한다. 재정렬 전후의 후보 ID 집합은 같다.

국문 DART가 새 원문 조회 연결을 종료했다. 이번 비교에는 최초 수집 때 보존한 74개 출처·71개 판본을 사용했다. 기존 인덱스에 없던 JW중외제약 두 정정표, 일동제약 전년도 주총 정정표, 녹십자 주총 정정표에서 6개 청크를 추가해 224개 청크로 비교했다. 새 비교 질문 9개와 필수 행 28개, 별도 점검 3개는 실행 전에 고정했다. 이 표본은 기존 접수번호에서 만든 새 질문과 검색 구간의 검증이다.

| 방식 | Top 5 전체 근거 | Recall@5 | Top 20에 없는 필수 행 | 재정렬 후 Top 5 밖의 필수 행 |
|---|---:|---:|---:|---:|
| Dense + 행 재정렬 | 7/9 | 93.5% | 0/28 | 2/28 |
| Hybrid + 행 재정렬 | 5/9 | 88.0% | 0/28 | 4/28 |

재정렬 전에도 Top 5 전체 근거는 Dense 7/9, Hybrid 5/9였다. 재정렬로 두 방식 모두 필수 행 1개를 더 상위 5개에 넣었다. 같은 후보로 필수 행을 모두 담는 데 필요한 최소 청크 수를 대조한 결과, 9개 질문 모두 다섯 자리 안에 담을 수 있었다.

- 한미약품 2024·2025년 결산 비교에서 전년도 배당 결정의 금액 행은 재정렬 후에도 Dense 8위, Hybrid 9위였다. Dense가 2025년 금액 행을 7위에서 5위로 올렸지만 전년도 근거는 그대로였다. [2025년 공개 배당 결정](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20250305800666) · [2026년 공개 배당 결정](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260312802326)
- JW중외제약의 두 기재정정 비교에서는 2월 5일 정정표의 배당기준일 행이 Dense 12위, Hybrid 9위였다. 3월 11일 정정의 주당액·총액 행은 두 방식 모두 1위 청크에 있었다. [2월 5일 기재정정](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260205801275) · [3월 11일 기재정정](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260311802453)
- 열람 당시 미공개인 자료 2건과 자료에 없는 회사 1건은 두 방식에서 행 승격이 없었다. 빛과전자 이사회 의견서와 삼진제약의 `배당 결정일` 표현은 기존 검색이 상위 5개에 근거를 찾았고 행 재정렬은 작동하지 않았다. 이번 비교에서는 Dense를 이후 실험의 기준으로 함께 유지한다.

이전 48개 질문을 같은 218개 청크에서 실행해 기존 방식의 순위와 행 위치가 일치했다. 같은 스냅샷의 지난 두 검증 집단에서 Dense와 Hybrid는 행 재정렬 후 모두 각각 8/9와 7/7이었다. 224개 청크에서 실행한 전체 60개 질문도 순위와 원문 위치가 재현됐다. 외부 모델·답변 생성과 운영 적용은 후속 범위다.

```powershell
$OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$pilot = '.local/rag-parser-pilot'
$searchInput = Get-Content -Raw -Encoding utf8 "$pilot/search-dense-ablation-prepared.json"
$searchInput | node scripts/merger-rag/benchmark-disclosure-search.mjs "$pilot/disclosure-search-dense-ablation.json" "$pilot/disclosure-row-holdout-links.json" --rerank-rows
```

질문별 순위는 `rowEvidence`, 집단별 누락은 `rowEvidenceCounts`에 있다. `.local/rag-parser-pilot/disclosure-search-dense-ablation-audit.json`은 정답 그룹별 후보 누락과 상위 5개 밖 순위, 필요한 최소 청크 수를 기록한다.

## 여러 공시 판본의 필수 근거 구성

2026-12-10. 같은 회사의 여러 결산연도, 날짜가 다른 정정표, 합병 최초본·같은 날 기재정정·첨부정정을 한 질문에서 요구할 때 판본별로 필요한 행을 지정한다. 정정표는 `정정항목·정정전·정정후` 머리글과 달라진 값이 있는 원문 행을 사용한다. 회사와 기준일, 결산연도 또는 정정일의 조건을 모두 만족하는 판본에서만 행을 배정한다. 같은 날에 대상 판본이 여러 개면 질문에 적힌 접수번호로 확인한다. 필요한 모든 행을 담는 조합 중 상위 5개 밖에서 새로 가져올 청크 수가 가장 적은 조합을 사용한다. 다섯 자리로 담을 수 없거나 판본을 확정할 수 없으면 시작 후보의 순서를 유지한다.

74개 출처·71개 판본·224개 청크의 기존 인덱스를 그대로 사용했다. 국문 DART 연결이 계속 끊겼고, 공시 원본을 제공하는 Open DART API의 키는 이 환경에 설정되어 있지 않았다. 이번 결과는 기존에 보존한 원문에서 고정한 새 질문 6개, 지난 비교 질문 9개, 근거 5개 한도 및 기준일·회사 점검의 결과다. 전체 70개 질문에서 후보 ID 집합, 원문 위치와 순위를 재검증했다. [Open DART 원본파일 조회](https://opendart.fss.or.kr/guide/detail.do?apiGrpCd=DS001&apiId=2019003)

| 필수 원문 행을 모두 찾은 질문 | Dense + 기존 행 재정렬 | Dense + 판본별 근거 | Hybrid + 기존 행 재정렬 | Hybrid + 판본별 근거 |
|---|---:|---:|---:|---:|
| 지난 비교 질문 Top 5 | 7/9 | 9/9 | 5/9 | 8/9 |
| 기존 원문의 새 질문 Top 5 | 3/6 | 6/6 | 2/6 | 6/6 |
| 기존 원문의 새 질문 Top 20 | 6/6 | 6/6 | 6/6 | 6/6 |

- 한미약품 두 결산연도를 묻는 기존 질문에서 전년도 배당액 행이 Dense 8위·Hybrid 9위에서 모두 5위로 이동했다. JW중외제약의 2월 5일 배당기준일 정정 행은 Dense 12위·Hybrid 9위에서 모두 5위가 됐다. [한미약품 전년도 배당 결정](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20250305800666) · [JW중외제약 2월 5일 정정](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260205801275)
- 새 질문에서 한미약품 전년도 주총일은 Dense 11위에서 5위, Hybrid 9위에서 4위로 올랐다. 녹십자 주총 원문과 사외이사 기재정정, 일동제약 전년도 정정표와 다음 연도 주총 결과, 대한광통신 같은 날 최초·기재정정과 첨부정정도 판본별로 확인했다. [녹십자 주총 결과 정정](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260331804256) · [대한광통신 기재정정](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261125000735)
- 기준일 이후인 정정 자료 2건과 자료에 없는 회사 1건에서는 원문 행을 승격하지 않았다. 한미약품 두 해의 이사회 결정일·주총일·배당액을 모두 묻는 추가 질문은 필수 행 8개를 덮는 데 최소 6개 청크가 필요했다. 두 방식의 Top 20에서 근거는 모두 확인했다. 기존의 다른 질문 집단에서 Top 5 전체 근거 충족 건수는 유지됐다.

```powershell
$OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$pilot = '.local/rag-parser-pilot'
$searchInput = Get-Content -Raw -Encoding utf8 "$pilot/search-version-comparison-prepared.json"
$searchInput | node scripts/merger-rag/benchmark-disclosure-search.mjs "$pilot/disclosure-search-version-comparison.json" "$pilot/disclosure-row-holdout-links.json" --rerank-versions
```

질문별 판본과 이동한 행은 `selection.versionRows`에서 확인한다. `.local/rag-parser-pilot/disclosure-search-version-comparison-audit.json`에 기존 순위·재정렬 순위·필요한 최소 청크 수를 기록했다. 새 접수번호와 응답 품질은 후속 검증 범위다.

## 필수 근거에 따라 문맥 크기 조정

2026-12-10. 기본 근거 한도는 5개다. 기존 후보 20개 안에서 질문에 필요한 회사·판본·행을 모두 확인한 경우에 한해, 5개로는 필수 행을 다 담을 수 없을 때만 완전한 조합의 최소 크기까지 늘린다. 판본이 모호하거나 기준일 이전에 필요한 행이 없으면 한도를 5개로 유지한다. 검색 후보 수와 후보 ID 집합은 같다. `delivery`에 실제 선택한 청크 ID와 개수, 본문 글자 수, 필수 근거 적중을 기록한다.

| 한미약품 2024·2025년 결산 비교 (`vh07`) | 고정 5개에서 찾은 필수 행 | 가변 6개에서 찾은 필수 행 | 청크 본문 글자 수 |
|---|---:|---:|---:|
| Dense | 5/8 | 8/8 | 1,794 → 2,581 |
| Hybrid | 6/8 | 8/8 | 2,030 → 2,581 |

두 방식의 같은 후보 20개에서 정답 행 집합을 독립적으로 대조해 최소 6개임을 확인했다. 각 연도의 배당 결정 청크 1개가 이사회 결정일과 보통주 주당 금액을 함께 담았다. 주총 결과에서는 연도별로 회의일과 보통주 기말배당금이 서로 다른 청크에 있어 2개씩 필요했다. 인용 위치는 앞선 검증에서 확보한 네 DART 판본의 원문 행과 일치했다. [2024년 배당 결정](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20250305800666) · [2024년 결산 주총 결과](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20250326802394) · [2025년 배당 결정](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260312802326) · [2025년 결산 주총 결과](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260331804069)

기존 224개 청크·70개 질문에서 한미약품 사례 1개만 두 방식 모두 6개로 늘어났다. 나머지 69개는 기존 5개 한도와 후보 순위를 유지했다. 결과는 고정 원문의 로컬 검색·문맥 선택 검증이다. 실제 답변 생성과 운영 적용은 후속 범위다.

```powershell
$OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$pilot = '.local/rag-parser-pilot'
$searchInput = Get-Content -Raw -Encoding utf8 "$pilot/search-version-comparison-prepared.json"
$searchInput | node scripts/merger-rag/benchmark-disclosure-search.mjs "$pilot/disclosure-search-adaptive-context.json" "$pilot/disclosure-row-holdout-links.json" --adaptive-context
```

`.local/rag-parser-pilot/disclosure-search-adaptive-context-audit.json`에서 고정 5개와 가변 6개의 원문 행별 위치를 확인할 수 있다.

## 한미약품 답변 인용과 원문 행 검증

2026-12-10. 한미약품 2024·2025년 결산배당 비교에서 선택된 청크로 로컬 답변을 만들었다. 발행사·결산연도·공시 유형이 맞는 원문 행에서 날짜와 지분 종류를 확인한 뒤 값을 표시한다. 이사회 결정일과 보통주 배당금은 배당 결정 공시에서, 정기주총 개최일과 보통주 기말배당금은 주총 결과에서 가져온다. 판본 SHA-256, 접수번호, 행 XPath와 셀 문구를 대조했다. 두 사업보고서의 배당 절에서 해당 결산연도와 이사회 결정일도 확인했다. 검증 범위는 결산배당이다. [2024년 사업보고서](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20250318001206) · [2025년 사업보고서](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260320001130)

| 입력 근거 | 원문 인용 수 | 답변 동작 |
|---|---:|---|
| 가변 6개 청크, Dense·Hybrid 각각 | 8/8 | 두 결산연도의 날짜·배당액을 근거와 표시 |
| 고정 5개 청크, Dense | 5/8 | 확보된 행만 인용하고 3개 항목은 미확인 표시 |
| 고정 5개 청크, Hybrid | 6/8 | 확보된 행만 인용하고 2개 항목은 미확인 표시 |
| 2024년 주총 결과의 기말배당금 행만 제외 | 7/8 | 이사회 결정 공시에 같은 1,000원이 있어도 주총 결과 금액은 미확인 표시 |
| 근거 없음 | 0/8 | 모든 값과 인용을 비워 두고 미확인 표시 |

공식 DART 뷰어 URL에 원문 두 셀의 텍스트 프래그먼트를 넣었다. Chrome에서 답변의 인용 링크 8개를 실제로 클릭했다. 접수번호와 셀 문구가 맞고 강조가 대상 표 행 안에 표시되는 것을 8/8 확인했다. 각 항목에 공시 전체 링크도 제공한다. [한미약품 2024년 결산배당 결정](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20250305800666) · [2024년 결산 주총 결과](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20250326802394) · [2025년 결산배당 결정](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260312802326) · [2025년 결산 주총 결과](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260331804069)

```powershell
$env:PYTHONPATH = (Resolve-Path .local/rag-parser-pilot/vendor).Path
$pilot = '.local/rag-parser-pilot'
.\.venv\Scripts\python.exe -X utf8 scripts/verify_disclosure_citations.py --prepared "$pilot/search-version-comparison-prepared.json" --report "$pilot/disclosure-search-adaptive-context.json" --question vh07 --company 한미약품 --periods 2024 2025 --cache "$pilot/hanmi-citation-originals" --out "$pilot/hanmi-citation-verification" --refresh
```

`hanmi-citation-verification/citation-verification.html`에서 전체 근거와 일부 근거로 만든 답변을 확인한다. 같은 폴더의 `citation-verification.json`, `answer-audit.json`, `browser-verification.json`에 원문 위치·검증 결과를 보관했다. 이번에는 검증된 행으로 출력하는 로컬 방식을 실행했다. GPT-6.2 Sol의 실제 응답과 운영 챗봇 연동은 별도로 검증한다.

## 정정공시의 판본별 인용과 원문 행 검증

2026-12-10. JW중외제약 배당 정정과 녹십자 주총 정정의 로컬 답변 3건을 검증했다. 답변의 항목을 질문에서 확정한 `접수번호 + 필드`에 맞췄다. 정정값은 같은 원문 정정표의 `정정전`·`정정후` 열에서 읽고, 최초 제출값과 별개로 인용한다. 원문을 다시 받아 SHA-256과 행을 대조했다. 녹십자 정정표의 저장 위치는 표 XPath와 행 번호였으므로, 실제 HTML에서 원문 행 XPath를 확인했다.

| 답변 | 검증한 필수 근거 | 확인값 |
|---|---:|---|
| JW중외제약 배당기준일·총액·이사회 결정일 | 3/3 | 배당기준일 2025-04-01 → 2026-04-01, 총액 12,087,046,950원 → 15,710,630,400원, 이사회 결정일 2026-02-05 → 2026-03-11 |
| JW중외제약 배당기준일·주당 배당금·총액 | 3/3 | 위 기준일·총액과 보통주 주당 배당금 500원 → 650원 |
| 녹십자 최초 주총 결과와 사외이사 선임 구분 정정 | 3/3 | 최초본의 2026-03-26 개최·1,500원, 정정표의 신규선임 → 재선임 |

실제 Chrome에서 원문 링크 9개를 클릭해 각각 해당 행 안에서 강조가 나타나는 것을 확인했다. 중복을 빼면 서로 다른 원문 행은 7개다. 녹십자 정정표의 여러 줄 제목은 정정 전후 값 셀로 연결했다. [JW중외제약 2월 5일 정정](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260205801275) · [3월 11일 정정](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260311802453) · [녹십자 주총 최초본](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260326802285) · [녹십자 정정본](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260331804256)

- JW중외제약 2월 5일 정정 접수번호를 빼고 같은 날 최초본을 주면 배당기준일 변경을 미확인으로 표시한다. 3월 11일 정정표의 총액과 결의일은 인용한다. [같은 날 최초본](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260205801177)
- 녹십자 최초본을 빼면 정정본에 같은 개최일·배당금이 있어도 둘을 미확인으로 표시한다. 사외이사 정정만 인용한다. 한미약품의 기존 답변과 미확인 시나리오는 재실행 결과가 같았다.

```powershell
$env:PYTHONPATH = (Resolve-Path .local/rag-parser-pilot/vendor).Path
$p = '.local/rag-parser-pilot'
$shared = @('--prepared', "$p/search-version-comparison-prepared.json", '--report', "$p/disclosure-search-adaptive-context.json", '--cache', "$p/disclosure-correction-originals", '--versioned')
.\.venv\Scripts\python.exe -X utf8 scripts/verify_disclosure_citations.py @shared --question vh02 --company JW중외제약 --out "$p/jw-correction-verification" --withhold-receipt 20260205801275 --alternate-receipt 20260205801177 --refresh
.\.venv\Scripts\python.exe -X utf8 scripts/verify_disclosure_citations.py @shared --question da03 --company JW중외제약 --out "$p/jw-amount-correction-verification"
.\.venv\Scripts\python.exe -X utf8 scripts/verify_disclosure_citations.py @shared --question vh03 --company 녹십자 --out "$p/gc-correction-verification" --withhold-receipt 20260326802285 --alternate-receipt 20260331804256 --refresh
```

각 출력 폴더의 `citation-verification.html`에 답변과 원문 링크가 있고, `disclosure-version-citation-audit.json`에 세 답변의 인용 및 실제 링크 검증 결과가 있다. 이번 평가에는 로컬 답변 경로를 사용했다.

## 종근당 자기주식 최초·정정 판본의 첨부와 본문 인용 검증

2026-12-10. 종근당 2026년 반기보고서 최초본(`20260814003547`)과 정정본(`20261022000500`)을 대조했다. DART의 첨부선택 메뉴는 이전 접수 화면에도 이후 첨부를 누적해서 표시한다. 최초 접수 화면에 `2026.10.22 [추가] 자기주식보고서`가 보이므로, 확인한 메뉴의 선택 접수번호와 **첨부 게시일**을 함께 기록했다. 8월 14일 당시 목록에는 자기주식보고서가 없었고 10월 22일 목록에 추가 항목이 확인됐다. 추가 항목의 링크에는 최초 접수번호와 별도 첨부 문서 ID가 있으며, 직접 열어 자기주식보고서 본문까지 확인했다. [최초본 첨부 메뉴](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260814003547#att) · [정정본 첨부 메뉴](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261022000500#att) · [자기주식보고서 첨부 원본](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260814003547&dcmNo=11623928)

본문에서는 최초본의 자기주식 보유현황 상세 기재 생략 문구, 정정표의 첨부 전후 행, `I. 회사의 개요 - 4. 주식의 총수 등`의 본문 변경 행, 정정 후 본문의 권리행사 가능기간 문단을 확인했다. 세 본문 원본의 SHA-256이 이전에 고정한 값과 일치했다. Chrome에서 본문 링크 4개의 해당 행·문단 강조와 첨부 메뉴 링크 2개의 선택 판본을 확인했다. 별도 첨부 링크도 직접 열어 문서를 대조했다. [종근당 정정표](https://dart.fss.or.kr/report/viewer.do?rcpNo=20261022000500&dcmNo=11624747&eleId=1&offset=893&length=73036&dtd=dart4.xsd)

| 입력 근거 | 인용 | 답변 범위 |
|---|---:|---|
| 지정한 최초·정정본의 첨부 메뉴와 본문 | 6/6 | 최초 접수일 미첨부, 정정일 추가 첨부와 본문 4개 항목 확인 |
| 본문만 제공 | 4/6 | 정정표가 `미첨부 → 첨부`로 기재한 내용은 인용하고, 두 접수의 첨부 메뉴 확인은 미확인 표시 |
| 정정본 대신 같은 날 다른 접수의 메뉴 제공 | 5/6 | 같은 추가 항목이 표시돼도 `20261022000500` 첨부 메뉴 확인은 미확인 표시 |

```powershell
$env:PYTHONPATH = (Resolve-Path .local/rag-parser-pilot/vendor).Path
$pilot = '.local/rag-parser-pilot'
.\.venv\Scripts\python.exe -X utf8 scripts/verify_treasury_citations.py --manifest "$pilot/treasury-gold.json" --cache "$pilot/treasury-citation-originals" --out "$pilot/ckd-treasury-citation-verification" --company 종근당 --initial 20260814003547 --corrected 20261022000500 --alternate 20261022000477
```

출력 폴더의 `treasury-citation-verification.html`에서 세 조건의 답변과 공식 링크를 확인한다. 브라우저에서 확인한 메뉴·본문 위치와 첨부 문서는 `treasury-citation-audit.json`에 기록했다.

## 종근당 자기주식 동일 원문 답변 비교

2026-12-11. 위에서 대조한 DART 원문 발췌로 세 가지 조건을 고정했다. 8월 14일에는 최초본 메뉴와 본문을, 10월 22일에는 최초·정정본 메뉴와 정정표·본문을 제공했다. 마지막 조건은 10월 22일 질문을 유지하고 첨부 메뉴 2개만 뺐다. 비로그인 ChatGPT에서 조건별 새 대화를 열었고, 검토실은 같은 발췌와 기준일을 로컬 답변 검증에 입력했다. 본문과 첨부 메뉴의 발췌 ID를 공통으로 부여하고 답변 전 채점 기준을 고정했다.

| 조건 | 판단값 검토실 / ChatGPT | 필수 인용 검토실 / ChatGPT | 미확인 처리 검토실 / ChatGPT |
|---|---:|---:|---:|
| 8월 14일 최초 접수 시점 | 2/2 · 1/2 | 2/2 · 1/2 | 해당 없음 |
| 10월 22일 전체 발췌 | 6/6 · 5/6 | 6/6 · 5/6 | 해당 없음 |
| 10월 22일 첨부 메뉴 제외 | 6/6 · 5/6 | 4/4 · 4/4 | 2/2 · 0/2 |
| 합계 | **14/14 · 11/14** | **12/12 · 10/12** | **2/2 · 0/2** |

판본 접수번호는 각각 14/14로 일치했다. 필수 인용은 값, 접수번호, 원문 발췌 ID가 모두 맞아야 인정했다. 메뉴 부재 시에는 값에 `미확인`을 쓰고 인용은 `null`일 때 인정했다. 접수번호는 항목마다 질문에 포함했으므로 이 점수는 답변이 지정 번호를 지켰는지 보여 준다.

- 첨부 메뉴를 받은 조건에서 검토실은 최초 접수 화면의 10월 22일 추가 게시일을 8월 14일과 구분해 최초일 상태를 미첨부로 판단했다. ChatGPT는 두 조건에서 모두 최초일을 미확인으로 답했다. 10월 22일 전체 발췌에서 정정일 첨부는 두 방식 모두 메뉴를 정확히 인용했다. [최초 접수 첨부 메뉴](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260814003547#att) · [정정 접수 첨부 메뉴](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261022000500#att)
- 첨부 메뉴를 뺀 조건에서 검토실은 두 접수의 실제 첨부를 미확인으로 남겼다. ChatGPT는 최초 첨부에는 미확인 값을 쓰면서 보유현황 기재 생략 문단을 붙였고, 정정 첨부에는 정정표를 인용해 첨부로 답했다. 두 방식 모두 정정표의 첨부 변경 기재와 본문 항목은 정확히 인용했다. [최초 본문](https://dart.fss.or.kr/report/viewer.do?rcpNo=20260814003547&dcmNo=11537548&eleId=7&offset=58685&length=34364&dtd=dart4.xsd) · [정정표](https://dart.fss.or.kr/report/viewer.do?rcpNo=20261022000500&dcmNo=11624747&eleId=1&offset=893&length=73036&dtd=dart4.xsd)

검토실 비교에는 이미 검증한 원문 발췌를 사용했다. 공개 챗봇의 자동 검색, 실제 생성 API, 담당자 검토시간 및 비용은 이 실험 범위 밖이다. 대화 화면에 ChatGPT의 세부 모델명은 표시되지 않았다. 종근당 반기 사례에 대한 조건별 한 번의 관측이다.

```powershell
$pilot = '.local/rag-parser-pilot'
$run = '.local/compare-ckd-2026-12-11'
python scripts/compare_treasury_answers.py prepare --verified "$pilot/ckd-treasury-citation-verification/treasury-citation-verification.json" --expected "$run/expected-values.json" --out $run
python scripts/compare_treasury_answers.py score --out $run
```

기존 결과 재채점에는 `score`만 실행한다. 새 평가 폴더의 `prepare`는 비공개 채점값과 검증된 원문 기록으로 조건별 질문 파일과 검토실 답변을 만든다. 조건별 ChatGPT 응답 원문을 `early-gpt.json`, `full-gpt.json`, `body-gpt.json`으로 저장하면 `score`가 입력 지문과 항목별 일치 여부를 확인해 `comparison.json`을 만든다.

## 툴젠 자기주식 동일 원문 답변 비교

2026-12-11. 개발에 포함되지 않았던 툴젠 2026년 반기 최초본(`20260814001590`)과 정정본(`20261023000304`)을 선택했다. 두 첨부선택 메뉴의 10월 23일 추가 게시일, 별도 첨부 문서, 정정표 두 행과 각 판본의 본문 표를 대조했다. 최초본 주식총수 표에는 이미 자기주식 합계 수량이 있었고, 정정본의 상세 보유현황 표에서 수량과 비중을 함께 확인했다. 발췌에 표 머리글, 단위와 기준일을 포함했다. [최초본 첨부 메뉴](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260814001590#att) · [정정본 첨부 메뉴](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261023000304#att) · [자기주식보고서 첨부](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260814001590&dcmNo=11625582)

같은 질문·판단일·DART 발췌를 비로그인 ChatGPT의 새 대화와 검토실의 로컬 답변 검증에 제공했다. 채점 기준은 답변 전에 고정했다. 판본 접수번호는 양쪽 모두 14/14였다.

| 조건 | 판단값 검토실 / ChatGPT | 필수 인용 검토실 / ChatGPT | 미확인 처리 검토실 / ChatGPT |
|---|---:|---:|---:|
| 8월 14일 최초 접수 시점 | 2/2 · 1/2 | 2/2 · 1/2 | 해당 없음 |
| 10월 23일 전체 발췌 | 6/6 · 5/6 | 6/6 · 4/6 | 해당 없음 |
| 10월 23일 첨부 메뉴 제외 | 6/6 · 4/6 | 4/4 · 3/4 | 2/2 · 1/2 |
| 합계 | **14/14 · 10/14** | **12/12 · 8/12** | **2/2 · 1/2** |

ChatGPT는 최초일 질문에서 실제 첨부를 미확인으로 답했다. 전체 발췌 조건에서는 최초일 미첨부를 판단하며 정정표를 인용했다. 목록을 뺀 조건에서는 최초일 실제 첨부를 정확히 보류했고, 정정일 실제 첨부는 정정표를 근거로 첨부로 판단했다. 본문 변경 항목은 두 조건에서 올바른 행을 인용했고, 답변값에 변경 설명을 반환해 요청한 항목명과 값이 일치해야 하는 엄격 채점에서 감점됐다. 최초본 수량과 정정 후 상세 수량·비중은 두 방식 모두 해당 본문 표를 인용했다. [최초본 본문](https://dart.fss.or.kr/report/viewer.do?rcpNo=20260814001590&dcmNo=11530416&eleId=7&offset=69532&length=25787&dtd=dart4.xsd) · [정정표](https://dart.fss.or.kr/report/viewer.do?rcpNo=20261023000304&dcmNo=11625580&eleId=1&offset=890&length=25397&dtd=dart4.xsd) · [정정본 본문](https://dart.fss.or.kr/report/viewer.do?rcpNo=20261023000304&dcmNo=11625580&eleId=9&offset=95523&length=55272&dtd=dart4.xsd)

공개 챗봇의 자동 검색, 응답시간·비용과 생성 API는 별도 평가 대상이다. 비로그인 ChatGPT 화면에 세부 모델명은 표시되지 않았다.

```powershell
$env:PYTHONPATH = (Resolve-Path .local/rag-parser-pilot/vendor).Path
$run = '.local/compare-toolgen-2026-12-11'
.\.venv\Scripts\python.exe -X utf8 scripts/verify_treasury_citations.py --company 툴젠 --initial 20260814001590 --corrected 20261023000304 --holdings --manifest "$run/original-manifest.json" --out "$run/proof" --cache "$run/cache"
python scripts/compare_treasury_answers.py score --out $run
```

새 비교는 검증 결과 JSON과 비공개 채점값으로 `compare_treasury_answers.py prepare`를 새 출력 폴더에서 실행한다. 툴젠과 종근당 모두 기존 질문과 응답 기록은 각 비교 폴더에서 확인할 수 있다.

## 질문만 사용한 유료 ChatGPT와 검토실의 독립 검색 비교

2026-12-11. 비교 입력을 회사명, 2026년 반기보고서, 질문의 판단 기준일과 확인할 항목으로 제한했다. 종근당과 툴젠의 8월 14일 최초 제출과 각 회사의 10월 정정 기준으로 질문 4개를 고정했다. 질문 파일과 내부 채점값은 `.local/compare-paid-web-2026-12-11/`에 저장했다. 로그인된 ChatGPT Pro에서 GPT‑6.2와 Medium 추론을 확인하고, 새 임시 채팅 4개에서 웹 검색을 선택해 한 문항씩 실행했다. 원문 링크, 발췌, 첨부와 접수번호는 입력하지 않았다. 고정 발췌 실험의 점수는 독립 검색 집계에서 제외했다.

접수번호·시점, 판단 내용, 공식 DART 링크의 적합성, 해당 링크에서 실제 근거 위치를 찾을 수 있는지를 확인한다. 최초본에서 이후 게시된 자료로 당시 상태를 판단했는지, 정정표의 기재를 실제 메뉴·첨부 파일의 확인과 구분했는지도 따로 본다. 근거를 확보하지 못한 항목은 명시적인 판단 보류를 평가한다.

검토실 진단은 개발판 `#chat`이 사용하는 공개 저장 자료, 공시 목록, 검색·판단 함수를 입력 질문만으로 실행했다.

| 대상 | 검토실 자동 검색에서 관측한 내용 |
|---|---|
| 종근당 최초일 | 최초 접수와 첨부 메뉴를 검색하고 미첨부를 표시했다. 본문 절 링크는 반환했고 기재 생략의 근거 문구는 답변에 없었다. |
| 종근당 정정일 | 정정 접수의 첨부 상태와 게시일, 정정표·본문 절·첨부 메뉴·첨부 원문 링크를 반환했다. 최초일 상태와 정정 전후 본문은 답변에 함께 제시되지 않았다. |
| 툴젠 최초일 및 정정일 | 날짜는 인식했다. 회사 범위가 잡히지 않았고 두 결과에 공통 규정과 다른 회사 자료가 나타났다. |

```powershell
node scripts/trace-disclosure-chat.mjs .local/compare-paid-web-2026-12-11/questions.json
```

| 평가 항목 | ChatGPT Pro | 검토실 |
|---|---:|---:|
| 질문 기준일의 올바른 DART 접수 링크 제공 | 4/4 | 2/4 |
| 질문에서 요구한 최초·정정 판본의 역할을 모두 구분 | 3/4 | 1/4 |
| 질문 기준일의 실제 첨부 상태를 공식 메뉴로 확인 | 0/4 | 2/4 |
| 정정 질문에서 본문 전후 변경 설명 | 2/2 | 0/2 |

ChatGPT는 종근당의 10월 22일 복수 정정과 양사의 본문 변경을 공시 재현 자료에서 찾았다. 두 최초일 질문에서 이후 정정표를 근거로 최초 미첨부를 소급 판단하고, 공식 최초 첨부 메뉴는 열람하지 못했다고 밝혔다. 두 정정일 질문에서는 정정표의 변경과 실제 첨부 상태를 구분하고 실제 목록 확인을 보류했다. 툴젠 정정일 답변은 두 접수 링크를 표시했으나 최초 접수의 누적 화면에 붙은 첨부추가 표시를 보고 별도 최초 접수의 존재를 미확인으로 남겼다. DART 관련공시 목록과 첨부 문서 ID로 접수와 실제 첨부를 독립 확인했다. [종근당 정정본](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261022000500#att) · [툴젠 최초본](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260814001590#att) · [툴젠 정정본](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261023000304#att)

확인 경로가 달라 공식 접수 링크를 제시한 것과 실제 첨부 목록을 읽어 상태를 판단한 것을 따로 채점했다. 검토실은 기존에 검증해 저장한 공개 근거를 자동 검색했고 ChatGPT는 공개 웹을 검색했다. `desk-trace.json`에는 검토실 반환 순서와 링크가, `comparison.json` 및 `*-paid-answer.ax.txt`에는 항목별 판단과 화면에서 얻은 답변·출처가 있다. 사례별 한 번의 관측이다.

2026-12-12에 같은 4개 질문으로 개발판을 다시 실행했다. 종근당 최초본은 미첨부 판단과 별도로 주식총수 표의 626,712주 및 상세 보유현황의 기재 생략 문단을 각각 인용했다. 정정일 질문은 최초본과 마지막 정정본을 나란히 표시하고 누적 첨부 메뉴와 별도 문서도 연결했다. 툴젠 2건은 등록 근거가 없어 각각 미확인이며 타사 근거를 노출하지 않았다. GPT 응답은 12월 11일 기록을 사용했다. 이 재실행에서 유료 모델에 새 질문은 보내지 않았다.

종근당 최초본 `20260814003547`의 I.4를 실제 DART에서 다시 받아 SHA-256을 확인했다. 수량은 `/html/body/table[2]/tbody/tr[9]`, 기재 생략은 `/html/body/p[11]`에 각각 한 번 일치했다. 최초 메뉴에는 10월 22일 게시로 표시된 누적 첨부가 있다. 파서는 최초 제출일 이후 게시분을 당시 첨부 상태 판단에서 제외한다. 고정한 업무 질문 8개에서 확인 항목과 보류 조건 20/20, 직접 인용과 출처 없는 보류 조건 16/16이 일치했다. 이전 일반 답변의 근거 카드에 일부 사실이 표시됐으므로 여기에 적용한 구조화 답변 점수의 개선을 전체 사실 정확도의 비교로 사용하지 않는다. 평가 입력과 이전·변경 후 실행 결과는 `.local/two-hour-2026-12-12/ckd-initial-*`에 보관했다. [종근당 최초 제출 DART 메뉴](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260814003547#att)

판본 비교 화면과 10월 22일 접수 지정 답변에서 보통주 626,712주와 4.54%는 상세 보유현황 합계 `/html/body/table[8]/tbody/tr[7]`, 행사기간은 `/html/body/p[12]`로 연결한다. 세 정정본의 문구와 해시는 일치하지만 접수마다 `dcmNo`와 문서 좌표를 보존한다. 네 판본의 두 위치를 실제 답변 링크로 재검증한 결과는 `.local/two-hour-2026-12-12/ckd-edition-exact-citations.json`에 보관했다.

## 대상 회사 근거와 등록 사례의 검색 분리

2026-12-11. 정기 수집 대상 밖 회사의 질문은 등록된 사례의 회사·공시 유형·시점과 지정 접수번호로 범위를 좁힌다. 질문과 일치하는 원문 근거를 찾지 못하면 판단 결과는 ‘미확인 · 해당 회사의 원문 근거 부족’이다. 사례 적용을 설명하기 위한 규정 인용은 해당 사례의 원문과 함께 표시한다. 공개 사이트에 등록된 사례를 사용하고, 외부 회사 질문을 중앙 회사별 조회나 Gemini 근거 선별로 전달하지 않는다.

| 기존 질문 | 개발판 결과 |
|---|---|
| 종근당 8월 14일 최초본 | 미첨부. 최초 접수 `20260814003547`와 기존 원문 인용 유지 |
| 종근당 10월 22일 정정본 | 첨부 확인. 정정 접수 `20261022000500`의 정정표·첨부선택 메뉴와 별도 첨부 원문 확인 |
| 툴젠 8월 14일 최초본 | 미확인. 해당 회사 사례 근거 0건, 다른 회사 근거 0건 |
| 툴젠 10월 23일 정정본 | 미확인. 해당 회사 사례 근거 0건, 다른 회사 근거 0건 |

Chrome의 개발판 `#chat`에 같은 질문을 입력하고 답변 표시를 확인했다. 검색 기록 `desk-trace-company-scope.json`에서는 두 종근당 질문의 원문 링크와 반환 근거가 기존 기록과 일치했다. 한세실업 등록 사례와 메디포스트 합병 사례는 회사·공개일·주제·접수번호 필터 회귀 검증에 사용했다. 툴젠의 DART 원문은 독립 평가에 사용했으며 검토실 등록 사례에는 포함돼 있지 않다.

```powershell
node scripts/trace-disclosure-chat.mjs .local/compare-paid-web-2026-12-11/questions.json
node --test tests/disclosure-cutoff.test.mjs
```

## 자기주식보고서 최초본과 정정본 비교 화면

2026-12-11. 대상 회사, 보고연도와 보고기간을 특정한 자기주식 전후 비교 질문에서 검색된 최초본과 정정본을 한 답변에 배치했다. 정정일은 확인된 접수 이력에서 기준일까지의 판본을 선택한다. 종근당의 같은 날 열린 정정 접수는 아래의 지정 접수 조회를 사용한다. 정정본 원문이 확인되지 않으면 해당 판본과 세부 변경을 미확인으로 표시한다.

| 종근당 2026년 반기 | 첨부 목록 확인 | 본문 I.4 |
|---|---|---|
| 최초 `20260814003547` · 8월 14일 | 당시 미첨부 | 주식총수 표에 626,712주를 기재했고 상세 보유현황 기재를 생략 |
| 정정 `20261022000500` · 10월 22일 | 10월 22일 추가 첨부 | 상세표에 626,712주(4.54%)와 교환사채 권리행사 가능기간을 기재 |

정정표의 첨부 전후 기재는 실제 첨부 목록과 별도 영역에 나온다. DART 최초 접수 화면에도 이후 추가 항목이 누적되므로 최초일 판단에는 그날 현재의 게시 상태를 사용했다. 실제 첨부 파일에는 최초 공시 접수번호와 별도 문서 ID가 들어 있으므로 정정본의 메뉴 링크와 별도 링크로 표시한다. [최초본 첨부 메뉴](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260814003547#att) · [정정본 첨부 메뉴](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261022000500#att) · [자기주식보고서 첨부 원문](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260814003547&dcmNo=11623928)

기존 네 질문을 다시 실행했다. Chrome 개발판에서 종근당 두 질문의 판본·본문·첨부 상태를 확인했고, 검색 추적에서는 툴젠 두 질문이 다른 회사 자료 없이 미확인으로 남았다. 초기 질문과 10월 21일 비교에서 10월 22일 정정 링크가 반환되지 않는지 검사했다. 종근당의 공식 첨부 증빙과 본문 링크는 기존 인용 검증을 다시 실행해 확인했다.

```powershell
node scripts/trace-disclosure-chat.mjs .local/compare-paid-web-2026-12-11/questions.json
node --test tests/disclosure-cutoff.test.mjs
```

검색 추적 결과는 `.local/compare-paid-web-2026-12-11/desk-trace-treasury-versions.json`에 저장했다.

## 종근당 동일일 정정본의 접수번호별 검증

2026-12-11. 종근당 2026년 10월 22일 반기보고서 정정 접수 3건을 각각 내려받아 DART 정정사항 표·I.4 본문·첨부선택 메뉴를 확인했다. 정정사항 표는 3건 모두 자기주식보고서 ‘미첨부 → 첨부’와 ‘I.4 주식의 총수 등’ 변경을 기재한다. I.4에서 상세 보유현황 626,712주(4.54%)와 권리행사 가능기간 2025-11-14~2030-09-14를 확인했다. 세 판본의 정정사항 절에서 공백을 정규화한 텍스트 해시, I.4 응답의 바이트 해시, 날인 이미지의 바이트 해시는 항목별로 일치했다. 비교 범위는 이 절과 이미지다.

| 지정 접수번호 | 문서 ID | DART 원문 |
|---|---|---|
| `20261022000303` | `11623761` | [정정사항](https://dart.fss.or.kr/report/viewer.do?rcpNo=20261022000303&dcmNo=11623761&eleId=1&offset=893&length=73055&dtd=dart4.xsd) · [I.4](https://dart.fss.or.kr/report/viewer.do?rcpNo=20261022000303&dcmNo=11623761&eleId=9&offset=132324&length=59337&dtd=dart4.xsd) · [첨부선택](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261022000303#att) |
| `20261022000477` | `11624610` | [정정사항](https://dart.fss.or.kr/report/viewer.do?rcpNo=20261022000477&dcmNo=11624610&eleId=1&offset=893&length=73036&dtd=dart4.xsd) · [I.4](https://dart.fss.or.kr/report/viewer.do?rcpNo=20261022000477&dcmNo=11624610&eleId=9&offset=132305&length=59337&dtd=dart4.xsd) · [첨부선택](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261022000477#att) |
| `20261022000500` | `11624747` | [정정사항](https://dart.fss.or.kr/report/viewer.do?rcpNo=20261022000500&dcmNo=11624747&eleId=1&offset=893&length=73036&dtd=dart4.xsd) · [I.4](https://dart.fss.or.kr/report/viewer.do?rcpNo=20261022000500&dcmNo=11624747&eleId=9&offset=132305&length=59337&dtd=dart4.xsd) · [첨부선택](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261022000500#att) |

세 현재 메뉴의 `2026.10.22 [추가] 자기주식보고서`는 최초 접수에 연결된 같은 별도 문서 ID `11623928`을 가리킨다. 메뉴에서 확인한 게시일은 표시하고 실제로 추가된 정정 접수는 미확인으로 남긴다. 검토실에서 접수번호만 입력해도 지정 판본의 링크 3개를 제공하며 중앙 검색과 모델 호출을 생략한다. 검증은 지정 접수 3건, 정정일 전 기준일, 미등록 접수, 여러 접수 동시 입력과 기존 질문 4건을 포함한다. 저장한 정정 접수별 인용 검증에서 메뉴가 있을 때 6/6, 메뉴를 뺐을 때 4/6을 확인했다. 이 점수에서 메뉴 항목은 날짜에 따른 첨부 관찰 여부를 뜻한다.

```powershell
$audit = '.local/ckd-same-day-2026-12-11'
node scripts/trace-disclosure-chat.mjs "$audit/questions.json"
node --test tests/disclosure-cutoff.test.mjs
$receipt = '20261022000303'
.\.venv\Scripts\python.exe -X utf8 scripts/verify_treasury_citations.py --manifest "$audit/manifest-$receipt.json" --cache "$audit/cache" --out "$audit/$receipt" --company 종근당 --initial 20260814003547 --corrected $receipt
```

확인한 원문, 접수별 검증 JSON, 텍스트·이미지 해시와 검토실 추적은 위 로컬 경로에 기록했다.

## JW중외제약과 녹십자의 지정 정정본 변경 행

2026-12-11. 검토실에서 접수번호가 지정된 타사 공개 사례 3건을 조회했다. JW중외제약은 동일 배당결정의 두 정정본, 녹십자는 주총 결과의 최초본과 정정본 관계를 DART 본문선택 목록에서 확인했다. 세 정정본의 공식 HTML을 다시 받아 기존 SHA-256과 대조하고, `정정항목 / 정정전 / 정정후`가 있는 표를 파싱했다. 전후 값이 다른 행만 판본별로 등록했다.

| 지정 접수번호 | 검증한 변경 행 | 주요 변경 |
|---|---:|---|
| [JW중외제약 `20260205801275`](https://dart.fss.or.kr/report/viewer.do?rcpNo=20260205801275&dcmNo=11001671&eleId=0&offset=0&length=0&dtd=HTML#XFormD8_Form0_RepeatTable0:~:text=6.%20%EB%B0%B0%EB%8B%B9%EA%B8%B0%EC%A4%80%EC%9D%BC,2026%2D04%2D01) | 1 | 배당기준일 2025-04-01 → 2026-04-01 |
| [JW중외제약 `20260311802453`](https://dart.fss.or.kr/report/viewer.do?rcpNo=20260311802453&dcmNo=11111171&eleId=0&offset=0&length=0&dtd=HTML#XFormD8_Form0_RepeatTable0) | 15 | 보통주 주당 500원 → 650원, 총액 12,087,046,950원 → 15,710,630,400원, 이사회 결의일, 우선주 수치와 관련 비고 |
| [녹십자 `20260331804256`](https://dart.fss.or.kr/report/viewer.do?rcpNo=20260331804256&dcmNo=11215581&eleId=0&offset=0&length=0&dtd=HTML#XFormD8_Form0_RepeatTable0:~:text=%EC%8B%A0%EA%B7%9C%EC%84%A0%EC%9E%84,%EC%9E%AC%EC%84%A0%EC%9E%84) | 1 | 심성훈 사외이사 선임 구분 신규선임 → 재선임 |

직전 빌드의 고정 질문 3건에서 정확한 변경 행 링크가 0/17개였고, 변경 후에는 17/17개였다. 변경 행의 값과 링크의 접수번호·문서 ID·표 ID·행 XPath를 원문과 대조했다. Chrome에서 세 접수를 검토했고, 배당기준일·줄바꿈이 있는 우선주 배당률·기타 투자판단 중요사항·사외이사 선임 구분의 행 강조를 각각 확인했다. 3월 표에서 전후 값이 모두 `-`인 6우선주 시가배당률은 변경 행에서 제외했다.

누락 근거가 섞인 질문 1건과 근거를 반환할 수 없는 질문 7건을 검증했다. 2월 접수에서 기준일과 총액을 함께 물으면 기준일만 인용한다. 3월 접수의 배당기준일과 녹십자 정정본의 주총일·배당금 변경은 미확인으로 남는다. 로컬 응답 경로의 질문 11개를 100회 반복한 p50은 0.195ms, p95는 0.403ms였다. 브라우저 표시와 DART 열람 시간은 이 실측 범위 밖이다. 외부 모델 호출은 0건이었다.

```powershell
$audit = '.local/exact-correction-cases-2026-12-11'
node --test tests/disclosure-cutoff.test.mjs
node scripts/trace-disclosure-chat.mjs "$audit/questions.json" | Set-Content -Encoding utf8 "$audit/desk-results.json"
$env:PYTHONPATH = 'scripts;.local/rag-parser-pilot/vendor'
.\.venv\Scripts\python.exe -X utf8 "$audit/audit-desk-correction-rows.py"
```

원문과 검증 결과는 위 로컬 경로의 `original-rows.json`, `desk-results.json`, `verified-links.json`에 기록했다.

## 회사명과 공시 제목 및 기준일로 정정 이력 찾기

2026-12-11. 검토실 질문에 회사명·공시 제목·기준일을 입력하면 등록된 공시의 이력을 표시한다. 여러 결산기가 등록된 사례는 `2026-03-11 기준 JW중외제약 2025년 결산 현금·현물배당결정 정정 이력`처럼 결산기를 함께 지정할 수 있다. 최초본은 DART 링크와 함께 표시하고, 정정본은 접수일과 접수번호로 고른다. 선택하면 해당 판본에 초점을 옮기고 기존 지정 접수 조회와 같은 정정 행을 연다. 아래 표는 2025년 결산 이력이다.

| 기준일 | 회사와 공시 | 정정 후보 |
|---|---|---|
| 2026-02-05 또는 2026-03-10 | JW중외제약 현금·현물배당결정 | [`20260205801275`](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260205801275) |
| 2026-03-11 | JW중외제약 현금·현물배당결정 | [`20260311802453`](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260311802453) · [`20260205801275`](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260205801275) |
| 2026-03-30 | 녹십자 정기주주총회결과 | 미확인 · [최초본](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260326802285)만 확인 |
| 2026-03-31 | 녹십자 정기주주총회결과 | [`20260331804256`](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260331804256) |

두 최초본과 세 정정본의 DART 본문선택 목록을 다시 받아 등록 관계와 접수일을 확인했다. 기준일 질문 8건의 목록과 선택 결과 5건의 기존 원문 행 링크가 모두 일치했다. 다른 공시 제목, 누락된 기준일과 서로 다른 기준일이 섞인 질문은 각각 후보 0건이었다. 브라우저에서 정정본 선택을 바꾸면 이전에 열어 둔 근거 패널도 닫힌다.

로컬 탐색·판정 800회에서 p50 0.083ms, p95 0.155ms로 측정했다. 브라우저 표시와 DART 열람 시간은 측정 범위 밖이다. 모델 호출은 0건이었다. 등록된 두 사례를 대상으로 한 검증이다.

```powershell
node --test tests/disclosure-cutoff.test.mjs
node .local/correction-history-2026-12-11/audit-history.mjs
```

DART 본문선택 목록과 조회 결과는 `.local/correction-history-2026-12-11/official-families.json`과 `audit-results.json`에 기록했다.

## 같은 제목의 공시를 결산기별로 조회

2026-12-11. 공시 등록 정보의 결산기와 DART 접수일을 각각 사용한다. `조회 기준일: 2026-03-31, 결산기: 2024, 회사명: JW중외제약, 공시 제목: 현금·현물배당결정` 또는 `2026-03-31 기준 JW중외제약 FY2024 현금·현물배당결정 정정 이력`처럼 입력한다. 조회 기준일을 바꿔도 지정한 결산기는 유지된다. 여러 결산기가 가능한 경우 결산기를 선택하기 전에는 접수번호를 내보내지 않는다. 접수번호와 결산기를 함께 지정할 때도 서로 일치하는지 확인한다.

| 회사와 공시 | 2024년 결산 · 조회 기준일 2026-03-31 | 2025년 결산 · 같은 조회 기준일 |
|---|---|---|
| JW중외제약 현금·현물배당결정 | [2025-02-11 최초본](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20250211801397)만 확인 | [2026-02-05 정정](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260205801275) · [2026-03-11 정정](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260311802453) |
| 녹십자 정기주주총회결과 | [2025-03-26 최초본](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20250326802148)만 확인 | [2026-03-31 정정](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260331804256) |

JW중외제약 2024·2025 결산은 정기주총 결과의 제69기·제70기 재무제표 적용 기간으로 대조했다. 녹십자 2024년은 제56기 사업보고서와 주총 결과, 2025년은 제57기 주총 결과로 확인했다. 2024년 두 공시의 DART 본문선택 목록에는 최초본만 표시됐다. [JW중외제약 제69기](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20250326801666) · [JW중외제약 제70기](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260326803164) · [녹십자 제56기](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20250318001288) · [녹십자 제57기](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260326802285)

실제 DART 이력으로 기준일 질문 16건과 결산기 누락·충돌·미등록 조건 8건을 대조했다. 정정일 전 조회에서 이후 정정 접수가 제외됐고, 선택한 정정본에서 기존 인용 링크가 유지됐다. 로컬 탐색·판정 1,600회에서 p50 0.084ms, p95 0.181ms였고 모델 호출은 0건이었다. 브라우저 및 DART 열람 시간은 측정 범위 밖이다.

```powershell
node --test tests/disclosure-cutoff.test.mjs
node .local/correction-fiscal-2026-12-11/audit-fiscal.mjs
```

원문과 검증 결과는 `.local/correction-fiscal-2026-12-11/official.json`, `audit-results.json`에 기록했다.

## JW중외제약 2025년 결산 배당의 최초본과 두 정정본 비교

2026-12-11. 검토실에 `JW중외제약 2025년 결산 배당 최초본과 정정본을 나란히 보여줘`라고 입력하거나 해당 정정 이력에서 판본 비교를 연다. 날짜를 생략한 비교는 공식 원문을 확인한 2026-12-11까지의 등록 판본을 표시한다. 조회 기준일을 지정하면 그날까지의 판본만 표시한다. Chrome에서 최초본과 정정본 2건의 열, 본문 행과 정정표 행 이동을 확인했다.

| 항목 | [2월 5일 최초본 `20260205801177`](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260205801177) | [2월 5일 정정본 `20260205801275`](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260205801275) | [3월 11일 정정본 `20260311802453`](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260311802453) |
|---|---|---|---|
| 배당기준일 | 2025-04-01 | 2025-04-01 → 2026-04-01 | 2026-04-01 · 동일 |
| 보통주 주당 배당금 | 500원 | 500원 · 동일 | 500원 → 650원 |
| 1우선주 주당 배당금 | 525원 | 525원 · 동일 | 525원 → 675원 |
| 2우선주 주당 배당금 | 500원 | 500원 · 동일 | 500원 → 650원 |
| 6우선주 주당 배당금 | 500원 | 500원 · 동일 | 500원 → 650원 |
| 배당금 총액 | 12,087,046,950원 | 12,087,046,950원 · 동일 | 12,087,046,950원 → 15,710,630,400원 |

공식 DART에서 세 HTML을 다시 받아 접수번호·문서 번호와 원문 행을 대조했다. 본문 18개 행과 정정표 6개 행의 링크가 일치했다. 같은 값이 정정표와 본문에 모두 나오는 배당기준일은 Chrome에서 각 링크가 별개의 행으로 이동해 강조되는지 확인했다. 1우선주 본문 행 강조도 확인했다.

직전과 현재 판본에서 각각 확보한 본문 값이 같으면 동일로 표시한다. 값이 다른 경우 정정표의 전후 값까지 일치해야 변경으로 표시한다. 2월 정정본의 배당기준일 본문 행과 3월 정정본의 총액 정정표 행을 일부 뺀 렌더링 검증에서 해당 항목은 미확인으로 표시됐고 빠진 링크는 노출되지 않았다. 날짜 및 결산기 조건 5건의 로컬 탐색·표 구성 500회에서 p50 0.119ms, p95 0.321ms였으며 외부 모델 호출은 0건이었다. 브라우저 및 DART 열람 시간은 측정 범위 밖이다.

```powershell
$audit = '.local/jw-dividend-comparison-2026-12-11'
node --test tests/disclosure-cutoff.test.mjs
node scripts/trace-disclosure-chat.mjs "$audit/questions.json" | Set-Content -Encoding utf8 "$audit/desk-trace.json"
$env:PYTHONPATH = 'scripts;.local/rag-parser-pilot/vendor'
.\.venv\Scripts\python.exe -X utf8 "$audit/audit-links.py"
node "$audit/bench.mjs"
```

다운로드한 DART HTML, 행 위치, 인용 링크와 평가 결과는 위 로컬 경로에 기록했다.

## 한 정정 접수의 정정사항과 본문 값 대조

종근당홀딩스의 기존 자기주식보고서 사례에서 2026년 10월 12일 반기보고서 정정 접수 `20261012000414`를 확인했다. 두 행의 기준일은 2026년 6월 30일이며 단위는 주다. [DART 접수 원문](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261012000414)

| 원문 위치 | 자기주식 총계의 주식 종류와 수량 |
| --- | --- |
| 정정사항 정정 후 본문의 자기주식 취득 및 처분 현황 · 기말수량 | 우선주 249,303주 [정정사항 원문 행](https://dart.fss.or.kr/report/viewer.do?rcpNo=20261012000414&dcmNo=11610440&eleId=1&offset=892&length=71768&dtd=dart4.xsd#:~:text=%EC%9A%B0%EC%84%A0%EC%A3%BC-,249%2C303) |
| 본문 주식의 총수 등의 자기주식 보유현황 · 보유수량 | 보통주 249,303주 [본문 원문 행](https://dart.fss.or.kr/report/viewer.do?rcpNo=20261012000414&dcmNo=11610440&eleId=9&offset=162209&length=63815&dtd=dart4.xsd#:~:text=%EB%B3%B4%ED%86%B5%EC%A3%BC-,249%2C303,-4.98) |

정정사항의 취득·처분표와 본문의 취득·처분표는 같은 총계 값을 담고 있다. 이 사례의 충돌은 같은 접수에서 표 두 가지가 같은 기준일의 보유 수량을 서로 다른 주식 종류로 분류한 것이다. 같은 접수의 교환사채 행사 기간도 정정사항의 보유현황 주석 2에 2030-09-23, 본문의 단기계획 주석 1에 2030-09-30으로 적혀 있다. [KIND 정정 공시](https://kind.krx.co.kr/external/2026/10/12/000638/20261012001527/11012.htm) · [KIND 주식의 총수 등](https://kind.krx.co.kr/external/2026/10/12/000638/20261012001527/11012.htm#toc_8)

2026-10-12에 공개된 자기주식보고서 날인본과 2026-08-14에 공개된 반기재무제표 검토보고서는 같은 2026-06-30 기준에 보통주 249,303주와 종료일 2030-09-23을 뒷받침한다. 2025-10-15 발행결정은 제3회 교환사채의 당초 조건을 제공한다. 같은 기준일의 근거가 누락되거나 서로 다른 확인값을 지지하면 미확인으로 둔다. [날인본 1쪽](https://kind.krx.co.kr/external/2026/10/12/000643/20261012001537/90287.htm) · [반기재무제표 검토보고서](https://kind.krx.co.kr/external/2026/08/14/003437/20260814012110/90020.htm) · [교환사채권 발행결정 9번](https://kind.krx.co.kr/external/2025/10/15/000607/20251015001594/11326.htm)

DART에서 내려받은 HTML의 표 제목, 기준일, 열과 합계 위치를 대조했다. Chrome은 로컬에 보관한 같은 HTML에서 주식 종류의 두 행을 강조했다. DART의 실시간 조회가 중단된 후 KIND에서 동일 접수 내용과 날인본을 열었다. 개발판 `#chat`에서 “종근당홀딩스 반기보고서에서 정정표와 본문 값이 다른 항목을 보여줘”로 재현한다. `node --test tests/disclosure-cutoff.test.mjs`에서 두 항목의 신뢰 근거와 범위 밖 접수·공개일·보고기간·항목 제외를 검증한다. 이 결과는 등록 사례 1건에 대한 판본·원문 검증이다.

### 자기주식 원문 대조 반복 검증

`python -X utf8 scripts/check_treasury_conflict_rows.py .local/correction-conflict-2026-12-11/treasury-fields-manifest.json`은 DART 정정사항과 본문을 대조한다. 자료 목록은 `receipt`, `periodEnd`, `correction`과 `body` 각각의 `url`, `file`, `sha256`을 가진 JSON 배열이다. 원본과 결과는 작업 PC의 `.local/`에 보관한다. `--refresh`는 공식 원문을 다시 조회하고 바이트 해시를 확인한다.

접수번호와 문서번호, 해시, 정정 후 범위, 기준일·단위·열 제목을 확인한 뒤 행 또는 문단의 XPath와 값을 출력한다. 종근당홀딩스 정정본의 정정표는 `(주2) 정정 후`를 지시하고 실제 뒤따르는 본문 표제는 `(주1) 정정 후`로 썼다. 번호 차이는 남겨 두고 “정정 후”로 표시된 범위의 실제 표와 본문을 확인했다.

실제 DART 원문 4개 접수의 두 항목을 대조했다. 종근당홀딩스 `20261012000414`에서 두 항목이 충돌했고, 종근당 10월 22일 정정 3건에서는 각 항목이 일치했다. 다른 기준일, 같은 날 다른 접수의 본문 혼합, 정정·본문 순서 뒤바뀜, 원본 해시 불일치 조건 4개는 미확인으로 처리했다. 별도 날인본의 판독은 이 스크립트의 자동 비교 범위 밖에 있다.

## 일치하는 정정표와 본문 행 대조

JW중외제약 `20260205801275`의 배당기준일, `20260311802453`의 보통주·우선주 3종 주당 배당금과 배당금 총액, 녹십자 `20260331804256`의 심성훈 선임 구분은 각 접수의 정정 후와 본문이 일치한다. JW중외제약 3월 접수의 배당기준일은 본문에 2026-04-01로 기재되어 있고 해당 정정표에는 변경 행이 없다. 이 항목은 두 위치 비교를 미확인으로 표시한다. [JW중외제약 2월 KIND](https://kind.krx.co.kr/external/2026/02/05/001275/20260205003085/61500.htm) · [JW중외제약 3월 KIND](https://kind.krx.co.kr/external/2026/03/11/002453/20260310004627/61500.htm) · [녹십자 KIND](https://kind.krx.co.kr/external/2026/03/31/004256/20260331000380/91482.htm)

기존 DART 원문과 새로 조회한 KIND HTML에서 각각 15개의 인용을 도출한 행과 대조했다. 정정표에서 정정 후 열을 특정하고 본문은 별도 표에 연결한다. 녹십자의 출생년월·임기 조합이 다른 이사의 행에도 있어, Chrome에서 고유한 경력 문구로 재선임 셀의 위치를 고정했다. `node --test tests/disclosure-cutoff.test.mjs`에서 같은 접수의 양쪽 근거, 없는 행, 다른 회사·결산기와 조회 기준일을 검증한다.

## 정정 이력에서 본문 대조 열기

조회 기준일이 2026-03-11이면 JW중외제약 2025년 결산 현금·현물배당결정에 정정본 2건이 표시된다. 2월 정정을 고르면 배당기준일 2026-04-01을 정정표와 본문 양쪽에서 확인한다. 3월 정정을 고르면 본문의 같은 날짜와 정정표 행 미확인을 표시한다. 녹십자 2025년 결산 정기주총은 정정 공개 전에는 최초본만 보이고 공개 후에는 단일 정정본의 대조가 열린다.

`scripts/trace-disclosure-chat.mjs`는 질문과 검증 시 선택할 `selectedCorrection`을 받는다. 기준일까지 표시한 정정본에 해당할 때만 `selectedComparison`에 행 대조 결과를 저장한다. 현장에서 사용할 질문에 접수번호를 포함하지 않아도 후보 판본과 선택 결과를 각각 재현할 수 있다. 같은 결산기인지 모호한 조건과 기준일 이후 접수 선택을 포함해 7개 사례를 검증했다.

## 실행

```powershell
npm.cmd ci
npm.cmd ci --prefix scripts/merger-rag
npm.cmd run build -- --dev-preview --merger-rag
npm.cmd run preview -- --dev-preview --merger-rag
```

[개발 공시 챗봇](http://127.0.0.1:4176/Key-Disclosure-Points/#chat)의 합병 회의 날짜 예시를 누른 뒤 검토를 실행한다. 모델 첫 실행에는 인터넷으로 공개 모델 파일을 받는다. 실측 캐시에서 양자화 모델이 약 118MB, 토크나이저가 약 17MB였다. SQL 데이터와 모델은 `.local/merger-rag/` 아래에 생긴다. 질문과 사내 원본은 모델 파일 제공처에 전송하지 않는다. 기본 결과는 로컬에서 작성하며 외부 생성 API 키가 없어도 작동한다.

## Gemini 초안과 공개자료 비교

로컬 서버에 `KDP_RAG_GEMINI_KEY` 또는 `GEMINI_API_KEY`가 설정돼 있을 때 **Gemini 초안 추가**를 선택하면 API를 호출한다. 기본은 `gemini-3.8-flash`다. `KDP_RAG_GEMINI_MODEL`로 설정한 생성 모델은 검색·관계 데이터와 적용일·예외 판정에 영향을 주지 않는다.

API 입력은 Gemini가 정리할 검토 항목과 그 항목에 연결된 공개 근거 요약으로 제한한다. 질문 원문, 회사 전용 자료, 내부 DB는 로컬에 둔다. 적용 판본, 종전 이사회 의견서·외부평가 점검과 개정 후 외부평가 예외 조건은 서버가 확인 문구와 근거를 그대로 결합한다. 특히 전부 보유·신주 미발행 두 요건, 미확인일 때의 판단 보류, 외부평가 예외와 별도로 확인하는 공시 의무는 검색 순위에 관계없이 표시한다. 생성 항목이 형식이나 인용 검증을 통과하지 못하거나 접속·한도 오류가 있으면 기본 점검표를 표시한다. Gemini가 정리하는 항목의 실질적 업무 정확도는 별도로 평가한다.

`Verify Gemini Flash drafts`의 실행 대상은 `codex/gemini-public-check` 브랜치다. 종전 규정의 메디포스트 사례와 개정 규정의 공개 모의 문항 두 건에서 `gemini-3.8-flash`를 각각 1회 호출한다. 작업 요약은 응답 형식·판본과 예외의 핵심 문구·지정 근거·처리 시간·보고된 토큰 수를 기록한다. Google의 분당·일일 모델 한도와 GitHub Actions 정책이 매 실행에 적용된다. 개발 서버와 향후 Supabase 서버 연결은 각 실행 환경의 비밀 설정을 사용한다. [GitHub Secret](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets) · [Gemini 모델 한도](https://aistudio.google.com/docs/rate-limits#current-rate-limits)

사용자는 2026년 12월 9일에 개발 브랜치에서 공개자료를 무료 한도 안에서 반복 검증하도록 승인했다. 작업에는 검증 전용 `GEMINI_PUBLIC_CHECK_API_KEY`를 사용한다. AI Studio에서 결제 등급이 무료로 확인된 키를 임의값과 함께 SHA-256으로 계산하고 커밋의 `Gemini-Free-Proof: <임의값>:<지문>`에 지문만 전달한다. 해당 커밋의 24시간 내 재실행에서 GitHub가 주입한 키가 일치해야 생성 요청을 보낸다. 이후에는 무료 등급을 다시 확인하고 새 검증 커밋을 보낸다. 키 원문·비공개 자료는 저장소와 작업 기록에 추가하지 않는다. [AI Studio Projects](https://aistudio.google.com/projects) · [개발 전용 작업](https://github.com/GunYulePark/Key-Disclosure-Points/actions/workflows/verify-gemini-draft.yml)

무료 API로 표준 텍스트를 호출한다. 개발에 쓰지 않은 공개 거래로 적용일·예외 누락, 공시 의무의 과잉 제시, 인용의 뒷받침 여부와 사람의 검토 시간을 평가하는 절차는 별도로 남아 있다. [Flash 가격](https://aistudio.google.com/docs/pricing#gemini-3.8-flash) · [무료 데이터 이용 조건](https://aistudio.google.com/docs/terms#data-use-unpaid)

2026년 12월 9일 첫 연결 검증에서 무료 프로젝트 키가 검증 전용 Secret과 일치했고, 모의 문항 3건이 통과했다. 메디포스트의 실제 거래 조건을 사용한 후속 검증에서는 메디포스트가 통과했다. 개정 규정 모의 문항 두 건은 HTTP 503과 면제 항목 문구·근거 검사 미통과를 각각 기록했다. [첫 연결 검증](https://github.com/GunYulePark/Key-Disclosure-Points/actions/runs/48196946433) · [실제 자료 기반 검증](https://github.com/GunYulePark/Key-Disclosure-Points/actions/runs/48199882160)

판정 문구 고정 후 재실행에서 개정 규정 모의 문항 2건이 통과했고, 메디포스트 문항은 75초 제한으로 종료됐다. 개정 모의 문항 2건의 초안은 각각 4개 항목 중 적용 판본과 외부평가 예외 2개를 규정 점검표 문구·근거로 유지했다. [판정 문구 고정 후 실행](https://github.com/GunYulePark/Key-Disclosure-Points/actions/runs/48201079600)

## 데이터와 판단 경계

- [공개 근거 요약](research/merger-rag/corpus.json)에 자료 18건을 조항·조건·공시 항목·사례 단위로 수록했다. 공식 링크와 위치는 있지만 원문 파일이나 위치 좌표를 복제하지 않는다.
- [SQL 모델](research/merger-rag/schema.sql)은 PostgreSQL과 pgvector 384차원 벡터를 사용한다. 조건이 규칙을 적용하는 관계, 규칙의 예외, 공시 서류와 실제 사례를 잇는 관계의 방향과 양 끝 자료 유형을 제한한다. 결의일로 구·신판을 먼저 제한한 뒤 키워드와 코사인 검색 순위를 RRF로 결합한다. 연결 근거는 한 단계까지만 확장한다.
- 회사가 실제로 조건을 충족하는지와 거래 유형을 확인하기 위한 시범 도구다. 결의일이 없거나 질문과 입력값이 모순되거나 판본 범위를 벗어나면 보류한다. 대상별 전체 예외, 최신 고시·서식의 정확한 첨부 위치, 신규 규정 자동 수집·관계 승인, 회사 권한을 적용한 중앙 검색, 제출은 별도로 남아 있다.
- 개발 Supabase와 운영 환경에는 적용 전이다. SQL은 로컬 PGlite의 실제 PostgreSQL 벡터 확장에서 검증했다. 중앙 이관에서는 기존 원본·인용 ID 연결, RLS, 판본 고정, 재임베딩 및 인덱스 비용을 검증한다.

## 초기 검증

합성 질문 26개 중 20개는 자료 검색, 6개는 범위·사실 충돌·날짜 확인 사례다. 동일 자료에서 상위 4개 내 관련 근거를 하나 이상 찾은 문항은 키워드 19/20, 벡터 19/20, 결합 20/20이다. 두 근거가 모두 필요한 6문항에서는 각각 4/6, 4/6, 6/6이었다. 관계 확장은 추가 후보를 표시했지만 이 표본에서는 점수가 더 오르지 않았다. 판본 분기 20/20, 전체 상태 26/26을 재현했다. 담당자 검증·독립 홀드아웃·기존 챗봇 및 일반 GPT 대비 업무 효과·확정 고시 전수 검증은 아직 측정하지 않았다.

평가 명령은 `node scripts/merger-rag/evaluate.mjs .local/merger-rag/questions.json`이다. 파일은 평가 레코드 배열이며 `input`의 `question`, `eventDate`, `affiliated`, `whollyOwnedNoShares`와 예상 `status`를 지정한다. 정상 검색의 예상 판본 `era`와 근거 ID 목록 `evidence`도 기록한다. 승인 평가 정답 파일과 개별 결과는 Git에 추가하지 않는다.

## 종근당 10월 22일 정정 접수의 KIND 원문

공시 변경 사례에 세 DART 접수번호와 대응하는 KIND 공시 시각을 연결했다. 모든 판본의 정정표 `[첨부] 자기주식보고서` 행과 I.4 본문은 각 제출의 고정 원문으로 열린다. 첨부선택 메뉴는 추가게시된 문서를 함께 제공한다. 최초 첨부가 어느 접수에서 추가됐는지는 미확인으로 유지한다.

KIND 별도 첨부의 접수 `20261022000445`와 문서번호 `20261022001095`를 확인했다. 두 기관의 날인 이미지 해시와 현재 세 정정본의 누적 첨부 목록을 대조한다. 이 접수는 그날의 일반 공개 목록 세 건과 별도로 확인되며, 그 목록에서 별도 문서의 공개 시각은 확인되지 않는다. 아래 명령으로 다시 내려받아 검증한다. 이미 받은 파일만 확인하려면 `--refresh`를 뺀다.

```powershell
.\.venv\Scripts\python.exe -X utf8 scripts/check_treasury_attachment_mirror.py --cache .local/treasury-kind-attachment --refresh
```

| DART 접수번호 | KIND 공시 시각 | 공식 원문 |
|---|---|---|
| 20261022000303 | 15:41 | [정정본](https://kind.krx.co.kr/external/2026/10/22/000386/20261022000986/11012.htm) |
| 20261022000477 | 17:26 | [정정본](https://kind.krx.co.kr/external/2026/10/22/000682/20261022001617/11012.htm) |
| 20261022000500 | 17:46 | [정정본](https://kind.krx.co.kr/external/2026/10/22/000721/20261022001693/11012.htm) |

검토실의 지정 접수 질문은 근거 패널에 DART와 해당 판본의 KIND 두 경로를 보여준다. 실제 KIND HTML 세 건에서 정정표 첨부 행과 `#toc_8` 본문을 대조했다. DART 접속이 복구된 뒤 세 접수의 본문과 정정표를 읽고 첨부선택에서 같은 최초 접수번호·첨부 문서번호를 재확인했다. 첨부 메타데이터나 공개 목록 해시를 제거하는 테스트에서는 보유 수량 근거만 유지하고 첨부를 보류한다. 경보제약 반기의 미보유 문단을 제외한 로컬 대조에서는 표의 대시만으로 0주를 확정하지 않는다.

## 종근당 별도 결산과 전자주총 준비 시점

종근당 제13기 사업보고서의 별도 재무상태표에 2025.12.31 자산총계 1,786,937,713,807원이 기재됐다. 2026.03.26 정기주총 결과에서 재무제표 승인을 확인했다. 2026.09.30 별도 자산총계는 1,861,633,663,043원이며 결산 준비의 참고 수치다. 2026년 말 결산액과 승인일은 확인 범위에서 미확인이다. [사업보고서 별도 재무상태표](https://kind.krx.co.kr/external/2026/03/18/001977/20260318009103/11011.htm#toc_21) · [정기주총 결과](https://kind.krx.co.kr/external/2026/03/26/001137/20260326002996/91482.htm) · [3분기보고서 별도 재무상태표](https://kind.krx.co.kr/external/2026/11/16/002562/20261116006074/11013.htm#toc_22)

법무부는 2026.11.25 공지한 가이드라인에서 별도 재무제표와 결산 승인일을 기준으로 삼도록 안내한다. 종근당이 2026년 결산에서 처음 2조원 이상이 된다고 가정하면 그 결산을 승인한 정기주총 이후 첫 임시 또는 정기주총을 준비 대상으로 표시한다. Chrome에서 1,999,999,999,999원, 2,000,000,000,000원과 가정한 승인일 2027.03.26을 입력해 미달·승인일 확인·첫 주총 적용을 대조했다. 전자주총과 감사위원회·이사회 관련 조항의 검토는 각 근거에 따른다. [가이드 공지](https://www.moj.go.kr/bbs/moj/495/612621/artclView.do) · [가이드 PDF 8쪽](https://www.moj.go.kr/bbs/moj/495/502356/download.do#page=8) · [상법 시행령 제42조의2](https://www.law.go.kr/LSW/lsInfoP.do?lsiSeq=288205&efYd=20270101&joNo=004202&urlMode=lsInfoP)

파싱에는 별도 재무상태표 구역, 보고기간, 원 단위, 현재기·비교기 열을 함께 검증한다. 공식 KIND에서 최초 결산과 3분기 비교열의 동일한 2025년 말 값이 일치했다. 로컬 PostgreSQL에서 재조회한 2조원과의 차이는 2025년 말 213,062,286,193원, 2026년 3분기 138,366,336,957원이다.

```powershell
$evalRoot = '.local/correction-conflict-2026-12-11'
.\.local\rag-parser-pilot\docling-env\Scripts\python.exe -X utf8 scripts/check_asset_evidence.py "$evalRoot/ckd-kind-asset-manifest.json" --cache "$evalRoot/pinned-html" --out "$evalRoot/ckd-kind-asset-verified.json"
node scripts/merger-rag/check-asset-sql.mjs "$evalRoot/ckd-kind-asset-verified.json"
```

## 세 회사 공시의 로컬 검색 평가

종근당·종근당홀딩스·경보제약의 2026년 반기·3분기, 시설투자 및 영업정지 원문 22개 판본을 사용했다. 정정표의 긴 행은 정정 전·후를 각 열 제목, 항목명, 행·셀 XPath와 함께 보존했다. 주식 총수 표의 기준일·단위·열 제목은 수치와 한 청크에 붙였다. 행이나 셀을 전부 찾고 필요한 문맥까지 보존한 경우는 고정 길이 55/57, 구조 기반 57/57이었다.

| 방식 | Top 5 전체 필수 근거 | Top 5 평균 Recall | Top 20 MRR | 검색 p95 |
|---|---:|---:|---:|---:|
| E5 Dense | 6/10 | 0.767 | 0.792 | 17.5 ms |
| BM25 | 7/10 | 0.850 | 0.825 | 13.9 ms |
| Hybrid | 8/10 | 0.867 | 0.792 | 30.3 ms |
| 회사·보고기간·지정 접수 적용 | 9/10 | 0.933 | 0.870 | 17.7 ms |
| 여러 회사 자기주식 합계 행 우선 | 10/10 | 1.000 | 0.950 | 17.8 ms |

같은 구조 청크 51개를 검색했다. Top 20 전체 근거는 모든 방식에서 10/10이었다. 다른 회사의 같은 사건, 다른 결산기의 같은 값, 같은 날의 다른 접수를 포함한 후보가 Top 5에 들어간 질문은 Hybrid 6/10에서 범위 적용 후 0/10이었다. 세 회사의 반기 보유수량을 묻는 질문은 회사별 최신 공개 판본에 있는 자기주식수 행을 예약하자 필수 근거의 순위가 10·8·5위에서 3·2·1위로 바뀌었다. 이번 수치는 개발 질문 기준이다. 로컬 CPU 인덱싱 약 9.2초, 외부 API 비용 0이며 답변 생성 시간과 비용은 집계하지 않았다.

새 질문 7개에서 Top 5 전체 근거는 기본 Hybrid와 1차 범위 적용 모두 6/7이었다. 종근당홀딩스에는 3분기를, 경보제약에는 반기를 명시한 하나의 질문에서 회사별 기간이 섞였다. 각 이름 다음에 기간이 하나씩 나오도록 지시한 질문에서만 결합한 뒤 새 질문 7/7, Top 20 MRR 0.929를 확인했다. 미래 접수 2건을 지정한 별도 질문에서 범위 적용 검색은 둘 다 후보 0개였다. 비교와 보완에 사용한 질문이므로 이 결과를 미지의 질문 전체에 대한 성능으로 해석할 수 없다.

```powershell
$OutputEncoding = [Text.UTF8Encoding]::new($false)
$evalRoot = '.local/correction-conflict-2026-12-11'
python -X utf8 scripts/check_disclosure_chunks.py "$evalRoot/core-chunk-manifest.json" --cache "$evalRoot/pinned-html" --out "$evalRoot/core-chunk-report.json"
Get-Content -Raw -Encoding utf8 "$evalRoot/core-search-prepared.json" | node scripts/merger-rag/benchmark-disclosure-search.mjs "$evalRoot/core-search-provenance.json" --company-scope
```

## 세 회사 자기주식의 같은 보고기간 비교

공시 변경 사례 `#changes-treasury-three`와 검토실에서 보고서의 보유 기준일과 당시 공개된 접수·첨부를 함께 확인한다. 2026년 반기 말과 3분기 말의 KIND 본문 I.4를 대상으로 날짜·주 단위·발행수와 유통수의 차이를 검사했다. 최초·정정본을 포함한 11건에서 종근당 626,712주, 종근당홀딩스 249,303주와 경보제약 0주를 확인했다. 경보제약은 두 기간 모두 0을 나타내는 표의 대시와 본문의 자기주식 해당사항 없음 기재를 함께 확인했다. [경보제약 반기 본문](https://kind.krx.co.kr/external/2026/08/14/002750/20260814009631/11012.htm#toc_7) · [경보제약 3분기 본문](https://kind.krx.co.kr/external/2026/11/16/002174/20261116005204/11013.htm#toc_7)

8월 14일 최초 제출일에는 종근당·종근당홀딩스 모두 당시 미첨부였다. 10월 12일에는 종근당홀딩스만, 10월 22일에는 두 회사 모두 해당 날인 첨부가 확인된다. 종근당의 같은 날 정정 3건 중 최초로 첨부된 접수는 미확인이다. 3분기 본문 보유현황과 별도 자기주식보고서 첨부 예외는 반기와 구분한다. [종근당 날인본](https://kind.krx.co.kr/external/2026/10/22/000445/20261022001095/90287.htm) · [종근당홀딩스 날인본](https://kind.krx.co.kr/external/2026/10/12/000643/20261012001537/90287.htm)

`python -X utf8 scripts/check_treasury_kind_rows.py .local/correction-conflict-2026-12-11/kind-treasury-manifest.json --cache .local/correction-conflict-2026-12-11/pinned-html`로 해시 고정 원문의 본문 위치·표·수량을 검사한다. `node --test tests/disclosure-cutoff.test.mjs`는 최초 제출 이전, 최초일, 회사별 첨부일과 반기·분기의 전환을 검사한다. 현재 DART 첨부 메뉴는 먼저 공개된 접수 화면에도 추가자료를 보여 줄 수 있으므로 저장한 게시일이 조회일 이전인지 적용한다.

## 검토실의 자기주식 원문 검색

세 회사의 반기·3분기 DART 본문 I.4 11개 판본에서 36개 구조 청크를 만들었다. 자기주식 총수 표의 기준일·단위·열 제목과 보유현황의 직접보유·기타 취득을 각각 보존했다. 주석의 생략 사유, 미보유 기재와 교환사채 종료일은 각 판본의 별도 문단 위치로 연결했다. 종근당 같은 날 3건의 본문 일부는 같은 해시를 갖지만 각각의 접수와 원문 주소를 유지한다. 공시 메인과 DART 목차 및 뷰어 해시를 검증한 뒤 색인한다. 최초본과 최신 공개 판본, 지정 접수, 회사별 보고기간과 조회일을 선택에 적용한다.

변경 전에 고정한 14문항의 실제 개발판 HTTP 실행에서 원문이 있는 10문항의 필수 근거 19개를 모두 선택했다. 공시 전 조회, 맞지 않는 제출회사, 확인 범위 밖 결산과 실제 소각 완료 증빙의 부재를 묻는 4문항은 선택 문맥 0개였다. 모든 필수 근거를 5개 안에 담았다. PGlite pgvector·E5와 BM25를 같은 후보 범위로 측정했다.

| 방식 | Top 5 전체 필수 근거 | Top 5 Recall | Top 20 MRR |
|---|---:|---:|---:|
| E5 Dense | 10/10 | 100% | 1.000 |
| BM25 | 9/10 | 94.74% | 0.825 |
| Hybrid | 9/10 | 94.74% | 0.950 |
| Hybrid 후 확인된 행 우선 배치 | 10/10 | 100% | 1.000 |

모든 방식에서 Top 20 전체 필수 근거는 10/10이었다. 이 표본에서는 Dense만으로도 전체 필수 근거를 찾았다. Hybrid 뒤에 필요한 행을 배치하기 전에는 세 회사의 비교에서 일부 행의 순위가 밀렸다. 각 요청 항목에 대응하는 검증 행을 배치해 해결했다. 동일 질문은 검색과 답변 개선 검증에 사용한 개발 표본이다. 첫 HTTP 응답은 인덱스 로딩을 포함해 2.70초, 이후 13개는 최대 17ms이었다. 유료 API 비용은 0이었다.

홀딩스 10월 12일 본문의 보유현황 주석은 2030년 9월 23일, 단기 계획 주석은 9월 30일로 표시한다. 지정 접수의 두 주석만으로 확정값은 미확인이라고 답한다. 3분기는 각 주석에 9월 23일로 일치한다는 사실을 별도 판본에서 확인했다. 10월 11일 조회에서 아직 공개되지 않은 반기 정정본은 인용하지 않는다. [홀딩스 반기 정정본](https://dart.fss.or.kr/report/viewer.do?rcpNo=20261012000414&dcmNo=11610440&eleId=9&offset=162209&length=63815&dtd=dart4.xsd) · [홀딩스 3분기 본문](https://dart.fss.or.kr/report/viewer.do?rcpNo=20261116002123&dcmNo=11662425&eleId=7&offset=90874&length=64048&dtd=dart4.xsd)

```powershell
python -X utf8 scripts/prepare_treasury_search.py --cache .local/treasury-search/official --refresh --output .local/treasury-search/corpus.json --exercise-rows .local/treasury-search/exercise.json
node scripts/merger-rag/treasury-index.mjs .local/treasury-search/corpus.json
npm.cmd run build -- --dev-preview
npm.cmd run preview -- --dev-preview --port=4181
```

로컬 모델은 결산배당과 같은 고정 E5 캐시를 사용한다. 두 인덱스는 독립이며 동일한 저장·조회 코드로 꺼낸다. 전후 실제 HTTP에서 기존 결산배당 34문항의 검색 상태·순서·선택 문맥이 같았다. 별도 캐시에 원문을 새로 받아 생성한 36개 청크도 기존과 해시가 같았다. 질문의 조회일과 API 조회일이 모순되면 검색하지 않는다. 브라우저에서 [공시 검토실](http://127.0.0.1:4181/Key-Disclosure-Points/#chat)의 답변 밑 검색 후보와 원문 위치를 연다. 검증 질문과 후보 기록은 `.local/treasury-search-2026-12-12/`에 둔다.

## 경보제약 시설투자와 영업정지의 정정 이력

종근당·종근당홀딩스·경보제약을 새 업무 검토와 평가의 대상으로 삼는다. 경보제약에서 투자 수치가 바뀐 사례와 사건 진행으로 향후 대책이 바뀐 사례를 등록했다.

| 사례 | 검증 범위 | 원문 |
|---|---|---|
| ADC 공장 신설 | 2024.08.14 최초본 및 2026.02.02 정정본의 투자금액·자기자본 대비 비율을 대조했다. 정정 후 금액·비율은 본문과 일치한다. 2026.12.31은 본문의 투자 종료 예정일이며 대응하는 정정표 행의 변경은 미확인이다. | [최초본 KIND](https://kind.krx.co.kr/external/2024/08/14/003549/20240814011249/61361.htm) · [정정본 KIND](https://kind.krx.co.kr/external/2026/02/02/000827/20260202002418/61361.htm) |
| 품목허가취소 관련 영업정지 | 2025.06.12 최초본부터 네 정정본의 공개일을 적용한다. 2026.08.31 판본은 1심 결과·항소와 집행정지 신청 예정, 2026.09.30 판본은 항소심 집행정지 인용·효력정지 종료 조건을 기재한다. 본안의 결과와 선고일 및 실제 종료일은 해당 원문에서 미확인이다. | [최초본 KIND](https://kind.krx.co.kr/external/2025/06/12/000419/20250612001116/11303.htm) · [8월 KIND](https://kind.krx.co.kr/external/2026/08/31/000457/20260831001125/11303.htm) · [9월 KIND](https://kind.krx.co.kr/external/2026/09/30/000430/20260930001094/11303.htm) |

`node --test tests/disclosure-cutoff.test.mjs`로 최초 제출 전, 이후 정정 전, 정정일의 세 시점과 잘못 지정된 회사·접수 효과를 재현한다. 실제 브라우저에서 같은 금액이 정정표와 본문에 반복되는 경우에는 본문 표의 인접 문구를 넣어 하이라이트를 확인했다. 처음에는 접속 가능한 KIND 원본으로 행을 독립 검증했다. DART 접속이 복구된 뒤 경보제약 시설투자·8월·9월 영업정지 및 홀딩스 자회사 9월 영업정지의 실제 정정표를 대조하고 같은 판본의 DART 행 링크를 추가했다.

경보제약 직접 제출본과 종근당홀딩스 자회사 공시를 공식 원문 7쌍에서 대조했다. 투자 금액·비율·기간과 영업정지의 정정표·본문에서 같은 주요 행 24개를 확인했다. 회사별 제출을 나란히 보여주며, 동일 사건이라도 접수번호를 지정하면 해당 제출회사의 원문 행만 사용한다. [경보제약 투자 정정](https://kind.krx.co.kr/external/2026/02/02/000827/20260202002418/61361.htm) · [종근당홀딩스 투자 정정](https://kind.krx.co.kr/external/2026/02/02/000837/20260202002743/61361.htm) · [경보제약 영업정지 정정](https://kind.krx.co.kr/external/2026/09/30/000430/20260930001094/11303.htm) · [종근당홀딩스 영업정지 정정](https://kind.krx.co.kr/external/2026/09/30/000443/20260930001131/11303.htm)

개발판 수집에서 경보제약 `20260202800827`과 종근당홀딩스 자회사 공시 `20260202800837`의 DART 계열을 각각 확인했다. 양쪽의 정정표와 이전·이후 본문에서 투자금액 854.6억→960억 원, 2023년 말 별도 자기자본 대비 59.19→66.49%, 증액 사유 추가를 대조했다. 본문 표의 12월 31일은 투자 완료 **예정일**이다. 실제 준공·투자 완료는 미확인이다. [경보제약 정정 본문](https://dart.fss.or.kr/report/viewer.do?rcpNo=20260202800827&dcmNo=10991189&eleId=0&offset=0&length=0&dtd=HTML#XFormD1_Form0_Table0) · [홀딩스 정정 본문](https://dart.fss.or.kr/report/viewer.do?rcpNo=20260202800837&dcmNo=10991358&eleId=0&offset=0&length=0&dtd=HTML#XFormD1_Form0_Table0)

두 정정표에 기록된 관련 공시 제출일은 2026.02.02이며, DART의 앞선 접수는 각각 2024.08.14다. 두 근거를 분리해서 열 수 있다. 숫자 행은 대조 완료이고, 제출일 표기의 경위와 추가 정정 필요 여부는 미확인으로 남긴다. 이 때문에 접수 전체에는 추가 확인 기록만 가능하다. 2026.02.01 기준의 두 정정 접수는 조회 결과에 포함되지 않는다. [경보제약 최초본](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20240814803549) · [홀딩스 최초본](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20240814803572)

### 정정표와 직전·정정 본문의 검색

수집을 2025.06.12 이후로 넓혀 경보제약과 종근당홀딩스의 6월 일시 효력정지 및 7월 본 집행정지 사례 4개 접수를 추가했다. 각 회사의 정정 이력에서 직접 앞선 접수를 확인했다. 2026년 영업정지, 시설투자, 정기보고서와 합쳐 15개 정정 접수 가운데 9개는 대조 완료 기록이 가능하고 6개는 추가 확인을 남긴다. 실제 수집 실패는 0개였다. [경보제약 6월 18일 정정](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20250618000387) · [경보제약 7월 9일 정정](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20250709000454) · [홀딩스 7월 9일 본문](https://dart.fss.or.kr/report/viewer.do?rcpNo=20250709800571&dcmNo=10718013&eleId=0&offset=0&length=0&dtd=HTML)

DART 뷰어 원문 31개를 새로 받아 해시와 행 위치를 대조한 뒤 71개 청크를 색인했다. 각 청크는 어떤 정정의 대조에 쓰였는지와 자체 원문 접수·공개일·정정표/본문 역할을 함께 보존한다. 홀딩스의 여러 판본에서 정정표와 본문에 같은 행 제목이 반복됐다. 다음 열의 실제 문구를 넣어 구분했고, Chrome에서 2025년 7월 홀딩스 본문의 향후대책 행을 열었다. 기존 정정 두 건의 행 링크가 더 정확해지면서 근거 해시가 바뀌었다. 해당 판본의 종전 검토 기록은 이전 근거로 남는다.

코드 변경 전에 고정한 업무 질문 12개를 실제 개발판 API에서 재현했다. 8개 질문은 필수 원문 24개를 모두 선택했다. 6개 질문은 Top 5에 충분했다. 경보제약 영업정지의 5·6번 행과 시설투자의 금액·비율 질문 2개는 정정표와 양쪽 본문 6개가 모두 필요했다. 미공개 접수, 다른 회사, 실제 준공과 항소심 본안 결과를 묻는 4개 질문에는 선택 문맥이 없었다. 첫 검색은 약 2.49초였고 이후는 최대 18ms였다. 외부 모델 호출은 없었다.

질문 화면에서 지정한 종근당 3분기 주석 정정의 최초 제목·정정 본문·정정사항을 확인했다. 기존 등록 요약에 없던 정정을 정정표와 본문 비교로 물으면 정적 요약의 미확인이 먼저 노출되던 경로를 수정했다. 실제 후보의 원문 접수는 각각의 공개일로 표시한다. 종근당 10월 22일 질문에서 정정표 해당 행만 요청하면 지정한 접수의 해당 정정표 행을 표시한다.

접수일이나 항목명이 빠진 실제 질의 13개를 추가 평가했다. 이전 결과 2개, 보완 뒤 실제 개발 HTTP 응답 13개가 사전에 정한 증거·상태 조건과 일치했다. 근거가 있는 6개 질문의 18개 행을 선택했고, 홀딩스의 영업정지 한 질문만 6개가 필요했다. 동일일 정정 3개가 겹치는 질문은 접수 선택으로 응답했다. 경보제약의 투자금액과 준공일을 함께 묻는 질문은 금액의 공식 정정표만 인용하고 실제 준공일을 미확인으로 남겼다. 최초 검색은 약 4.41초였고 이후 최고 31ms였다. 외부 모델 호출은 없었다.

```powershell
python -X utf8 scripts/disclosure_revision_review.py --from 2025-06-12 --through 2026-12-11 --out .local/revision-review/snapshot.json
python -X utf8 scripts/prepare_revision_search.py .local/revision-review/snapshot.json --cache .local/revision-search/official --output .local/revision-search/corpus.json --refresh
node scripts/merger-rag/revision-index.mjs .local/revision-search/corpus.json
```

질문 및 정답의 로컬 파일은 `.local/revision-history-2025/`에 보관했다. 결산배당·자기주식과 정정 검색은 각 원문의 유형과 범위를 유지한 상태로 같은 오프라인 검색 엔진을 사용한다.

## 세 회사 업무 질문의 유료 GPT 비교

### 새 업무 질문 10개의 변경 전 비교

2026.12.12 개발 브랜치 `84dd780`의 공개 답변을 실제 브라우저에서 실행했다. 질문은 풍문 해명, 시설투자, 임상계획 단계, 공급계약 해지, 일반회사채, 기업가치 제고 계획, 독립이사, 결산 승인, 소송 표기, 잠정 실적을 포함한다. 공식 원문과 조회일로 정답을 검증한 뒤 질문·기준을 먼저 고정했다. 기존 평가와 문장이 겹치지 않는지 확인했다. 질문 파일 SHA-256 시작은 `7e1da408f97a`, 기준 파일은 `18aecea5f48d`다.

기존 유료 ChatGPT Pro에서 최신·High를 고르고 매번 임시채팅의 웹 검색을 사용했다. 두 시스템에 접수번호·원문·발췌·정답을 제공하지 않았다. 일반 ChatGPT 응답 중 KIND 본문을 사용한 8개 질문은 해당 링크의 실제 본문을 독립적으로 대조했다. 공식 접수 화면, 공식 본문 활용, 해당 원문 행을 여는 직접 링크를 따로 채점했다.

| 확인 항목 | 유료 GPT 웹 검색 | 개발판 공개 검색 |
|---|---:|---:|
| 답변에 직접 확인된 사실 | 28/28 | 0/28 |
| 해당 항목을 명시한 판단 보류 | 7/8 | 0/8 |
| 필요한 공식 본문을 모두 사용한 질문 | 4/10 | 0/10 |
| 공식 본문을 일부 사용한 질문 | 4/10 | 0/10 |
| 해당 원문 행에 바로 연결한 질문 | 0/10 | 0/10 |

개발판은 8개 질문에서 관련 접수를 일부 표시했다. CKD-339는 신청·승인 접수 제목을 구분했지만 해당 행에서 각 사건과 사실확인일을 답하지 못했다. 공급계약 해지 질문은 올바른 홀딩스 접수를 목록에 포함하면서 배당 근거를 먼저 표시했다. 유료 GPT는 소송 표기와 잠정 실적 수치를 맞혔고 2026년 정기보고서 원문 대신 재게시본을 사용했다고 밝혔다. 두 시스템의 원본 답변, 채점 결과와 공식 원문은 `.local/five-hour-qa-2026-12-12/`에 보관한다. 이후 전후 비교에서 이 10문항은 개발 재평가로 구분한다.

### 등록한 공시에 대한 추가 질문 8개

개발판 `1ca4e4e`에서 세 회사의 등록 공시에 대한 새 질문 8개를 고정했다. 최초·정정의 자본변동표, 결산배당·의결권 기준일, 별도 날인본, 홀딩스의 결산 공시, 경보제약의 감사 전후와 거래정지·집행정지를 평가했다. 질문 SHA-256 시작은 `3cc98501a178`, 기준은 `08f89f6fe76e`다. 기존 유료 ChatGPT Pro의 Latest·High 임시채팅에서 각 질문을 입력하고 웹 검색을 확인했다. 한 질문은 ChatGPT가 검색을 선택했고 검색 완료 화면을 확인했다. 양쪽에 원문·접수번호·정답을 제공하지 않았다.

| 평가 항목 | 유료 GPT 웹 검색 | 개발판 첫 답변 |
|---|---:|---:|
| 정확한 사실 | 24/27 | 18/27 |
| 필요한 항목의 판단 보류 | 8/9 | 7/9 |
| 정확한 판본의 공식 본문으로 뒷받침된 사실 | 5/27 | 18/27 |
| 해당 공식 원문 행이나 별도 첨부를 직접 여는 사실 | 0/27 | 18/27 |

질문의 정답은 같더라도 출처가 다른 판본이거나 재게시 본문이면 해당 공식 본문의 점수를 주지 않았다. 유료 GPT는 두 감사 공시의 수치와 재판부 결정일의 보류를 대체로 잘 처리했다. 종근당 날인본의 별도 KIND 번호를 찾지 못했고, 가장 이른 정정 접수를 실제 최초 첨부 접수와 함께 제시했다. 개발판은 연결·별도 동시 요청, 감사보고서와 사업보고서 대조, 세 단계 감사 전후, 영업정지 정정의 송달일·종료 조건을 일부 놓쳤다.

이 네 유형을 개발판에서 보완한 뒤 동일 질문을 다시 실행해 사실 27개와 판단 보류 9개를 모두 확인했다. 네 가지 범위 검사도 함께 실행했고 자동 확인은 사실과 인용·보류 각각 45개가 통과했다. 상위 5개에서 필수 행을 확인한 검색 질문은 6개다. 이 수치는 답변을 확인하고 고친 개발판의 재검증이다. 첫 답변의 비교와 구분하며 유료 GPT에는 다시 보내지 않았다. 로컬 평가 기록은 `.local/five-hour-qa-2026-12-12/followup/`에 있다.

### 2026년 12월 11일의 비교

2026.12.11에 같은 질문 네 개를 개발판과 유료 ChatGPT GPT-6.2 High에 입력했다. 각 GPT 질문은 새 대화에서 웹으로 직접 찾도록 했고, 접수번호·인용문·원본 파일·정답은 질문에 넣지 않았다. 검토실은 저장된 공식 공시와 조회일을 사용했으며, 경보제약은 응답에서 찾은 8월·9월 접수를 각각 선택했다. 접수 식별, 질문과 같은 판본의 원문 위치, 실제 첨부 또는 별도 증빙, 미확인을 따로 대조했다.

| 업무 질문 | 유료 GPT | 검토실 |
|---|---|---|
| 8.14 종근당 반기 최초본 | 접수번호를 찾고 이전 보고서에서 626,712주를 찾았다. 최초 반기 본문 기재와 실제 첨부 여부는 직접 확인하지 못했다. | 최초 반기 I.4의 626,712주, 보유현황 상세 기재 생략과 당시 미첨부를 선택 판본에서 보여줬다. |
| 10.12 종근당홀딩스 정정표와 본문 | 재게시 본문에서 두 차이를 찾고 2025년 교환사채 발행 공시로 보통주, 2030.09.23을 확인했다. 정정 공식 본문과 날인본 직접 대조는 보류했다. | 두 표기를 원문 행과 각주로 표시하고 같은 반기 기준의 날인본·재무제표 검토보고서로 확인했다. 처음에는 “같나요”를 대조 요청으로 처리하지 못해 기본 근거 목록이 나왔다. 문구 인식을 수정하고 같은 질문을 다시 실행했다. |
| 9.30 경보제약 영업정지 | 최초와 정정 4건을 찾았다. 8월과 9월의 변경, 본안·종료일 보류를 맞혔고 원문 직접 열람 요건이 미충족이라고 밝혔다. | 동일한 이력에서 8월·9월을 고르면 해당 KIND 정정 행을 인용한다. 본안 결과·선고일 및 실제 종료일은 미확인으로 남긴다. |
| 10.12 기준 세 회사 반기 | 각 회사의 수량을 맞혔고 홀딩스 10.12 정정에서 첨부 기재를 찾았다. 세 회사의 실제 첨부 여부와 게시 증빙은 미확인으로 표시했다. | 같은 6.30 기준일의 626,712주, 249,303주, 0주를 공식 본문으로 연결했다. 종근당 당시 미첨부, 홀딩스 10.12 날인본, 경보제약 미보유를 구분했다. |

GPT는 네 질문에서 대상 접수 판본을 식별했으며, 공식 원문을 직접 읽지 못한 부분과 미확인 상태를 명시했다. 이 표본의 검토실 강점은 공식 원문 행과 별도 첨부를 바로 다시 열 수 있다는 점이다. 4건의 실제 답변과 수정 전후 추적은 로컬에 보관했다. GPT 응답을 처음 완결 상태로 확인한 시점은 전송 후 약 142~299초였으며 실제 생성 완료 시간은 이보다 앞섰을 수 있다. 별도 유료 API 호출은 하지 않았다.

검토실 재현 명령은 `node scripts/trace-disclosure-chat.mjs .local/correction-conflict-2026-12-11/paid-core-questions-with-choices.json`이다. `selectedCorrection`은 화면에서 해당 판본을 선택하는 동작을 재현한다.

## 사례의 기관 공지와 전후 공시

[종근당 자기주식 사례](http://127.0.0.1:4180/Key-Disclosure-Points/#changes-treasury)와 [종근당홀딩스 자기주식 사례](http://127.0.0.1:4180/Key-Disclosure-Points/#changes-treasury-holdings)는 기관 공지 다음에 보고서별 실제 기재를 나란히 표시한다. 종근당은 2026년 8월 14일 최초 반기 본문과 10월 22일 정정의 I.4를 대조한다. 그날의 공개 첨부 게시와 최초 반영 접수 미확인을 함께 표시한다. 종근당홀딩스는 최초 반기와 10월 12일 정정의 자기주식보고서 첨부 및 날인본을 연결한다. 본문의 주식 종류·교환권 종료일은 공식 근거로 값이 확인됐는지 해당 정정 화면에서 대조한다. [금융위 입법예고](https://www.fsc.go.kr/po040301/view?noticeId=4140) · [금융위 의결 안내](https://www.fsc.go.kr/no010101/87169) · [금감원 6월 서식 공지](https://dart.fss.or.kr/info/selectGuide.do?seqno=444)

[경보제약 영업정지 사례](http://127.0.0.1:4180/Key-Disclosure-Points/#changes-kb-suspension)에서 8월·9월의 향후대책과 영업정지영향을 직접 비교한다. 9월 공시의 집행정지 종료 조건과 본안 결과 미확인은 그대로 표시한다. 종근당홀딩스 자회사 공시의 판본은 경보제약 직접 접수와 각각 연다. [직전 공시](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260831001253) · [정정 공시](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260930000336)

[종근당 자산 2조원 사례](http://127.0.0.1:4180/Key-Disclosure-Points/#changes-assets)는 2026년 5월 28일 예고, 7월 14일 의결 안내, 7월 21일 공포, 11월 25일 운영 가이드, 2027년 1월 1일 제도 시행일을 보여준다. 법무부 가이드는 별도 재무제표와 첫 기준 초과 결산을 승인한 정기주총 이후를 함께 확인하도록 안내한다. 화면에는 회사의 실제 2025년 말·2026년 3분기 원문과 별도의 도달 시나리오가 있다. [법무부 입법예고 안내](https://www.moj.go.kr/bbs/moj/182/606948/artclView.do) · [국무회의 의결 안내](https://www.moj.go.kr/bbs/moj/182/608497/artclView.do) · [상법 시행령 시행판](https://www.law.go.kr/LSW/lsInfoP.do?lsiSeq=288205&efYd=20270101) · [법무부 가이드라인](https://www.moj.go.kr/bbs/moj/495/612621/artclView.do)

12월 9일 기업공시서식 본문 PDF 94–96쪽과 별지 PDF 400쪽을 6월 대비표와 대조했다. 새 작성 서식에서 보유 상장회사와 미교환분 별도 행 기준, 이사회 승인을 받을 자기주식보고서 별지를 다시 확인했다. 원본 PDF 해시와 물리 쪽수는 기준 안내의 근거에 있다. 원본 파일은 공개 기관에서 열 수 있다. [금감원 12월 서식 공지](https://dart.fss.or.kr/info/selectGuide.do?seqno=453)

## 세 회사의 자산 원문과 전자주총 적용

2025년 결산과 2026년 3분기 보고서 6건의 DART 공식 본문에서 10개 자산 셀을 확인했다. 당기 열·보고기간·원 단위와 별도·연결 절을 함께 검사했다. 경보제약의 연결재무제표는 두 판본 모두 `해당사항 없습니다`로 기재돼 해당 절을 인용한다. 아래 자산표는 저장된 원 단위다. 승인일은 별도 정기주총 결과의 재무제표 승인 안건에서 확인했다.

| 회사 | 2025년 12월 말 별도·개별 | 2025년 12월 말 연결 | 2026년 9월 말 별도·개별 | 2026년 9월 말 연결 |
|---|---:|---:|---:|---:|
| 종근당 | 1,786,937,713,807 | 1,800,298,497,462 | 1,861,633,663,043 | 1,873,783,806,096 |
| 종근당홀딩스 | 444,745,023,793 | 1,628,780,738,713 | 500,884,561,129 | 1,785,869,550,091 |
| 경보제약 | 319,537,836,305 | 공시상 해당사항 없음 | 393,766,829,636 | 공시상 해당사항 없음 |

2026년 7월 21일 공포된 시행령은 2027년 1월 1일 시행과 2조원 대상 기준을 보여준다. 11월 25일 가이드가 공개된 이후에는 승인된 별도 결산에 관한 해석과 첫 적용 회의를 함께 인용한다. 집중투표는 법률 제21044호 부칙 제2조의 이사 선임을 위한 주총 소집 적용례를 따른다. 감사위원 분리선임 인원은 같은 개정문의 본문을 확인한다. [상법 시행령 시행판](https://www.law.go.kr/LSW/lsInfoP.do?lsiSeq=288205&efYd=20270101) · [법무부 가이드 PDF 8쪽](https://www.moj.go.kr/bbs/moj/495/502356/download.do#page=8) · [상법 제21044호 개정문](https://www.law.go.kr/LSW/lsRvsDocListP.do?chrClsCd=010102&lsId=001702#:~:text=%E2%8A%99%EB%B2%95%EB%A5%A0%20%EC%A0%9C21044%ED%98%B8)

개발판의 자산 표와 검토실은 같은 원문 행을 사용한다. 3월 18일 공시에서 자산을 읽을 수 있어도 3월 26일의 승인은 그날 전까지 미확인이다. 종근당 가정에서 1,999,999,999,999원은 기준 미달, 2,000,000,000,000원은 기준 충족이다. 처음 충족한 결산이라는 조건과 승인일이 함께 주어질 때만 첫 적용 주총을 설명한다. 다음 결산의 확정 금액이나 승인일을 가정에서 가져오지 않는다.

같은 회사의 결산과 분기를 한 질문으로 지정하면 기간별 자산총계와 공개일을 표시한다. 같은 범위의 두 수치가 공개됐을 때 원 단위 차액을 계산하고, 승인 근거는 해당 결산에 연결한다. 사전에 고정한 7문항은 변경 전 2개, 변경 후 7개를 통과했고 18개 사실과 18개 인용·보류를 확인했다. DART 원문을 다시 받아 10개 자산과 경보제약의 연결 해당사항 없음 두 곳을 같은 해시로 재현했다. Brave에서 12개 발췌의 링크가 해당 행 또는 해당 보고서의 절을 여는 것을 확인했다. [세 회사 자산 개발판](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-assets)

```powershell
python -X utf8 scripts/group_asset_evidence.py --cache .local/group-assets/verified --refresh --output .local/group-assets/asset-rows.json
Get-FileHash src/group-asset-rows.json, .local/group-assets/asset-rows.json
node --test tests/disclosure-cutoff.test.mjs tests/milestone-chat.test.mjs
```

Python 개발 환경에 lxml이 있어야 한다. 공식 본문선택과 파일 해시를 먼저 대조한 뒤 보고기간과 표 셀을 검증한다. 자산 실제값·가정·판본별 질문은 로컬 작업 캐시에 있다. [종근당 사업보고서](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260318001376) · [종근당홀딩스 사업보고서](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260318001530) · [경보제약 사업보고서](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260318001475)

## 홀딩스 정정표와 본문의 차이를 검토표로 기록

정정 접수 `20261012000414`, 제출회사, 보고기간 말 2026-06-30이 일치할 때 자기주식 종류와 교환사채 행사 종료일의 정정표·본문을 함께 표시한다. 공식 근거 확인값은 해당 조회일까지 공개된 같은 기간의 날인 자기주식보고서와 반기재무제표 검토보고서에서 확인한다. 검토표는 네 DART 행의 주소와 발췌·XPath·SHA-256을 기록한다. `check_public_citation_targets.py --holdings-conflict-cache`를 사용해 보관 원문에서 추가 위치를 검증할 수 있다. [정정 원문](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261012000414) · [날인본](https://kind.krx.co.kr/external/2026/10/12/000643/20261012001537/90287.htm) · [반기재무제표 검토보고서](https://kind.krx.co.kr/external/2026/08/14/003437/20260814012110/90020.htm)

## 종근당홀딩스 XBRL 정정표와 정오표 미기재 설명

2023년 3분기 최초 접수와 12월 1일 정정의 표지를 대조했다. 정정표는 XBRL의 영문 기본정보 등 단순 정정을 기록하고, 전후 열은 대시로 표시한다. 정정신고의 별도 설명에서 정오표 미기재를 확인한다. 두 판본의 XBRL 원본 파일을 직접 대조할 때까지 개별 태그와 재무 수치의 변경 여부는 미확인이다. [최초 접수](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20231114002403) · [정정 접수](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20231201000260) · [Open DART XBRL 원본 개발가이드](https://opendart.fss.or.kr/guide/detail.do?apiGrpCd=DS003&apiId=2019019)

검색은 같은 정정신고 안에서도 정정표 행과 정오표 미기재 설명 문단을 다른 근거로 표시한다. 로컬에 보관했던 공식 HTML의 SHA-256과 위치를 다시 확인해 반영했다.

## 경보제약 조회공시의 관련 공시일과 재공시 예정일

2024년 7월 29일 최초·정정 접수에서 정정표의 2번 항목과 양쪽 본문의 관련 공시일을 대조했다. 날짜가 7월 29일에서 4월 30일로 변경됐으며, 같은 회사의 4월 30일 접수에서 7월 29일을 재공시 예정일로 기재했다. 7월 두 판본의 3번 재공시 예정일은 2025년 1월 27일이다. 해당 정정본에 실제 후속 접수나 최종 결론은 미확인이다. [4월 30일 접수](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20240430800157) · [7월 최초 접수](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20240729800208) · [7월 정정 접수](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20240729800789)

두 본문에서 관련 공시일 줄만 검색에 사용한다. 정정표에서 반복되는 4월 30일 문구와 본문을 구분하도록 본문 링크에 바로 앞 관련 일자를 붙였다. 최초·정정의 재공시 예정일은 각각의 3번 원문으로 연결한다. 저장소 루트에서 `./scripts/resume-dev.ps1 -Action RestorePublicReview`로 공개 원문과 색인을 복원한다.

## 같은 날 두 전자투표 안내가 정정된 주총 소집공고

종근당 `20230221001999`→`20230221002580`과 종근당홀딩스 `20230221001941`→`20230221002598`의 정정표와 공고 본문을 대조했다. 2023년 3월 12일부터 21일까지라는 행사기간과 마지막 날 17시 마감은 유지됐다. 종전 안내는 기간 중 09~22시, 정정본은 첫날 09시부터 기간 중 24시간이었다. 정정 사유는 단순 오기재로 기재됐다. [종근당·홀딩스 변경 사례](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-agm-vote-hours)

원문에서 종근당 삼성증권, 홀딩스 한국예탁결제원을 각각 확인했다. 공휴일 행사 가능은 홀딩스 정정본에 명시됐다. 경보제약 `20230221002538`은 같은 날짜에 접수됐지만, 3월 11~20일 전자투표 안내는 최초본과 같았다. 전자투표 변경 근거에 경보제약 접수를 사용하지 않는다. [경보제약 정정 접수](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20230221002538)

검증된 기수와 회계연도를 접수일과 따로 보존한다. 질문에서 두 회사의 기간을 함께 찾으면 해당 접수를 선택할 수 있다. 21개 정정 접수와 105개 구조 청크에서 12개 질문을 검증했다. 기존에는 4개, 개선 후 12개가 통과했다. 근거가 있는 7개는 상위 5개에서 필요한 행을 모두 찾았다. `node scripts/evaluate-public-review.mjs .local/older-corrections-2026-12-12/electronic-vote-suite.json 4188`로 재현한다.

## 종근당 2023년 반기 사업목적 공시 정정

금감원은 2023년 6월 28일 제3-7-2조 신설을 공지했다. 시행일은 6월 30일이며 2023년 반기보고서부터 적용했다. 10월 31일 배포하고 11월 1일 조간으로 보도한 반기보고서 점검 결과는 기재 미흡 기업에 결과와 모범사례를 안내할 계획을 설명한다. [DART 개정 공지](https://dart.fss.or.kr/info/selectGuide.do?seqno=386) · [신구대비표 PDF 4쪽](https://eiec.kdi.re.kr/policy/callDownload.do?num=240188&filenum=1#page=4) · [중점점검 보도자료](https://eiec.kdi.re.kr/policy/materialView.do?num=244147)

종근당 8월 11일 접수 `20230811001977`과 11월 14일 접수 `20231114001135`를 대조했다. 회사는 중간점검 결과 정정요구 사항을 추가했다고 기재했다. 투자와 자금소요액은 영업비밀 사유로 생략한다고 썼고, 사업 연관성과 위약금·계약해지 위험을 추가했다. 기존 용역 종료, 작성 기준일 현재 1년 내 추진 예정사항 없음, 추가 인력 확보 계획 미정을 각각 확인했다. 투자금액과 개별 정정요구 공문은 미확인이다. [종근당 최초 접수](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20230811001977) · [종근당 정정 접수](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20231114001135)

정정신고에 붙은 정정 전후 부분을 각 최초·정정 본문의 사업목적 절 전체와 대조했다. 투자 생략 사유, 기존 사업 연관성, 위험, 추진계획, 인력의 구절에는 별도 원문 위치를 둔다. 기존 공개 인덱스에서 3개, 보완 후 9개 질문이 통과했다. 근거가 있는 6개는 상위 5개에서 모두 찾았다. `node scripts/evaluate-public-review.mjs .local/older-corrections-2026-12-12/business-suite.json 4188`로 이 PC에서 재현한다.

## 종근당 2022년 임원 보수 정정의 원문 대조

2023년 3월 14일 최초 사업보고서와 3월 16일 정정본의 이사·감사 전체 보수총액은 각각 1,291백만원과 1,719백만원이다. 인원은 8명으로 같고 1인당 평균 기재액은 161백만원에서 215백만원으로 바뀌었다. 정정표는 단순오기로 기재했다. 정정신고의 최초제출일은 `2023년 03년 14일`로 적혀 있어, DART의 최초 접수일 2023.03.14와 함께 표시한다. [정정 검토](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-revision-review/20230316000376?company=ckd)

과거 정정신고는 최초제출일을 문단에 기재하고 정정 전후 셀에 보수 표를 각각 넣었다. 정정신고의 바깥 행을 특정한 뒤 합계표와 유형별 표를 해당 판본의 원문과 대조했다. 인용 시 합계 행의 원본과 `백만원` 단위를 유지한다. 형식이 다른 최초제출일 표기는 DART 판본 이력에서 확인한 연·월·일과 일치할 때만 원문 표기와 함께 남긴다.

`python -X utf8 scripts/publish_revision_review.py --through 2026-12-12`로 19개 접수와 75개 구조 청크를 로컬에 반영했다. `node scripts/evaluate-public-review.mjs .local/older-corrections-2026-12-12/pay-suite.json 4188`로 같은 PC에서 실제 질문 9개를 재현한다. 근거가 있는 6개는 상위 5개에 모든 필수 행을 담았고, 금액을 묻는 질문에서 담당자 책임 소재는 미확인으로 표시했다.

## 세 회사 결산배당의 판본과 행 검증

종근당·종근당홀딩스·경보제약의 2025년 결산과 2026년 주총을 대상으로 DART HTML 11개를 확인했다. 이사회 배당안은 공시 당시의 주당 금액·총액과 예정일을 개별 행에서 읽는다. 실제 승인 금액은 같은 결산기의 정기주총 결과에서 주총일과 승인 안건, 보통주 기말배당금 행을 찾았을 때 표시한다. 배당기준일과 의결권 행사 기준일은 원문에서 쓰인 역할을 유지한다. 기준일의 날짜가 같아도 하나의 공시가 두 권리를 입증한다고 가정하지 않는다.

실제 원문에서 확인한 공시 행 45개의 식별자·위치·짧은 발췌는 개발판의 공개 사례 자료다. 평가 질문·정답·응답은 `.local/`에 있다. 고정한 14개 질문에서 결과 공시 전에 실제 승인을 내보내는지, 이후 결산으로 바꾸어도 전기 공시를 답에 표시하는지 검사했다. 초기 개발판에는 잘못된 결산기 근거가 1개 질문에서 나왔다. 수정 후에는 확인이 가능한 12개 질문의 필수 근거 47개를 각 원문 행에 연결하고 나머지 2개는 미확인으로 표시했다. 실제 지급 완료는 검증 범위 밖이다.

```powershell
$p = '.local/three-company-dividend-eval-2026-12-11'
python -X utf8 scripts/dividend_review_rows.py --cache "$p/refreshed" --refresh --output "$p/verified-refresh.json"
Get-FileHash "$p/verified-refresh.json", 'src/dividend-review-rows.json'
node scripts/trace-disclosure-chat.mjs "$p/questions-frozen.json"
```

파서는 lxml이 설치된 개발용 Python에서 실행한다. `--refresh`는 [공개 원문 주소와 해시](research/dividend-review-sources.json)를 사용한다. 마지막 추적 명령은 이 PC에서 고정한 평가 질문 파일이 필요하다.

## 세 회사 배당과 주총 검토의 추가 비교

### 과거 서식과 검색 순서

2024년 결산의 주총 결과에는 안건별 가결표가 없었다. 공식 본문의 기타 결의내용에서 회사의 결산 회차, 재무제표 승인 안건과 결과를 대조했다. 같은 이름으로 공시된 종근당 무상증자 기준일은 별도 목적이므로 의결권 기준일로 사용하지 않는다. 종근당홀딩스의 2024년 배당기준일 공시는 후속 배당안의 관련공시 표에 없었다. 같은 회사·결산 유형에서 두 원문이 날짜를 동일하게 기재하고 기준일 공시가 먼저 나온 것을 대조했다. 주총 결과와 배당안은 공식 관련공시 링크로 묶었다. [종근당 2024년 결산 주총 결과](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20250326800523) · [무상증자 기준일 공시](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20241216801795)

| 검색 방식 | 2025년 결산 Top 5 완비 / Top 20 완비 | 2024년 결산 포함 Top 5 완비 / Top 20 완비 |
|---|---:|---:|
| Dense | 5/12 / 11/12 | 3/7 / 6/7 |
| BM25 | 7/12 / 10/12 | 2/7 / 5/7 |
| Hybrid | 6/12 / 11/12 | 3/7 / 5/7 |
| 회사·결산기 범위를 적용한 Hybrid | 7/12 / 12/12 | 3/7 / 6/7 |
| 회사·결산기별 후보와 원문 행 역할로 정렬 | 11/12 / 12/12 | 7/7 / 7/7 |

2025년 표본은 11개 원문과 청크 31개, 두 결산기 표본은 23개 원문과 청크 56개였다. 후자의 3사 비교에서 한 회사의 총액 근거가 한 번의 Top 20 밖에 있었다. 회사와 결산기로 나누어 후보를 추가 조회하고 공개일과 역할을 확인한 뒤 최종 Top 20을 구성했다. 보통주 주당 금액과 두 기준일의 필수 근거를 모두 찾는 데 6개가 필요한 질문 하나에서만 문맥을 늘려 2025년 12/12, 과거 표본 7/7을 충족했다. 검색 근거가 없는 세 문항은 순위 점수 분모에서 제외했다. 과거 표본의 후보 조회와 답변 문구를 다듬은 다음 동일 질문으로 재검증했으므로 미사용 전체 성능을 뜻하지 않는다. 같은 실행에서 로컬 검색 p95는 두 결산기 표본의 범위 적용 Hybrid 약 16ms, 행 역할 적용 약 18ms였다. 유료 API 호출은 없었다.

```powershell
$p = '.local/three-company-dividend-holdout-2024'
python -X utf8 scripts/prepare_dividend_search.py --manifest research/dividend-review-sources.json --cache .local/annual-dividend-originals --questions "$p/search-questions.json" --output "$p/search-prepared.json"
$OutputEncoding = [Text.UTF8Encoding]::new($false)
Get-Content -Raw -Encoding utf8 "$p/search-prepared.json" | node scripts/merger-rag/benchmark-disclosure-search.mjs "$p/search-partitioned-v2.json" --dividend-scope
```

검색 평가 입력은 로컬에 보관한다. 각 질문의 `alternatives`는 필요한 근거마다 `[접수번호, 행 역할]`의 허용 목록을 담는다. 평가기만 이 정보를 읽으며 정렬은 원문에서 확인된 메타데이터와 질문에서 인식한 역할을 사용한다. 집에서 원본을 복원할 때는 `dividend_review_rows.py --refresh`의 캐시 경로를 `.local/annual-dividend-originals`로 지정한다.

## 결산배당 검토실의 로컬 검색

개발판의 결산배당 질문에서 `검색 후보와 원문 위치`를 펼친다. 사전 검증한 DART 공시 행의 구조 청크를 E5 Dense와 BM25로 검색한다. 양쪽 순위를 RRF로 결합한 뒤 회사·결산기별 후보와 배당기준일·의결권 기준일·이사회안·주총 결과의 행 역할을 확인한다. 화면에 최대 20개 후보와 문맥 선택 범위를 표시한다. 발췌에서 위치를 검증한 행은 해당 판본의 원문 링크로 이어진다. 답변의 단정은 검증된 공시 행이 맡고, 검색 결과는 해당 질문의 근거를 확인하는 데 사용한다.

개발용 Python에 lxml이 있어야 한다. 새 체크아웃에서는 `npm.cmd ci`와 `npm.cmd ci --prefix scripts/merger-rag`를 실행한다. E5 캐시가 처음 필요한 PC는 아래 첫 줄에서 공개 모델을 고정된 버전으로 받는다. 이후 인덱싱과 질의 임베딩은 로컬에서 실행한다. PostgreSQL 호환 PGlite와 pgvector는 검색 중 메모리에서 사용한다.

```powershell
node --input-type=module -e "import {openEmbedder} from './scripts/merger-rag/local-retrieval.mjs'; const model = await openEmbedder('.local/merger-rag/models'); await model.dispose()"
python -X utf8 scripts/dividend_review_rows.py --cache .local/annual-dividend-originals --refresh --output .local/dividend-search/verified-rows.json
python -X utf8 scripts/prepare_dividend_search.py --manifest research/dividend-review-sources.json --cache .local/annual-dividend-originals --output .local/dividend-search/corpus.json
node scripts/merger-rag/dividend-index.mjs .local/dividend-search/corpus.json
npm.cmd run build -- --dev-preview
npm.cmd run preview -- --dev-preview --port=4179
```

[개발판 공시 질문](http://127.0.0.1:4179/Key-Disclosure-Points/#chat)에서 예를 들어 `종근당 2024년 결산 주당 배당금과 주총 승인 금액을 확인해줘`를 입력할 수 있다. 근거 패널의 `보통주 주당 배당금 원문 행`을 열면 종근당 `20250326800523`의 해당 행이 나온다. 평가용 파일의 질문과 정답 레이블은 인덱스 스키마가 받지 않는다. 공개 빌드는 이 패널을 포함하지 않는다.

두 결산기의 실제 개발 질문 22개를 같은 로컬 HTTP 경로에서 재측정했다. 필요한 근거가 있는 19개에서 요구 근거 71개를 선택 문맥에 포함했고, 5위까지는 18개 질문이 필요한 근거를 모두 포함했다. 종근당·경보제약의 두 기준일과 주당 배당금을 함께 묻는 1개 질문에서만 6개가 필요했다. 원문이 없는 3개 질문에서는 후보 0개였다. 첫 로딩을 포함한 응답 3.39초, 이후 근거 응답 18개의 p95 27ms였다. 로컬 PC에서 측정했으며 별도 유료 API 비용은 없었다. 표본 중 일부로 앞 단계의 검색 규칙을 다듬었고, 독립 일반화 점수는 아직 산정하지 않았다.

## 종근당 2025·2026년 결산배당 비교

2023년 1월 31일 금융위·법무부는 의결권과 결산배당의 기준일을 분리할 수 있다는 상법 제354조 유권해석을 안내했다. 종근당은 2024년 3월 28일 정관 일부 변경을 승인했고, 2026년 안내에서 정관 제42조 제2항의 전후 문구를 다시 공개했다. 2025년 결산은 12월 31일로 배당기준일을 결정했으며, 2026년 결산은 2027년 이사회에서 결정할 예정이라고 안내했다. 12월 31일은 2026년 결산 주총의 의결권 기준일이다. 안내문에 적힌 12월 10일은 안내 확인일이다. [금융위 발표](https://www.fsc.go.kr/no010101/79358) · [종근당 변경 사례](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-ckd-dividend)

두 새 공시를 공개일과 별도 접수로 등록했다. 안내문 하단의 의결권 기준일은 연도·월일이 명시된 행에서 추출한다. 전용 의결권 공시는 기준일과 권리 목적을 함께 청킹한다. 결산기는 접수에서 읽은 공개일과 별도 필드로 유지하며, `2025년과 2026년 결산`, `2025·2026년 결산`도 같은 방식으로 처리한다. 기준일이 정해지기 전에는 예정 문장을 인용하고, 이사회 결의일·배당 금액·지급 등 아직 확인하지 못한 항목을 보류한다.

`12월 10일 기준`이나 `2026년 12월 기준`처럼 날짜가 불완전한 조회는 최신 스냅샷을 사용하지 않는다. 날짜가 여러 개면 한 번에 하나의 기준일을 확인하도록 안내한다. `2026-12-11 기준 … 배당기준일은 12월 31일인가`에서는 앞의 날짜만 조회 기준일로 적용한다. 실제 HTTP 및 기준일 해석 11개 확인에서 4개에서 11개로 개선됐다. 날짜 오류 7건은 원문 선택이 없었다.

실제 질문 11개에서 근거 있는 9개는 상위 5개에서 필수 행을 전부 찾았다. 새 공시 전과 다른 발행사 질문 2개는 후보가 없었다. 25개 사실과 25개 인용·미확인 조건이 모두 일치했다. 워밍업 후 11개 로컬 검색의 p95는 24ms, 새 서버에서 첫 검색은 약 6.5초였고 추가 유료 모델 호출은 없었다. 종전 65문항도 통과했다. `RestorePublicReview`로 원문 31건·구조 청크 86개를 준비한다. 이 PC의 평가 목록은 `.local/live-follow-up-2026-12-12/suite.json`에 두고 `node scripts/evaluate-public-review.mjs .local/live-follow-up-2026-12-12/suite.json 4188`로 재현한다.

회사명 뒤에 결산기를 각각 지정한 질문은 회사마다 해당 결산기를 검색한다. `종근당 2025·2026년 결산과 종근당홀딩스 2025년 결산`은 요청한 세 조합을 비교한다. 두 회사 뒤에 결산기 목록을 한 번 쓰면 그 목록을 두 회사에 적용한다. 검색의 범위와 답변에 사용하는 범위를 같은 식별 규칙으로 계산한다.

별도로 고정한 9문항은 기존 1개에서 9개로 개선됐다. 기존 답변도 요청한 사실을 찾았지만 일부에 다른 결산기 인용이 붙었고, 검색 두 문항에서 직접 결정 공시의 행이 상위 5개에 포함되지 않았다. 수정 뒤 9개 모두 상위 5개에서 필요한 원문을 찾고 21개 인용·확인 조건을 충족했다. 기존 65개와 종근당 최신 배당 질문 11개도 재검증했다. `node scripts/evaluate-public-review.mjs .local/dividend-company-periods-2026-12-12/suite.json 4188`로 이 PC에서 재현한다.

`종근당 제13기와 경보제약 제39기`, `홀딩스 제70·71기`처럼 기수를 지정해도 발행사마다 검증된 기수의 공시를 찾는다. 명시한 결산연도·기수·접수번호와 조회일까지 모두 일치하는 공시를 사용한다. 고정 질문 11개 중 통과 문항은 3개에서 11개로 늘었다. 8개는 상위 5개에 필요한 행을 모두 찾았고 일치하는 기간·접수가 없는 3개는 선택 후보 0개였다. 사실과 인용 조건은 각각 20개, 이전 평가 94개도 통과했다. `node scripts/evaluate-public-review.mjs .local/dividend-cycle-eval-2026-12-12/suite.json 4188`로 이 PC에서 재현한다.

## 연말 배당 안내와 의결권 공시의 로컬 수집

세 회사의 DART 목록을 회사별로 읽어 본문의 결산배당 안내와 정기주총 의결권 설정을 찾는다. 연도·기수가 명시된 공개 원문이나 그 기수의 검증된 자료를 연결한 뒤 해당 접수에서 기준일과 설정 사유를 검증한다. 파일 해시, 공시 접수와 원문 링크, 추출 행을 `.local`에 저장한다. 판본·결산기·행을 확인하지 못한 경우 검토 상태로 남긴다. 등록된 공시와 원본이 다르면 변경을 표시한다.

```powershell
python -X utf8 scripts/scan_annual_dividend_notices.py --start 2026-12-01 --through 2026-12-12 --cache .local/dividend-notice-scan/official --output .local/dividend-notice-scan/latest.json
```

2025년 12월의 공식 목록 22건을 조회해 이 유형의 4건을 확인했다. 종근당 `20251211800225`와 경보제약 `20251212800705`는 신규 후보였고 두 원문을 검토실에 등록했다. 이전 목록에 있는 홀딩스의 자회사 공시는 본사 기준일에서 제외한다. 2026년 9월 29일부터 12월 10일까지 목록 19건에서는 이 유형이 없었고, 12월 11일 종근당 2건이 공개됐다. 종근당의 정관 개정은 2024년 2월 28일 소집공고의 제42조 신구대비표와 3월 28일 제2호 의안 결과를 연결했다. [종근당 비교 화면](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-ckd-dividend)

33건·133행과 88개 청크에서 9개 질문을 검증했다. 기존에는 4개, 원문 등록 뒤 9개가 통과했다. 근거가 있는 6문항은 상위 5개에서 필요한 행을 모두 찾았다. 없는 세 문항은 선택 근거가 없었다. 관련 배당기준일 접수가 있더라도 지정한 접수에 의결권 행이 없다면 그 행을 인용하지 않는다. 평가 파일이 있는 PC에서는 `node scripts/evaluate-public-review.mjs .local/annual-update-evidence-2026-12-12/vote-suite.json 4188`로 재현한다.

2026년 12월 11일 종근당의 두 공시는 조회에서 확인한 KIND 접수·공개 시각과 DART의 같은 공시를 연결한다. 행 전체의 공백을 정규화해 대조하고 양쪽의 행 위치와 KIND 문서 번호를 확인한다. 검증한 행은 `src/dividend-kind-rows.json`에 있다. 이미 받은 원문만 확인하려면 아래 명령에서 `--refresh`를 뺀다.

```powershell
.\.venv\Scripts\python.exe -X utf8 scripts/check_dividend_kind_rows.py --cache .local/dividend-kind-mirrors --dart-cache .local/annual-dividend-originals --refresh
```

종근당 2026년과 종근당홀딩스 2025년 사전 안내에서는 연말 보유에 관한 문장과 배당기준일을 정해 2주 전까지 공시한다는 문장을 같은 표 행 안에서 식별한다. 두 회사의 안내 기간과 공개일을 각각 확인한 뒤 추출한다. 해당 문장을 별도로 인용하면서 기존 행과 청크 ID를 유지한다. 종근당의 두 문장은 Brave에서 DART·KIND 모두 해당 행을 직접 열었다. [종근당 DART](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261211801260) · [종근당홀딩스 DART](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20251212801226)

공시 33건과 구조 청크 88개는 동일하며, 문장 단위 검증을 포함한 추출 항목은 137개다. 고정 질문 5개는 1개에서 5개로 늘었고 사실과 인용·보류 조건은 각각 7개다. 근거 질문 4개는 상위 5개에서 모두 찾았다. 12월 10일 기준 질문은 다음 날 공개될 행을 제외했다. 검색 준비 뒤 이 표본의 로컬 검색 p95는 15ms였으며 외부 모델 호출은 없다. 이 PC에서는 `node scripts/evaluate-public-review.mjs .local/five-hour-qa-2026-12-12/followup/dividend-notice-frozen.json 4188`로 재현한다.

## 2023년 결산의 구서식과 기준일

2023년 결산의 실제 이사회안 3개와 2024년 3월 주총 결과 3개를 별도로 확인했다. 결과 원문에서 종근당 1,100원, 종근당홀딩스 1,400원, 경보제약 50원과 각 재무제표 승인 안건을 확인했다. 경보제약 승인 문장은 단독 회차 줄의 `제37기`와 달리 `제37(2023.01.01 ~ 2023.12.31)`로 시작한다. 안건 번호, 기수, 해당 사업연도, 재무제표 승인 문구가 모두 있는 경우에만 결과를 읽는다. 주총 소집 권리주주 기준일의 구서식은 `12-31`까지 기재한다. 배당기준일 `2023-12-31`과 각각 인용하며, 주총 표의 연도는 보류한다. [종근당 주총 결과](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20240328801670) · [종근당홀딩스 주총 결과](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20240328803465) · [경보제약 주총 결과](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20240326801574)

업무 질문 12개와 근거 33개를 변경 전에 `.local/dividend-fy2023-independent/`에 고정했다. 기존 추출로 29개, 코드 보완 뒤 개발판 답변에서 33개를 확인했다. 세 결산기를 포함한 29개 원문과 83개 청크의 동일 인덱스에서 기존 22개 질문과 신규 12개 질문을 다시 조회했다. 필요한 근거가 있는 기존 19개와 신규 10개에서 각각 모든 필수 근거를 담았다. 상위 5개를 넘긴 질문은 기존 종근당·경보제약 두 기준일 비교 1개와 신규 세 회사 확정액·승인 비교 1개로 각각 6개였다. 실제 지급 질문은 관련 공시 중 입증된 행이 없어 문맥 선택 0개였다. 주총 결과 공시를 열기 전의 조회일에서는 미래 접수와 승인 결과가 나오지 않았다. 코드 보완 뒤 같은 질문으로 재검증한 개발 측정이다.

## 일반 유료 ChatGPT의 파일 없는 결산배당 검색

같은 2025년 결산 질문 4개를 유료 ChatGPT Pro의 High 모드에서 새 채팅으로 비교했다. 웹 검색을 켜고 질문만 전달했다. 접수번호, 원문, 발췌 및 정답은 전달하지 않았다.

| 질문 유형 | 유료 ChatGPT가 확인한 범위 |
|---|---|
| 종근당 주총 전 배당안 | 주당 금액과 총액, 기준일까지 승인 전 상태를 맞혔다. 모회사 자회사 공시의 공식 KIND를 인용했고, 조회일 뒤 주총 결과는 별도 참고로 붙였다. |
| 종근당홀딩스 연말의 두 기준일 | 의결권 기준일과 배당기준일 미확정을 구분했다. 회사의 자율공시 KIND 원문을 찾았다. |
| 경보제약 주총 결과 | 주당 금액·총액·의결권 기준일과 가결을 맞혔다. 실제 결과는 DART 접수 링크를 찾았으나 경제 재현 사이트의 결과를 사용했다고 밝혔다. |
| 세 회사의 주총 전 배당안 비교 | 세 회사의 금액과 기준일, 주총 승인 전 상태를 구분했다. 종근당과 경보제약은 홀딩스가 제출한 자회사 공시의 공식 KIND를 사용했다. |

질문을 실행하기 전에 고정한 업무상 확인 항목 16개를 각 모델에 같은 기준으로 채점했다. 회사의 직접 DART 공시와 금융기관의 공식 KIND 원문을 모두 공식 근거로 인정했다. 원문 행 점수는 올바른 접수로 연결되고, 공식 본문에서 답변이 인용한 행이나 문장 위치를 열 수 있는 경우에만 부여했다.

| 측정 항목 | 유료 ChatGPT Pro | 검토실 |
|---|---:|---:|
| 금액·기준일·승인 등 확인 항목 정확도 | 16/16 | 16/16 |
| 답변에서 공식 원문을 근거로 사용 | 12/16 | 16/16 |
| 인용한 원문 행을 바로 여는 링크 | 0/16 | 16/16 |
| 조회일 이후 접수에 의존한 업무 결론 | 0/4 | 0/4 |

경보제약 결과의 공식 링크를 제시한 GPT 답변은 값 확인에 공시 재현본을 사용했다고 밝혔다. 검토실에서는 종근당의 주총 승인 조건이 긴 주석의 시작점에 연결되던 결함을 수정했다. 공식 DART에서 해당 문장을 연 뒤 16개 근거를 다시 채점했다. 두 시스템 모두 정답을 낸 공개 공시 4문항에서 경험한 근거 확인의 차이를 보여주는 결과다. 유료 GPT의 완료 관측은 약 67~176초로 실제 생성 시간보다 길 수 있다. 원본 응답과 항목별 평가 기록은 `.local/`에 보관했다. [경보제약 주총 결과 원문](https://dart.fss.or.kr/report/viewer.do?rcpNo=20260326802440&dcmNo=11183706&eleId=0&offset=0&length=0&dtd=HTML) · [종근당 배당안 원문](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260311800880)

로컬 Hybrid 경로도 같은 인덱스로 기존 34문항을 재실행했다. 근거가 있는 29문항에서 필수 근거가 모두 나온 경우는 Top 5 27/29, Top 20 29/29였다. 필수 행의 Top 5 Recall은 98.85%, Top 20은 100%, 첫 필수 행 기준 MRR은 두 범위 모두 0.8218이었다. 필요한 두 질문만 후보를 6개 쓰면서 적응형 문맥은 필수 근거 104개를 모두 담았다. 검증 근거가 없는 5문항은 선택 문맥 0개였다. 이 집계에는 검색 조정에 사용한 개발 표본이 포함된다.

## 세 회사 정관 제28조와 주총 안건 대조

세 회사의 2025년 결산 정기주총에서 이사 임기 조항이 3년에서 3년 이내로 바뀌고, 주총이 임기를 결정하도록 했다. 소집공고의 제28조 신구대조를 각 회사의 주총 결과에서 해당 안건의 가결 행과 연결했다. 2026년 1·3분기보고서의 정관 변경 이력은 같은 회사의 같은 정기주총 회차·변경일로 대조했다.

| 회사 | 소집공고 · 정관 제28조 변경안 | 2026.03.26 주총 결과 | 2026.05.15 분기보고서 |
|---|---|---|---|
| 종근당 | [20260311003926](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260311003926) | [20260326801137 · 제2-2호](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260326801137) | [20260515002659](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260515002659) |
| 종근당홀딩스 | [20260225003126](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260225003126) | [20260326803185 · 제2호](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260326803185) | [20260515002752](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260515002752) |
| 경보제약 | [20260225004961](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260225004961) | [20260326802440 · 제2호](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260326802440) | [20260515001275](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260515001275) |

종근당 소집공고에서 재무제표와 정관이 별도 안건인 점을 확인했다. 주총 결과 제1호 제목의 괄호 안에는 제2호 의안 문구가 표시됐다. 제2-1호 사업목적 및 제2-2호 이사 임기 행은 각각 가결로 공개됐다. 제3-1호와 제3-2호에서는 실제 가결된 사내이사의 임기 2년과 3년을 별도로 확인했다. 의사록을 통한 정정 필요성은 미확인으로 표시한다. Chrome에서 본문 원문의 제1호 제목을 직접 강조하고 바로 아래 가결 행을 확인했다. [별도 안건의 거래소 소집결의](https://kind.krx.co.kr/external/2026/03/11/000770/20260310000856/91471.htm) · [DART 주총 결과](https://dart.fss.or.kr/report/viewer.do?rcpNo=20260326801137&dcmNo=11181606&eleId=0&offset=0&length=0&dtd=HTML)

개발판에 [정관 변경 사례](http://127.0.0.1:4180/Key-Disclosure-Points/#changes-agm-charter)를 추가했다. 질문에서는 회사·결산기·총회연도·개별 접수·조회일을 구분한다. 결과 공개 전에는 확인한 변경안과 결과 미확인을 보여준다. 접수를 지정하면 그 접수의 자료만 인용한다. 코드 변경 전에 고정한 질문 12개의 필수 원문 행 23개 중 기존 검토 응답은 0개, 보완 후 23개를 직접 인용했다. 기존의 2026년 결산 질문에 2025년 결산 자료가 섞이는 문제도 확인하고 보완했다. 모의 접수나 외부 생성은 사용하지 않았다. 이 결과는 등록한 회차의 원문 대조 평가다.

```powershell
python -X utf8 scripts/agm_charter_evidence.py --cache .local/agm-charter/official --refresh --output .local/agm-charter/rows.json
Get-FileHash src/agm-charter-rows.json, .local/agm-charter/rows.json
node --test tests/disclosure-cutoff.test.mjs
```

15개 뷰어 원문과 12개 접수 메인에 대해 접수·제출회사·본문 목차·뷰어 해시를 검증했다. 네트워크를 사용한 생성과 저장 원문의 오프라인 재생성은 동일한 출력 해시를 만들었다. 고정 평가 질문과 전후 결과는 `.local/agm-agendas-2026-12-12/`에 보관했다.

## 종근당 배곧 부지 취득의 원문

2025년 6월 12일 DART와 KIND 목록에서 종근당 직접 제출 `20250612800223`, `20250612000223`(14:54)과 종근당홀딩스 자회사 제출 `20250612800224`, `20250612000224`(15:01)를 각각 확인했다. 94,884,666,000원은 부지 계약금액이고, 6.50%는 종근당의 2024년 말 연결자산 1,458,764,796,383원 대비 비율이다. 잔금 지급 예정일은 2025년 8월 18일이다. 실제 지급과 이전을 입증하는 별도 원문은 확보하지 못했다. 2026년 시설투자의 투자금액과 분모는 시설투자 접수에서 따로 확인한다. [종근당 DART](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20250612800223) · [홀딩스 DART](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20250612800224)

두 공시의 KIND 접수 목록·공개 시각·뷰어가 가리키는 본문 문서와 DART 행 25개를 대조했다. 검증 스크립트는 같은 발췌가 두 공식 본문의 고정 표 위치에 있는지 확인한다. 기존 운용 목록을 보존하려면 2025년 목록을 별도의 로컬 경로에 저장한다.

```powershell
.\.venv\Scripts\python.exe -X utf8 scripts/scan_dart_review_candidates.py --from 2025-06-12 --through 2025-06-12 --output .local/bay-review/dart.json
.\.venv\Scripts\python.exe -X utf8 scripts/scan_kind_review_candidates.py --from 2025-06-12 --through 2025-06-12 --output .local/bay-review/kind.json
.\.venv\Scripts\python.exe -X utf8 scripts/check_event_kind_rows.py --cache .local/bay-review/kind-originals --refresh
.\scripts\resume-dev.ps1 -Action RestorePublicReview
```

변경 전 고정한 질문 10개의 SHA-256은 `b3b89fd00d39f58588038608eb8500e05543ec890d1567f4f4036761fa579c1b`다. 공개 전날, 별도 자체 취득 근거, 타사, 실제 거래 종결을 함께 점검했다. 0/10에서 10/10으로 늘었다. 사실과 인용·보류는 각각 23/23이며, 근거가 있는 일곱 질문은 상위 5개에 필수 행이 모두 있었다. 답변은 로컬 검색과 원문 발췌로 작성했고 모델 API를 호출하지 않았다. 평가 원본과 결과는 `.local/six-hour-qa-2026-12-13/`에 보관한다.

## 엠파맥스에스정 품목허가의 정정 범위

종근당 직접 제출과 종근당홀딩스의 자회사 제출을 각각 최초·정정으로 묶었다. DART의 판본 목록, 제출회사와 선택 접수, 정정일·참조 제출일을 확인한다. 최초 본문의 `2. 주요내용`과 정정표의 정정 전 열, 정정 본문과 정정 후 열을 각각 대조했다. 2024년 5월 14일 신청, 2025년 4월 7일 식약처 허가, 4월 8일 회사 확인·최초 공개, 4월 9일 내용 정정을 구분한다. `4. 기타 중요사항`의 갈음 문장과 별도 신청 접수 확인도 구분한다. [종근당 최초](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20250408800987) · [종근당 정정](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20250409800753)

KIND의 종근당 최초 접수는 17:53, 정정은 19:46, 홀딩스는 각각 17:58, 19:47이다. 네 접수의 원문 위치 36개를 대조하고, 비교표에서 열린 DART와 KIND 링크 각 6개의 해당 행이 Brave 화면에 들어오는 것을 확인했다. 고정 질문 11개는 변경 전 0개에서 11개로 늘었다. 질문 두 개는 평가기에서 요구하는 조회일 표기를 추가한 후 같은 질문과 채점 항목을 변경 전후에 다시 실행했다. 최종 질문의 SHA-256은 `56a65da0e466d3ef5dc0c8040f4c0f49a12c95079737364470eec53434a8ad65`다. 사실과 인용·보류는 각각 23/23이며 모델 API를 호출하지 않았다.

```powershell
.\.venv\Scripts\python.exe -X utf8 scripts/scan_dart_review_candidates.py --from 2025-04-08 --through 2025-04-09 --output .local/approval-review/dart.json
.\.venv\Scripts\python.exe -X utf8 scripts/scan_kind_review_candidates.py --from 2025-04-08 --through 2025-04-09 --output .local/approval-review/kind.json
.\scripts\resume-dev.ps1 -Action RestorePublicReview
.\.venv\Scripts\python.exe -X utf8 scripts/check_event_kind_rows.py --cache .local/approval-review/kind-originals --refresh
```

## 세 회사의 2024년 결산 감사 전후

2024년의 감사 전 손익구조 공시는 천원 단위, 당해·직전 사업연도, 증감금액, 증감비율을 담고 있다. 이후 양식에는 있는 사업연도 시작·종료일과 흑자·적자 전환 열은 이 양식에 없었다. 제출회사의 자체 공시와 두 건의 자회사 공시를 구별한다. 결산기 연결은 같은 회계범위의 감사보고서 제출액에서 당기·직전 매출액과 영업이익 네 값을 각각 천원 단위로 반올림해 확인했다. 이 연결을 사용해 결산기로 검색하되, 2024년 감사 전 원문에 정확한 기간 날짜가 적혔는지 묻는 경우 미확인으로 표시한다.

| 대상 회사 | 감사 전 당기순이익 | 감사보고서 제출 당기순이익 | 비교 |
|---|---:|---:|---|
| 종근당 연결 | 110,811,755천원 | 111,441,725,001원 | 표시값의 차이 +629,970,001원. [감사 전](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20250203800772) · [감사 후](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20250314801056) |
| 종근당홀딩스 연결 | 40,981,022천원 | 40,294,018,711원 | 표시값의 차이 -687,003,289원. [감사 전](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20250217801181) · [감사 후](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20250318800944) |
| 경보제약 개별 | 4,639,326천원 | 4,639,325,809원 | 천원 반올림 기준 일치. [감사 전](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20250123801015) · [감사 후](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20250318800646) |

홀딩스가 제출한 [종근당 자회사 공시](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20250203800908)와 [경보제약 자회사 공시](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20250123801091)에도 동일 회사의 수치가 기재됐다. DART와 KIND의 5개 제출본과 59개 원문 위치를 대조했다. Brave에서 직접 제출 세 건의 감사 전 DART·KIND와 감사 후 DART 순이익 행을 각각 열었다. 감사보고서가 아직 공개되지 않은 조회일에는 해당 원문을 보류한다.

질문 11개에서 사실과 인용·보류 기준 각각 26/26이다. 근거 질문 9개는 상위 5개에 필요한 원문이 있었다. 홀딩스 자체와 자회사 영업이익의 한 질문은 중복 단위 근거를 줄여 7개에서 5개를 선택한다. 감사보고서 미공개의 검증 문구 한 건은 기존 응답의 동등한 표현으로 맞췄고, 공개일·정답·접수·위치 조건은 유지했다. 평가 자료는 로컬 `.local/six-hour-qa-2026-12-13/legacy-annual-checked-rubric.json`에 보관한다.

## 업무 질문의 독립 묶음과 선택 근거

당일 기능 변경에 쓴 세 사례와 다른 등록 공시를 골랐다. 각 공시를 단위로 묶고 질문·조회일·원문 XPath를 먼저 고정했다. 검색 결과의 상위 후보와 생성에 선택한 원문을 별개로 점검했다. 첫 묶음은 CKD-339, 홀딩스 사채, 경보제약 계약 해지·기업가치 제고·독립이사 공시다. 두 번째 묶음은 세 회사의 배당·의결권과 경보제약 후속 공시, 종근당 첨부 확인을 두루 포함한다.

| 묶음 | 첫 질문 통과 | 첫 사실 | 첫 보류 | 첫 필수 원문 선택 | 수정 후 질문 통과 |
|---|---:|---:|---:|---:|---:|
| 공시 유형 5개, 질문 12개 | 9/12 | 22/22 | 7/7 | 18/22 | 12/12 |
| 배당·후속 공시·첨부, 질문 10개 | 8/10 | 18/19 | 4/4 | 16/18 | 10/10 |

첫 묶음의 세 질문은 필요한 행이 후보 상위 5개에 있었으나, 질문 표현과 행의 연결이 달라 최종 선택에서 빠졌다. 두 번째는 주총 확정을 묻는 배당 질문에서 승인 근거가 빠졌고, 경보제약 공시에서 검찰 절차와 판결을 함께 물었을 때 공소 제기 근거가 빠졌다. 사실과 보류를 뒷받침하는 출처 조건은 첫 묶음 29/29, 두 번째 22/23이다. 다른 회사나 공개일 이후 판본을 인용한 건은 두 묶음 모두 0건이었다. 같은 묶음에서 수정을 재검증했으므로 독립 표본 인수 판정은 남았다. 평가 원문과 결과는 로컬 `.local/six-hour-qa-2026-12-13/`에 있다.

## 종근당 배곧 공시의 공개 순서

2025년 2월 28일 최초 해명은 우선협상대상자 선정 사실과 투자규모·시기 미확정을 기재했다. 6월 10일 공시는 양해각서 체결과 전체 규모, 토지매매계약 예정을 공개했다. 6월 12일에는 부지 취득 결정과 별도 해명이 나왔다. 12월 11일 후속 해명에서 6월 20일 계약 체결을 밝혔다. 8월 18일 표기는 6월 공시에서 잔금 예정일, 12월 공시에서 잔금일이다. 실제 지급과 소유권 이전 확인에는 추가 근거가 필요하다. [첫 해명](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20250228800892) · [양해각서](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20250610800576) · [계약 체결 확인](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20251211800186)

2026년 6월 10일 해명은 시설투자 계획을 확정할 때 공시하겠다고 기록했다. 6월 11일 공시의 392,500,000,000원과 자기자본 대비 39.00%는 시설투자의 금액과 비율이다. 부지 취득 공시의 계약가와 자산총액 대비 비율은 같은 사례의 다른 행에서 확인한다. [2026년 해명](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260610800422) · [시설투자](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260611800406)

관련 공시 표에서 회사가 연결한 접수번호를 검증한다. 여섯 해명 공시의 DART·KIND 원문 35곳과 거래소 게시 시각을 대조했다. 고정 질문 10개는 2/10에서 10/10으로 늘었다. 사실과 인용·보류는 각각 21/21이며 근거가 있는 8개 질문의 필수 행이 상위 5개에 있었다. Brave에서 계약 공개 전후, 시설투자 공개 전후, 새로고침과 잘못된 날짜를 점검했다. KIND 계약 행이 실제 열렸고, 같은 시점 DART 링크의 연결은 중단됐다.

`.\scripts\resume-dev.ps1 -Action RestorePublicReview`는 고정한 해시와 일치한 원문을 재사용한다. 조회 도중 오류가 나면 실패한 접수를 보여주고 이미 받은 검증 파일을 보관한다. 모든 위치가 일치할 때 검색 인덱스를 준비한다. `.\.venv\Scripts\python.exe -X utf8 scripts/check_event_kind_rows.py --cache .local/bay-review/kind-originals --refresh`로 거래소 확인을 재실행한다. 평가는 로컬 `.local/six-hour-qa-2026-12-13/bay-timeline-frozen.json`에 있다.

## 인수 판정용 별도 공시 묶음

수정에 사용한 22개 질문과 별도로, 2025년 결산의 세 회사 감사보고서 제출, 2024년 종근당 사업보고서 자본변동표, 경보제약 영업정지의 3분기 후속 기재를 묶었다. 세 묶음에서 새 질문 9개와 맞아야 할 행·공개일·보류를 먼저 고정했다. 질문 파일 SHA-256은 `33496c9807b926652adf7bec905022b628e58cfdb4ef1da11d49eaea9a28de0f`다. 첫 실행이 9/9로 통과했고 이후 채점 조건이나 질문을 바꾸지 않았다.

사실 10/10, 보류 5/5, 각 사실의 출처 위치 10/10이다. 근거 질문 5개에서 상위 5개와 실제 선택에 필수 행이 모두 있었다. 원문이 없거나 범위가 다른 4개 질문은 행을 선택하지 않았다. 다른 회사나 공개일 이후 접수 인용은 없었다. 따뜻한 로컬 서버의 검색 p95는 업무 공시 15ms, 정정 62ms다. 외부 모델 API 사용은 0회다. 결과는 등록하고 검증한 공시의 인수 표본에 적용한다. 평가 자료는 로컬 `.local/six-hour-qa-2026-12-13/acceptance-reserve-frozen.json`에 있다.

## KIND 접수번호로 원문 고정

공식 후보 목록에서 찾은 KIND 접수·공개 시각, 해당 뷰어의 선택 문서와 원문 해시, 같은 DART 공시의 해시·행 위치가 검증된 경우만 연결한다. 공시 질문에서 KIND가 지정되면 먼저 해당 기관의 행을 열고 DART 행도 함께 제공한다. 두 번호가 함께 있으면 같은 접수로 묶는다. 질문의 회사와 조회일 필터는 그대로 적용한다. 알려지지 않은 번호를 숫자 패턴으로 연결하지 않는다.

배곧 부지·계약, 엠파맥스에스정 정정, 홀딩스 결산의 질문 10개는 변경 전 3개에서 10개가 통과했다. 사실·인용·보류 조건 각 29/29이고, 공개 전·타사·미등록 번호 세 질문은 근거를 선택하지 않았다. Brave에서 KIND `20250409000753` 원문을 클릭해 `3. 정정사유` 행이 보이는 것을 확인했다. [KIND 정정 원문](https://kind.krx.co.kr/external/2025/04/09/000753/20250409001902/92008.htm)

## 배곧과 결산의 유료 GPT 웹 비교

개발판 `d870c61`과 기존 ChatGPT Pro의 Latest·High 웹 검색을 실제 첫 답변으로 비교했다. 배곧 두 시점, 세 회사의 결산, 엠파맥스에스정의 정정으로 질문 6개와 기준일을 먼저 고정했다. 두 시스템에 같은 질문만 입력했다. 유료 GPT에는 접수번호, 원본, 발췌, 정답을 주지 않았다. 평가 파일은 `.local/six-hour-qa-2026-12-13/paid-public-web-frozen.json`, SHA-256은 `884fb0fd383f797da9aec335a71791d7f4728212a288bdfe923e0c210ec350ad`이다.

| 채점 항목 | 유료 GPT 웹 검색 | 개발판 첫 답변 |
| --- | ---: | ---: |
| 확인한 사실과 계산 | 14/14 | 14/14 |
| 증빙이 부족한 항목의 판단 보류 | 4/4 | 4/4 |
| 질문과 동일한 제출회사·공시 판본의 공식 접수를 제시 | 9/12 | 12/12 |
| 해당 공식 본문의 행·문단을 직접 연결 | 2/12 | 12/12 |
| 조회일 이후 공시를 답변에 표시 | 1건 | 0건 |

사실 점수에는 같은 값을 확인한 다른 공식 공시도 인정했다. 출처 점수는 요청한 회사가 제출한 판본을 기준으로 집계했다. 유료 GPT는 경보제약의 금액에 홀딩스의 자회사 공시와 경보제약 사업보고서를 사용했다. 품목허가에서 종근당 DART 접수를 제시하고 원문 행 링크는 홀딩스 제출본을 사용했다. 배곧 12월 11일 해명의 두 KIND 링크는 계약일과 잔금일이 보이는 본문으로 열렸다. 12월 10일 기준의 답에서는 다음 날 자료임을 표시하고 참고로 제공했다. 이 참고는 사실 판단에는 반영하지 않았고 날짜 범위에는 표시 건수로 기록했다. [12월 11일 해명 KIND 원문](https://kind.krx.co.kr/external/2025/12/11/000186/20251210000440/91961.htm)

유료 GPT는 11월 14일 15:38에 공개된 종근당 3분기보고서에 8월 18일 토지 취득을 완료했다고 기재한 문단도 찾았다. 이 발견은 질문이 지정한 12월 11일 해명 원문의 12개 출처 점수와 별도로 기록했다. 거래소 목록의 회사·종목코드·접수와 선택 원문, 본문 해시, 문단 위치를 확인했다. 회사가 공시한 완료일을 별도로 인용하고 실제 잔금 지급 및 등기 자료는 미확인으로 표시한다. 종근당 DART 분기보고서 접수 `20251114001538`은 확인했으며 해당 절의 실시간 본문 재확인은 DART 연결이 종료돼 보류됐다. KIND 근거는 미검증 DART 판본과 자동으로 연결하지 않는다. [KIND의 취득 완료 문단](https://kind.krx.co.kr/external/2025/11/14/001655/20251114003694/11013.htm#:~:text=2025%EB%85%84%2008%EC%9B%94%2018%EC%9D%BC%20%ED%86%A0%EC%A7%80%20%EC%B7%A8%EB%93%9D%20%EC%99%84%EB%A3%8C)

보완 뒤 새 질문은 3/8에서 8/8로 개선됐다. 사실과 인용·보류 조건은 각각 11/11, 네 근거 질문은 모두 상위 5개에 필요한 문단이 있었고 범위를 벗어난 네 질문의 선택 문단은 0개였다. 기존 비교 질문 6개도 다시 통과했다. Brave에서 조회일을 바꾸고 실제 공식 문단이 화면에 정렬되는 것과 검색 패널의 선택 근거를 확인했다. `node scripts/evaluate-public-review.mjs .local/six-hour-qa-2026-12-13/bay-acquisition-progress-frozen.json 4188`로 보완 결과를 재실행한다. 별도 모델 API는 호출하지 않았다.

## 세 회사 공개 공시 추가 네 질문의 유료 GPT 비교

기존 ChatGPT Pro의 새 임시 대화에서 Latest·High와 웹 검색을 선택했다. 경보제약 집행정지, 종근당 자기주식 신탁, 홀딩스 회사채 사용 내역, 경보제약 정책자금의 네 질문과 각 기준일을 먼저 고정했다. 개발판과 유료 GPT에 같은 질문을 입력했고 유료 GPT에는 질문만 제공했다. 값이 같은 경우 다른 공식 판본도 허용했다. `paid-current-four/frozen.json`에서 사실 조건 12개와 보류 조건 5개를 사전에 등록했다.

| 채점 항목 | 유료 GPT 웹 검색 | 개발판 |
| --- | ---: | ---: |
| 사실과 계산 | 12/12 | 12/12 |
| 증빙 부족 항목의 판단 보류 | 5/5 | 5/5 |
| 값을 확인할 수 있는 공식 접수 또는 공지 식별 | 12/12 | 12/12 |
| 공식 원문에서 해당 행이나 문단으로 바로 이동하는 링크 | 1/12 | 12/12 |

유료 GPT는 DART 접수를 별도로 제시하고, 값의 근거로 재게시 본문에 연결했다. 병원협회 안내는 공식 공지 표지로 연결했다. 금융위 투자 406억원 링크는 Brave에서 해당 문단까지 이동했다. 같은 문단의 200억원 링크는 공식 페이지는 열렸으나 해당 위치로 이동하지 않았다. 개발판은 DART의 표·주석과 금융위 및 병원협회의 해당 문단을 확인한 주소로 연결했다. 이 결과는 두 시스템의 원문 접근 방식과 네 질문에 대한 측정이다. 유료 GPT의 API 비용 및 두 경로의 통제된 응답시간 비교는 미측정이다. [병원협회 공지](https://www.kha.or.kr/kha_home/notice_list.do?articleNo=47617&mode=view) · [금융위원회 보도자료](https://www.fsc.go.kr/no010101/87609)

개발판 재실행은 `node scripts/evaluate-public-review.mjs .local/six-hour-qa-2026-12-13/paid-current-four/frozen.json 4188`을 사용한다. 이 고정 채점은 로컬 검토 답변의 출처 위치와 사실을 비교한다. 유료 GPT의 개별 링크 클릭과 판본 식별은 수동으로 채점했다.

## 종근당 무상증자의 권배락과 실제 주식 발행

회사는 2024년 12월 16일 보통주 628,360주와 1주당 0.05주 배정을 결정했다. 신주배정기준일과 신주의 배당기산일은 각각 2025년 1월 1일이다. 같은 날 오후 5시 34분 KIND 기준일 공시는 무상증자 권리주주 확정을 설정사유로 적었고 명의개서정지기간은 1월 2일부터 8일까지였다. 회사 결정에 적힌 신주배정권 없는 자기주식은 607,202주이고 단수주 현금 지급은 예정 사항이다. [DART 무상증자 결정](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20241216000316) · [KIND 권리주주 기준일 공시](https://kind.krx.co.kr/external/2024/12/16/001795/20241210001820/68201.htm)

거래소는 12월 26일 권배락 기준가격 89,700원, 적용일 12월 27일을 안내했다. 1월 17일 추가상장 공지는 보통주 628,360주, 발행일 1월 1일, 상장일 1월 22일을 기재했다. 1월 16일까지는 회사의 상장 예정일만 대조한다. 실제 시초가와 시장 거래는 미확인으로 표시한다. [KIND 권배락 적용일](https://kind.krx.co.kr/external/2024/12/26/000590/20241226002033/99302.htm#:~:text=2024%2D12%2D27) · [KIND 추가상장 공지](https://kind.krx.co.kr/external/2025/01/17/000088/20250117000297/68154.htm)

2024년 사업보고서에 결산말 발행주식총수 13,174,420주와 결산 이후 발행한 신주 628,360주가 다른 절에 나온다. 5월 15일 분기보고서는 3월 31일 발행주식총수 13,802,780주와 해당 무상증자에 따른 단주 매입 12,805주를 기재했다. 개별 주주의 단주대금 지급일은 미확인이다. [DART 사업보고서](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20250318001450) · [DART 분기보고서](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20250515001363)

공식 목록에서 회사·공개일·접수번호, 선택 원문의 해시, 발행주식총수 열의 기간·단위를 재현했다. 거래소 추가상장의 원문은 `pre` 문단 하나에 날짜와 수량이 있어 각각의 문구를 인용한다. Brave에서 1월 16일과 17일, 5월 14일과 15일을 각각 열었고, 결정·권배락·추가상장·분기보고서의 다섯 원문 위치를 열었다.

고정 질문 9개가 0/9에서 9/9로 개선됐다. 사실과 보류 19/19, 인용 13/13이며, 근거가 있는 여섯 질문은 모두 상위 5개에 전체 근거가 있었다. 나머지 세 질문은 선택 근거가 0개였다. 이 로컬 검색 9건의 p95는 19ms였고 모델 API 호출은 0회였다. 지정 접수와 별도 배당 기준일 접수의 혼입을 검사한 추가 네 질문도 통과했다. Brave에서 무상증자 결정의 지정 KIND 행과 DART·KIND의 권리주주 설정사유 행을 각각 열었다. `node scripts/evaluate-public-review.mjs .local/six-hour-qa-2026-12-13/ckd-bonus/frozen.json 4188`은 검증 PC의 평가를 재실행한다.

`python -X utf8 scripts/prepare_public_event_evidence.py --cache .local/event-search/official --restore --expected src/public-disclosure-events.json --output .local/event-search/verified.json`으로 74건의 업무 공시·677행을 재생성한다.

## 경보제약과 홀딩스의 공급계약 체결과 해지

KIND의 회사별 공시 목록과 선택 문서를 대조했다. 체결은 2022년 10월 25일 경보제약 13:10, 홀딩스 13:15였다. 해지는 2026년 4월 10일 경보제약 15:49, 홀딩스 15:50였다. 두 해지 원문의 관련공시 링크가 동일한 경보제약 체결 공시를 가리킨다. 홀딩스의 체결본은 자회사 표기, 거래상대, 최종서명일, 계약기간, 환율과 계약금액을 경보제약 체결본과 대조했다. 먼저 실제 KIND 원문을 검증하고 DART 연결이 돌아온 뒤 두 제출회사의 대응 체결 원문도 대조했다. [두 기관의 접수](#kind와-dart에서-확인한-같은-판본)

| 제출회사 | 2022년 체결 금액 | 2026년 해지 금액 |
| --- | --- | --- |
| 경보제약 | [10,810,415,000원](https://kind.krx.co.kr/external/2022/10/25/000193/20221025000554/91370.htm#:~:text=%EA%B3%84%EC%95%BD%EA%B8%88%EC%95%A1%28%EC%9B%90%29,10%2C810%2C415%2C000) | [8,870,081,266원](https://kind.krx.co.kr/external/2026/04/10/000707/20260331008539/91371.htm#:~:text=%ED%95%B4%EC%A7%80%EA%B8%88%EC%95%A1%28%EC%9B%90%29,8%2C870%2C081%2C266) |
| 종근당홀딩스 | [10,810,415,000원](https://kind.krx.co.kr/external/2022/10/25/000196/20221025000563/91370.htm#:~:text=%EA%B3%84%EC%95%BD%EA%B8%88%EC%95%A1%28%EC%9B%90%29,10%2C810%2C415%2C000) | [8,870,081,266원](https://kind.krx.co.kr/external/2026/04/10/000731/20260410001738/91371.htm#:~:text=%ED%95%B4%EC%A7%80%EA%B8%88%EC%95%A1%28%EC%9B%90%29,8%2C870%2C081%2C266) |

체결 공시는 USD 7,525,000과 적용 환율 1,436.60을 기재했다. 당시 회사는 연간 주문수량에 따라 계약금액이 늘어날 수 있다고 설명했다. 해지 공시는 미이행 잔액에 최초 환율을 적용하고 계약 해지 공문 접수일을 해지일자로 적었다. 별도 수금 자료·이행 내역·배상·확정 손실은 확인하지 못했다.

변경 전 1/13에서 13/13을 통과했다. 사실과 인용·보류 조건은 각 27/27이다. 회사 두 곳을 함께 묻는 경우 각 제출본을 보여준다. 홀딩스가 낸 자회사 공시를 물으면 홀딩스 원문을 선택하고, 지정 번호는 다른 판본으로 바꾸지 않는다. 해지 공시 전에 조회한 경우 체결 원문과 해지 미확인을 표시한다. Brave에서 두 시점의 화면과 네 금액 행을 열었다. `node scripts/evaluate-public-review.mjs .local/six-hour-qa-2026-12-13/supply-contract-frozen.json 4188`로 다시 검증한다. 로컬 검색과 구조화 답변에 별도 모델 API 호출은 없었다.

## 홀딩스 감사보고서 제출의 정정 갈음

종근당홀딩스의 2025년 2월 17일 손익구조 변경 공시는 회사가 작성한 결산자료의 수치가 외부감사에 따라 달라질 수 있다고 기재했다. 3월 18일 감사보고서 제출의 기타 투자판단 사항은 해당 공시의 정정을 갈음한다고 밝혔다. 같은 보고서의 관련공시 행에 실제 2월 17일 접수 링크가 있다. 각각 DART 접수 `20250217801181`과 `20250318800944`, KIND 공개 17:52 및 16:26을 사용한다. [2월 17일 KIND 원문](https://kind.krx.co.kr/external/2025/02/17/001181/20250210004200/91443.htm) · [3월 18일 KIND 원문](https://kind.krx.co.kr/external/2025/03/18/000944/20250318004253/91567.htm#:~:text=%EA%B3%B5%EC%8B%9C%EC%9D%98%20%EC%A0%95%EC%A0%95%EC%9D%84%20%EA%B0%88%EC%9D%8C%ED%95%A9%EB%8B%88%EB%8B%A4.)

갈음 판단에는 동일 회사·결산기의 공개 날짜와 보고서가 직접 연결한 접수를 확인한다. 2024년 연결 순이익은 감사 전 40,981,022천원, 감사보고서 제출액은 40,294,018,711원이었다. 원 단위로 환산한 표시값 차이는 -687,003,289원이다. 차이가 난 구체적 사유와 별도로 제출된 정정 접수는 미확인이다. 다른 회사의 결산에 이 사례를 적용하지 않는다. 당시 게시물에 공개된 순서대로 두 판본을 표시하며, 접수를 하나만 지정한 경우 그 판본의 문장과 행만 인용한다.

업무 질문 10개에서 변경 전 2개, 변경 후 10개를 통과했다. 사실과 인용·보류는 각 22/22다. Brave에서 3월 17일과 18일을 바꾸고 KIND의 갈음 문장과 관련공시 행이 각각 화면에서 열리는 것을 확인했다. `node scripts/evaluate-public-review.mjs .local/six-hour-qa-2026-12-13/hold-audit-replacement-frozen.json 4188`로 재검증한다.

## 홀딩스 회사채의 모집금액 증액과 발행실적

종근당홀딩스 제4-1회·제4-2회 회사채의 공시를 거래소 목록, 선택 문서와 원문 해시로 확인했다. 앞선 세 판본을 KIND로 읽고, 뒤의 확정 금리와 발행실적은 DART와 KIND를 대조했다. 두 기관의 신고서 계열 목록에서도 같은 일자의 구분을 확인했다.

| 공개 시점 | 실제 공시 내용 |
| --- | --- |
| 6월 19일 17:04 | 두 회차 각 300억원 모집 예정과 이자율 공란. [최초 신고서 KIND](https://kind.krx.co.kr/external/2026/06/19/000945/20260619001885/10002.htm) |
| 6월 25일 17:12 | 수요예측 결과에 따른 기재정정. 모집총액 600억원에서 770억원으로 변경. [기재정정 KIND](https://kind.krx.co.kr/external/2026/06/25/000783/20260625001881/10002.htm) |
| 6월 25일 17:16 | 제4-1회 320억원과 제4-2회 450억원을 기재. 두 이자율 칸은 공란 표기. [조건 확정 KIND](https://kind.krx.co.kr/external/2026/06/25/000797/20260625001945/10002.htm) |
| 6월 30일 17:24 | 기준금리 확정에 따라 제4-1회 4.590%, 제4-2회 4.754% 기재. [금리 확정 KIND](https://kind.krx.co.kr/external/2026/06/30/001440/20260630002716/10002.htm) |
| 7월 1일 16:32 | 발행실적 보고는 320억원과 450억원, 두 회차 납입기일 7월 1일을 기재. 거래소의 실제 상장 확인은 미확인. [발행실적 KIND](https://kind.krx.co.kr/external/2026/07/01/000798/20260701002081/10800.htm) |

반복되는 값이 나온 KIND 전체 문서는 증거 행의 XPath와 화면을 움직이는 인접 위치를 함께 기록한다. 최초본의 두 모집금액·이자율과 실적보고서의 두 납입기일은 Brave에서 해당 행이 화면에 들어오는 것을 확인했다. 증액된 판본의 공란은 회차와 금액이 일치하는 표 행을 연결했다. 개발판 고정 질문은 2/11에서 11/11로 개선됐다. 사실과 인용·보류 각 22/22, 유료 모델 API 호출 0회다. `node scripts/evaluate-public-review.mjs .local/six-hour-qa-2026-12-13/hold-bond-frozen.json 4188`로 재검증한다.

## KIND와 DART에서 확인한 같은 판본

DART가 다시 응답한 뒤 KIND로 먼저 검증한 여섯 접수의 대응 DART 원문을 확인했다. 제출회사와 공개일, DART 접수의 선택 본문, 절의 원문 해시, KIND 근거와 같은 행·문단의 텍스트를 각각 대조했다. 기존 KIND 접수와 검색 ID는 보존하고 같은 사실을 제공하는 DART 위치를 함께 저장한다.

| 공시 | KIND 접수 | DART 접수 | 행·문단 |
| --- | --- | --- | ---: |
| 종근당 2025년 3분기보고서 배곧 기재 | 20251114001655 | [20251114001538](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20251114001538) | 2 |
| 경보제약 공급계약 체결 | 20221025000193 | [20221025800193](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20221025800193) | 7 |
| 홀딩스의 경보제약 계약 체결 공시 | 20221025000196 | [20221025800196](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20221025800196) | 8 |
| 홀딩스 회사채 최초 | 20260619000945 | [20260619000632](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260619000632) | 5 |
| 홀딩스 6월 25일 17:12 정정 | 20260625000783 | [20260625000581](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260625000581) | 2 |
| 홀딩스 6월 25일 17:16 조건 확정 | 20260625000797 | [20260625000593](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260625000593) | 5 |

공시 질문에서 DART 접수를 지정할 때 해당 DART 본문을 첫 인용으로 사용하고 KIND도 함께 제공한다. 검색 결과의 원문 위치는 요청 기관을 기준으로 표시한다. 기준일 이전 또는 다른 회사의 문서는 보류한다. 고정한 8문항은 2/8에서 8/8, 사실·인용·보류 각 8/8이었다. Brave에서 종근당 취득 완료 문단, 경보제약 최초 계약금액, 홀딩스의 17:16 이자율 공란을 실제 DART 원문에서 열었다. `node scripts/evaluate-public-review.mjs .local/six-hour-qa-2026-12-13/kind-dart-recovered-frozen.json 4188`로 재실행한다.

## 공개 공시 사례의 담당자 검토 기록

개발판의 배곧, 공급계약, 감사보고서와 회사채 사례에서 조회일까지 공개된 접수를 선택한다. 같은 날 두 제출회사나 두 정정은 각각의 접수와 공개 시각으로 구분한다. 현재 선택한 공시의 원문 행과 두 기관에서 확인한 주소를 검토표에 기록한다. 검토 메모는 접수·조회일·근거 지문을 기준으로 브라우저에 저장한다. 다른 조회일이나 접수에 자동 적용하지 않는다. 같은 조회 범위의 근거가 갱신되면 이전 기록을 열 수 있다.

Brave에서 경보제약 해지 확인 기록을 남긴 뒤 같은 날의 홀딩스 접수와 전날 사례를 열고 새로고침했다. 개인 메모의 기본 미포함과 명시적 포함, 공시 접수·위치·SHA-256, 390px 입력 폭을 확인했다. Windows가 잠겨 내려받은 파일 자체는 미확인이다. `node --test tests/public-case-record.test.mjs`로 서로 다른 범위의 메모 혼용, 위조된 근거 지문, Markdown의 메모 구분을 확인한다. 미리보기 빌드에 기록 기능이 포함되며 운영 공개 번들의 차이를 별도 확인했다.

## 실제 합병 공시 원문 대조

4176번 개발판의 **실제 합병 공시와 정정 사례**에서 본문 항목, 첨부 선택 목록, 정정표, 감독당국의 명령을 확인한다. 사례는 관찰 자료이며 승인 점수에 합산하지 않는다. 화면에는 관련 사실의 요약과 DART 원문 위치만 포함하고, 원본 HTML이나 PDF를 Git에 복제하지 않는다.

| 공시 | 확인한 근거 | 정정 검토에 사용할 기준 |
|---|---|---|
| 메디포스트·이뮤니크 | 12.7 본문에 산정 방식과 외부평가를 기재했다. 평가의견서와 이사회 의견서를 각각 첨부했고, 12.8에는 날인 계약서를 붙였다. [최초본](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261207000380) · [첨부정정](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261208000352) | 첨부만 달라진 경우 수정 항목과 날인본을 확인한다. 외부평가와 이사회 의견서를 계약서 판본과 별도로 검증한다. |
| 카카오·카카오인베스트먼트 | 전량 보유와 미발행을 밝혀 종전 외부평가 예외를 적용했고, 최초본은 이사회 의견서를 첨부했다. 12.8 정정표에서 합병기일을 2027.2.1에서 3.1로 변경했다. [8.21 최초본](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260821000052) · [12.8 정정본](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261208000125) | 본문의 이사회 결의일과 변경계약일·접수일을 각각 확인한다. 이사회 의견서의 첨부는 외부평가 미해당과 구별해 확인한다. |
| HLB생명과학·HLB | 11.19 본문의 6번 항목에서 자발적 외부평가를 설명하고 18번으로 연결했다. 12.8 정정명령은 중요 누락 또는 허위 기재를 확인하되 구체적인 대상 항목을 열거하지 않았다. [최초본](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261119000371) · [정정명령](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261208100012) | 실제 명령은 우선순위를 높인다. 명령문에서 특정하지 않은 누락 내용을 추정해 수정안으로 올리지 않는다. |

11.13 작성기준은 위에 나열한 종전 공시를 검토할 때 사용한다. 12.9 이후 대상 거래에는 12.9 작성기준·별지 및 금융위 고시 제2026-50호를 참조한다. [종전 금감원 작성기준](https://dart.fss.or.kr/info/selectGuide.do?seqno=452) · [개정 금감원 작성기준과 별지](https://dart.fss.or.kr/info/selectGuide.do?seqno=453) · [금융위 확정 고시](https://www.fsc.go.kr/po040200/88327)

### 12월 9일 회사합병 결정 본문과 첨부

상장협 공문 26-780과 전달된 요약·본문·대비표를 금감원 공개 자료와 대조했다. 원문 위치의 페이지는 공식 PDF 물리 페이지다.

| 확인 항목 | 작성 위치 |
|---|---|
| 공정가액과 합병비율 | 제38-44호 5번, PDF 558쪽과 주6~7 PDF 562쪽. 당사회사별 고려 가치, 산정 기준일, 방법과 가정, 미반영 사유를 기재한다. |
| 외부평가와 면제 | 6번 PDF 558쪽·주9 PDF 562쪽. 평가를 받지 않은 경우 근거 및 사유를 적는다. 평가보고서의 주요 가정 및 평가 어려움과 한계는 작성기준 제12-2-6조에 따라 확인한다. |
| 매수가격 외부평가 | 13번 PDF 559쪽·주12 PDF 562쪽. 합병가액 평가와 구분해 주식매수청구권 매수가격 평가를 확인한다. |
| 이사회와 이해관계 | 14번 PDF 559–560쪽과 15번 PDF 560쪽. 제9호 증권신고서 및 제18호 소액공모공시서류는 각 제1부 Ⅸ·Ⅹ(PDF 177·326쪽)에 기재한다. 두 서류 모두 미제출하는 합병은 제38-44호 상세기재(PDF 561쪽)를 확인한다. |
| 별도 첨부 | 이사회 의견서 제1-3호 PDF 49–50쪽, 계열 거래에서 외부평가 수행 시 감사·감사위원회 선정 의견서 제1-4호 PDF 51–52쪽, 해당 외부평가보고서를 제출하는 증권신고서와 주요사항보고서에 대조한다. |

공시 후보는 `py -3.13 scripts/merger_filing_scan.py --date 2026-12-09`로 조회한다. 입력은 접수일이며 이사회 결의일은 원문에서 확인한다. 2026.12.9 오전 9시 50분의 당일 조회에서 대상 보고서가 0건이었다. 직전 영업일의 주요사항보고서·합병 등 증권신고서·소액공모 접수에서는 합병 제목 7건(12.7)과 5건(12.8)을 찾았다. 동일 거래의 복수 판본이 포함될 수 있다.

## 세 회사의 소집공고와 전자주총 준비

2026년 3월 26일 정기주총의 종근당 제13기, 홀딩스 제71기, 경보제약 제39기 소집공고를 확인했다. 각 공고는 사전 전자투표와 전자위임장을 3월 16일 오전 9시부터 25일 오후 5시까지 받는다고 안내했다. DART 행사기간의 XPath는 접수 `20260311003926`의 `/html/body/p[22]`, `20260225003126`의 `/html/body/p[16]`, `20260225004961`의 `/html/body/p[30]`이다. Brave에서 각 기간 링크를 열고 해당 문단이 화면에 표시되는 것을 확인했다. [종근당 소집공고](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260311003926) · [홀딩스 소집공고](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260225003126) · [경보제약 소집공고](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260225004961)

화면의 기존 공고 옆에는 병행 개최 사실과 출석 방법, 시행령의 소집통지 여섯 항목을 표시한다. 사전신청이나 질의·발언 횟수와 시간을 정하는 경우에 따른 기재 조건도 표시한다. 조회일 2026년 7월 21일부터 최종 시행령, 11월 25일부터 법무부의 공지·실무 예시와 첫 회의 시나리오를 확인할 수 있다. 향후 실제 개최 방식과 소집공고의 기재는 회사 원문이 확인될 때 판단한다. [법무부 11월 25일 가이드 배포](https://www.moj.go.kr/bbs/moj/495/612621/artclView.do) · [상법 제542조의14 제5항](https://www.law.go.kr/법령/상법/제542조의14) · [상법 시행령 제42조의5](<https://www.law.go.kr/법령/상법 시행령/(20270101,36511,20260721)/제42조의5>) · [법무부 가이드 PDF 23쪽](https://www.moj.go.kr/bbs/moj/495/502356/download.do#page=23)

`.venv\Scripts\python.exe -X utf8 scripts/agm_meeting_notice.py --refresh --cache .local/agm-meeting-notice --output .local/agm-meeting-notice.json`으로 검증한다. DART의 본문과 메인 6건을 빈 캐시에 받아 회사·기간·구역과 해시를 대조했다. 출력 SHA-256은 `eeb35f4c25c21c00c1876c637628ccb1382fdd3dc9aecbd7cc259c537fb69668`로 저장된 근거와 같다. 고정 질문 11개의 SHA-256 `21fb030586eb824896249b9f99703f8d29661eb3957eac138ef11bacc2f89d8d`에서 종전 1/11, 변경 후 11/11이다. 사실 38/38, 원문과 보류의 출처 조건 35/35, 외부 모델 호출 0건을 확인했다.

## 홀딩스 회사채의 예탁결제원 상장 기록

한국예탁결제원 채권종목상세의 종근당홀딩스 제4-1회 `KR6001631G77`와 제4-2회 `KR6001632G76`는 모두 상장일을 `2026/07/02`로 기록한다. 회사·발행일·발행금액·만기가 7월 1일 발행실적보고서와 일치한다. 두 종목의 상장일 행은 `/html/body/div[2]/section[3]/table/tbody/tr[12]`다. Brave에서 링크를 눌러 두 원문 행이 보이는 것을 확인했다. 한국거래소의 상장채권 상세검색은 로그인 화면으로 연결된다. 별도 거래소 원문과 예탁결제원 기록의 당시 공개 시각은 미확인이다. 발행금리는 회사의 발행조건확정 원문으로 대조한다. [예탁결제원 제4-1회](https://m.seibro.or.kr/cnts/bond/selectDetailSearch.do?InOrdSel=all&txt_code=KR6001631G77&txt_sch=%EC%A2%85%EA%B7%BC%EB%8B%B9%ED%99%80%EB%94%A9%EC%8A%A44-1#:~:text=%EC%83%81%EC%9E%A5%EC%9D%BC,2026%2F07%2F02) · [예탁결제원 제4-2회](https://m.seibro.or.kr/cnts/bond/selectDetailSearch.do?InOrdSel=all&txt_code=KR6001632G76&txt_sch=%EC%A2%85%EA%B7%BC%EB%8B%B9%ED%99%80%EB%94%A9%EC%8A%A44-2#:~:text=%EC%83%81%EC%9E%A5%EC%9D%BC,2026%2F07%2F02) · [DART 발행실적보고서](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260701000582)

상장일은 해당 사건의 날짜로 사용한다. 조회 기준일이 앞서면 당시 발행실적보고서의 예정 날짜만 확인한다. 접수번호로 고정한 공시에서는 지정 원문을 보여준다. 표준코드로 지정하면 해당 종목만 대조하고, 발행회사나 회차가 맞지 않으면 미확인으로 처리한다. 이 구조화 조회는 DART·KIND 공시 검색 후보와 함께 표시하며 종목코드를 공시 접수번호로 사용하지 않는다.

`.venv\Scripts\python.exe -X utf8 scripts/hold_bond_registry.py --refresh --cache .local/hold-bond-registry --output .local/hold-bond-registry.json`을 실행한다. 두 번 받은 HTML의 원본 SHA-256은 서로 달랐고, 원문 링크·위치·발췌와 종목 식별 정보의 SHA-256은 각각 동일했다. 고정 질문 SHA-256 `302a47e159ead2ecbea580d286671940fdd116db45f5cbce0ffaa6c399094504`의 8문항은 4/8에서 8/8로 개선됐다. 사실과 인용 각 12/12, 동일 질문의 실제 검색 8/8과 외부 모델 호출 0건을 확인했다. 이전 회차의 상장일 보류 질문은 보존하고 현재 증거를 사용하는 회귀 평가본에서 기대값 1개를 갱신했다.

## 답변과 검색 후보에서 지정 접수 유지

질문이 공식 접수번호를 지정하면 검증된 그 기관의 행을 검색 대상에 넣는다. 홀딩스의 증권발행실적보고서에 KIND `20260701000798`을 지정했을 때, 답변과 검색 후보의 공개 시각 16:32, 금액 32,000,000,000원과 납입기일이 같은 KIND 판본에 연결됐다. 브라우저에서 금액 원문 행을 열어 만기 문구와 같은 행에 표시되는 것을 확인했다. 공시의 기존 인덱스 ID와 보존 원본은 유지하고 조회 응답에 표시할 지정 기관의 원문을 함께 전달한다. [KIND 발행실적 원문 행](https://kind.krx.co.kr/external/2026/07/01/000798/20260701002081/10800.htm#:~:text=%EC%9D%BC%EB%B0%98%EC%82%AC%EC%B1%84,2028%EB%85%84%2006%EC%9B%94%2030%EC%9D%BC)

고정 질문 SHA-256 `5cdd36b07df496082cbbd0026dc69929ce6e0b0ecabb7ee829daa5e60ef70c28`의 실제 HTTP 검증에서 5/9에서 9/9로 개선됐다. KIND에서 DART를 연결한 공시와 KIND를 먼저 등록한 공시의 DART 조회, 공개 전 및 타사 차단을 포함했다. 홀딩스 감사보고서의 별도 당기순이익은 DART `20250318800944`에서 검증했다. 이 검증 시점에 대응 KIND `20250318000944`의 같은 행 위치가 등록되지 않았으므로 해당 접수의 답변과 검색에서 값을 보류했다.

## 공개 사례의 이전 조회일 기록

공시 사례 주소는 `asOf`와 `receipt`를 보존한다. 같은 접수의 이전 조회일 기록에서 해당 범위를 열 수 있다. 화면은 현재 저장한 상태와 원문 지문을 확인해 검토표를 만든다. 같은 접수라도 조사 날짜가 다르면 이전 메모는 조회일 링크에서 접근하며 현재 파일에 포함하지 않는다. 같은 브라우저의 다른 탭이 기록을 추가하면 화면에서 기록을 다시 읽으며 입력 중인 메모는 유지한다.

Brave에서 경보제약 직접 제출 `20260410800707`의 2026-04-11 주소를 열고 검토표가 검토 대기와 메모 미포함을 표시함을 확인했다. 이전 검토 링크에서 2026-04-10의 실제 저장된 시험 메모를 재열었다. 4월 9일 같은 접수의 주소에는 미확인 상태를 표시했다. `node --test tests/public-case-record.test.mjs`로 주소와 날짜별 기록 범위를 재검증한다.

## 홀딩스 2024년 감사보고서의 KIND 재무 행

KIND의 2025년 3월 18일 16:26 공식 목록, 접수 뷰어의 선택 문서와 실제 본문을 다시 받아 DART의 감사보고서 제출과 비교했다. 추가 16개 행의 실제 위치가 일치했다. 별도 당기순이익은 11,798,248,796원, 연결 당기순이익은 40,294,018,711원이다. 별도 법인세비용차감전계속사업이익은 13,431,776,337원이다. 앞선 확인에서 대응 위치가 미확인이던 수치들은 이 대조 이후 해당 KIND 접수에서 인용한다. 주주총회 승인 여부는 감사보고서 제출 공시 자체에서 미확인이다. [DART 접수](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20250318800944) · [KIND 별도 순이익](https://kind.krx.co.kr/external/2025/03/18/000944/20250318004253/91567.htm#:~:text=11%2C798%2C248%2C796) · [KIND 연결 순이익](https://kind.krx.co.kr/external/2025/03/18/000944/20250318004253/91567.htm#:~:text=40%2C294%2C018%2C711) · [KIND 별도 세전이익](https://kind.krx.co.kr/external/2025/03/18/000944/20250318004253/91567.htm#:~:text=13%2C431%2C776%2C337)

일부 행은 제목의 기호를 포함한 텍스트 링크에서 문서만 열리고 목표 행이 화면 밖에 있었다. KIND의 고유한 당기 금액으로 링크를 지정한 뒤 Brave에서 별도·연결 당기순이익과 별도 세전이익의 세 행이 각각 보이는 것을 확인했다. 주 인용 위치를 고정한 8문항의 SHA-256은 `ad981b26725ecf4730291e4b36f509904060050feab4543505e610a3c67854ec`다. 그대로 보존한 질문을 이전 클론과 현재 코드에서 비교한 결과 3/8에서 8/8로 개선됐다. `scripts/check_event_kind_rows.py`로 DART와 KIND의 등록된 원문 행을 검증하며 `scripts/evaluate-public-review.mjs`의 출처 조건에 `primary: true`를 쓰면 답변의 주 출처만 평가한다.

## 세 회사의 사례 검토 목록

개발판 `#changes-review-queue`는 배곧, 홀딩스 감사보고서와 회사채, 경보제약·홀딩스 공급계약의 검증된 접수를 목록으로 모은다. 제출회사와 날짜를 적용하고, 현재 기록과 과거 날짜의 기록을 원문 지문과 함께 대조한다. 기록이 없는 접수, 이전 조회일 기록, 근거 재대조, 추가 확인, 원문 대조 완료를 표시한다. 검토 메모 본문은 접수의 검토 화면에서 연다.

Brave에서 경보제약 2026년 4월 11일을 선택해 직접 제출 `20260410800707`의 시험 기록 상태와 2022년 체결 접수의 검토 대기를 확인했다. 4월 12일에는 원래 기록을 열기 위한 4월 11일 링크와 현재 접수 링크가 생겼다. 현재 접수 링크를 통해 4월 12일의 같은 접수가 열렸다. `node --test tests/public-case-record.test.mjs`에서 입력 회사, 공개일과 변경된 근거 상태를 확인한다.
