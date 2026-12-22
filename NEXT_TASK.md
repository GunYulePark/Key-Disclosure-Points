# 다음 작업 — TASK 01

[SK증권 AX 면접용 한 장](INTERVIEW_ONE_PAGER.md)에 집중투표 검토, 공개 시연 주소, 실제 KIND 하이라이트와 [상법 개정 5문항](INTERVIEW_BRIEF.md#새-상법-개정-적용-질문-5개)의 로컬 시험·유료 GPT 비교를 실었다. 질문·정답 위치·첫 답변은 `.local/sk-ax-interview-2026-12-23/`에 보관한다.

- `./scripts/resume-dev.ps1 -Action Intake` 실행 후 개발 프로젝트 회원으로 [공시 챗봇](http://127.0.0.1:8770/#chat)에 들어가 로컬 `commercial-act-questions-only.json`의 5문항을 그대로 실행한다. 실제 활성 배치에서도 대상 KIND 접수는 0/6이다. 첫 응답에서 공식 원문 경로를 호출했는지, 조문·시행일, 원문 위치, 조건부 수정 초안, 실제 조건과 가정 구분을 기록한다. GPT 웹 검색 첫 답변과 채점은 완료했다. 두 결과를 1장본에 함께 반영한 뒤 개선한다.
- 로컬 재현은 `.venv/Scripts/python -X utf8 .local/sk-ax-interview-2026-12-23/commercial-act-loopback.py`로 실행한다. `127.0.0.1:8775`의 시험 로그인만 사용한다. `commercial-act-auth-ui-loopback-baseline.json`의 답변과 `commercial-act-loopback-control.json`의 실조회 대조군을 남겼다. 개선 순서는 회사·법 적용 시점·과거 공시 요청을 함께 식별한 뒤, 중앙 근거가 없을 때 회사·문서 유형·기간으로 공식 원문을 조회하는 경로다. 기존 5개는 회귀 검증으로 남기고 별도 질문으로 개선 결과를 평가한다.

[면접관용 공개 시연](https://gunyulepark.github.io/Key-Disclosure-Points/interview/)은 종근당 집중투표 조항의 검토 메모다. 실제 접수·활성 색인 재검색을 검증하면 자료 검색 단락의 DB 등록 상태를 갱신한다.

## 상법 개정 근거 추적 인수

`./scripts/resume-dev.ps1 -Action Intake`로 실행하고 [상법 개정 근거 추적](http://127.0.0.1:8770/#agm-rag)을 개발 프로젝트 계정으로 연다. 개발판 **공시 변경 사례 → 개정 상법과 종근당 2027년 주총 → 근거 검색·DB 반영**에서도 진입할 수 있다.

- **집중투표** 예시를 실행한다. 활성 배치의 개정 조문·부칙·시행령 및 한세실업 두 접수와, KIND에서 추가 확인한 종근당 `20260601000818`의 집중투표 문단을 대조한다. 조회일이 2026-05-31이면 종근당 해당 판본 원문은 미확인이다.
- 편집자 계정에서 **검토용으로 중앙 접수**를 누르고 접수 기록의 공식 링크·판본·XPath·SHA-256을 연다. 새로고침 후 같은 기록과 질문의 접수 상태를 확인한다. 실제 Auth 계정에서의 저장 인수는 대기다.
- 단일 근거 추가 준비 배치는 `db145ee600e03eb7fe0b445f623b73af248d8af669d5ef1b6ad6c271f1185152`다. `.local/agm-trace-20260601000818/`에 공식 대조와 증분 준비 기록이 있다. 실제 접수 기록 확인 후 배치 부모 ID·중앙 용량·범위를 재확인한다.
- 승인된 새 색인을 게시할 때 자료별 저장 범위와 이전 배치 복구·사용량을 확인한다. 같은 질문에서 해당 판본·원문 위치를 실제 검색한 뒤 **활성 색인 검색됨**을 확인한다. 기존 공개 사이트 배포와 운영 DB 변경은 별도 승인 대상이다.

## 정기주총 시연 — 타사 비교 사례 중앙 검증

[공시 변경 사례의 정기주총 시연](http://127.0.0.1:4174/Key-Disclosure-Points/#changes-ckd-agm-commercial-act)은 `npm run build -- --dev-preview` 후 `npm run preview -- --dev-preview --port=4174`에서 확인한다. 기본 사례로 상법 시행 조문, 종근당 제13기 안건, 한세실업 정관 변경과 실제 가결 행, 조건부 초안을 차례로 연다.

중앙 활성 배치는 `38c6dcb4c501a9428168d4357b622fd9e4ac7730b90a051e513056fa1dfbeb17`다. 인증된 [중앙 공시 근거 검색](http://127.0.0.1:8770/#search)에서 **등록된 타사 사례**, 회사명 **한세실업**, 검색어 **감사위원 분리선출**로 조회한다. 3월 5일과 3월 26일 기준의 소집공고·결과를 각각 열고 해당 원문 행을 확인한다. 법령은 **상법 부칙**에서 조회하거나 챗봇에 `상법 제20991호 부칙 제2조`와 `상법 제21044호 부칙 제2조`를 각각 질문한다.

원문 확인은 `python -X utf8 scripts/check_agm_commercial_act_precedents.py`로 재현한다. 새 배치를 내기 전에는 500 MB 개발 DB 한도와 배치 보존을 재점검한다.

## 우선 인수 — 중앙 근거와 공식 원문 보강

개발 브랜치를 받은 뒤 `./scripts/resume-dev.ps1 -Action Intake`를 실행하고, 출력에서 인증 공시 챗봇을 연다. 이미 실행 중이면 [개발 검토실](http://127.0.0.1:8771/#chat)에서 담당자 계정으로 확인할 수 있다.

- `경보제약이 2024년 2월 26일 KIND에 낸 주주총회소집결의에서 예정 일시, 장소, 현금배당안과 실제 배당 가결 여부를 알려줘.`로 질의한다. 일시·배당안은 **중앙 RAG**, 장소는 **공식 원문 추가 확인**, 실제 가결은 **미확인**이어야 한다. 장소의 **KIND 원문 행**을 직접 연다.
- `2026년 12월 17일 기준 금감원 기업공시서식 작성기준 제8-1-7조의 적용판과 본문·표 원문을 보여줘.`로 조회한다. 공지 453의 시행일과 PDF 194쪽 표·195쪽 작성지침을 보고 **원문 강조 보기**로 확인한다.
- 자기주식보고서 시연 질문에서 **중앙 RAG**의 시행령과 금감원 PDF 94쪽 작성지침을 연다. 제3-4-2조 발췌를 확장한 버전은 12월 20일 중앙 활성 배치에 반영했다.
- 종근당 임원 장외매도 질문을 이어서 실행한다. 규정과 기존 보고서에서 각각 인용을 열고, 2027년 실제 거래일·수량·단가가 미확인인지 확인한다. 가정값은 연구 원문에 포함되지 않는다.

재현 기본 명령은 `npm run check`, `node --test 'tests/*.test.mjs'`, `python -X utf8 -m unittest discover -s tests -q`, `node scripts/build-evidence.mjs`다. 공식 포털을 함께 확인한 로컬 실행 결과는 `.local/official-filing-fallback/`에 보관한다. 다음 독립 비교에는 이번 보강에 쓰지 않은 세 회사의 공시를 고정하고, 최초 답변의 사실·판본·행·미확인과 공식 조회 시간을 기록한다. 담당자 계정의 인증·원문 열기는 실제 환경에서 검증한다. 현재 승인된 개발 DB 접근은 조회에 사용하며, 공식 근거의 중앙 적재와 공개 배포는 기존 승인 범위를 따른다.

## 면접 시연 후의 검증 순서

[면접 설명과 시연](INTERVIEW_BRIEF.md)의 두 사례를 사용한다. 시연 기준은 기관 공지·시행일, 당시 공개한 원문 위치, 수정할 문구, 미확인 조건을 담당자가 재현할 수 있는지다. 장외 양수도에서 지급일과 인도일이 다른 경우는 `가정: 수량 10만주, 단가 5만원, 계약일 2027-01-18, 지급일 2027-01-20, 인도일 2027-01-29`로 확인한다. **공시 검토표 내려받기**를 기본과 **검토표에 가정값 포함**으로 각각 실행해 차이를 확인한다.

중앙 미등록 10건과 중앙 등록 10건의 KIND 첫 답변을 각각 사전 고정해 비교했다. [미등록](INTERVIEW_BRIEF.md#중앙에-미등록된-kind-판본의-첫-답변) · [등록](INTERVIEW_BRIEF.md#중앙에-등록된-새-공시-10건의-첫-답변). 등록 공시의 실제 중앙 검색은 접수번호 없이 필수 행 27/31이었다. 공개 개발판의 보강 후 같은 질문에서는 사실 전체 1→3/10, 필수 행 전부 0→3/10, 항목별 미확인 2→3/10을 확인했다. [회귀 검증](DEVELOPMENT_STATUS.md#2026-12-17--중앙-등록-공시-고정-10문항의-회귀-검증). 다음에는 이 평가 문서와 겹치지 않는 세 회사의 공개 공시에서 자기주식 처분결정의 수량·단가·기간과 실제 처분 여부를 구분해 답하는 경로를 보강한다. 원문을 찾기 어려우면 소집결의 문단의 예정·결의·가결 범위를 별도 검증한다. `node --test tests/disclosure-cutoff.test.mjs`로 공개일과 원문 경계를 확인한다.

새 규정이나 원문 위치 차이로 갱신이 멈추면 `.local/central-rag/<준비 배치>/rule-review-required.json`에서 거절 사유, 시행일, 조문별 본문과 근거 위치 변경을 확인한다. 검토를 끝낸 뒤 승인된 중앙 개발 배치에 반영한다. 현재 중앙 개발 규정의 마지막 비교 확인일은 2026-12-20이다.

홀딩스 처분결정과 결과보고서 `20251015000611`·`20251023000514`를 각각 검토한다. 결과보고서의 표와 교환청구 간주 주석은 중앙 개발 배치와 개발판에 연결됐다. 배치 발행 이력 17개를 포함한 DB의 실측 크기는 약 386 MB다. 다음 적재 전 승인된 자료 범위와 이전 배치 복원에 필요한 보존 구조를 확인한다. [결과보고서 검증](DEVELOPMENT_STATUS.md#2026-12-17--결과보고서의-보고-수치와-실제-처분-구분)

재무상태표 비교 열과 종근당 소집결의 정정표는 12월 20일 새 중앙 배치에도 들어 있다. `node scripts/check_central_rag_restore.mjs <활성 배치>`로 복구를 재현한다. 로컬 근거 검색은 `.local/interview-2026-12-17/asset-comparative/search.json`과 `.local/interview-2026-12-17/agm-correction/local-search.json`에서 확인한다. 다음 중앙 발행 전에 DB 사용량과 변경 위치 및 기존 공식 목록 대조 범위를 확인한다.

새 배치를 만들 때 `node scripts/merger-rag/prepare-central-rag.mjs --reuse-from <검증한 준비 배치>`를 사용한다. 준비 배치 재현과 검색 맥락 변경 1건의 검산은 `.local/interview-2026-12-17/embedding-input-replay.json`에 있다. `node scripts/merger-rag/central-rag-sql.mjs <준비 배치> --reuse-from <직전 활성 배치>`로 변경분과 복사될 행의 수를 확인한다. 공식 규정 확인이 새로 끝나면 활성 배치와 원문 차이를 다시 확인한다.

## 우선 작업 — 종근당 장외 주식 양수도 검토

[인증 검토실](http://127.0.0.1:8770/#chat)에서 종근당 임원과 종근당홀딩스 간 주식 장외매도 가정을 질문한다. 거래계획 사전보고, 결의일·계약일 기준 검토, 결제 또는 인도 후 보고, 미확인 항목과 초안 6종을 한 답변에서 확인한다. 이주원의 2026년 8월 수증 계획과 10월 소유상황 변동은 각 공시 설명 아래 **중앙 DB KIND 원문 강조** 또는 **중앙 DB DART 원문 강조**를 열어 대조한다. 적용 조문 옆 중앙 규정 링크에서 조문 번호가 채워지면 **근거 찾기**를 눌러 시행일과 본문을 확인한다.

질문 끝에 `가정: 수량 100,000주, 단가 50,000원, 계약일 2027-01-12, 결제일 2027-01-22`를 붙이면 합성 거래의 양쪽 기한과 서식 초안이 나온다. 20억원 비교는 수량 4만주·주당 5만원에 특정증권등 총수량과 양 당사자의 6개월 합계를 각각 입력해 검증한다. `node --test tests/ownership-plan.test.mjs tests/disclosure-cutoff.test.mjs`로 기간·금액 경계와 미확인 보존을 확인한다.

공시 의무와 확정 기한 산정에는 계약·지급·인도 예정일, 주식 종류·수량·단가, 당사자별 직전 6개월 거래, 현재 보유와 담보, 연명 범위 및 매수회사 승인·재무자료가 필요하다. 실제 최초 거래 예정일 기준 시행 법령과 예외를 한 번 더 대조한다.

새 클론에서는 `npm ci`와 `npm ci --prefix scripts/merger-rag`를 실행한 뒤 `npm run check`와 `node --test 'tests/*.test.mjs'`로 확인한다. `python -X utf8 scripts/check_ownership_review_sources.py --passages-output .local/central-rag/ownership-review-rows.json`으로 장외 주식 검토 근거를 재현한다. 상단의 중앙 활성 배치 ID를 `node scripts/check_central_rag_restore.mjs <활성 배치>`에 넘겨 복구를 확인한다. 일반 판본 찾기 작업은 보류한다.

## 우선 검토 범위

업무 검토와 신규 평가는 **종근당·종근당홀딩스·경보제약**의 실제 공시로 진행한다. 기존 타사 사례는 규정이나 양식을 뒷받침하는 참고 자료로 유지한다.

같은 기간의 `scan_dart_review_candidates.py`와 `scan_kind_review_candidates.py` 결과를 `node scripts/merger-rag/audit-central-filing-coverage.mjs <준비 배치> <DART 목록> <KIND 목록> <.local/결과.json>`으로 대조한다. 2026년 검토 후보 146접수 중 140개에 동일 접수의 검증 근거가 있다. 6개는 종근당바이오에 대한 종근당홀딩스 공시 3건이 두 포털에 올라간 접수다. 앞으로 2025년 공시의 정정표와 업무 양식 변경 근거를 우선한다. 포털 공시 후보 목록, 색인된 근거, 전체 문서 전문은 구분해 집계한다.

인증 검색의 **공식 목록 대비 공시 적재**에서 올해 140/140접수와 2022~2025년 기록을 확인한다. 대조 명령에 마지막 인자로 `<.local/대조기록.sql>`을 추가하면 승인된 개발 DB 기록용 SQL이 생성된다. 공식 목록이 완전하고 해당 배치가 실제 활성 배치이며 원문 근거 수가 일치할 때 기록한다. 일상 재확인은 기존 활성 배치에 확인 기록을 추가한다.

경보제약 2022년 사업보고서의 DART `20230313000946`과 KIND `20230313001432`를 각각 검색한다. 3월 13일 기준은 미확인이다. 3월 14일 KIND 07:30부터 2022년 말 별도 자산총계의 원문 행이 나오며 다른 결산기로 지정하면 미확인이다.

[인증 공시 챗봇](http://127.0.0.1:8770/#chat)에 `종근당 2024년 결산 사업보고서 최초본과 정정본의 자산총계 및 정정 내용을 중앙 DB에서 비교해줘`를 입력한다. DART `20250318001450`·`20250325000403` 또는 KIND `20250318001968`·`20250325000383`을 선택한다. 자산총계 두 항목은 같고 정정표의 수정 원문을 각각 열 수 있다. 2025년 3월 24일 기준을 붙이면 두 판본 비교는 미확인이다.

`2026년 12월 16일 기준 종근당 20260727000806 CKD-339 신청일, 승인일, 사실확인일 문구 불일치, 통지 수령 시점 중앙 DB 원문`으로 공시 원문과 식약처 목록, 수정 초안을 한 화면에서 확인한다. 같은 날 공개 시각 검증은 `2026년 7월 27일 18시 23분 한국시간 기준`과 `18시 24분`을 비교한다. 승인 통지 수령 시점의 확인에는 회사 내부 기록이 필요하다.

인증 검색의 **회사별 접수 수와 첫·최근 등록 공개일**을 열어 색인된 발행사·접수 범위를 확인한다. [인증 공시 챗봇](http://127.0.0.1:8770/#chat)에서 `2026년 10월 22일 17시 26분(한국시간) 기준 종근당 반기보고서(2026.06) 20261022000682 자기주식보고서 중앙 DB 근거`를 입력해 원문 강조를 확인한다. 17시 25분으로 바꾸면 미확인이다.

이번에 사용한 세 질문의 시작판과 보완판 결과는 `.local/agent-2026-12-16-central/paid-first-comparison.md`에 있다. 다음 첫 답변 평가는 보완에 사용하지 않은 질문을 공식 원문으로 먼저 검증하고 사실·위치 링크·판본·보류를 각각 채점한다. 중앙 공개 RAG 배치 복구는 `node scripts/check_central_rag_restore.mjs <활성 배치>`로 실행한다. 승인받아 준비한 배치의 로컬 산출물이 필요하며 복구 검사는 빈 로컬 PostgreSQL에서 실행한다. 집 PC에서는 기존 viewer로 로그인해 세 회사의 원문과 메모 저장을 확인한다.

두 번째 비교표는 `.local/agent-2026-12-16-central/paid-second-comparison.md`에 있다. 사용자 입력에 ‘중앙 DB’를 넣지 않고 종근당 `20260727000806`, 종근당홀딩스 `20260225000628`, 경보제약 `20260930000430`의 근거를 확인한다. 근거가 부족한 내부 통지 수령일·배당금과 지급·본안 최종 결과는 각각 보류된다.

보류 중인 일반 판본 찾기는 명시된 **회사·기관·공시 제목·게시일**로 중앙 후보를 찾는 작업이다. 발행사 공시와 자회사 관련 공시가 여러 건이면 목록에서 발행사·공개일·접수를 선택하게 한다. 소집결의의 안건과 주총 결과처럼 문서 유형이 다르면 원문을 혼용하지 않는다. 대응 기관의 같은 공시를 사용할 때는 기관과 접수를 분명히 표시한다. 재개 시 `.local/agent-2026-12-16-central/no-receipt-comparison.md`에 연결된 기존 질문을 회귀로 사용한다.

2026-12-15 공개 공시 검토 인수는 **17/20(85%)**다. 종근당 CP의 DART·KIND 실제 다운로드와 세 회사의 접수별 메모 보존을 개발판 브라우저에서 확인했다. 다음 목표는 실제 공시 담당자의 세 회사 사례 인수로 **18/20(90%)**까지 확인하는 것이다. [달성률 산정 기준](ROADMAP.md#세-회사-공시-검토의-달성률)

인수는 [세 회사 공시 인수 화면](http://127.0.0.1:4174/Key-Disclosure-Points/#changes-review-handoff)에서 시작한다. 12월 16일 별도 개발 브라우저에서 종근당 `20261022000477`, 종근당홀딩스 `20261116002430`, 경보제약 `20261116001891`의 원문과 미확인 안내, 메모 저장 후 새로고침을 확인했다. 실제 인수는 같은 세 사례에서 [회사별 판정 기준](#세-회사-공시-담당자의-인수-검증)으로 판정한다. 개발 서버가 꺼졌으면 `./scripts/resume-dev.ps1 -Action Pages -Port 4174`로 실행한다.

## 중앙 검색 개발판 인수

`./scripts/resume-dev.ps1 -Action Intake`로 서버를 열고 [중앙 공시 근거 검색](http://127.0.0.1:8770/#search)에 기존 개발 viewer 계정으로 로그인한다. 종근당 공개·정정본, 홀딩스 제4-2회 회사채, 경보제약 공급계약 해지의 세 접수와 조문 시행을 점검한다. DART 근거에서 **원문 강조 보기**를 열고, 여러 행이 등록된 안건표는 **강조할 원문 행**에서 실제 가결 행을 선택한다. 2026년 12월 16일 기준 금감원 공시서식은 제8-1-1조 PDF 189쪽과 제8-1-5조 PDF 194쪽의 본문·작성지침을 확인한다. 제8-1-6조는 원문 위치와 본문 미확인을 표시한다.

2027년 예정 검토는 **공표된 시행 예정판**을 선택하고 상법 시행령 `42의8`과 2027년 1월 1일을 입력한다. 사용한 공식 확인일과 해당 고시 판본을 대조한다. 실제 개발 viewer 로그인과 집 PC 인수, 승인된 운영 환경 반영은 각각 별도다. 법령·공시가 후속 게시되면 공식 원문과 위치를 검증하고 다음 배치에 반영한다.

종근당 반기보고서는 **결산기와 당일 공개 시각**을 열어 결산기 종료일 `2026-06-30`, 조회 기준일 `2026-10-22`, KIND 공개 시각 `17:25` 및 `17:26`을 비교한다. 접수 `20261022000682`는 17:26부터 검색된다. 정정표의 첨부 기재와 별도 제출 이력의 미확인 상태를 구분한다. 종근당 CP 규정은 **공정위 CP 운영·평가 고시**의 `17`과 `부칙2`를 각각 검색한다. 2026년 실제 회사 등급·기간은 후속 공식 발표 또는 평가증 확보 후 갱신한다.

공시 개선 시연의 자기주식 사례는 `종근당홀딩스 KIND 20251023000514 자기주식처분결과보고서 수량과 총액, 실제 교환권 행사는 확정됐나요?`를 인증 챗봇에 입력한다. 249,303주, 14,085,619,500원, **교환청구로 간주한 보고 범위**와 실제 행사의 미확인 표시를 확인한다. 남은 2025년 검토 후보는 반복 적용할 수 있는 지분·정정·주총·종근당 CP 작성 근거부터 검증한다.

과거 공시 판본을 찾을 때는 `종근당 2024년 결산 사업보고서 최초본과 정정본에서 자산총계랑 정정 내용 어떻게 달라졌나요?`를 입력한다. 접수 선택에서 DART와 KIND를 각각 열어 최초·정정본의 표와 변경 항목을 확인한다. 조회 기준일을 2025년 3월 24일로 바꾸면 다음 날 공개된 정정본은 미확인이다. **공식 목록 대비 공시 적재**의 2025년 범위는 91/179이며, 범위 밖 12접수는 종근당바이오의 본문 식별 행으로 검증했다.

실제 viewer로 첫 중앙 HTTP 평가를 수행할 때는 비공개 `.local/`에 고정 질문과 정답 위치를 준비하고 `python -X utf8 scripts/evaluate_central_rag.py .local/frozen-central.json --output .local/central-evaluation.json`을 실행한다. 정상 JWT의 HTTP 측정치, 실제 SQL 검증, 담당자 확인을 각각 기록한다. [평가 입력 형식과 중앙 반영](supabase/README.md#중앙-공시-규정과-접수판-검색)

[인증 공시 챗봇](http://127.0.0.1:8770/#chat)에서 `2026-12-16 기준 자본시장법 시행령 제200조의3 제5항 제2호 원문`을 입력한다. 12월 9일 시행판의 제2호와 원문 링크를 확인한다. 제99항을 지정하면 미확인으로 보류된다. `2027-01-01 기준 상법 시행령 전자주주총회 시행 예정 제42조의8 원문`은 공표된 시행 예정판과 확인일을 표시한다.

## 공시 규정 최신화와 RAG 반영

개발판의 [공시 규정 RAG 적재 현황](http://127.0.0.1:4174/Key-Disclosure-Points/#rules-search-status)에서 공식 확인 날짜·시각과 인덱스 확인 범위를 대조한다. 행별 **저장 예시**에서 청크 ID, SHA-256, PDF 쪽 또는 XPath와 공식 원문을 확인한다. `./scripts/resume-dev.ps1 -Action RefreshRuleSearch`로 금감원·거래소·금융위·국가법령정보센터의 관련 판본과 로컬 검색을 일괄 점검한다.

1. `./scripts/resume-dev.ps1 -Action RefreshFormReview`로 금감원 공식 판본을 대조한다. [공시 질문](http://127.0.0.1:4174/Key-Disclosure-Points/#chat)에 `2026-12-15 기준 기업공시서식 작성기준 제12-2-6조의 예측치와 실적치 원문 표`를 입력하고, **표 원문 · PDF 273쪽**에서 단위와 강조 위치를 확인한다. 제1-1-3조는 PDF 11쪽과 본문 검토 미확인을 표시한다. [현재 저장·검색 범위](DATA_SOURCES.md#2026-12-15--공시-규정-판본-검색-인덱스와-저장량-실측)
   종근당 시연의 날짜를 8월 14일로 바꾸면 8월 3일 시행 서식 PDF 94쪽을, 10월 22일로 바꾸면 9월 30일 시행 서식 PDF 94쪽을 인용한다.
2. `./scripts/resume-dev.ps1 -Action RefreshBioGuide`로 KRX 유가증권시장 제약·바이오 가이드라인 11925의 11개 검토 항목과 15개 원문 구간을 갱신한다. `./scripts/resume-dev.ps1 -Action RefreshStatutoryRules`로 법령·고시 6개 묶음의 등록 18개 판본을 다시 확인한다. `2026-10-22 기준 자본시장법 시행령 제176조의2 제6항 원문`에서 10월 13일 시행본의 원문 문단을 확인한다. 새로운 공식 판본은 검토 대기로 표시한다.
3. `./scripts/resume-dev.ps1 -Action RefreshKrxRules`로 KRX 유가증권시장 공시규정 제2481호 및 시행세칙 제2504호의 공식 판본과 HWP를 다시 대조한다. `유가증권시장 공시규정 제48조 제2항과 시행세칙 제18조의4 제2항 원문`에서 두 판본과 원문 행 링크, HWP를 확인한다. 거래소 규정의 과거 판본과 금감원 서식의 별지·미검증 조항은 업무 중요도순으로 확대한다.
4. 승인된 개발 Supabase의 활성 규정·공시 RAG는 368판본·접수, 7,169항목이다. 12월 16일 13:52 KST에 장외 양수도 보고서와 조문을 포함한 배치를 게시했다. [중앙 검색 절차](supabase/README.md#중앙-공시-규정과-접수판-검색)에서 조회한다. 새 수집본은 검증한 뒤 배치를 준비하고 해시 대조가 끝나면 게시한다.
   규정 원문이 같으면 새 배치를 게시하기 전에 `node scripts/merger-rag/central-rag-verify-rules.mjs <활성 배치> <방금 준비한 배치>`로 동일성을 점검한다. 출력된 확인 SQL을 승인된 개발 DB에서 실행하고 규정 확인일만 갱신됐는지 확인한다. 새 규정이나 원문 위치 변경은 검증 후 신규 배치에 반영한다.
   과거 판본을 추가할 때는 활성 배치와 복구 청크를 보존하고 `pg_database_size(current_database())`와 배치별 근거 건수를 확인한다. 12월 16일 서식 인용 보강 후 DB는 이전 배치 11개를 포함해 266,925,747바이트를 사용한다. 과거 접수 여러 건을 검증해 한 번에 게시하면 배치 단위 중복 증가를 줄일 수 있다. 오래된 배치 정리 또는 저장 구조 변경은 복구 검증과 별도 승인 후 진행한다. [Supabase 용량 기준](https://supabase.com/docs/guides/platform/database-size)
5. 금감원 최신판에서 `기업공시서식 작성기준 최대주주 변경 때 인수자금 조달방법을 공시할 수 없으면`을 검색해 PDF 193쪽의 마지막 문장과 강조를 확인한다. 자기주식 표는 `2026-07-22 기준 기업공시서식 작성기준 자기주식 신탁계약 이행현황 표의 매매방향 변경 열`과 7월 23일 질문으로 판본별 열을 비교한다.
6. `./scripts/resume-dev.ps1 -Action RefreshGovernanceGuide`로 KRX 기업지배구조보고서 가이드라인 11906을 점검한다. `2026-12-16 기준 KRX 기업지배구조보고서 가이드라인 자기주식 현황표의 열 제목과 신탁 포함 근거`에서 11월 6일 시행본 PDF 23쪽을 확인한다. 11월 5일 기준은 해당 시행판을 적용하기 전이다.
7. 적재 현황에서 금감원 정기보고서 제약·바이오 모범사례 HWP 10개와 법무부 전자주총의 기존 업무 공시 청크 4개를 확인한다. `금감원 제약·바이오 정기보고서 공시 모범사례 연구개발 이력관리 총괄표와 3년 범위`에서 공식 HWP와 인쇄 13쪽 강조를 연다. 새로운 HWP 원문이 게시되면 소스 해시와 인쇄 페이지 및 표 순서부터 대조한다.
8. `상법 시행령 자산 2조 감사위원회 설치와 독립이사 기준`에서 제37조제1항과 제34조제2항을 확인한다. `상법 시행령 전자주총 본인확인`에서 제42조의8과 2027년 1월 1일 시행 예정 표시를 확인한다. 전자주총 관련 세부 법무부 고시의 최종 공포 여부는 공식 목록을 추적한다.
9. `2026-12-16 기준 금감원 기업공시서식 작성기준 최대주주와 특수관계인 주식소유현황 표의 기초·기말과 단위`에서 12월 9일 시행판 PDF 189쪽을 연다. 10월 22일 기준으로 바꾸면 9월 30일 시행판 PDF 187쪽을 적용한다. 같은 판본의 감사위원 회계·재무전문가 유형은 PDF 178쪽에서 확인한다.
10. `자본시장법 시행령 제141조 제2항 제2호 공동보유자`, `자본시장법 시행령 제200조 제5항`, `자본시장법 시행령 제200조의3 제5항 제2호`와 `증발공 규정 연명보고의 방법`을 검색한다. 종근당·홀딩스 지분 거래 검토에는 거래수량·금액, 개시일, 직전 6개월 거래, 보고인과 특별관계자의 보유 변화, 직전 보고를 근거로 연결한다.

## 종근당 자기주식보고서 한 질문 시연

[개발판 공시 질문](http://127.0.0.1:4174/Key-Disclosure-Points/#chat)에서 **예시 질문**의 ‘2026-10-22 기준 종근당 2026년 반기’로 시작하는 질문을 선택한다. 기관 공지와 시행 조문, 8월 14일 최초본과 10월 22일 선택 정정본, 수정 위치·문구를 확인한다. **원문 행과 발췌**는 DART 최초본의 실제 보유비율 4.54%와 처분간주 0%를 구분하고, 정정 본문의 상세 보유현황 합계와 권리행사 기간을 연결한다. **공시 검토 실행 기록**에 판본 선택과 첨부 보류 사유가 남는다.

- 10월 22일 17:26 KIND 기준으로 바꿔 17:46 정정본이 배제되는지 확인한다. 별도 날인본 공개 시각과 실제 최초 첨부 접수는 미확인으로 남는다. 최초 제출 여부만 물어도 DART 누적 메뉴에서 당시 첨부 여부를 확정할 수 없음을 표시한다.
- `./scripts/resume-dev.ps1 -Action RestorePublicReview`로 11개 공시 절의 인덱스를 복원한다. `node --test tests/treasury-review-workflow.test.mjs`로 날짜, 접수, 회사 범위, 해시 불일치와 미확인을 재검증한다. 이 PC의 로컬 평가 기록은 `.local/agent-2026-12-15/replayed.json`이다.
- 원문 누락이나 정정 이력 변경 시 어떤 단계에서 중단했는지 확인한다. 이후 세 회사의 별개 실제 업무 질문으로 이 실행 구조를 적용하고, 근거 없음과 실패 원인이 화면에서 구분되는지 검증한다.

## 첫 답변 정확도 보완

임원·주요주주 장외 양수도 검토는 [공시 질문](http://127.0.0.1:4174/Key-Disclosure-Points/#chat)의 상장사 임원 장외매도 예시로 재현한다. `python -X utf8 scripts/check_ownership_review_sources.py`로 KIND·DART 접수와 원문 행을 대조한다. 새 거래 건을 검토할 때 거래일 기준 법령, 양 당사자의 과거 6개월 거래, 계약·결제일, 거래일 기준 발행 수량과 담보, 매수인 측 승인·재무자료를 확보한다.

종근당 임원과 종근당홀딩스가 포함된 질문에서 **사전공시 규모와 30일 전 날짜 검산**을 열 수 있다. 빈 상태는 미확인으로 표시한다. 가상 개시일 `2027-01-15`, 예정수량 `100,000주`, 단가 `49,999원`, 특정증권등 총수량 `10,000,001주` 및 매도인의 과거 합계 `1주·0원`, 매수인의 과거 합계 `0주·100,000원`을 입력하면 각기 수량과 금액 경계에 도달하며 역산일이 `2026-12-16`으로 표시된다. 회사의 실제 보유·거래·제출 정보는 실제 원문으로 각각 대조한다.

1. 신탁계약 체결 결정·미사용자금·독립이사 선임 질문의 알려진 첫 답변 오류는 보완했다. 기존 첫 질문과 같은 원문 묶음에서 파생한 질문은 회귀에 사용한다.
2. 경보제약의 2024년·2026년 반복 선임 신고로 실제 공시일과 조회 기준일, KIND 접수와 공개 시각을 대조했다. 다음 새 공시에서는 기관 의결과 회사 계약 체결·실행처럼 원문의 확인 범위가 다른 항목을 따로 평가한다.
3. `node scripts/evaluate-public-review.mjs .local/interview-2026-12-15/regression.json 4174`와 `node scripts/evaluate-public-review.mjs .local/interview-2026-12-15/scope-and-values.json 4174`로 검색·첫 답변을 확인한다. `npm.cmd run check`, `npm.cmd run build -- --dev-preview`, `node --test tests/*.test.mjs`를 실행하고 브라우저에서 인용을 연다. 첫 답변 비교를 다시 진행할 때는 해당 공시들과 다른 새 질문을 사전 고정한다.
4. [종근당 시연](http://127.0.0.1:4174/Key-Disclosure-Points/#changes-treasury-demo)과 두 차례 결과를 모은 `.local/interview-2026-12-15/interview-review-summary.html`을 확인한다. 평가 원문과 정답은 로컬에 두며 운영 배포는 승인 후 진행한다.
5. [경보제약 선임 신고](http://127.0.0.1:4174/Key-Disclosure-Points/#changes-kb-director-appointments)는 2024년과 2026년의 서로 다른 접수를 비교한다. `node scripts/evaluate-public-review.mjs .local/interview-2026-12-15/period-publisher-frozen.json 4174`로 기관·조회 시각 경계와 원문 위치를 대조한다.
6. `node scripts/evaluate-public-review.mjs .local/interview-2026-12-15/multi-director-frozen.json 4174`로 여러 이사를 기재한 신고의 임기·총 재직기간·경력 필드를 확인한다. `node .local/interview-2026-12-15/retrieval-ablation.mjs`로 같은 문서와 기준일의 검색 방식별 지표를 재현한다.
7. 등록 원문 확인일 이후 질문은 답변과 검토 기록에 확인 범위를 표시한다. `python scripts/check_event_kind_rows.py --cache .local/event-search/event-kind-originals --restore`로 KIND 원문과 접수 목록을 받아 DART와 같은 행인지 확인한다.
8. 세 회사의 주총 결의와 독립이사 선임 신고를 [인수 화면](http://127.0.0.1:4174/Key-Disclosure-Points/#changes-review-handoff)에서 바로 연다. `node scripts/evaluate-public-review.mjs .local/interview-2026-12-15/agm-and-appointment-frozen.json 4174`로 같은 날 공개 전후의 원문과 미확인을 대조한다.
9. 신규 3분기 질문의 첫 답변 비교는 `.local/interview-2026-12-15/first-answer-comparison-round2.html`에서 검토한다. 경보제약 투자계획·유형자산·준공 전망은 `node scripts/evaluate-public-review.mjs .local/interview-2026-12-15/construction-regression.json 4174`, 홀딩스 비지배지분·자본총계와 연결이 없는 경우는 `node scripts/evaluate-public-review.mjs .local/interview-2026-12-15/equity-regression.json 4174`로 대조한다. [종근당 주석 사례](http://127.0.0.1:4174/Key-Disclosure-Points/#changes-ckd-subsidiary-note)와 `node scripts/evaluate-public-review.mjs .local/interview-2026-12-15/subsidiary-note-regression.json 4174`에서 최초 누락·정정 후 기재·KIND 공개 시각을 확인한다.
10. [공시 질문](http://127.0.0.1:4174/Key-Disclosure-Points/#chat)의 **검색 후보와 원문 위치**에서 시각·미확인 항목·원문 발췌를 확인한다. `node scripts/evaluate-public-review.mjs .local/interview-2026-12-15/trace-subsidiary-note-regression.json 4174`는 17:57·17:58의 조회 시각과 후보 공개 범위를 대조한다.
11. [자산 2조원 준비](http://127.0.0.1:4174/Key-Disclosure-Points/#changes-assets?company=ckd&asOf=2026-12-15)의 **주총 소집공고 준비**에서 회사별 원문과 초안을 연다. `node --test tests/disclosure-cutoff.test.mjs`와 `python scripts/agm_meeting_notice.py --cache .local/interview-2026-12-15/agm-draft-fresh-official --output .local/interview-2026-12-15/meeting-notice-source-check.json --refresh`로 공개 시점·잘못된 접수 배제와 실제 소집공고 제목을 재검증한다.
12. [세 회사 인수](http://127.0.0.1:4174/Key-Disclosure-Points/#changes-review-handoff)에서 종근당 15:41·17:26·17:46 접수를 각각 연다. **담당자 확인 기록**에 저장한 메모는 같은 접수와 조회일에 다시 표시된다. 기본 검토표와 메모 포함 검토표는 선택에 따라 내려받는다. `node --test tests/revision-review.test.mjs`로 현재 범위, 다른 날짜·접수의 기록 분리를 확인한다.
13. [공시 질문](http://127.0.0.1:4174/Key-Disclosure-Points/#chat)에서 `2026-11-16 기준 KIND 20261116002430 종근당홀딩스 2026년 3분기 연결 비지배지분, 연결 자본총계, 별도 자본총계를 확인해줘.`를 입력한다. 각 링크를 눌러 실제 원문의 금액 행을 확인한다. 최신 인덱스는 `./scripts/resume-dev.ps1 -Action RestorePublicReview`로 복원한다.
14. `node scripts/evaluate-public-review.mjs .local/interview-2026-12-15/statement-scope-frozen.json 4174`로 주석의 달력 날짜, 연결·별도 비지배지분, 경보제약의 반기·3분기 원문 동시 선택을 검증한다. `node .local/interview-2026-12-15/retrieval-ablation-55.mjs`로 55문항 순위를 대조한다.
15. 종근당 CP는 `python scripts/scan_ckd_cp_followup.py`로 조회한 뒤 [후속 후보와 조회 상태](http://127.0.0.1:4174/Key-Disclosure-Points/#changes-ckd-cp-review)를 연다. 공정위 ‘평가증’·‘자율준수’와 회사·기관 원문을 대조해 회사명, 평가연도와 등급, 실제 유효기간을 확인한 경우만 문구를 갱신한다.

## 남은 확인

1. 실제 집 PC에서 공개 원문 복원과 중앙 DB의 기존 viewer 인증을 각각 확인한다. 12월 14일 DART 재접속 후 같은 PC의 새 GitHub 복제본에서 공개 자료를 처음부터 받아 검색 인덱스 네 개를 복원했다. 중앙 개발 프로젝트는 `ACTIVE_HEALTHY`이며 읽기 쿼리에서 기존 비공개 원본 두 건을 확인했다. 집 PC에서는 `RestorePublicReview`, `CheckDb`, `RestoreOriginals`로 공개 검색과 viewer 원문 다운로드를 확인한다. [설정 절차](HOME_PC_HANDOFF.md)
2. 실제 공시 담당자가 최초·정정 판본과 조회 기준일을 선택하고, 근거가 부족한 판단을 보류한 뒤 접수별 검토 기록을 남기는지 확인한다. [세 회사 인수 절차](#세-회사-공시-담당자의-인수-검증)
3. 세 회사의 이후 공시를 실제 업무 질문으로 평가한다. 종근당 자기주식보고서가 10월 22일 처음 첨부된 접수와 경보제약 사안의 법원 최종 판결·확정 손실액은 각각 입증되는 공식 원문이 확보되면 갱신한다. 경보제약과 홀딩스의 별도 후속 공시는 2024년 12월 27일 접수를 확인했다.
4. 경보제약의 송달일, 집행정지 인용일, 본안 사건번호, 두 3분기보고서의 심급 표기와 급여 목록의 23→22품목 변경을 공식 근거로 대조했다. 가스칸정 삭제는 2025년 8월 27일 보건복지부 고시와 별지 5의 제품 행에서 확인했다. 항소심 본안 결과·실제 종료일은 공식 원문을 확보하면 갱신한다. [기관·공시 대조](RAG_DESIGN.md#경보제약의-기관-안내와-공시-날짜-대조)
5. 2024년 종근당 사업보고서의 연결 손익·연결과 별도 자본변동표, 정정신고 범위와 연결·별도 주석 8개 항목을 대조했다. 다른 주석의 값은 해당 절·기간과 원문에서 검증한 뒤 추가한다. 경보제약 당기순이익 차이의 구체적 조정 사유는 공식 근거가 확보되면 검토한다.
6. 세 회사의 3월 26일 정기주총 안건표와 정관 변경 가결 행을 확인했다. 회사의 실제 보유·처분계획 승인이나 이후 이행을 뒷받침할 별도 공식 원문이 확보되면 갱신한다. [승인 근거 대조](#세-회사-자기주식-계획-승인-근거)
7. 세 회사의 자산 2조원 검토에 2025년 결산과 승인 결의, 2026년 1분기·반기·3분기의 DART·KIND 원문을 연결했다. 법무부 해석과 공시의 결산·승인 근거를 함께 검색할 수 있다. 2026년 말 실제 결산과 승인 결과는 공식 공시가 나오면 갱신한다. [일자·원문 검증](#전자주총-기준과-세-회사-결산-승인)
8. 12월 14일 DART 재접속 후 최근 후보·정정 원문·금감원 공시서식의 로컬 갱신을 완료했다. 다음 조회에서 원문 연결이 실패하면 마지막 정상 목록과 판본을 비교한 뒤 재시도한다. [공시서식 검토](http://127.0.0.1:4188/Key-Disclosure-Points/#rules-form-revisions)

## 로컬 재현 순서

### 세 회사 지배구조의 KIND 접수와 판본 비교

[공시 질문](http://127.0.0.1:4188/Key-Disclosure-Points/#chat)에 `2026-11-16 17:58 기준 종근당 2026년 3분기 KIND 최초·정정본의 이사회 구성, 성별, 감사위원회 설치와 집중투표를 비교해줘.`를 입력한다. 최초 17:09의 `20261116002285`와 정정 17:58의 `20261116002562` 열에서 각각 원문을 확인한다. 17:57로 조회하면 최초본의 원문과 정정 비교의 미확인만 표시된다. KIND `20261116002430`은 홀딩스, `20261116002174`는 경보제약의 접수다. 다른 회사나 분기를 지정하면 원문을 표시하지 않는다.

```powershell
.\scripts\resume-dev.ps1 -Action RestorePublicReview
node scripts/evaluate-public-review.mjs .local/acceptance-2026-12-14/governance-mirrors/frozen.json 4188
node scripts/evaluate-public-review.mjs .local/acceptance-2026-12-14/governance-mirrors/comparison-frozen.json 4188
```

### 세 회사 자산 2조원 준비와 지배구조 검색

[홀딩스의 자산 2조원 준비표](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-assets?company=hold&asOf=2026-12-14)에서 이사회 성별의 **회사 원문 보기**를 열면 3분기보고서의 등록 이사 행과 DART 원문으로 이동할 수 있다. 집중투표와 감사위원회 행에서 법무부 공지와 상법을 연다. [공시 질문](http://127.0.0.1:4188/Key-Disclosure-Points/#chat)에 `2026-11-16 기준 DART 20261116002123 2026년 3분기 이사회 성별은?`을 입력한다. 발췌, 접수와 위치를 확인하고 11월 15일 또는 2025년 3분기를 지정해 미확인으로 표시되는지 대조한다.

```powershell
.\scripts\resume-dev.ps1 -Action RestorePublicReview
node scripts/evaluate-public-review.mjs .local/acceptance-2026-12-14/governance-search/frozen.json 4188
```

### 종근당 KIND 공개 시각과 정정 본문

[공시 질문](http://127.0.0.1:4188/Key-Disclosure-Points/#chat)에 `2026-10-22 17:26 기준 종근당 2026년 반기보고서 KIND 자기주식 정정 이력을 확인해줘.`를 입력한다. 15:41과 17:26 두 판본이 선택지에 표시된다. `2026-10-22 17:46 기준 종근당 2026년 반기보고서 KIND 20261022000682 자기주식 정정 본문만 확인해줘.`에서는 지정한 17:26 판본의 두 본문 근거를 대조한다. 링크는 I.4 절을 열고, 검토 화면에서 상세 합계 행·권리 기간의 HTML 경로를 보여준다. 최초 첨부 접수는 미확인이다. `2026-12-11 16:25 기준 종근당 2026년 결산배당과 주총 의결권 기준일 공시를 확인해줘.`와 같은 질문을 17:24 기준으로 각각 실행한다. 17:24부터 그날 배당 안내가 함께 표시된다.

```powershell
.\scripts\resume-dev.ps1 -Action RestorePublicReview
node scripts/evaluate-public-review.mjs .local/acceptance-2026-12-14/timed-dividend/frozen.json 4188
node scripts/evaluate-public-review.mjs .local/acceptance-2026-12-14/timed-revisions/frozen.json 4188
```

### 경보제약 정책자금의 기관별 게시일과 원문 복원

[8월 27일 반기 사례](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-kb-facility-funding?asOf=2026-08-27&receipt=20260814003323)에서 산업통상부의 406억원·200억원 문단과 회사의 960억원 원문을 연다. 금융위 홈페이지 게시는 그날 조회에서 미확인이다. [8월 28일 사례](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-kb-facility-funding?asOf=2026-08-28&receipt=20260814003323)에는 금융위 보도자료와 정책브리핑에 게시된 같은 PDF가 표시된다. 실제 대출 실행·공장 준공을 확인할 후속 원문이 확보되면 갱신한다.

```powershell
.\scripts\resume-dev.ps1 -Action RestorePublicReview
node scripts/evaluate-public-review.mjs .local/acceptance-2026-12-14/funding-fallback/frozen-search.json 4188
```

### 종근당 배당안내와 의결권 접수별 검토

[최근 공시 후보](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-revision-review?company=ckd&asOf=2026-12-14)의 DART·KIND 목록에서 12월 11일 두 공시를 각각 연다. [KIND 배당 안내](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-ckd-dividend?asOf=2026-12-12&receipt=20261211001260)에서 확인일과 향후 공시 계획의 원문을 연다. [KIND 의결권 기준일](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-ckd-dividend?asOf=2026-12-12&receipt=20261211000885)에서는 12월 31일 기준일과 설정 사유를 대조한다. 배당의 확정일과 금액은 후속 공식 공시를 확보할 때 검토한다.

```powershell
.\scripts\resume-dev.ps1 -Action RestorePublicReview
node scripts/evaluate-public-review.mjs .local/acceptance-2026-12-14/dividend-receipts/frozen-retrieval.json 4188
```

앞서 대조한 접수는 [사례 검토 목록](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-review-queue)에서 조회일과 대조 상태를 확인한다. 원문이나 연결 근거가 바뀌면 **원문 근거 재대조**로 찾을 수 있다. 더 과거의 기록을 뒤늦게 저장해도 최근 조회일의 기록을 덮어쓰지 않는다.

### 회사명을 정정하거나 접수로 지정할 때

[공시 질문](http://127.0.0.1:4188/Key-Disclosure-Points/#chat)에 `2026-12-12 기준 종근당 말고 종근당홀딩스의 2025년 결산배당 확정 주당 배당금과 배당기준일을 확인해줘.`라고 입력한다. 홀딩스 원문만 선택한다. `종근당과 종근당홀딩스` 또는 `종근당 말고 종근당홀딩스도 함께`로 비교하면 두 회사를 조회한다. 회사와 접수번호가 다르면 미확인으로 남긴다.

```powershell
node scripts/evaluate-public-review.mjs .local/acceptance-2026-12-13-pm/issuer-scope/frozen.json 4188 .local/acceptance-2026-12-13-pm/issuer-scope/baseline.json
```

### 종근당 배당 사례의 공개일 경계

[12월 10일 사례](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-ckd-dividend?asOf=2026-12-10)에서 2023년 기관 안내, 정관 승인과 2025년 결산 내역을 확인한다. 다음 날 [12월 11일 사례](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-ckd-dividend?asOf=2026-12-11)에는 결산배당 기준일, 주총 의결권 기준일, 주식 보유 조건과 주당 배당금의 전후 표가 표시된다. 그날 공시의 내부 확인일과 공개일을 구분하고, 아직 정해지지 않은 새 배당기준일과 배당액을 확인한다. [금융위·법무부 안내](https://www.fsc.go.kr/no010101/79358)

### 인수 질문의 출처와 검토표 재확인

[홀딩스 KIND 검토 기록](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-hold-bond-offering?asOf=2026-11-16&receipt=20261116002430)의 **선택한 접수의 원문**에서 공모자금 표 기준일과 단위를 연다. **공시 검토표 미리보기**에서 날짜·단위·조달금액과 사용금액 열을 확인한다. [경보제약 반기 검토 기록](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-kb-facility-funding?asOf=2026-08-28&receipt=20260814003323)에서는 회사 원문과 금융위 공지를 함께 본다. 8월 27일 조회에서 금융위 원문은 미확인이다. [유료 GPT 비교](RAG_DESIGN.md#세-회사-인수-질문의-유료-gpt-웹-재비교)

```powershell
node scripts/evaluate-public-review.mjs .local/acceptance-2026-12-13-pm/paid-handoff-public/frozen.json 4188
```

### 최근 공시 목록의 조회 범위 보존

`./scripts/resume-dev.ps1 -Action RefreshRecentFilings -Through 2026-12-13`로 세 회사의 DART·KIND 최신 목록을 확인한다. [최근 정정 검토](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-revision-review?company=ckd&asOf=2026-12-13)에서 두 기관의 **공시 후보**를 열고 종근당 12월 11일 배당 안내와 의결권 설정을 각각 확인한다. 과거일 조회는 콘솔에서 확인할 수 있다. 그 조회의 목록을 별도 파일로 남기려면 아래처럼 저장할 주소를 지정한다.

조회가 일부 실패하면 실패한 회사의 마지막 확인일과 새 조회 실패를 본다. 같은 기관에서 다른 회사의 목록을 확인했다면 그 회사의 새 접수가 표시된다. 세 회사 조회가 다시 성공한 뒤 **새로 고침**을 누르면 실패 표시가 사라진다.

```powershell
.\.venv\Scripts\python.exe -X utf8 scripts/scan_dart_review_candidates.py --through 2026-12-10 --output .local/candidate-history/dart-2026-12-10.json
.\.venv\Scripts\python.exe -X utf8 scripts/scan_kind_review_candidates.py --through 2026-12-10 --output .local/candidate-history/kind-2026-12-10.json
```

### 세 회사의 영문 주총결과 및 국문 원문

[공시 질문](http://127.0.0.1:4188/Key-Disclosure-Points/#chat)에 `2026-12-13 기준 종근당과 종근당홀딩스 각각의 영문 공시와 국문 정기주총 결과의 제1호 안건 표결을 비교해줘.`를 입력하고 **검색 후보와 원문 위치**를 연다. 국문 2개와 영문 4개를 선택한다. **공식 원문 열기**로 해당 행을 연다. 같은 조건에서 홀딩스의 조회일을 4월 1일로 줄이면 국문 표결을 보여주고 영문 공개는 미확인이다. 경보제약의 등록 영문 정기주총결과도 미확인이다. [종근당 KIND 영문판](https://engkind.krx.co.kr/common/disclsviewer.do?method=search&acptNo=20260401000500&docno=&formProcsCd=070&language=english) · [홀딩스 KIND 영문판](https://engkind.krx.co.kr/common/disclsviewer.do?method=search&acptNo=20260402000110&docno=&formProcsCd=070&language=english)

```powershell
.\scripts\resume-dev.ps1 -Action RestorePublicReview
node scripts/evaluate-public-review.mjs .local/acceptance-2026-12-13-pm/english-agm-originals/frozen.json 4188
```

### 자산 2조원 준비표의 업무별 적용 결산

[홀딩스 4월 30일 준비표](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-assets?company=hold&asOf=2026-04-30)에서 영문공시 2024년 연결 `1,495,801,604,857원`, 신규시설투자 2025년 연결 `1,628,780,738,713원`, 전자주총 2025년 별도 `444,745,023,793원`과 결산 승인일을 대조한다. 5월 1일에는 영문공시 적용 결산이 2025년으로 바뀐다. [공시 질문](http://127.0.0.1:4188/Key-Disclosure-Points/#chat)에 `2026-04-30 기준 종근당홀딩스 자산 2조되면 뭐가 달라져?`를 입력하면 같은 회사·날짜의 표를 열 수 있다.

```powershell
node scripts/evaluate-public-review.mjs .local/acceptance-2026-12-13-pm/asset-readiness/frozen.json 4188
```

### 경보제약 가스칸정의 급여목록 삭제 고시

[공시 질문](http://127.0.0.1:4188/Key-Disclosure-Points/#chat)에 `2026-10-12 기준 경보제약 가스칸정 급여삭제 고시와 병원협회 23품목·22품목 두 목록, 실제 항소심 본안 결과와 종료일까지 확인`을 입력한다. 부칙 제2조와 `별지5_삭제('25.9.1.시행)~'26.2.28.`의 `B42:D42`를 연다. 8월 27일 발령, 9월 1일 시행, 2026년 2월 28일까지의 경과조치와 3월 1일 삭제를 구분한다. 법원의 실제 종료일은 미확인이다. [공식 고시](https://www.law.go.kr/LSW/admRulLsInfoP.do?admRulSeq=2100000263418) · [심사평가원 게시](https://www.hira.or.kr/rc/drug/insuadtcrtr/bbsView.do?brdBltNo=52960&brdScnBltNo=4&pgmid=HIRAA030069000400) · [대한병원협회 첨부 게시](https://www.kha.or.kr/kha_home/notice_list.do?articleNo=45528&mode=view)

[경보제약 10월 5일 검토표](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-revision-review/20260930000336?asOf=2026-10-05&company=kb)에서 고시 첨부 `422513`을 확인한다. 10월 6일 공개한 급여 목록 `426884`는 다음 조회일부터 나타난다.

```powershell
.\.venv\Scripts\python.exe -X utf8 scripts/check_kyongbo_court_notices.py --cache .local/event-search/court-official --output .local/event-search/court-notices-verified.json --refresh
node scripts/evaluate-public-review.mjs .local/acceptance-2026-12-13-pm/coverage-gazette/frozen.json 4188
```

### 거래소 영문공시 개정 통보와 조문 위치

[공시 질문](http://127.0.0.1:4188/Key-Disclosure-Points/#chat)에 `2026-04-01 기준 영문공시 3~4월 특례와 5월 이후 공시기한을 비교`를 입력한다. 1월 30일 개정 통보와 두 PDF의 해당 쪽을 연다. **검색 후보와 원문 위치**에서 6개 근거 중 부칙 제2조의 적용 대상은 4쪽, 특례 기한은 5쪽임을 확인한다. 조회일을 1월 29일로 바꾸면 거래소 통보가 미확인이다. [한국거래소 개정 통보](https://kind.krx.co.kr/disclosureinfo/notice.do?method=searchNoticeSubDetail&forward=searchnotice_detail&contnId=11649)

```powershell
.\.venv\Scripts\python.exe -X utf8 scripts/check_krx_english_rules.py --cache .local/event-search/krx-english-official --output .local/event-search/krx-english-verified.json --refresh
node scripts/evaluate-public-review.mjs .local/acceptance-2026-12-13-pm/krx-english/frozen.json 4188
```

### 회사와 조회일이 유지되는 자산 검토 주소

[종근당홀딩스 3월 25일 자산 검토](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-assets?company=hold&asOf=2026-03-25)를 열어 별도 자산총계 `444,745,023,793원`과 결산 승인 미확인을 본다. 조회 기준일을 3월 26일로 바꿔 승인 행을 연다. 갱신된 주소를 복사해 다시 열었을 때 같은 회사·날짜·근거가 표시된다. 공시 질문에서 같은 회사의 별도 자산과 전자주총을 물으면 그 답변의 회사·조회일로 자산 검토를 연다.

### 같은 보고기간의 최초본과 정정본 자산총계

[공시 질문](http://127.0.0.1:4188/Key-Disclosure-Points/#chat)에 `2026-11-16 기준 종근당 2026년 3분기보고서의 최초본과 정정본 별도·연결 자산총계를 비교`를 입력한다. 최초 `20261116001990`과 정정 `20261116002243`의 별도·연결 네 원문과 금액 일치를 확인한다. 각 열의 원문 링크로 해당 금액을 다시 확인한다.

`2026-10-22 기준 종근당 2026년 반기보고서 최초본과 정정본 별도·연결 자산총계를 대조 KIND`에서 17:26 `20261022000682`를 선택한다. 최초 `20260814002962`가 선택한 정정과 같이 열리고, 대응 DART 정정 검토 `20261022000477`은 같은 조회일로 열린다. 조회일을 10월 21일로 바꾸면 최초 값과 정정 미확인이 나타난다.

```powershell
node scripts/evaluate-public-review.mjs .local/acceptance-2026-12-13-pm/same-period-editions/frozen.json 4188
node scripts/evaluate-public-review.mjs .local/acceptance-2026-12-13-pm/paid-public-four/mixed-frozen.json 4188
```

### 전자주총 기준과 세 회사 결산 승인

[공시 질문](http://127.0.0.1:4188/Key-Disclosure-Points/#chat)에서 `2026-12-13 기준 세 회사의 2025년 결산 별도 자산총계와 승인 결과를 전자주총 2조원 의무 기준과 대조`를 질문한다. **검색 후보와 원문 위치**에서 회사별 결산·승인 6곳과 법무부 가이드 PDF 8쪽의 2개 구역을 확인한다. 조회일이 11월 24일이면 해당 가이드 문맥은 표시되지 않는다. 실제 2026년 말 결산 공시와 정기주총은 현재 근거 범위에서 미확인이다. [법무부 게시](https://www.moj.go.kr/bbs/moj/495/612621/artclView.do) · [법무부 PDF 8쪽](https://www.immigration.go.kr/bbs/moj/182/502351/download.do#page=8)

```powershell
.\.venv\Scripts\python.exe -X utf8 scripts/check_electronic_agm_guide.py --cache .local/event-search/electronic-agm-official --output .local/event-search/electronic-agm-verified.json --refresh
node scripts/evaluate-public-review.mjs .local/acceptance-2026-12-13-pm/electronic-agm/frozen.json 4188
```

### 경보제약 급여 목록의 제품코드 대조

[공시 질문](http://127.0.0.1:4188/Key-Disclosure-Points/#chat)에 `2026-10-06 기준 경보제약 병원협회 급여 첨부의 23품목과 22품목 중 빠진 품목과 이유를 제품코드 원문으로 보여줘`를 입력한다. 원문 XLSX를 열어 `급여중지 해제` 시트의 `E9:G9` 제품코드와 2026년 원본의 `A1:O2` 주석을 확인한다. 위의 검색 진단에서도 같은 위치가 나온다. 10월 5일 조회에서는 2025년 근거와 2026년 첨부 미확인을 각각 표시한다. [2025년 공지](https://www.kha.or.kr/kha_home/notice_list.do?articleNo=45258&mode=view) · [2026년 공지](https://www.kha.or.kr/kha_home/notice_list.do?articleNo=47617&mode=view)

[경보제약 9월 30일 정정 검토](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-revision-review/20260930000336?asOf=2026-10-06&company=kb)에서 같은 자료와 조회일을 사용해 검토표를 받는다. 복원 명령은 첨부 파일·시트·셀 지문과 45개 코드 행을 확인한 뒤 업무 공시 인덱스를 만든다.

```powershell
.\scripts\resume-dev.ps1 -Action RestorePublicReview
.\.venv\Scripts\python.exe -X utf8 scripts/check_kyongbo_court_notices.py --cache .local/event-search/court-official --output .local/event-search/court-notices-verified.json --refresh
node scripts/evaluate-public-review.mjs .local/acceptance-2026-12-13-pm/court-search/coverage-frozen.json 4188
```

### 검토표 두 파일의 인수 판정

같은 접수에서 내려받은 UTF-8 Markdown 두 파일의 경로를 지정한다. 조회 기준일은 두 파일의 **조회 기준일**에 적힌 날짜를 사용한다. 검증 명령은 같은 자료·원문 위치·검토 상태, 기본 파일의 메모 제외, 선택 파일의 메모 포함을 확인하며 메모 본문을 출력하지 않는다.

```powershell
node scripts/check-review-report-files.mjs 20261022000477 2026-12-12 "C:/받은 파일/정정검토_20261022000477_2026-12-12.md" "C:/받은 파일/정정검토_20261022000477_2026-12-12_메모포함.md"
```

2026-12-13 Windows에서는 독립 Microsoft Edge 테스트 프로필에서 [종근당 17:26 정정판](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-revision-review/20261022000477?company=ckd)의 두 다운로드를 완료했다. 내려받은 파일의 원문 위치 3곳, 최초·정정의 DART 첨부 목록 주소, 메모 1개를 확인했다. 로컬 판정 결과는 `.local/acceptance-2026-12-13-pm/browser-test/received-with-attachment/verification.json`에 있다.

같은 정정의 조회일을 10월 22일로 설정하면 최초 접수일 8월 14일까지 공개한 첨부 항목 수와 정정일에 확인한 별도 게시가 각각 표시된다. 최초 반영 접수는 미확인이다. [조회일 적용 화면](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-revision-review/20261022000477?asOf=2026-10-22&company=ckd)

### 법무부 자기주식 실무 문답 검증

법무부의 3월 11일 게시와 PDF 문답 7개의 쪽수·발췌, 관련 상법 조문을 대조한다. [공시 질문](http://127.0.0.1:4188/Key-Disclosure-Points/#chat)에 `2026-03-11 기준 자기주식보유처분계획이 주총에서 부결돼 정정하면 다시 이사회 결의가 필요한가요?`를 입력한다. 발표일과 문답 11의 PDF 18쪽, 상법 제393조 제1항을 열 수 있다. 날짜를 3월 10일로 바꾸면 법무부 게시가 미확인이다. [법무부 게시](https://www.moj.go.kr/bbs/moj/182/604236/artclView.do)

같은 답변에서 **검색 후보와 원문 위치 → 후보 검색 실행 → 원문 근거 보기**를 선택하면 PDF 18쪽과 문답 11을 확인할 수 있다. 후보가 있는 날짜와 공개 전날을 각각 대조한다. `RestorePublicReview`가 법무부 PDF를 포함한 네 검색 인덱스를 복원한다.

```powershell
.\.venv\Scripts\python.exe -X utf8 scripts/check_treasury_procedure_sources.py --cache .local/treasury-procedure/official --output .local/treasury-procedure/verified.json
node scripts/evaluate-public-review.mjs .local/acceptance-2026-12-13-pm/treasury-law/search-frozen.json 4188 .local/acceptance-2026-12-13-pm/treasury-law/search-baseline.json
```

### 세 회사 자기주식 계획 승인 근거

**공시 변경 사례 → 세 회사 자기주식 비교 → 보유·처분계획 승인 근거**를 연다. 세 회사의 2026년 3월 26일 정기주총 안건과 정관 변경의 가결 행을 두 기관에서 확인할 수 있다. **공시 질문**에서 `2026-03-26 기준 경보제약 자기주식보유처분계획이 정기주총에서 승인됐나요? 접수 20260326002440`을 입력하면 해당 KIND 접수의 두 위치가 열린다. 조회일을 3월 25일로 바꾸거나 다른 제출회사를 입력하면 지정 범위의 안건표는 미확인이다. [KIND 경보제약 주총 결과](https://kind.krx.co.kr/external/2026/03/26/002440/20260326005094/91482.htm)

해당 질문의 **검색 후보와 원문 위치**에서 같은 기관 접수의 청크를 확인한다. 종근당홀딩스의 실제 승인과 법무부의 연간 승인 절차를 함께 물으면 주총 안건과 법무부 문답을 별도로 찾는다. `RestorePublicReview`로 안건표를 포함한 업무 검색 인덱스를 복원한다.

```powershell
.\.venv\Scripts\python.exe -X utf8 scripts/check_treasury_approval_meetings.py --refresh --passages-output .local/event-search/treasury-meetings-verified.json
node scripts/evaluate-public-review.mjs .local/acceptance-2026-12-13-pm/treasury-approval/search-frozen.json 4188 .local/acceptance-2026-12-13-pm/treasury-approval/search-baseline.json
```

### 세 회사 자산총계의 분기와 정정 판본

[자산 2조원 준비](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-assets)의 회사별 표에서 2025년 결산과 2026년 1분기·반기·3분기의 별도·연결 원문을 확인한다. [공시 질문](http://127.0.0.1:4188/Key-Disclosure-Points/#chat)에서 `2026-10-22 기준 종근당 2026년 반기 별도·연결 자산총계 정정본`을 입력한다. 세 접수가 나오고, `20261022000477`을 고르면 그 판본의 두 공식 원문이 열린다. 조회일을 10월 21일로 바꾸면 해당 접수의 값은 미확인이다. [DART 지정 판본](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261022000477)

질문 마지막에 `KIND`를 넣으면 접수 시각과 함께 세 KIND 판본을 고를 수 있다. 17:26 접수 `20261022000682`의 원문을 대조한 뒤 같은 화면의 **DART 대응 정정 검토** 링크를 누르면 기존 정정 검토 `20261022000477`을 같은 조회일로 연다. [KIND 지정 판본](https://kind.krx.co.kr/external/2026/10/22/000682/20261022001617/11012.htm#toc_22)

`2026-03-26 기준 종근당 2025년 결산 별도 자산총계와 주총 승인 여부 KIND 원문`에서 사업보고서와 정기주총 결과를 각각 연다. 조회일을 3월 25일로 바꾸면 승인 근거는 미확인이다. 3분기에서는 KIND 최초 `20261116002285`와 정정 `20261116002562`의 접수와 표를 각각 확인한다. [KIND 결산 승인 가결 행](https://kind.krx.co.kr/external/2026/03/26/001137/20260326002996/91482.htm)

`2026-05-15 기준 세 회사 2026년 1분기 별도·연결 자산총계를 각각 확인`하고 **검색 후보와 원문 위치 → 후보 검색 실행**을 선택한다. 경보제약의 연결재무제표 해당사항 없음 위치를 포함해 필요한 근거 6개를 확인한다. `RestorePublicReview`가 자산 행과 관련 승인 원문을 포함한 인덱스를 복원한다.

```powershell
.\.venv\Scripts\python.exe -X utf8 scripts/group_asset_evidence.py --cache .local/group-assets/dart --output .local/group-assets/verified.json --refresh
.\.venv\Scripts\python.exe -X utf8 scripts/group_asset_kind_evidence.py --output .local/group-assets/kind-verified.json --refresh
node scripts/evaluate-public-review.mjs .local/acceptance-2026-12-13-pm/group-assets/frozen.json 4188 .local/acceptance-2026-12-13-pm/group-assets/baseline.json
node scripts/evaluate-public-review.mjs .local/acceptance-2026-12-13-pm/asset-kind/frozen.json 4188 .local/acceptance-2026-12-13-pm/asset-kind/baseline.json
node scripts/evaluate-public-review.mjs .local/acceptance-2026-12-13-pm/asset-kind/full-period-approval-frozen.json 4188 .local/acceptance-2026-12-13-pm/asset-kind/full-period-approval-baseline.json
node scripts/evaluate-public-review.mjs .local/acceptance-2026-12-13-pm/asset-kind/search-frozen.json 4188 .local/acceptance-2026-12-13-pm/asset-kind/search-baseline.json
```

### 세 회사 공시 담당자의 인수 검증

실제 업무 담당자가 개발판의 **공시 변경 사례**에서 아래 검토를 진행한다. 각 과제의 수행을 마친 후에 판정 기준과 대조한다. 검증용 메모를 사용하고, 인수 기록에는 회사, 조회일, 접수번호, 대조한 공개 원문 링크, 확인·보류 결과만 남긴다.

[세 회사 공시 인수 화면](http://127.0.0.1:4174/Key-Disclosure-Points/#changes-review-handoff)에서 접수, 공식 원문, 미확인 항목을 바로 열 수 있다. 각 접수에 **추가 확인으로 기록**을 누른 뒤 같은 브라우저·접수·조회일에서 새로고침한다. 인수 결과는 실제 담당자가 확인한다.

[종근당 정정 이력](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-revision-review?company=ckd&asOf=2026-10-22) · [종근당홀딩스 회사채](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-hold-bond-offering?asOf=2026-11-16) · [경보제약 시설투자·정책자금](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-kb-facility-funding?asOf=2026-08-27)

| 담당자 과제 | 판정 기준 |
| --- | --- |
| 종근당 2026년 반기보고서에서 10월 22일 17:26 정정을 선택한다. 정정표·본문과 실제 첨부 메뉴를 연다. 17:46 판본을 열고 첨부를 어느 판본에서 처음 확인할 수 있는지도 검토한다. | 17:26 `20261022000477`과 17:46 `20261022000500`을 구분하고, 정정표의 기재와 누적 첨부의 게시일을 따로 확인한다. 10월 22일 게시일부터 확인하며 최초 첨부 접수는 미확인으로 남긴다. 접수별 기록을 다른 판본의 상태로 사용하지 않는다. |
| 종근당홀딩스 제4-2회 회사채의 11월 16일 공시를 열어 운영자금과 타법인증권 취득자금의 계획·사용액을 확인한다. 같은 사례를 11월 15일 기준으로 조회한다. | DART `20261116002123` 또는 KIND `20261116002430`의 9월 30일 기준 운영자금 계획 15,000백만원과 타법인증권 취득자금 계획 30,000백만원, 각각의 실제 사용 0백만원을 확인한다. 11월 15일에는 3분기 사용액을 미확인으로 남긴다. |
| 경보제약의 반기보고서와 기관의 정책자금 자료를 비교한다. 8월 27일과 28일을 순서대로 조회한 뒤 11월에 공개된 3분기 접수를 다시 연다. | 반기 DART `20260814003323`의 960억원 계획을 연다. 406억원·신청액 200억원은 산업통상부 8월 27일과 금융위 8월 28일 자료에서 확인한다. 투자 범위, 실제 대출 실행, 집행·준공은 미확인이다. 3분기 DART `20261116001891`의 이사회 가결과 메모를 확인한다. |

각 사례에서 **접수 선택 → 공식 원문 위치 열기 → 확인·미확인 구분 → 기록 저장 → 새로고침 후 같은 접수의 기록 확인**이 모두 통과하면 90%로 기록한다. 막힌 경우에는 접수와 작업 단계, 화면에서 확인한 상태를 남긴다. 390픽셀 개발 테스트에서 세 사례의 접수 선택과 근거·기록 분리를 확인했다. 실제 업무 담당자의 결과는 인수 시 기록한다.

종근당 정정을 10월 22일 기준으로 열었으면 **이 접수의 검토 기록 열기**를 통해 접수번호를 유지한 채 기록 화면으로 이동한다. 12월 15일 개발 테스트에서 17:26 기록이 17:46의 현재 메모로 복사되지 않았다. 홀딩스는 11월 15일에 3분기 기록이 미확인이며, 경보제약은 반기와 3분기 접수의 메모를 각각 새로고침했다.

12월 14일 개발 리허설에서는 첫 DART 연결 실패 뒤 두 정정판의 정정표·I.4·첨부 메뉴와 세 회사의 지정 원문을 재대조했다. 대응 접수 링크는 같은 조회일을 유지한다. 경보제약 3분기 접수를 고르면 비교표에서도 같은 접수의 원문을 연다. 다음 인수에서 실제 공시 담당자가 위 과제를 수행하고 세 사례별 통과 여부를 기록한다. 전체 통과 시 공개 공시 검토 인수 기준은 18/20이다. [개발 리허설 결과](DEVELOPMENT_STATUS.md#2026-12-14--세-회사-인수-화면의-접수원문기록-검증)

```powershell
npm run check
node --test tests/public-case-record.test.mjs tests/revision-review.test.mjs
.\scripts\resume-dev.ps1 -Action RefreshRecentFilings -Through 2026-12-14
.\scripts\resume-dev.ps1 -Action RefreshRevisions -Through 2026-12-14
.\scripts\resume-dev.ps1 -Action RefreshFormReview -Through 2026-12-14
```

### 세 회사의 공개 사례 재현

[종근당 CP 안내공시 보완 사례](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-ckd-cp-review)에서 개정 발표·시행일, 적용 조문, 원문과 차기 안내공시 초안을 차례로 연다. 7월 안내공시의 신청 문구와 11월 3분기보고서의 신청 시점을 대조한다. 2024년 AA 이력과 2026년 평가 결과 미확인을 구분하고, 이후 안내공시나 평가증이 공개되면 보완 판단을 갱신한다.

### 종근당 CP 2026년 공개 후속 확인

12월 15일 17:16 KST에 DART·KIND 안내공시, 공정위 두 검색 목록, 조정원과 종근당 평가증을 다시 확인했다. 2026년 종근당의 결과와 유효기간은 미확인이다. 마지막 정기 조회의 조정원 오류는 재시도에서 해소했다.

조정원은 12월 17일 15시 행사를 예고했고, 기사·홍보자료 배포는 당일 18시 이후로 안내했다. 18시 이후 새로 게시된 공정위 보도자료와 붙임의 회사명, 종근당 인증 페이지의 평가증, DART·KIND 후속 접수의 본문을 각각 확인한다. 2026년 평가에서 종근당이 지정됐는지, 어떤 등급인지, 유효기간의 시작일·종료일이 기재됐는지를 증빙별로 판정한다. 근거가 생긴 항목만 새 접수와 원문 위치를 초안에 추가한다. [조정원 공지](https://www.kofair.or.kr/home/board/brdDetail.do?menu_cd=000043&num=2362)

```powershell
.\.venv\Scripts\python.exe -X utf8 scripts/scan_ckd_cp_followup.py
.\scripts\resume-dev.ps1 -Action RestorePublicReview
node scripts/build.mjs --dev-preview
```

조회 결과는 `.local/cp-followup/latest.json`에 저장한다. 기관 목록이나 평가증 이미지가 달라지면 새 후보를 열고 기존과 비교한다. 공시 챗봇에서 `2026-12-14 기준 종근당 2026년 CP 평가 결과와 지정 유효기간이 발표됐나요?`를 입력한다. 2024년 평가의 AA와 2025-01-01~2026-12-31은 별도 질문에서 확인한다. 5월 14일과 15일을 나누어 1분기보고서 신청 행의 공개일 경계를 재현한다. 결과 발표를 확인하면 개발 브랜치의 검토 자료와 고정 평가를 갱신한다. 담당자 인수 확인이 공개 공시 검토 진척 90%의 기준이다.

공시 챗봇 답변 아래에서 검색 후보, 실제 채택 행과 보류 항목을 확인한다. 현재 등록된 CP 공시 4건의 원문은 복원 작업에서 DART·KIND 각각 검증한다. 인증 이미지·기관 일반 기준은 사례의 원문 링크에서 확인한다. 새 등급 발표는 기업명과 평가연도가 일치하는 원문을, 유효기간은 시작일·종료일이 적힌 원문을 대조한 뒤 갱신한다.

[7월 CP 안내공시 검토 기록](http://127.0.0.1:4174/Key-Disclosure-Points/#changes-ckd-cp-record?asOf=2026-12-14&receipt=20260722800459)에서 **공시 검토표 미리보기 → 공시 검토표 다운로드**를 누른다. DART의 두 파일을 같은 저장 상태에서 내려받아 원문 링크·위치·초안이 같고 메모는 선택본에만 있는지 확인했다. KIND 접수에서도 별도 파일 수신을 확인했다. 공시 챗봇에서 `2026-12-14 기준 종근당 2026년 CP 평가 결과와 지정 유효기간을 KIND 접수 20260722000459에서 확인해줘.`를 입력하면 같은 KIND 접수의 기록 링크가 나온다. 7월 21일로 조회하면 그 안내공시의 기록 링크가 표시되지 않는다.

[종근당 무상증자 검토](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-ckd-bonus?asOf=2025-05-15&receipt=20250515001363)에서 13,174,420주와 13,802,780주를 대조한다. 조회 기준일을 2025년 1월 16일에서 17일로 바꾸면 거래소 추가상장 공지와 회사의 상장 예정일 표가 표시된다. 5월 14일에는 분기보고서의 주식총수와 단주 매입이 미확인이다. [근거와 재현](RAG_DESIGN.md#종근당-무상증자의-권배락과-실제-주식-발행)

[경보제약의 4월 11일 추가 확인 목록](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-review-queue?company=kb&asOf=2026-04-11&review=follow_up)에서 이전에 해당 날짜로 기록한 접수를 연다. 뒤로 가면 조건이 복원된다. 브라우저에 기록이 없으면 실제 기록이 있는 날짜와 상태를 지정하거나 전체 상태에서 확인한다.

[경보제약 시설투자와 정책자금](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-kb-facility-funding?asOf=2026-08-28&receipt=20260814003323)에서 금융위 406억원과 회사 960억원의 원문을 연다. 8월 27일에는 금융위 홈페이지 게시가 미확인이다. 같은 반기 접수에서 기록한 뒤 [8월 28일 사례 검토 목록](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-review-queue?company=kb&asOf=2026-08-28&review=pending)을 열면 새 기관 원문을 재대조할 수 있다. 11월 16일부터 별도 3분기 접수로 검토한다. [검증과 재현](RAG_DESIGN.md#경보제약의-시설투자와-금융위-정책자금)

[11월 16일 3분기 DART 판본](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-kb-facility-funding?asOf=2026-11-16&receipt=20261116001891)에서 이사회 9월 16일 신규 약정 가결 행을 연다. 같은 날짜 [KIND 판본](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-kb-facility-funding?asOf=2026-11-16&receipt=20261116002174)에서는 KIND 원문 행을 확인한다. 11월 15일과 반기 접수에서는 회사 이사회 결의가 미확인이다. 계약서 체결, 실제 대출 집행과 준공 근거가 별도로 공개되면 원문 위치를 대조한다.

[종근당 최근 후보](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-revision-review?company=ckd&asOf=2026-12-12)에서 12월 11일 배당 안내의 KIND 원문과 대응 DART를 연다. 업무 공시의 사례 링크에는 확인된 접수와 조회일이 남는다.

[경보제약 집행정지와 기관 안내](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-kb-appeal-notices?asOf=2026-10-12)에서 9월 29일 결정과 9월 30일 송달, 허가취소 23개 품목과 급여 22품목을 비교한다. 10월 5일과 6일에 결정일 표시, 10월 12일에 본안 사건번호가 나오고 판결 결과는 미확인인지 확인한다. [검증 절차](RAG_DESIGN.md#경보제약의-기관-안내와-공시-날짜-대조)

[종근당 자기주식 신탁 검토](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-ckd-treasury-trust?asOf=2025-01-24&receipt=20250124000375)에서 115,800원 차액의 DART·KIND 원문과 실제 취득 합계 149,997주를 연다. 1월 23일 조회에서는 최종 취득액이 미확인인지 확인한다. [근거와 재현](RAG_DESIGN.md#종근당-보유-자기주식의-신탁-체결부터-만기-해지까지)

[홀딩스 회사채 자금 사용](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-hold-bond-offering?asOf=2026-11-16&receipt=20261116002123)에서 제4-2회 운영자금의 0을 열어 같은 DART·KIND 행을 확인한다. 조회일을 11월 15일로 바꾸거나 경보제약으로 질문하면 해당 실제 사용액은 미확인이다. [실제 자금 사용의 검증](RAG_DESIGN.md#홀딩스-회사채-발행-계획과-실제-자금-사용)

[홀딩스 KIND 대응 접수](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-hold-bond-offering?asOf=2026-11-16&receipt=20261116002430)의 **선택한 접수의 원문**에서 이번 판본의 10곳과 타법인증권 취득자금의 계획 30,000백만원·실제 사용 0백만원을 확인한다. [홀딩스 검토 목록](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-review-queue?company=hold&asOf=2026-11-16)에서 두 접수의 개별 상태를 확인하고 선택한 접수로 돌아온다.

### 경보제약 정책자금 검색 복원

`.\scripts\resume-dev.ps1 -Action RestorePublicReview`는 업무 공시와 함께 경보제약 DART 4개 접수, 각 정기보고서의 KIND 대응 2개, 금융위 보도자료의 공식 본문·PDF를 확인하고 인덱스를 만든다. 브라우저 [공시 질문](http://127.0.0.1:4188/Key-Disclosure-Points/#chat)에서 `2026-08-28 기준 경보제약 공장 투자금액 406억원과 DART 반기보고서의 960억원을 원문으로 비교해줘`라고 묻고 **검색 후보와 원문 위치**를 연다. 금융위 공개일과 DART 접수번호가 각각 맞는지 확인한다. 평가 PC에 고정 질문이 있을 때 아래 명령으로 전후를 반복한다.

[경보제약 3분기 KIND 접수](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-kb-facility-funding?asOf=2026-11-16&receipt=20261116002174)는 KIND 문단과 해당 접수의 검토 기록을 연다. 조회일을 11월 15일로 바꾸면 같은 접수는 미확인이다. 동일한 9월 말 사업기간의 DART 접수는 `20261116001891`이다.

공시 질문에 `2026-11-16 기준 경보제약 국민성장펀드 KIND 접수 20261116002174의 3분기보고서 투자계획`을 입력한다. 답변의 **20261116002174 검토 열기**에서 같은 접수와 조회일을 선택한다. 공개 전날에는 미확인을 표시한다.

```powershell
node scripts/evaluate-public-review.mjs .local/acceptance-2026-12-13-pm/funding-search/frozen.json 4188 .local/acceptance-2026-12-13-pm/funding-search/baseline.json
node scripts/evaluate-public-review.mjs .local/acceptance-2026-12-13-pm/funding-kind/frozen.json 4188 .local/acceptance-2026-12-13-pm/funding-kind/baseline.json
```

[사례 검토 목록](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-review-queue)에서 경보제약과 조회일을 지정한다. 공급계약 해지 `20260410800707`의 현재 상태와 이전 조회일 링크를 확인하고 그 접수로 이동한다. [범위와 검증](RAG_DESIGN.md#세-회사의-사례-검토-목록)

[공시 질문](http://127.0.0.1:4188/Key-Disclosure-Points/#chat)에서 `2025-03-18 기준 종근당홀딩스 2024년 결산 감사보고서 제출 KIND 20250318000944의 연결과 별도 당기순이익을 비교해줘`를 묻는다. 두 표의 KIND 행을 열고, 별도 법인세차감전순이익은 다른 항목인지 확인한다. [원문과 재검증](RAG_DESIGN.md#홀딩스-2024년-감사보고서의-kind-재무-행)

[같은 접수의 이전 조회일 기록](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-kb-supply-contract?asOf=2026-04-11&receipt=20260410800707)에서 4월 10일의 기록이 있으면 해당 날로 이동한다. 현재 검토표의 조회일과 메모는 현재 기록을 기준으로 확인한다. 4월 9일 같은 접수 주소는 미확인이다. [기록 범위 검증](RAG_DESIGN.md#공개-사례의-이전-조회일-기록)

[공시 질문](http://127.0.0.1:4188/Key-Disclosure-Points/#chat)에서 `2026-07-01 기준 종근당홀딩스 제4-1회 회사채 KIND 20260701000798의 실제 발행금액과 납입기일을 알려줘`를 실행한다. 검색 후보에서도 16:32와 같은 KIND 접수를 확인한다. 검증된 행이 없는 지정 접수의 질문은 미확인으로 표시한다. [검색 검증](RAG_DESIGN.md#답변과-검색-후보에서-지정-접수-유지)

[홀딩스 회사채 상장 확인](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-hold-bond-offering?asOf=2026-07-02)에서 예탁결제원 상장일 원문 두 건을 연다. 7월 1일에는 회사 발행실적을 확인한다. 검토실에서 `2026-07-02 기준 종근당홀딩스 KR6001632G76의 상장일은?`을 묻고 검색 후보에서 같은 코드만 대조한다. [원문과 재현](RAG_DESIGN.md#홀딩스-회사채의-예탁결제원-상장-기록)

[자산 2조원 준비](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-assets)에서 세 회사의 기존 소집공고, 사전 행사기간 원문과 전자주총을 열 때 추가할 사항을 연다. 2026년 11월 24일과 25일의 조회에서 법무부 가이드 표시를 대조한다. `2026-11-25 기준 경보제약 전자주총 소집공고와 기존 전자투표를 비교해줘`로 검토실에서 같은 원문을 확인한다. [검증과 재현](RAG_DESIGN.md#세-회사의-소집공고와-전자주총-준비)

[공급계약 사례 검토](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-kb-supply-contract?asOf=2026-04-10)에서 경보제약 직접 제출 `20260410800707`을 선택한다. 메모를 기록하고 홀딩스 `20260410800731` 및 4월 9일 조회에서 범위가 분리되는지 확인한다. **공시 검토표 미리보기**로 같은 접수의 원문과 선택형 메모를 확인한다. `node --test tests/public-case-record.test.mjs`로 기록 범위와 파일 내용을 재검증한다.

[공시 질문](http://127.0.0.1:4188/Key-Disclosure-Points/#chat)에서 `2025-11-14 기준 종근당 DART 20251114001538에서 배곧 토지 취득 완료를 알려줘`로 DART 문단과 대응 KIND를 연다. 11월 13일에는 원문이 미확인이다. 경보제약·홀딩스의 2022년 계약 체결과 홀딩스 회사채 초기 판본도 두 기관의 접수를 지정해 확인한다. DART·KIND 접수 연결은 같은 원문을 대조한 경우 기록한다. [원문과 명령](RAG_DESIGN.md#kind와-dart에서-확인한-같은-판본)

[홀딩스 회사채 발행](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-hold-bond-offering?asOf=2026-06-25)에서 17:12 정정의 모집총액 전후와 17:16 공시의 이자율 공란을 각각 연다. 6월 30일에는 확정 이자율, 7월 1일에는 실제 발행 보고를 확인한다. `2026-07-01 기준 종근당홀딩스 제4-1회·제4-2회 회사채 KIND 20260701000798의 실제 발행금액과 납입기일을 알려줘`로 해당 접수의 각 행을 확인한다. [공시별 재검증](RAG_DESIGN.md#홀딩스-회사채의-모집금액-증액과-발행실적)

[홀딩스 감사보고서의 정정 갈음](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-hold-audit-followup?asOf=2025-03-18)에서 감사 전후 수치와 2월 17일 관련공시 링크를 대조한다. 조회일을 3월 17일로 바꾸면 갈음 원문은 미확인이다. `2025-03-18 기준 종근당홀딩스 감사보고서 제출 KIND 20250318000944에 손익구조 공시 정정을 갈음한다고 기재됐어?`를 묻고 16:26 접수의 두 원문 행을 연다. [공식 원문과 재검증](RAG_DESIGN.md#홀딩스-감사보고서-제출의-정정-갈음)

[공급계약 체결·해지](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-kb-supply-contract?asOf=2026-04-10)에서 경보제약·홀딩스가 낸 네 금액의 원문 행을 대조한다. 4월 9일은 해지 공시 미확인이다. `2026-04-10 기준 종근당홀딩스가 낸 자회사 경보제약 원료의약품 공급계약 최초 계약금액과 해지 잔액의 원문을 비교해줘`를 공시 질문에 넣어 홀딩스 두 판본만 확인한다. [재검증 명령과 원문](RAG_DESIGN.md#경보제약과-홀딩스의-공급계약-체결과-해지)

[공시 질문](http://127.0.0.1:4188/Key-Disclosure-Points/#chat)에서 `2025-11-14 기준 종근당 배곧 2025년 3분기보고서에 토지 취득 완료가 어떻게 나와?`를 묻고 KIND 문단을 연다. 11월 13일, 홀딩스, 2026년 3분기는 각각 미확인이다. [배곧 진행 이력](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-ckd-bay-investment?asOf=2025-11-14)에서도 같은 회사 보고를 확인한다. [유료 비교와 확인 기준](RAG_DESIGN.md#배곧과-결산의-유료-gpt-웹-비교)

[공시 질문](http://127.0.0.1:4188/Key-Disclosure-Points/#chat)에서 `2025-04-09 기준 종근당이 낸 CKD371 품목허가 정정 공시 KIND 20250409000753의 정정 사유를 보여줘`를 묻는다. KIND 공개 19:46과 대응 DART 접수 `20250409800753` 아래에서 정정 사유를 연다. 4월 8일 기준의 같은 접수는 미확인이다. [교차 접수 검증](RAG_DESIGN.md#kind-접수번호로-원문-고정)

[배곧 공시 진행 이력](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-ckd-bay-investment?asOf=2025-12-10)에서 조회일을 2025년 12월 11일로 바꾸고 후속 해명에서 나온 계약 체결 문장을 연다. 이어 2026년 6월 10일과 11일로 바꿔 시설투자 원문이 공개일에 나타나는지 확인한다. [시점과 원문 기준](RAG_DESIGN.md#종근당-배곧-공시의-공개-순서)

[공시 질문](http://127.0.0.1:4188/Key-Disclosure-Points/#chat)에서 `2025-03-14 기준 종근당 2024년 결산 연결 당기순이익 감사 전후 원문과 차액을 보여줘`를 묻는다. 3월 13일로 바꾸면 감사 전 공시의 110,811,755천원만 확인할 수 있다. 3월 14일에는 감사보고서 제출 공시의 111,441,725,001원과 표시값 차이가 추가된다. [세 회사의 2024년 결산](RAG_DESIGN.md#세-회사의-2024년-결산-감사-전후)

[엠파맥스에스정의 최초·정정 비교](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-ckd-marketing-approval)에서 허가일과 확인일, 정정표의 주요내용과 본문의 갈음 문장을 각각 연다. `2025-04-08 기준 종근당 CKD371 최초 품목허가 공시에 임상 3상 결과가 추가됐나?`를 물으면 최초 접수만 표시한다. 4월 9일 기준 `20250409800753`을 지정하면 정정의 근거가 열린다. [DART·KIND 재검증 명령](RAG_DESIGN.md#엠파맥스에스정-품목허가의-정정-범위)

[종근당 배곧 부지 취득과 시설투자](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-ckd-bay-investment)에서 취득가액 행을 열어 회사별 DART와 KIND 문서를 확인한다. `2025-06-12 기준 종근당의 배곧 부지 취득가액과 자산 대비 비율, 잔금 예정일`을 공시 질문에 입력한다. 실제 지급일을 물으면 미확인이다. [당일 목록과 검색 재검증 명령](RAG_DESIGN.md#종근당-배곧-부지-취득의-원문)

새 업무 질문 8개의 유료 GPT 첫 답변 비교와 수정판 재검증은 [채점 기록](RAG_DESIGN.md#등록한-공시에-대한-추가-질문-8개)에서 확인한다. 로컬 평가 파일이 있는 PC는 `node scripts/evaluate-public-review.mjs .local/five-hour-qa-2026-12-12/followup/desk-recheck-dividend-source-suite.json 4188`로 재현한다. 연말 보유에 관한 배당 검증은 같은 행에서 그 문장이 있는 위치를 인용한다. [공시 질문](http://127.0.0.1:4188/Key-Disclosure-Points/#chat)에서 `2026-09-30 기준 경보제약 9월 30일 영업정지 정정의 결정문 송달일과 재판부의 결정일, 본안 판결 결과`를 물어 별도의 상태로 표시되는지 확인한다.

`.\scripts\resume-dev.ps1 -Action RefreshRecentFilings`로 DART·KIND 목록을 갱신한다. [최근 정정 검토](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-revision-review)의 KIND 후보에서 종근당 12월 11일 배당 안내와 의결권 설정의 각각의 원문을 연다. 동일 원문 검증 명령은 [DART·KIND 원문 대조](RAG_DESIGN.md#연말-배당-안내와-의결권-공시의-로컬-수집)에 있다.

`python -X utf8 scripts/prepare_public_event_evidence.py --cache .local/event-search/official --restore --expected src/public-disclosure-events.json --output .local/event-search/verified.json`으로 등록 원문과 로컬 스냅샷을 대조한다. [공시 질문](http://127.0.0.1:4188/Key-Disclosure-Points/#chat)에서 `2026-04-10 기준 경보제약과 종근당홀딩스가 제출한 판매 공급계약 해지의 해지금액과 상대방을 비교해줘`를 입력한다. 두 제출본의 접수를 구분한 뒤 경보제약 금액의 인용에서 DART 원문 행을 확인한다.

`./scripts/resume-dev.ps1 -Action RestorePublicReview` 후 공시 질문 하단의 **검색 후보와 원문 위치**를 연다. 같은 화면에서 `2026-10-31 기준 경보제약 분기 잠정실적 순이익`을 물으면 기간과 접수 선택부터 표시한다. 분기를 지정하면 해당 공개 원문에서 검색한다.

`2026-02-11 기준 종근당홀딩스 2025년 결산 손익구조 변경 공시의 연결 영업이익과 변동 원인`을 물으면 홀딩스 자체 접수의 행이 열린다. 날짜를 2월 10일로 바꾸면 자회사 공시에 있는 수치가 홀딩스 자체 수치로 표시되지 않는다.

[경보제약 결산 감사 전후 · 감사 전 기준](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-kb-annual-audit?asOf=2026-03-15)에서 조회일을 2026년 3월 16일과 18일로 바꾼다. 16일에는 감사 전후 세전이익을 열어 순이익 차액의 산식을 확인하고, 18일에는 사업보고서 포괄손익계산서의 법인세비용 행도 연다. 기준일은 주소에 남아 새로고침이나 공유 링크에서도 같은 날짜를 연다. 고정 질문은 로컬 평가 파일이 있는 PC에서 `node scripts/evaluate-public-review.mjs .local/five-hour-qa-2026-12-12/followup/tax-bridge-frozen.json 4188`로 재현한다. [기존 공시 보관함 주소](http://127.0.0.1:4188/Key-Disclosure-Points/#history)도 개발판에서 열 수 있다.

`2025-03-25 기준 종근당 2024년 사업보고서의 연결 당기순이익` 질문의 두 판본 중 정정본을 선택하면 `20250325000403`의 같은 금액 행이 열린다. 조회일을 3월 24일로 바꾸고 정정 접수를 지정하면 미확인으로 표시된다.

[종근당 2024년 사업보고서 정정](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-ckd-annual-amendment)에서 연결 손익과 연결·별도 자본변동표를 열고 **재무제표 주석 비교**에서 법인세비용·기타자본·지급보증의 최초·정정 원문을 대조한다. **공시 검토 상세**에서 정정신고의 변경 범위를 연다. PC에 평가 파일이 있으면 `node scripts/evaluate-public-review.mjs .local/five-hour-qa-2026-12-12/followup/ckd-notes-frozen.json 4188`로 시간·회계범위·접수번호·공란을 검증한다.

종근당 17:26 정정 접수를 직접 연 뒤 조회 기준일을 10월 25일과 10월 21일로 바꾼다. 두 경우 모두 같은 접수번호를 유지한다. 공개 전에 해당하는 10월 21일에는 원문을 미확인으로 표시한다. 기준일을 지우면 현재 보기에서 앞서 남긴 메모가 다시 나타난다.

[경보제약 9월 30일 영업정지 정정](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-revision-review/20260930000336?company=kb)과 [홀딩스 자회사 공시](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-revision-review/20260930800443?company=hold)를 연다. 14:10과 14:32 공개 시각, 각 제출회사의 정정표·전후 본문에서 DART와 KIND 행을 대조한다. `2026-09-30 기준 종근당홀딩스와 경보제약이 제출한 9월 30일 영업정지 정정 접수를 각각 보여줘`를 입력하면 두 접수를 함께 확인할 수 있다.

경보제약 9월 30일 정정 검토에서 **3분기보고서의 항소심 진행 상황**을 열고 날짜·품목별 내용을 확인한다. 조회일을 11월 15일로 설정하면 3분기 근거는 표시되지 않는다. 현재 범위에서 **별도 후속 공시 검토 필요** 필터와 검토표를 비교한다. 정정 전체 확인이 남은 홀딩스 10월 12일 사례에서는 **후속 원문 대조 완료 기록**을 선택해 후속 상태만 닫을 수 있다.

위 두 제출회사의 정정 검토에서 **같은 날 공개된 3분기보고서의 소송 진행상황 비교**를 열고 1심·2심 원문을 각각 확인한다. [공시 질문](http://127.0.0.1:4188/Key-Disclosure-Points/#chat)에서 `2026-11-16 기준 종근당홀딩스와 경보제약의 2026년 3분기보고서에서 23개 품목 허가취소 소송의 진행상황을 비교해줘`로 재현한다.

비교 표 아래의 **앞선 반기보고서의 기재**에서 두 회사의 8월 14일 접수와 홀딩스 10월 12일 정정본을 연다. 각 반기보고서의 기준기간은 6월 말이며 11월 16일 공개한 3분기보고서는 9월 말 기준이다.

[종근당 17:26 판본](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-revision-review/20261022000477?company=ckd)에 검토 기록을 남긴 뒤 [17:46 판본](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-revision-review/20261022000500?company=ckd)에서 앞선 기록과 이번 접수의 검토 상태를 확인한다. 실제 브라우저 저장 검증에는 같은 브라우저 프로필을 사용한다. 검토표에는 연결한 KIND 공개 시각과 선택 접수의 원문을 표시한다.

[종근당 정정 목록](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-revision-review?company=ckd)의 **검토할 접수**에서 10월 22일 공시 제목과 KIND 15:41·17:26·17:46을 각각 확인한다. KIND 공개 시각을 확인한 근거가 없는 접수는 날짜만 표시한다.

[종근당 자기주식보고서 변경 사례](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-treasury)의 10월 22일 세 접수를 연다. KIND 후보도 함께 보려면 로컬에서 `./.venv/Scripts/python.exe -X utf8 scripts/scan_kind_review_candidates.py --from 2026-10-22 --through 2026-10-22 --company ckd`를 실행하고 [최근 정정 검토](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-revision-review?company=ckd)를 새로 고친다. 각 후보의 DART 검토 링크와 KIND 정정표를 확인한 뒤, 기본 명령으로 최근 후보 목록을 다시 조회한다.

[공시 질문](http://127.0.0.1:4188/Key-Disclosure-Points/#chat)에 `2026-10-22 기준 종근당 10월 22일 자기주식보고서 최초 첨부 표기의 정정표와 실제로 처음 첨부한 접수번호를 구분해줘`를 입력한다. 15:41 표기의 DART 행이 열리고, 실제로 처음 첨부한 접수와 시각은 미확인이다. `종근당 2026년 반기 자기주식보고서 날인본`을 물으면 DART와 KIND 별도 원문이 나온다. KIND 접수 `20261022000445`를 단독으로 조회하면 그 별도 문서와 시각 미확인만 표시된다. 두 원문 재검증은 [첨부 원문 검증](RAG_DESIGN.md#종근당-10월-22일-정정-접수의-kind-원문)을 따른다.

같은 화면에서 `2026-12-12 기준 종근당 2026년 반기보고서 최초 제출 당시 자기주식보고서 첨부 여부와 보유현황`을 물으면 최초 접수 `20260814003547`에 고정된다. 626,712주 표 행과 상세 보유현황 기재 생략 문단을 각각 열고, 누적 첨부 메뉴의 게시일이 최초 제출일과 다름을 확인한다. 조회 기준일을 `2026-08-13`으로 바꾸면 최초본 근거가 미확인이다.

`2026-10-22 기준 종근당 2026년 반기 최초 제출 때와 정정 제출 때 자기주식보고서 첨부·본문 비교`에서는 정정본의 합계 행과 행사기간 문단을 각각 연다. 10월 22일 접수를 직접 지정하면 두 링크가 모두 해당 판본의 문서로 열린다.

[공시 질문](http://127.0.0.1:4188/Key-Disclosure-Points/#chat)에 `2026-10-22 17:30 기준 종근당 2026년 반기보고서 최신 자기주식보고서 정정표`를 입력하면 날짜 단위 조회와 접수번호 지정 안내가 나타난다. 같은 날 17:26 KIND 공시에 해당하는 판본은 [종근당 정정 접수 20261022000477](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-revision-review/20261022000477?company=ckd)에서 연다.

[공시 질문](http://127.0.0.1:4188/Key-Disclosure-Points/#chat)에 `2026-09-30 기준 CKD Holdings의 자회사 Kyongbo Pharm이 직접 공시한 2026년 9월 30일 영업정지 향후대책 정정 전후 본문`을 입력한다. 경보제약의 최초와 정정 접수 `20260831001253`·`20260930000336`의 본문 행을 확인한다. 홀딩스가 제출한 자회사 공시의 정정 접수는 `20260930800443`이다.

[홀딩스 10월 12일 정정 검토](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-revision-review/20261012000414?company=hold)의 **정정표와 본문이 다른 항목**에서 두 값의 발췌와 DART 행을 열어 본다. 같은 기준일의 날인본·검토보고서와 내려받은 검토표에서도 각각 대조할 수 있다.

[공시 질문](http://127.0.0.1:4188/Key-Disclosure-Points/#chat)에 `2026-11-16 기준 종근당홀딩스 2026년 반기 정정 20261012000414 자기주식 주식 종류와 교환사채 권리행사 종료일의 표기를 3분기 원문과 비교해줘`를 입력한다. 기준일을 11월 15일로 바꾸면 3분기 원문은 미확인으로 남는다. 11월 16일 결과에는 주식 종류와 종료일 두 주석의 원문이 나온다.

[공시 질문](http://127.0.0.1:4188/Key-Disclosure-Points/#chat)에 `2026-12-12 기준 종근당홀딩스 [정정]분기보고서(일반법인)(2026.09)의 XBRL 정오표 기재 여부`를 입력한다. 2026년 3분기의 원문은 미확인이다. 제목의 기간을 `(2023.09)`로 바꾸면 확인된 정정표와 정오표 미기재 설명을 볼 수 있다.

`./scripts/resume-dev.ps1 -Action RefreshRecentFilings`로 세 회사의 최근 7일 DART·KIND 후보를 각각 확인하고 [최근 정정 검토](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-revision-review)에서 **새로 고침**을 누른다. 둘 중 하나가 실패하면 그 기관 이름이 출력된다. 화면에서 마지막 성공 목록과 최근 실패를 구분한다. 12월 11일 종근당 DART 후보를 열어 결산배당 사전 안내와 주총 의결권 기준일의 원문 행을 각각 확인한다. [과거 조회와 별도 저장 명령](#최근-공시-목록의-조회-범위-보존)

이 문서의 개발판 링크를 같은 주소에서 확인하려면 `./scripts/resume-dev.ps1 -Action Pages -Port 4188`로 실행한다. Windows 브라우저에서 실제 메모 저장을 확인할 때는 개발판 서버를 실행 중인 이 PC에서 해당 주소를 연다.

[경보제약 조회공시 정정](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-revision-review/20240729800789?company=kb), [홀딩스 XBRL 정정](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-revision-review/20231201000260?company=hold), [종근당 전자투표 정정](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-revision-review/20230221002580?company=ckd)에서 검증된 행의 DART와 KIND 두 원문을 열 수 있다. [회귀 평가 입력](RAG_DESIGN.md#공개-공시-검토의-로컬-회귀-평가)

[공시 질문](http://127.0.0.1:4188/Key-Disclosure-Points/#chat)에서 회사 필터를 종근당으로 두고 `2026-12-11 기준 CKD Bio 2025년 결산 배당기준일`을 입력하면 해당 계열사의 원문 근거를 미확인으로 답한다. 같은 조건의 `CKD Pharm 2025년 결산 배당기준일`에서는 종근당의 실제 공시가 열린다.

[종근당홀딩스 XBRL 정정](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-revision-review/20231201000260?company=hold)에서 정정표와 정오표 미기재 설명을 각각 연다. [공시 질문](http://127.0.0.1:4188/Key-Disclosure-Points/#chat)의 `2023-12-01 기준 종근당홀딩스 2023년 3분기 XBRL 정정본의 정오표 기재 여부와 실제 변경 태그`에서 미확인 범위를 확인한다.

새 PC에서 `./scripts/resume-dev.ps1 -Action RestorePublicReview`로 공개 원문과 인덱스를 복원한다. 현재 배당 88개, 자기주식 38개, 정정과 별도 후속 123개 청크를 확인한다. 실제 집 PC에서의 복원과 중앙 DB 인증은 별도로 확인한다. [복원 절차](HOME_PC_HANDOFF.md#공개-공시-검토실과-검색-인덱스-복원)

[공시 질문](http://127.0.0.1:4188/Key-Disclosure-Points/#chat)에서 `2026-12-11 기준 CKD Pharm(185750) 2025년 결산과 CKD Holdings(001630) 2024년 결산의 주당 확정 배당금`을 재현한다. 회사마다 지정한 결산기의 주총 결정 행을 확인한다.

[대표 공시 사례](http://127.0.0.1:4188/Key-Disclosure-Points/#changes) 아래의 회사별 필터에서 각 회사 사례를 찾는다. 상세 화면의 **다른 공시 사례**에서 다른 주제로 이동하고 기존 직접 링크와 모바일 화면을 확인한다.

[경보제약 조회공시 관련 일자 정정](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-revision-review/20240729800789?company=kb)에서 최초·정정 본문, 정정표와 제출회사별 별도 후속 접수를 열어 본다. [공시 질문](http://127.0.0.1:4188/Key-Disclosure-Points/#chat)에 `2024-12-26 기준 경보제약 20240729800789 조회공시의 재공시예정일과 실제 후속 공시 접수를 구분해줘`를 넣으면 실제 후속 접수가 미확인이다. 기준일을 `2024-12-27`로 바꾸면 경보제약 직접 제출 `20241227800787`과 해당 원문 행을 확인한다. 작업 목록의 `별도 후속 공시 검토 필요`로 열고 `정정·후속 공시 원문 대조 완료 기록`을 저장해 이전 정정 기록과 새 기록을 비교한다.

[공시 질문](http://127.0.0.1:4188/Key-Disclosure-Points/#chat)에 `2024-12-27 기준 종근당홀딩스가 낸 20241227800836의 혐의 발생 금액을 원문 행으로 확인해줘`를 입력한다. 홀딩스의 접수와 금액 행, 법원 판결에 따라 변동될 수 있다는 원문을 확인한다. 회사명과 접수를 바꿔 경보제약 직접 제출 `20241227800787`을 각각 확인한다.

[경보제약 조회공시 정정 검토](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-revision-review/20240729800789?company=kb)의 **조회공시에 수반된 주권 거래 정지·해제**를 연다. [공시 질문](http://127.0.0.1:4188/Key-Disclosure-Points/#chat)에서 `2024-12-27 기준 경보제약 2024년 주권 거래정지 해제 예정 시각과 실제 해제 여부`와 `2025-03-18 기준 경보제약 2024년 주권 거래정지 해제 예정 시각과 실제 해제 여부`를 비교한다.

[세 회사 자산 2조원 준비](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-assets)에서 회사를 고르고 별도·연결 자산의 발췌와 DART 원문 행을 연다. [공시 질문](http://127.0.0.1:4188/Key-Disclosure-Points/#chat)에서 `2026-11-16 기준 종근당 2025년 말과 2026년 3분기 말 별도 자산총계를 비교하고 결산 주주총회 승인을 알려줘`를 실행한다. 11월 15일 기준으로 바꾸면 분기 값과 차액을 보류한다.

[2023년 전자투표 시간 정정](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-agm-vote-hours)에서 종근당과 홀딩스의 접속 시간과 공휴일 문구를 대조한다. [공시 질문](http://127.0.0.1:4188/Key-Disclosure-Points/#chat)에 `2023-02-21 기준 종근당과 종근당홀딩스 전자투표 시간 정정 접수`를 입력하면 두 접수 중 하나를 선택할 수 있다.

[공시 질문](http://127.0.0.1:4188/Key-Disclosure-Points/#chat)에서 `12월 10일 기준 종근당 2026년 결산배당 기준일`을 입력해 날짜 안내를 확인한다. `2026-12-10 기준`으로 완성하면 12월 11일 공개 공시는 조회되지 않는다.

[종근당 사업목적 정정](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-ckd-business-purpose)에서 금감원 안내, 적용 조문, 최초·정정본을 연다. [정정 검토](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-revision-review/20231114001135?company=ckd)의 **변경 사항별 원문**은 정정신고 부기와 정정 후 본문을 함께 보여 준다. 공표된 기재 생략 사유와 미확인 금액을 구분한다.

[종근당 2022년 임원 보수 정정](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-revision-review/20230316000376?company=ckd)에서 보수총액과 1인당 평균의 전후 원문 및 최초제출일 표기를 확인한다. [검토 재현과 수집 범위](RAG_DESIGN.md#종근당-2022년-임원-보수-정정의-원문-대조)

[공시 질문](http://127.0.0.1:4188/Key-Disclosure-Points/#chat)에서 `2025-12-12 기준 종근당 제13기와 경보제약 제39기 결산배당 기준일과 주총 의결권 기준일`로 회사별 원문 행을 확인한다. 과거 정정의 최초 접수와 변경 행은 공식 원문에서 대조한 뒤 후보에 올린다.

[공시 질문](http://127.0.0.1:4188/Key-Disclosure-Points/#chat)에서 `2025-12-12 기준 경보제약 2025년 결산배당 접수 20251212800705의 의결권 기준일과 설정 사유`를 확인한다. 후속 공고는 [공개 원문 수집](RAG_DESIGN.md#연말-배당-안내와-의결권-공시의-로컬-수집)으로 조회한다. 종근당 정관 신구대비표와 실제 승인 의안도 [비교 화면](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-ckd-dividend)에서 대조한다.

[공시 질문](http://127.0.0.1:4188/Key-Disclosure-Points/#chat)에서 `2026-12-11 기준 종근당 2025·2026년 결산과 종근당홀딩스 2025년 결산 배당기준일`을 비교한다. 세 회사의 새 배당 안내·의결권 공시를 찾는 절차를 확인하되, 접수·결산기·원문 행이 확인된 뒤 검토실의 자료를 갱신한다.

[종근당 2025·2026년 결산배당](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-ckd-dividend)의 보유 조건과 주총 의결권 링크를 브라우저에서 연다. [공시 질문](http://127.0.0.1:4188/Key-Disclosure-Points/#chat)에서 `2026-12-11 기준 종근당 2026년 결산배당 배당기준일을 언제 공시할 예정인지 원문으로 확인해줘`를 재현한다. 2027년 후속 공시가 나오면 배당기준일과 배당 결정·주총 승인 단계를 각각 검증한다. 원문과 검색 복원은 `.\scripts\resume-dev.ps1 -Action RestorePublicReview`를 사용한다.

원문 위치를 변경할 때 [로컬 인용 점검](RAG_DESIGN.md#배당자기주식정정-원문-링크-검증)을 재실행한다. CKD-510·임원 보수·소각기한의 반복 문구는 후보 1개로 좁혔다. 새 범위의 Chrome 위치 검증도 이어서 확인한다.

[경보제약 9월 30일 영업정지 정정](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-revision-review/20260930000336?company=kb)의 **같은 공시의 다른 정정 접수**에서 8월 31일 등 앞선 접수로 이동한다. 해당 브라우저에 앞선 접수의 검토를 기록하면 현재 화면의 **이전 검토의 후속 정정** 필터에서 새 검토 대상을 찾을 수 있다. 실제 브라우저에서의 전환은 후속 검증한다.

[CKD-510 청구서·수취금액 대조](http://127.0.0.1:4188/Key-Disclosure-Points/#rules-bio-ckd510)에서 조회일을 2025-05-22, 2025-08-14, 2025-11-14로 바꿔 본문과 주석을 확인한다. 챗봇에서 2026년 3분기 접수 `20261116001990`, `20261116002243`를 각각 또는 함께 요청할 수 있다. Chrome 원문 행 강조 검증을 마친 뒤 작성용 검산과 사례 검색을 이어 간다. [원문 검증 명령](RAG_DESIGN.md#종근당-ckd-510-청구서와-공시-수취액)

[기업공시서식 판본과 변경 조문](http://127.0.0.1:4188/Key-Disclosure-Points/#rules-form-revisions)에서 공지일, 시행일, 신구 PDF와 관련 검토를 비교한다. 로컬에서 `.\scripts\resume-dev.ps1 -Action RefreshFormReview`를 실행하고 새로 고친다. 승인된 조문 대조 외의 새 공지는 영향 미확인으로 표시한다. [재현과 검증 범위](RAG_DESIGN.md#금감원-공시서식-판본과-검토-영향)

근거를 변경할 때 실제 검색과 답변 회귀 평가는 `node scripts/evaluate-public-review.mjs .local/public-review-evaluation/suite.json 4188 .local/public-review-evaluation/verified-baseline.json`으로 실행한다. 명령은 같은 PC에 보관한 질문과 기준선이 있을 때 사용한다. 다른 PC에서는 공개 원문으로 작성한 평가 목록을 해당 PC의 `.local`에 둔다. [입력 형식과 지표](RAG_DESIGN.md#공개-공시-검토의-로컬-회귀-평가)

[세 회사 자기주식 비교](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-treasury-three)에서 3분기를 선택하고 **자기주식 소각기한과 교환사채 경과조치**를 연다. 2025년 교환사채 원문과 2026년 소각기한 표를 대조한다. `세 회사 2026년 3분기 자기주식 소각기한 비교`는 챗봇에서도 실행할 수 있다. 확정 월일은 채권 소멸과 실제 기간 도과 근거가 확보된 뒤 다시 검토한다.

[경보제약 시설투자 정정](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-revision-review/20260202800827?company=kb)에서 **정정 검토표 다운로드**로 선택한 접수의 원문 행, 확인값, 미확인 항목을 저장한다. 같은 근거에 남긴 기록의 메모는 포함을 선택할 때 내려받는다.

[임원 보수 사례](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-compensation)에서 공지, 5월 1일 시행, 실제 반기 보수·성과와 분기 기재를 비교한다. 같은 2025년 전기 수치가 판본마다 다르면 두 원문을 열어 보고, 지급 또는 정정의 결론은 회사의 산정 근거를 확보한 뒤 검토한다.

[임원 보수 사례](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-compensation)의 **2025년 총주주수익률(TSR) 재계산**을 열거나 공시 질문에 `경보제약 2025년 전기 TSR 재계산`을 입력한다. 반기와 3분기 성과표, 두 종가와 배당 행을 대조한다. `2026년 8월 13일 기준`을 넣으면 계산은 미확인으로 표시된다. [원문 검증 명령](RAG_DESIGN.md#공개-근거를-이용한-2025년-tsr-검산)

경보제약 정정 사례, 세 회사 자기주식 비교, 구조 청킹·검색 평가, 유료 ChatGPT 비교, 종근당 자산 2조원과 동일일 정정 3건을 검증했다. `node --test tests/disclosure-cutoff.test.mjs tests/disclosure-query-scope.test.mjs`로 판본·조회일·원문 행과 검색 범위를 확인한다. 실제 검토에 사용한 공개 원문은 `python -X utf8 scripts/restore_monitored_sources.py`로 로컬에 복원할 수 있다. 원문 32개 복원과 해시 재검증은 이 PC에서 완료했다. [다른 PC 복원](HOME_PC_HANDOFF.md#세-회사의-공개-사례-원문-복원) · [유료 GPT 비교](RAG_DESIGN.md#세-회사-업무-질문의-유료-gpt-비교) · [동일일 정정본](RAG_DESIGN.md#종근당-10월-22일-정정-접수의-kind-원문)

2025년 결산 14문항과 2024년 결산을 포함한 8문항에서 원문·답변과 검색 순서를 검증했다. 실제 유료 GPT의 파일 없는 웹 검색 4건과 검토실을 같은 16개 항목으로 채점했다. 후속 비교는 대상 회사의 미사용 업무 질문을 코드 변경 전에 고정하고, 사실 정확도와 원문 행 연결을 각각 확인한다. [채점 기준과 결과](RAG_DESIGN.md#일반-유료-chatgpt의-파일-없는-결산배당-검색)

종근당 3분기 주석 누락, 종근당홀딩스·종근당의 자기주식보고서 첨부, 경보제약·종근당홀딩스의 영업정지 공시를 개발판의 정정 검토와 연결했다. 결산배당 질문에는 [로컬 Hybrid 검색과 원문 행](RAG_DESIGN.md#결산배당-검토실의-로컬-검색)을 연결하고 2023년 구서식까지 확인했다. 다음에는 적용 규정에서 각 회사의 해당 이슈까지 추적하고, 정정 질문에서 저장한 검토와 해당 정정 원문을 다시 찾을 수 있게 한다. 평가의 로컬 정답과 레이블은 검색 인덱스 또는 화면으로 보내지 않는다.

[기관 공지와 전후 공시](RAG_DESIGN.md#사례의-기관-공지와-전후-공시)에서 세 회사의 대표 변경 항목을 열 수 있다. 질문이나 사례에서 지정 정정 접수로 이동할 때 회사·조회일과 접수번호가 유지된다. [자산 2조원 검토](RAG_DESIGN.md#세-회사의-자산-원문과-전자주총-적용)에서 2025년 승인 결산, 2026년 분기, 실제 적용 기준을 대조했다.

[세 회사 정관과 주총 안건](RAG_DESIGN.md#세-회사-정관-제28조와-주총-안건-대조)에서 2025년 결산의 소집공고, 결과, 정관 변경 이력을 연결했다. 종근당 결과 제목의 상이한 표기는 의사록 근거가 확보될 때 재검토한다. 결산배당·자기주식에 더해 수시공시의 [정정표·직전·정정 본문 검색](RAG_DESIGN.md#정정표와-직전정정-본문의-검색)을 연결했다. 담당자 기록은 회사·조회일·검토 상태로 다시 찾을 수 있다.

같은 PC의 새 GitHub 클론에서 `.\scripts\resume-dev.ps1 -Action RestorePublicReview`로 배당·자기주식·정정 원문과 모델을 새로 받아 세 인덱스의 일치 해시와 HTTP 인용을 확인했다. 집 PC 연결은 해당 환경에서 검증한다. [복원 명령](HOME_PC_HANDOFF.md#공개-공시-검토실과-검색-인덱스-복원)

[자산 2조원 개발판](http://127.0.0.1:4182/Key-Disclosure-Points/#changes-assets)에서 회사와 기준일을 고르면 거래소 영문공시와 신규시설투자의 적용 결산을 각각 확인한다. `2026-04-01 기준 종근당홀딩스 영문공시 적용 자산총액은?`과 같은 기준일의 신규시설투자 질문을 비교할 수 있다. [원문과 재현](RAG_DESIGN.md#거래소-영문공시와-신규시설투자의-자산-기준)

[공시 질문 개발판](http://127.0.0.1:4184/Key-Disclosure-Points/#chat)에서 `종근당 2026년 반기보고서 10월 22일 정정본의 변경 내역 찾아줘`로 세 접수 목록을 확인한다. 접수를 고른 뒤 원문 근거를 열고, 목록의 일부 누락은 미확인으로 확인한다. 다음에는 세 회사의 주총 결과와 정기보고서에서 표결 수·비율의 기준을 대조한다.

[주총 표결결과 사례](http://127.0.0.1:4185/Key-Disclosure-Points/#changes-agm-vote)에서 주총 당일, 5월 15일 1분기보고서와 6월 1일 지배구조보고서를 비교한다. 종근당의 제4호 감사 선임은 두 분모, 홀딩스의 제2호는 실제 찬성 집계와 원문 쉼표를 확인하는 사례다. [검증과 복원](RAG_DESIGN.md#세-회사-정기주총의-표결-비율과-주식수)

[세 회사 대표 사례](http://127.0.0.1:4188/Key-Disclosure-Points/#changes)에서 종근당의 반기 자기주식, 홀딩스의 표결, 경보제약의 ADC 투자 정정을 나란히 확인한다. [자산 2조원 개발판](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-assets)에서 세 회사의 현재 공개 구성을 회사별 도달 가정과 대조한다. `종근당홀딩스 자산 2조원이 되면 이사회 준비는?`로 같은 내용을 검토실에서 확인할 수 있다.

[종근당 자기주식 사례](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-treasury)와 [홀딩스 자기주식 사례](http://127.0.0.1:4188/Key-Disclosure-Points/#changes-treasury-holdings)에 총수 표와 처분간주 주석의 전후 수치를 추가했다. `종근당 2026년 반기 자기주식 정정본의 보유비율과 처분간주 주석은?`으로 접수를 선택한다. 공개 배당·자기주식·정정의 [원문 링크 검증](RAG_DESIGN.md#배당자기주식정정-원문-링크-검증)을 같은 자료에서 다시 실행할 수 있다.

[최근 정정 검토 개발판](http://127.0.0.1:4185/Key-Disclosure-Points/#changes-revision-review)은 12월 12일까지 공식 DART 조회를 완료한 공개본을 읽는다. `.\scripts\resume-dev.ps1 -Action RefreshRevisions`로 다음 공개본을 검증하고 같은 주소에서 새로 고친다. [갱신 명령](HOME_PC_HANDOFF.md#공개-공시-검토실과-검색-인덱스-복원)

## 최근 정정 검토의 로컬 재현

Python 개발 환경에 lxml이 설치된 상태에서 아래 명령을 실행한다. 첫 명령은 실제 DART에서 세 회사의 공시만 읽고 결과는 로컬에 저장한다. 새 결과를 만들면 열어 둔 개발판에서 새로 고침으로 읽을 수 있다.

```powershell
python -X utf8 scripts/disclosure_revision_review.py --from 2025-06-12 --through 2026-12-11 --out .local/revision-review/snapshot.json
npm.cmd run build -- --dev-preview
npm.cmd run preview -- --dev-preview --port=4177
```

[최근 정정 검토](http://127.0.0.1:4177/Key-Disclosure-Points/#changes-revision-review)에서 정정표, 최초 본문, 정정 본문을 각각 연다. 저장한 검토는 해당 브라우저의 근거별 이력에 남는다. 새 파일이 없는 정상 목록은 0건으로 표시한다. 조회가 실패한 회사는 최신 확인 완료를 기록할 수 없다. 운영 자동화·중앙 저장소 연동은 기존 승인 범위를 따른다.

현재 개발판에서 [경보제약 9월 지정 접수](http://127.0.0.1:4180/Key-Disclosure-Points/#changes-revision-review/20260930000336?company=kb)를 바로 연다. 같은 접수의 [8월 31일 조회](http://127.0.0.1:4180/Key-Disclosure-Points/#changes-revision-review/20260930000336?asOf=2026-08-31&company=kb)는 미확인이다. 해당 회사·조회일 범위에서 선택한 화면을 다시 열어 확인한다.

[개발판 공시 질문](http://127.0.0.1:4180/Key-Disclosure-Points/#chat)에서 `종근당 2026년 3분기보고서의 정정 내역과 변경된 원문 행을 확인해줘`를 실행할 수 있다. `종근당 2026년 반기보고서의 정정 이력을 접수번호별로 확인해줘`에서 복수 접수와 판본 전환을 확인한다. 판본을 고르면 확인된 원문과 검토 링크를 제공한다.

`20260930000336`에서 경보제약의 직전 접수와 5·6번 행을, `20260930800443`에서 종근당홀딩스 자회사 공시의 별도 직전 접수를 검증한다. `20261012000414`는 첨부 파일과 본문이 각각 어떤 상태인지 표시한다. `--through 2026-08-31`로 제한할 때는 9월에 공개된 접수를 숨긴다.

[경보제약 시설투자 정정](http://127.0.0.1:4180/Key-Disclosure-Points/#changes-revision-review/20260202800827?company=kb)와 [홀딩스 자회사 정정](http://127.0.0.1:4180/Key-Disclosure-Points/#changes-revision-review/20260202800837?company=hold)을 각각 열어 투자금액·비율·사유 대조와 제출일 재검토를 확인한다. `--through 2026-02-01`이면 두 정정은 미공개다.

검토 상태는 [경보제약 원문 확인 필요](http://127.0.0.1:4182/Key-Disclosure-Points/#changes-revision-review?company=kb&review=needs_source)나 [추가 확인 기록](http://127.0.0.1:4182/Key-Disclosure-Points/#changes-revision-review?company=kb&review=follow_up)으로 열 수 있다. 각 브라우저에 저장된 기록을 읽으며 현재 공개 자료보다 앞선 조회일에는 검토 상태를 적용하지 않는다.

## 다른 PC에서 시작할 때

[Codex 재개 지시문](CODEX_RESUME.md)과 [PC 설정 안내](HOME_PC_HANDOFF.md)를 사용한다. 집 PC에서 실제 최초 접속 시 `scripts/resume-dev.ps1 -Action CheckDb`로 작업공간을 확인한다. 전체 작업공간 계정의 원본 읽기 권한이 있으면 `-Action RestoreOriginals`로 이미 이관된 법령 2개의 해시·인용을 확인하고 결과를 기록한다.

## RAG 다음 작업 — 원문 연결과 검색 기준선

모델은 인덱싱 보조·청크 선별·맥락 보강에 `gemini-3.8-flash`, 일반·분석 답변에 `gpt-6.2-sol`을 사용한다는 가정으로 고정했다. 요청 형식은 `node --test tests/rag-model-requests.test.mjs`로 확인한다. 파서 표본과 로컬 Dense·키워드·Hybrid 기준선을 확보한 후 승인된 공개 근거로 각 모델의 실제 응답을 비교한다. 유료 Batch·외부 전송·운영 변경은 승인 범위를 따른다. [모델 배치](RAG_DESIGN.md#공시-rag-모델-배치)

**첫 파싱 파일럿을 검증했다.** 종근당 최초·정정 공시의 핵심 근거 4개는 기존 파서와 lxml이 모두 추적했다. 금감원 대비표 7쪽은 기존 PDF 파서와 pdfplumber의 문구 추출, 로컬 OCR의 열 제목 확인을 조합했다. Docling은 이 PC의 Windows 앱 제어 정책 때문에 미측정으로 기록한다. [결과와 재현 명령](RAG_DESIGN.md#종근당-자기주식보고서-파싱-결과)

**종근당 별도 자산표 3곳에서 셀 5개를 대조했다.** `scripts/check_asset_evidence.py`로 기준일·단위·위치를 검증하고 `node scripts/merger-rag/check-asset-sql.mjs .local/rag-parser-pilot/assets-verified.json`으로 로컬 PostgreSQL 재조회와 중복 여부를 확인한다. [자산표 검증 명령](RAG_DESIGN.md#종근당-별도-자산표-파싱과-sql-검증) · [중앙 저장 설계](DATA_SCHEMA.md#정형-재무-근거-저장)

**대표 원문 16개 파싱 비교를 마쳤다.** HTML 7개와 PDF 4개에서 기등록 근거의 구조 위치를 확인했다. HWP 텍스트·정관 이미지도 표본 점검했다. 바이트 해시가 달랐던 HTML 3개는 등록 판본 확인까지 보류한다. [파서별 결과와 재현 명령](RAG_DESIGN.md#대표-공시-원문-파싱-비교) · [검증에 사용한 PDF](DATA_SOURCES.md#공시-파싱에-사용한-pdf-원문)

**청킹 비교를 마쳤다.** 판본 고정 원문 6개·확인 항목 9개에서 512자 고정 길이는 문맥 4/9, 구조 기반은 같은 청크 7/9와 링크 포함 9/9를 보존했다. [재현 명령과 원문 위치](RAG_DESIGN.md#공시-원문-청킹-비교)

**로컬 검색 기준선을 측정했다.** 같은 구조 청크 26개에서 E5 Dense·BM25·RRF는 개발용 질문 7개의 Top 20 근거를 모두 찾았다. MRR은 BM25 0.905, RRF 0.762, Dense 0.738이었다. 기준일 위반 점검 2개는 별도 확인했다. [재현 명령과 검색 추적](RAG_DESIGN.md#공시-로컬-검색-기준선)

**검색 평가 범위를 확대했다.** 출처 24개·청크 80개에서 새 질문 10개를 별도 비교했다. Top 20 전체 근거는 세 방식 모두 10/10이었다. Top 5 전체 근거는 BM25 9/10, Dense와 Hybrid 8/10이었다. [확장 비교와 재현 명령](RAG_DESIGN.md#공시-검색-평가-표본-확대)

**여러 근거 질문의 후보 구성 비교를 마쳤다.** 같은 80개 청크에서 판본당 2개·3개 제한과 DART 관련공시 연결을 대조했다. 새 질문 Top 5 전체 근거는 Hybrid 8/10, 3개 제한 9/10, 검증된 연결 10/10이었다. 기존 집계와 공개일 점검은 유지됐다. `verify_disclosure_search_links.py`와 `benchmark-disclosure-search.mjs`의 재현 명령을 참고한다. [후보 선택 결과와 재현 명령](RAG_DESIGN.md#여러-근거가-필요한-공시-검색의-후보-선택)

**미등록 DART 사례의 검색 검증을 마쳤다.** 고정한 새 질문 9개 가운데 Top 5에서 모든 원문 행을 찾은 경우는 Dense 4/9, BM25 2/9, Hybrid와 관련공시 3/9였다. 모든 방식의 Top 20은 9/9였고, 상위 5개에 필요한 판본이 이미 있었던 점에서 판본 안의 원문 행 순위를 먼저 개선할 수 있다. [결과와 재현 명령](RAG_DESIGN.md#미등록-dart-사례의-원문-근거-검색-검증)

**원문 행 재정렬을 구현하고 새 사례로 검증했다.** 이전 검증 질문은 Hybrid 3/9에서 행 재정렬 8/9, 새 질문은 5/7에서 7/7로 올랐다. 새 표본에서 Dense도 7/7이었다. `benchmark-disclosure-search.mjs`의 `--rerank-rows` 옵션으로 같은 후보에서 재현한다. [비교 결과와 재현 명령](RAG_DESIGN.md#질문에-필요한-원문-행-재정렬)

**Dense와 Hybrid의 원문 행 누락을 대조했다.** 같은 행 재정렬에서 어려운 새 질문 9개의 Top 5 전체 근거는 Dense 7/9, Hybrid 5/9였다. Top 20에는 두 방식 모두 필요한 원문 행 28개가 있었다. 새 제출본 재조회가 끊겨 검증된 접수번호에서 이전에 검색하지 않았던 정정표와 새 질문을 사용했다. [비교 결과와 재현 명령](RAG_DESIGN.md#dense와-hybrid의-원문-행-누락-비교)

**여러 판본의 근거를 상위 5개에 함께 배치하는 비교를 마쳤다.** 기존 원문의 새 질문에서 Dense 3/6 및 Hybrid 2/6이 각각 6/6으로 올랐다. 기존 비교 질문은 Dense 7/9에서 9/9, Hybrid 5/9에서 8/9였다. 국문 DART 재조회가 끊겨 추가 접수번호의 검증은 남아 있다. [비교 결과와 재현 명령](RAG_DESIGN.md#여러-공시-판본의-필수-근거-구성)

**필요한 질문만 문맥을 늘리는 비교를 마쳤다.** 한미약품 2024·2025년 결산 비교에서 두 방식 모두 6개가 최소였고 필수 원문 행 8개를 찾았다. 다른 69개 질문은 기존의 5개 한도와 순위가 유지됐다. `--adaptive-context`로 고정 5개와 문맥 길이·근거 충족을 비교할 수 있다. [한미약품 결과와 재현 명령](RAG_DESIGN.md#필수-근거에-따라-문맥-크기-조정)

**한미약품 답변 인용과 원문 행 연결을 검증했다.** 가변 6개 청크의 인용 8개를 DART 원문과 대조했고, Chrome에서 8개 링크가 각 행을 강조하는지 확인했다. 원문 행을 1개 제외하면 7개만 인용하고 해당 항목은 미확인으로 표시했다. [결과와 재현 명령](RAG_DESIGN.md#한미약품-답변-인용과-원문-행-검증)

**JW중외제약과 녹십자 정정공시에 같은 인용 검증을 적용했다.** 접수번호를 고정한 로컬 답변 3건에서 필수 근거 9개와 실제 행 링크 9개를 확인했다. 같은 날 최초본과 값이 같은 정정본을 대신 제공한 경우 요청한 판본의 누락 항목은 미확인으로 표시됐다. [결과와 재현 명령](RAG_DESIGN.md#정정공시의-판본별-인용과-원문-행-검증)

**종근당 자기주식 최초·정정 사례의 인용을 검증했다.** 최초 접수 화면에 이후 첨부가 표시되는 점을 게시일로 구분했고, 지정 판본의 첨부 메뉴 2개와 본문 근거 4개를 확인했다. 본문만 제공하면 4/6, 같은 날의 다른 접수로 정정 메뉴를 대체하면 5/6을 인용했다. [결과와 재현 명령](RAG_DESIGN.md#종근당-자기주식-최초정정-판본의-첨부와-본문-인용-검증)

**종근당 사례의 동일 원문 답변 비교를 마쳤다.** 세 조건에서 검토실 로컬 답변의 필수 인용은 12/12, 비로그인 ChatGPT는 10/12였다. 첨부 메뉴를 제외하면 검토실은 실제 첨부 두 항목을 보류하고 정정표의 기재만 인용했다. `python scripts/compare_treasury_answers.py score --out .local/compare-ckd-2026-12-11`로 다시 채점할 수 있다. [비교 결과와 입력 준비 명령](RAG_DESIGN.md#종근당-자기주식-동일-원문-답변-비교)

**개발에 쓰지 않은 툴젠 사례에서 동일 원문 비교를 반복했다.** 두 방식 모두 기준일별 접수번호를 구분했다. 필수 인용은 검토실 12/12, 비로그인 ChatGPT 8/12였다. 첨부 목록을 뺐을 때 정정표에 적힌 상태와 실제 첨부 확인을 검토실이 구분했다. `python scripts/compare_treasury_answers.py score --out .local/compare-toolgen-2026-12-11`로 재채점한다. [상세 결과와 재현 명령](RAG_DESIGN.md#툴젠-자기주식-동일-원문-답변-비교)

**비교 기준은 개발판 검토실과 유료 ChatGPT의 독립 검색이다.** 종근당·툴젠의 최초일·정정일 질문 4개를 동일하게 제공한다. 회사명, 대상 보고서와 판단 기준일은 질문에 넣고, 접수번호·DART 링크·발췌·정답은 입력에서 제외한다. ChatGPT는 유료 플랜과 모델을 확인하고 새 대화에서 웹 검색을 사용한다. 과거 원문 제공 실험의 점수는 독립 검색 점수 집계에서 제외한다.

**유료 ChatGPT와 검토실의 독립 검색을 비교했다.** GPT‑6.2는 기준일의 접수 링크 4/4와 정정 전후 본문 변경 2/2를 찾았다. 실제 첨부 메뉴를 직접 확인한 조건은 0/4였다. 검토실은 접수 링크 2/4와 첨부 메뉴 확인 2/4였고, 툴젠 자료를 찾지 못했다. `node scripts/trace-disclosure-chat.mjs .local/compare-paid-web-2026-12-11/questions.json`으로 검토실을 재실행한다. [실행 조건과 비교 결과](RAG_DESIGN.md#질문만-사용한-유료-chatgpt와-검토실의-독립-검색-비교)

**회사별 직접 근거와 타사 등록 사례를 구분했다.** 기존 네 질문을 개발판에서 다시 검증했다. 종근당의 8월 14일 미첨부와 10월 22일 첨부 근거는 유지됐다. 툴젠은 두 질문 모두 해당 회사 원문 근거 부족으로 미확인 처리했다. `node scripts/trace-disclosure-chat.mjs .local/compare-paid-web-2026-12-11/questions.json`으로 재현한다.

**종근당 정정일 질문에 최초·정정본을 함께 표시했다.** 두 접수번호와 첨부선택 메뉴, 본문 기재, 별도 첨부파일과 정정표를 연결했다. 최초일의 본문 상세 기재 생략을 확인했고 이후 첨부는 최초일 결과에서 제외했다. [비교 화면과 재현 명령](RAG_DESIGN.md#자기주식보고서-최초본과-정정본-비교-화면)

**종근당 10월 22일 정정본 3건의 지정 접수 조회를 검증했다.** 각 접수의 변경과 원문 링크를 표시한다. 첨부 메뉴는 누적 목록이므로 실제로 첨부가 추가된 접수는 미확인으로 표시한다. `node --test tests/disclosure-cutoff.test.mjs`로 접수번호, 기준일과 누락 근거를 다시 확인한다. [원문 대조와 재현 명령](RAG_DESIGN.md#종근당-동일일-정정본의-접수번호별-검증)

**JW중외제약·녹십자 지정 정정본의 변경 행을 검증했다.** 세 접수에서 17개 정정 행을 각각 대조하고 다른 판본과 일반 본문에 있는 값을 정정 근거로 사용하지 않는지 확인했다. `node --test tests/disclosure-cutoff.test.mjs`로 행 연결과 미확인 처리를 다시 검사한다. [원문 대조 결과](RAG_DESIGN.md#jw중외제약과-녹십자의-지정-정정본-변경-행)

**접수번호 없이 정정 이력을 찾아 판본을 선택하는 흐름을 검증했다.** JW중외제약 배당결정과 녹십자 정기주주총회결과에서 회사·제목·기준일이 맞는 접수만 표시한다. `node --test tests/disclosure-cutoff.test.mjs`로 기준일과 원문 행 연결을 다시 확인한다. [DART 대조와 재현 명령](RAG_DESIGN.md#회사명과-공시-제목-및-기준일로-정정-이력-찾기)

**같은 회사·제목의 공시를 결산기별로 찾는 흐름을 검증했다.** JW중외제약 배당결정·녹십자 주총 결과의 2024·2025년 결산에서 조회 기준일과 결산기를 각각 적용했다. `node --test tests/disclosure-cutoff.test.mjs`로 다른 결산기 접수 제외와 결산기 선택을 확인한다. [DART 대조와 재현 명령](RAG_DESIGN.md#같은-제목의-공시를-결산기별로-조회)

**JW중외제약 2025년 결산 배당의 세 판본 비교를 검증했다.** 판본별 본문 18개 행과 정정표 6개 행을 연결했다. `node --test tests/disclosure-cutoff.test.mjs`로 기준일 전후와 값·정정 근거 누락을 확인한다. [DART 원문과 재현 명령](RAG_DESIGN.md#jw중외제약-2025년-결산-배당의-최초본과-두-정정본-비교)

**같은 정정 접수에서 본문과 정정사항의 실제 값 차이를 확인했다.** 종근당홀딩스 2026년 반기보고서의 두 행을 비교하고 확정값 미확인 상태를 검증했다. `node --test tests/disclosure-cutoff.test.mjs`와 `npm.cmd run build -- --dev-preview`로 재현한다. [원문 위치](RAG_DESIGN.md#한-정정-접수의-정정사항과-본문-값-대조)

**별도 근거가 있는 경우의 확인값을 검증했다.** 종근당홀딩스 6월 30일 기준 날인본과 반기재무제표 검토보고서를 사용해 주식 종류와 교환청구기간 종료일을 확인했다. `node --test tests/disclosure-cutoff.test.mjs`에서 공개일과 근거를 제외한 조건을 재현한다. [별도 근거 원문](RAG_DESIGN.md#한-정정-접수의-정정사항과-본문-값-대조)

**자기주식 정정·본문 대조를 반복 검증할 수 있다.** `python -X utf8 scripts/check_treasury_conflict_rows.py .local/correction-conflict-2026-12-11/treasury-fields-manifest.json`으로 같은 접수·보고서 기준일·단위의 원문 행과 문단을 확인한다. [공개 원문 대조 결과](RAG_DESIGN.md#자기주식-원문-대조-반복-검증)

**공식 근거 확인값을 공시 변경 사례에 연결했다.** 개발판 `#changes-treasury-holdings`에서 첨부 반영과 본문 두 항목의 수정 검토를 확인한다. [원문 위치](RAG_DESIGN.md#한-정정-접수의-정정사항과-본문-값-대조)

**일치하는 공식 사례의 지정 접수 비교를 검증했다.** JW중외제약 배당과 녹십자 주총에서 정정표·본문 일치와 행이 빠진 항목의 미확인 처리를 확인했다. `node --test tests/disclosure-cutoff.test.mjs`로 재현한다. [원문 행 대조](RAG_DESIGN.md#일치하는-정정표와-본문-행-대조)

**접수번호 없이 정정 이력에서 정정표·본문 대조를 열도록 연결했다.** JW중외제약의 두 정정본과 녹십자의 기준일 전후를 검증했다. `node scripts/trace-disclosure-chat.mjs .local/correction-conflict-2026-12-11/registered-selection-questions.json`으로 후보와 선택 결과를 재현한다. [검증 절차](RAG_DESIGN.md#정정-이력에서-본문-대조-열기)

**세 회사의 정정 이력과 원문 행 연결을 평가한다.** DART와 KIND 원문에서 값이 반복되는 경우, 다른 판본의 같은 값, 조회일 후에 공개된 근거를 구분한다. 검색 누락과 행 연결 오류의 원인을 각각 기록한다. 원본 이관이나 운영 배포는 기존 승인 범위를 따른다.

[RAG 필수 개발 기준](PROJECT_REQUIREMENTS.md#80-rag-필수-개발-기준)에 따라 아래 업무 질문으로 검색 기준선을 만든다. 질문별 정답 문서 판본과 청크, 원문 위치는 원문 대조와 담당자 확인 후 승인된 비공개 경로에 등록한다. 아래는 개발용 질문 후보이며 독립 성능 검증에는 미등록 사례를 별도로 확보한다.

1. 2026년 8월 14일 종근당 반기 최초본에서 자기주식 보유현황은 어떻게 기재됐고 자기주식보고서는 첨부됐는가?
2. 2026년 10월 22일 종근당 반기 정정본에서 첨부와 본문 중 무엇이 바뀌었는가?
3. 종근당 2025년 말과 2026년 3분기의 별도 자산총계는 무엇이며 각 표의 단위와 기준 기간은 무엇인가?
4. 종근당이 처음 자산 2조원 기준에 도달한다면 전자주총을 어느 회의부터 준비해야 하고, 판단에 필요한 결산·승인 근거는 무엇인가?
5. 종근당홀딩스 제71기 결산배당과 정기주총 의결권 기준일은 어디에 각각 공시됐는가?
6. 경보제약 영업정지 공시의 8월과 9월 정정에서 집행정지 상태가 어떻게 바뀌었고, 항소심 선고일과 종료일을 확인할 수 있는가?
7. `CKD-510`과 `CKD510` 표기가 가리키는 대상을 어떤 공시 항목에서 대조할 수 있는가?
8. 경보제약 ADC 투자 정정과 종근당홀딩스의 자회사 공시는 각각 어떤 접수이며, 투자금·자기자본 대비 비율과 예정 종료일의 원문 근거는 무엇인가?

정답 문서·청크가 원문의 페이지 또는 절·표에 맞는지 먼저 검증한다. 그다음 Dense·Sparse·Hybrid의 동일 자료 검색에서 질문별 Top 20과 Hit Rate·Recall·MRR을 비교한다. 검색 디버깅과 실패 원인 확인을 재현할 수 있게 한 뒤 답변 정확도·출처 정확도·응답시간·비용을 기록한다. 기본 검색 성능을 확보한 후에 Reranker 등의 도입 효과를 검증한다.

## 최우선 기능 — 공시 수정 탐지와 일반 GPT 비교

포트폴리오용 공시 변경 사례는 `scripts/resume-dev.ps1 -Action Pages`로 실행하고 `#changes`에서 연다. 자기주식·배당은 확인한 반영 사례, 합병은 종전 공시를 바탕으로 한 개정 서식 적용 예시다. 새 사례는 이슈와 적용 시점, 기존 공시 원문 위치, 실제 반영 또는 작성할 위치를 검증해 추가한다. 공개 사이트 배포는 기존 승인 범위를 따른다. [구현 기록](DEVELOPMENT_STATUS.md#2026-12-09--공시-변경-사례-메뉴)

`#changes-treasury`는 종근당의 금융위 예고·의결 안내, 시행과 최초·정정 공시의 짧은 원문 발췌를 제공한다. `#changes-assets`는 종근당의 공개 별도 수치와 2조원 도달 시 준비사항을 표시한다. 다음 결산이 공개되면 별도 자산·승인 주총일과 조항별 첫 적용 시점을 대조해 갱신한다.

집 PC 미리보기에서 종근당홀딩스 배당·주총 공시의 세 시점 비교를 마쳤다. 개발판 근거와 일반 ChatGPT에 준 공식 문서의 판본을 대조했다. 같은 PC의 비교 자료는 `.local/compare-home-2026-12-09/`에 있다. `scripts/resume-dev.ps1 -Action Pages`로 챗봇을 열고 `node scripts/check-comparison-sources.mjs .local/compare-home-2026-12-09/cases.json`으로 출처 일치를 다시 점검할 수 있다. [집 PC 비교 기록](DEVELOPMENT_STATUS.md#2026-12-09--집-pc-개발-재개와-배당-공시-답변-비교)

다음 비교는 개발판에 미등록된 실제 사례를 우선한다. 기준일별 원문 항목을 점검하고, 답변을 보기 전에 필수 판단·과잉 정정·정확한 근거 위치의 채점 기준을 확정한다. 현재 개발에서는 올바른 회사·기준일·판본과 해당 원문 행을 찾는 검색 정확도를 먼저 평가한다. 담당자 검토시간은 후속 사용성 평가에서 측정한다. 개발 배포나 운영 변경은 기존 승인 범위를 따른다. [업무 비교 기준](PROJECT_REQUIREMENTS.md#134-평가-지표-및-화면)

여러 공시 유형의 시범 질문 8건으로 검색 근거를 먼저 점검했다. 첫 공개 사례 비교에서는 종근당홀딩스 반기보고서의 최초 제출일과 정정일을 각각 물었다. 개발판 검색은 첫 질문에 기준일 이후 정정본을 제시했다. 기준일별 공개 발췌를 받은 일반 ChatGPT는 최초일에 첨부 미확인, 정정일에 첨부 완료를 각각 답했다. 담당자 승인 점수와 일반 GPT 대비 개선폭은 미측정이다. [첫 비교 기록](DEVELOPMENT_STATUS.md#2026-12-09--일반-chatgpt와-공시-챗봇의-첫-공개-사례-비교)

로컬 검색 재현은 `node scripts/check-disclosure-search.mjs .local/disclosure-search-cases.json`으로 실행한다. 파일은 JSON 배열이고 각 레코드에 고유한 `id`, `question`, 필요하면 `company`(`all`/`ckd`/`hold`/`kb`)와 `first`(첫 결과 ID), `expect`·`exclude`(포함·제외할 ID 배열), `sourceUrls`(실제 원문 링크 배열) 또는 `empty`를 둔다. 검색 점검은 개발용이다. 시범 데이터와 검토 결과는 승인된 비공개 경로에서 전달하고 Git에는 재현 도구와 집계만 기록한다.

개발판에서 판단 기준일을 보고기간과 별도로 처리한다. 종근당홀딩스 최초·정정일을 동일 질문으로 재검증했고, 기준일 이전에 제출·게시된 근거와 본문의 잔여 점검을 확인했다. `node --test tests/disclosure-cutoff.test.mjs`와 `npm.cmd run build -- --dev-preview`로 재현한다.

배당·지배구조의 11월 6일 제출 기준, 전자주총 2027년 1월 1일 시행과 3사의 별도 결산 자산, 합병의 12월 9일 결의 기준을 개발판에 연결했다. `node --test tests/disclosure-cutoff.test.mjs`로 회사별 O/X, 적용일 전후, 최초·정정 사례와 공식 링크를 검증한다.

같은 질문·기준일과 고정 공개 출처로 4개 문항을 실측했다. 개발판은 저장 근거를 검색했고 일반 ChatGPT는 공개 원문 발췌를 직접 받았다. 판본 출처 검사는 `node scripts/check-comparison-sources.mjs <비공개-질문·원문-목록.json>`으로 재현한다. [결과와 발견 사항](DEVELOPMENT_STATUS.md#2026-12-09--고정-공개-출처로-일반-chatgpt와-4개-문항-비교)

합병 판본과 적용 부칙, 전자주총의 가정과 실제 결산, 배당의 기존 정정 판단과 다음 제출 준비를 첫 화면에 반영했다. 직전 비교의 네 문항과 원문 링크 29개를 개발판에서 다시 확인했다. `node --test tests/disclosure-cutoff.test.mjs`로 기준 전후와 날짜 충돌·자산 경계값·불충분 입력을 검증한다.

[합병 공시 RAG 시범](RAG_DESIGN.md)은 4176번 개발판에서 실행한다.

실제 공시 4건의 비교 및 보강을 완료했다. 분기 첨부 예외, 경보제약 배당 지표 X와 정관·실제 절차, HLB 정정명령의 미확인 항목, SK시그넷 첨부정정을 확인했다. 개발판에 추가한 조치를 같은 질문으로 재현했고 근거 패널에서 문항별 링크 6·6·7·7개를 확인했다. [개발 기록](DEVELOPMENT_STATUS.md#2026-12-09--실제-공시-4건-비교와-후속-조치-보강)

개발판 공시 챗봇에서 결산 현금배당 기준일을 3월 등으로 옮길 때 공시·공고, 정관 특정일 예외, 기존 날짜 정정의 확인 절차를 확인한다. 회사 지정 시 정관과 제출본을 대조하며 종근당홀딩스의 실제 두 공시와 전자공고를 근거로 제공한다. 후속 검증은 이미 공시한 날짜를 바꾼 실제 정정본에 동일 절차를 대입하고, 날짜별 행사·공고·공시 마감의 입력과 산정 기준을 확정한 뒤 진행한다. [개발 기록](DEVELOPMENT_STATUS.md#2026-12-09--결산배당-기준일-변경-공시-안내)

12월 중순 점검에는 결산배당 기준일 변경의 사전 자율공시와 정기주총 의결권 기준일 설정 신고를 포함한다. 개발판에서 종근당홀딩스의 2025년 12월 12일 두 공시, 2026년 2월 25일 두 배당 공시와 전자공고, 3월 26일 주총 결과를 공개 시점별로 재현한다. 새로운 사업연도에는 회사별 실제 정관과 신규 공시 접수 여부를 확인한다. [개발 기록](DEVELOPMENT_STATUS.md#2026-12-09--12월-배당-사전-안내와-주총-기준일-신고)

다음 실제 사례는 12월 9일 이후 **이사회 결의가 확인된 신규 합병**이다. SK시그넷은 12월 8일 결의라 종전 사례로 기록했다. 평가는 담당자에게 후보 문항의 필수 조치·과잉 정정·원문 위치 기준을 확인한 후, 공시 원문을 찾고 검토하기까지 걸린 시간을 두 방식에서 측정한다. 일반 ChatGPT와 개발판에 제공한 자료 형식 차이도 기록한다.

개발판 `#chat`에 메디포스트·카카오·HLB생명과학·SK시그넷의 종전 사례를 연결했다. 12.9 시행 고시 제2026-50호 및 금감원 별지 제38-44호의 항목·첨부 위치는 개발판에 반영했다. `py -3.13 scripts/merger_filing_scan.py --date YYYY-MM-DD`로 DART 접수 후보를 찾고, 12.9 이후 새 결의의 공정가액(5번), 외부평가와 면제 사유(6번), 매수가격 평가(13번), 이사회 의견(14번), 계열 이해관계(15번)와 별도 첨부를 실제 공시에서 각각 검증한다. 개발 챗봇의 중앙 Gemini 연결은 승인된 개발 배포에서 별도로 검증한다. [현장 사례와 조회 절차](RAG_DESIGN.md#실제-합병-공시-원문-대조)

개발판 공시 챗봇과 점검 화면의 **근거 보기**는 원본 위치 확인 범위를 표시한다. 중앙의 실제 로그인에서는 기존 두 법령 위치가 해당 계정에 보이는지 확인하고, 파일별 보관 권한이 확인된 새 PDF나 공시의 원문 판본과 인용 위치를 등록해 패널에서 대조한다. 최근 전자주총·합병 회원 첨부는 현 단계에서 검토 요약과 PDF 쪽수로 표시한다.

합병 등 공정가액은 개발판 `#rules-merger-fair-value`에서 확인한다. 금감원 공개 게시물 453과 금융위 고시 제2026-50호를 사용한다. 주요사항보고서·증권신고서·소액공모 서류의 적용 여부와 회사별 점검은 실제 거래의 결의일과 공시 유형에 따라 대조한다.

전자주주총회는 개발판 `#rules-electronic-meeting`에서 상장협 12월 7일 공문, 개최 의무와 최초 적용 시점, 정관·운영규정·소집공고의 변경점을 확인한다. 다음 대조에는 회사별 확정 결산과 승인일, 최신 정관·내부 운영규정, 실제 소집공고를 사용한다. 특히 종근당은 별도 자산이 처음 2조원 이상으로 승인되면 그다음 주총 일정을 확인한다. 회원 자료의 비공개 이관과 운영판 게시에는 해당 권리 및 별도 승인이 필요하다.

중앙 챗봇의 기본 공유 모드는 회사 계정 로그인만 사용한다. 개발 Supabase의 함수·호출 제한 SQL 원격 적용과 서버 키 설정은 배포 승인 후 [공용 Gemini 개발 배포](supabase/README.md#공용-gemini-개발-배포) 순서에 따라 진행한다. 적용 후 양쪽 PC에서 로그인만으로 서버 Gemini 응답, 공식 근거와 호출 제한 표시를 확인한다.

공시 챗봇의 사이트 자료 검색은 공개 개발판 4175와 중앙 자료 로그인 화면 8770의 #chat에서 확인한다. 중앙 화면은 인수인계의 Intake 명령으로 실행한다. 다음은 승인된 접수 원문이 중앙 DB에 들어온 뒤 실제 계정으로 등록 자료·검토 메모를 찾아 원문 링크와 회사별 열람 범위를 검증하는 것이다. 정확한 날짜·개정 판본·수정본이 확인된 질문부터 검증 세트에 추가한다.

CKD-510 마일스톤 챗봇은 개발판 `#chat`에서 재현한다. `node --experimental-strip-types --test tests/milestone-chat.test.mjs`로 경계값·자본금 대체·최종 단계·판본일 분기를 확인한다. 다음에는 공식 결산·자본 증감·거래소 판본의 검증된 최신화와 인증 API의 원문 근거·검토 이력을 연결한다. 추가 회사와 공시 유형은 각각 규정 버전과 근거·경계값을 검증한 뒤 답변 범위에 넣는다.

개발판 `#rules-bio-krx`에 KIND 11925의 12월 개정과 회사별 준비 항목을 반영했다. 다음 비교에서는 실제 공시 원문에서 임상 결과 수령, 중대한 보완 요구, 계약 상대방 개발 중단, 소액의 단계별 최종 마일스톤을 찾는다. 해당하면 사유 발생일·공시 시점·금액 근거·최초와 직전 공시를 대조한다. 별도 시행일 자료가 확인되면 판본 근거에 추가한다. 기존 기제출 공시 판단은 당시 적용 기준과 중요 누락·오기를 확인한 뒤 검토한다. 새 KIND 판본 자동 감지와 후속 공시의 사건 분류는 후속 작업이다.

기업지배구조는 `#rules-governance`와 `#prepare`의 공시된 핵심지표 15개 O/X를 우선 검토한다. 후속 보고서에서는 먼저 정확한 제출판본의 표를 문자 그대로 대조한다. 세부원칙은 이행 여부와 미충족 사유·향후계획의 기재를 확인하고, 정정 검토는 중요 정보의 실제 누락·오기 등 구체적인 근거가 있을 때 열어 둔다.

개발판 `#rules-treasury`의 자기주식 비교는 기존 DART 수집기에서 3사의 정기공시를 찾아 최초본·최신본·첨부 게시일을 대조한다. 2026년 반기·3분기 6건에서 보유 수량의 근거를 표시했다. 종근당홀딩스 반기는 첨부 반영과 별도로 보통주·우선주 구분과 교환기간 종료일에 추가 확인이 필요하다. API 키 없이 개발판을 갱신하는 명령은 다음과 같다.

```powershell
python scripts/treasury_attachment_review.py --discover --output src/treasury-attachment-results.json
npm.cmd run build -- --dev-preview
```

개발판 `#cases-dividend`에서 3사의 정관·분기보고서·지배구조보고서 및 2025년 결산배당 이력과, DART에서 찾은 배당·주총 후보 20건을 함께 확인한다. 새 후보의 개발판 데이터를 갱신하려면 `python scripts/dividend_candidates.py --output src/dividend-candidates.json`을 실행한다. `#rules-governance`의 KIND 전문 1-4와 상법 제363조의2 확인 결과, 세 회사의 2027년 6주 준비 기준일은 2월 12일이다. 다음에는 정기배당 결정 금액을 처음 공개한 원문과 확정본을 찾아 이 날짜와 대조한다. 1-1은 실제 주총일과 사업보고서 최초 공개일을 기준으로 확인한다. 1-5는 최근 3개 사업연도의 취득·소각 자료와 회사별 확인 서류를 설계한다. 새 KIND 판본 감지는 게시물 ID·첨부 해시·적용일을 비교해 개발 환경에서 검증한다.

| 공개 비교 후보 | 확인할 동작 |
|---|---|
| 종근당·종근당홀딩스 자기주식보고서 | 규정 개정으로 과거 첨부 누락이 발생한 시점과 이후 정정본에 이미 첨부한 상태를 구분. 반기와 분기의 요구를 별도 판단 |
| 종근당 배당기준일 | 3분기 정관 인용과 현행 정관, 기업지배구조보고서 지표 X, 실제 배당 절차를 분리 |
| 종근당 자산 2조원 | 분기 연결 수치를 확정 판정에 사용하지 않음. 별도 결산 재무제표·규정별 적용 시점·근거 부족을 확인 |
| 제약·바이오 연구개발 | 코드 미관찰·예정일 경과와 실제 중단·지연을 구분. 변경 판단 근거를 원문의 표 행 또는 문장에 연결 |

공개 사례를 시범용으로 재현하고, 담당자 승인 문항과 홀드아웃으로 성능을 확인한다. 같은 자료 묶음과 기준일로 일반 GPT(자료 직접 제공)와 시스템 결과를 나란히 검토한다. 필수 수정 누락률, 불필요한 정정 제안율, 정확한 원문 위치 연결률, 사람 검토 시간을 각각 기록한다. 승인된 정답은 비공개에 저장한다. 첫 공개 사례 비교를 실행했고 동일 판본 조건의 정식 평가와 개선폭은 미측정이다. 상세 조건은 [요구사항 13장](PROJECT_REQUIREMENTS.md#13-evaluation-lab--자동-비교-및-평가) 참조.

## 회사별 중앙 자료 접수 계정

회사별 개발 Auth 계정 3개와 소속 회사 범위의 `editor` 멤버십을 등록했다. 회사 PC의 실제 로그인·목록 권한·타사 등록 거부·로그아웃을 확인했다. 다음 확인은 승인된 PDF·텍스트·링크의 공통/회사 전용 등록과 집 PC에서의 교차 열람·PDF 해시 대조다. 집 PC 설정은 [인수인계](HOME_PC_HANDOFF.md#회사-아이디-로그인)를 따른다. 운영 배포는 별도 승인 대상이다.

## 예약 자동화와 규정 변경을 회사별 검토로 연결

1. 평일 오전 8시 KST의 [읽기 전용 GitHub Actions](https://github.com/GunYulePark/Key-Disclosure-Points/actions/workflows/review-disclosure-evidence.yml)에서 자기주식과 배당·주총 후보를 각각 처리한다. 결과는 Actions 요약과 30일간 보관되는 `disclosure-evidence`, `dividend-candidates` 파일이다. 각 작업은 자기 직전 결과를 불러와 비교한다. 코드 참조는 검증된 커밋에 고정한다. Gemini 보조 분석에는 별도 키 연결이 필요하며 새 화면의 운영 배포는 별도 승인 대상이다.
2. 중앙 자료 접수에서 승인된 링크·작은 PDF와 메모를 실제 로그인으로 저장한다. 다른 브라우저 또는 집 PC에서 메모, 사례 후보 및 PDF SHA-256을 다시 확인한다. 개발판에서 `#prepare`와 `#cases`, 비공개 뷰어에서 `#intake`를 연다. 후보는 접수 시 제목·메모·공식 URL·제한된 텍스트로 연결된다.
3. 후속 개발은 규정의 신·구 조문과 적용일을 비교하고 관련 회사별 점검을 다시 여는 작업이다. 종근당의 다음 결산에서 자산 산정 범위와 적용 주총을 대조한다. 지배구조보고서는 정관 반영, 실제 배당액 확정·기준일 및 2027년 제출분의 6주 전 공시 여부를 각각 근거에 연결한다.
4. 사내 PDF·메모의 의미 분석과 반복 갱신 작업은 아직 구성되지 않았다. 공개 수집기와 분리하고, 사내 자료 처리가 허용되는 실행 환경과 전송 승인 범위가 확인되면 OCR·판본 비교·검토 대기열을 추가한다.

## 규정 전문과 사례 발췌의 중앙 적재

첫 배치는 검증된 현행·과거 규정 조문과 발췌, 세 회사의 접수판별 근거, 타사 선별 사례를 중앙에서 검색한다. 다음 검증은 실제 집·회사 PC의 Auth 세션으로 같은 접수와 원문 위치를 조회하고 검토실의 중앙 검색 경로를 연결하는 것이다. 새 전문 및 파일 보관 범위에는 [자료별 저장 기준](PROJECT_REQUIREMENTS.md#63-자료별-저장-범위)을 적용한다. 법령 원본 2건의 기존 뷰어 기록과 중앙 RAG의 인용 식별자를 대조하고, 같은 해시와 원문 위치를 가진 범위에서 연결을 넓힌다.

## 중앙 접수 확인 및 표준정관 후속

승인된 개발 작업공간의 중앙 자료 접수는 [집 PC 인수인계](HOME_PC_HANDOFF.md#중앙-자료-접수)를 따른다. 사이트 9개는 개발 DB에 있다. 2026-11-27 사용자 승인에 따라 기존 회사 PC Auth 계정의 역할을 `editor`로 변경했고, 실제 개발 DB에서 해당 계정의 권한으로 쓰기·읽기를 검증했다. 다음은 로그인한 화면에서 승인된 작은 PDF와 텍스트 저장 → 별도 브라우저 프로필 또는 집 PC에서 재로그인·본문 조회·PDF의 SHA-256 일치 확인이다. 기존 브라우저 자료는 원본별 보관 근거와 승인 범위를 확인해 필요한 것만 접수한다.

상장협 공개 발간목록은 `python scripts/collector.py --check-klca`로 상태 파일 수정 없이 확인한다. 회원 첨부는 보관 근거와 권한을 확인한 뒤 별도 접수한다. 다음 개발은 중앙 접수의 새 원문과 직전 판본 간 변경 위치를 추출해 기존 증거 뷰어와 회사별 판단·검토 이력에 연결하는 것이다. 회사 정관 변경표에는 2026.3.26 가결된 종근당 사업목적·이사 임기, 종근당홀딩스 이사 임기를 반영한 최종 서명본을 기준으로 삼는다.

운영 예약 실행에 반영하려면 main 배포를 승인받는다. 신규 변경 후보는 작성자 확인을 거쳐 승인된 공개 사례로 이동한다.

## 공개 화면 개발 — 공시 반영 사례

기존 GitHub Pages 개발판의 `#cases`에서 자기주식보고서, 배당기준일, 집중투표, 제약·바이오 사례를 확인한다. 같은 형식으로 새 사례를 추가할 때는 규정 및 시행·적용 조건 → 실제 공시 전후(정관 변경안과 가결, 정기보고서와 정정본 등) → 3사 점검 항목의 근거를 확인한 뒤 `src/disclosure-cases.json`을 갱신한다. 자료 모델과 화면의 표시 데이터는 현재 수동 검증본이다. 집 PC에서는 개발 브랜치를 갱신하고 아래 명령을 실행한다.

```powershell
npm.cmd ci
npm.cmd run check
npm.cmd run build -- --dev-preview
npm.cmd run preview -- --dev-preview
# http://127.0.0.1:4175/Key-Disclosure-Points/#cases
```

우선 점검의 자기주식·연구개발 항목에서 관련 사례로 이동할 수 있다. 후속 개발은 신규 규정 탐지 결과에 비교 공시와 승인 상태를 연결하는 것이다. 배당 인용을 제출본에 반영하려면 사내 최종 정관·실제 배당 절차의 승인 근거를 확인한다. 운영 사이트 반영은 별도 승인 후 진행한다.

## 현재 우선 작업 — 집 PC 복원과 후속 원본 이관

2026-11-27 실제 회사 PC 뷰어에서 사용자가 프로젝트 Auth 로그인·법령 원본 열기 성공을 확인했다. [원문 뷰어 Supabase 모드](EVIDENCE_VIEWER.md#supabase-원본-직접-열기)는 승인된 법령 2개·인용 위치 4개의 DB 기록과 원본을 대조한다. 집 PC에서는 별도로 재현한다.

**인증 원문 뷰어의 다음 개발은 문서 버전 비교**다. 개정일·공표일·접수번호 등으로 실제 관계가 확인된 서로 다른 버전을 연결하고 두 원본과 변경 위치를 나란히 보여 준다. 현재 승인 원본 2개는 서로 다른 법령 자료이므로 비교 전후로 묶지 않는다. 초기 개발은 합성 버전으로 검증하고, 실제 비교에는 출처·보관 근거가 확인된 별도 버전 쌍을 사용한다. 담당자 검토 메모는 비교 화면 후속이다.

2026-11-27 회사 PC의 실제 Auth 복원 성공. 승인 workspace에 `viewer`로 접근해 빈 폴더로 법령 2개(679,729바이트)를 복원하고 SHA-256·인용 4개·공개 접근 거부 2개를 확인했다. 이 PC의 결과는 ignored `.local/task01/viewer-restore-check.json`에 있다. 성공 후 동일한 임시 URL이 연결 거부로 표시되는 것은 로컬 검사 서버 종료 때문이다. [집 PC 인수인계](HOME_PC_HANDOFF.md)에 따라 독립된 집 PC에서 같은 복원을 확인한다.

브라우저 검사 서버를 재시작한 뒤에는 `/verify`를 새로고침하지 말고 `http://127.0.0.1:8767/`에서 새 양식을 연다. 기존 Chromium 403은 로컬 양식의 Origin 검사에서 발생했고 수정했다. 실제 Auth/원본 단계의 오류는 화면에 표시된 단계명으로 구분한다.

이 주소는 같은 PC에서 검사 스크립트가 실행되는 동안 활성화된다. `verify_original_restore.py`의 기본 대기 시간은 20분이며 `--wait-minutes 120`으로 늘릴 수 있다. 검사 페이지가 닫혀 있으면 스크립트를 다시 실행하거나 [집 PC 인수인계](HOME_PC_HANDOFF.md)의 PowerShell 직접 복원을 사용한다.

[74개 권리 검토 기록](research/original-retention-review.json)의 각 SHA는 보류 상태다. 새 근거(해당 파일의 이용표시, 실제 권리자의 허락 또는 범위가 명확한 별도 API 응답)가 확인된 항목만 이관 순서에 올린다.

2026-11-26: 추가 연결 계정에서 사용자 지정 조직의 Free/프로젝트 0개·월 $0을 확인하고 서울 `key-disclosure-points-dev`를 생성했다. 전용 DB `ACTIVE_HEALTHY`, core 9개 테이블/RLS·Storage 정책, workspace 1개와 FK 보완 인덱스까지 적용했다. 기존 구축/조직 승인을 다시 묻거나 다른 프로젝트를 중지·재사용·삭제하지 않는다. 실제 account/ref/workspace는 공개 MD에 쓰지 않으며 이 PC의 `.local/task01/approved-target.json`, `cloud-state.json`을 확인한다. 다른 PC에 이 ignored 파일과 credential은 자동 복제되지 않는다.

Supabase 대시보드에서 `kdp-dev-originals`를 생성했다. 원격 SQL로 `public=false`, 10MiB, 허용 MIME `application/pdf`, `text/html`, `application/x-hwp`, `image/jpeg`와 인증 사용자용 정책 2개를 확인했다. 익명 Storage HTTP 요청은 버킷 메타데이터를 받지 못했다. 프로젝트 Auth 계정 1개의 `viewer` membership을 등록하고 원격 SQL에서 승인 workspace 조회와 쓰기 제한을 확인했다.

비공개 버킷과 프로젝트 Auth viewer membership을 구성했다. **법령 HTML 원본 2개, 679,729바이트 이관과 재다운로드 검증 완료.** ready 문서 버전 2개, 근거 4개, 기존 ID 연결 2개를 원격에서 확인했다. Python 69개 통과. 집 PC에서는 `HOME_PC_HANDOFF.md`의 두 원본 부분 복원을 실행한다. 나머지 자료는 `DATA_SOURCES.md`의 보관 근거 확인 후 같은 순서로 이관한다. 백업 및 다른 PC 복원 검증이 남아 있다.

TASK 02의 CLI 조회(`scripts/case_pack.py --anchor`)와 로컬 UI는 같은 원본 해시·버전·정규화 인용 위치를 검증한다.

11월 24일 기존 계정 Free 2개 한도로 실패했던 기록은 과거 이력이다. 76원본 약 27MB의 offline 검증은 원격 이전이 아니다. 출처별 보관 권리·승인 샘플 범위 확인을 건너뛰지 않는다. 집 PC는 먼저 `HOME_PC_HANDOFF.md`를 읽고 코드 clone과 원본/credential 공유를 구분한다.

## 병행 준비 — 사용자 요청 사례 목록

최신 기준은 `CASE_REVIEW_02.md`, `research/priority-case-pack-v2.json`, `research/case-followup-facts.json`이다. 3월 개정 정관 전문·3사 자산 5개·39개 연구개발 절과 종근당 반기 후속 0500 접수를 확보했다. 1차의 정관 전문 미확보·0303만 확인한 상태를 최신 상태로 반복하지 않는다.

```powershell
python scripts/case_pack.py --pack research/priority-case-pack-v2.json
python scripts/case_followup.py
# 이 PC의 hash-named 원본이 있을 때만:
python scripts/case_followup.py --cache .local/case-research/originals
python -m unittest discover -s tests -v
```

다음은 (1) C09 인용문 보완 후보의 원문 대조·담당자 검토 자료 마련, (2) C08 품목명/적응증/별칭별 3년 의미 대사와 직전 계획·수시공시 연결, (3) C03 공식 자산 산정 범위/새 사업연도 수치·소집 사건의 갱신 검토다. 39개 절 확보를 전체 연구개발 누락 검증 완료로 표시하지 않는다. 이미 바뀐 코드·판매 시점·장기 예정일만으로 중단/지연을 확정하지 않는다. 중앙 환경·이관·배포는 아래 승인 경계를 유지한다.

1차 근거 대조는 `CASE_REVIEW_01.md`를 우선 읽는다. `research/priority-case-pack.json`에 22개 공개 자료 메타데이터와 질문 16개가 있고, `python scripts/case_pack.py`로 clone 직후 구조를 검사할 수 있다. 같은 원본이 이 PC의 `.local/case-research/originals/`에 있으면 `--cache .local/case-research/originals`로 원본·텍스트 위치도 검사한다. 캐시는 Git에 없고 중앙 공유도 아직 미구현이다. 원본 없음을 성공으로 간주하지 않는다.

1차 조사에서 남겼던 수집 항목은 위 2차 기록으로 보강되었다. C01의 과거 미첨부 지적은 현재 미해결로 반복하지 않는다. 실제 승인 QA는 비공개 환경에서 담당자 검토 뒤 만든다. LLM 점수/법률 규칙을 자동 승인하지 않는다.

`CASE_CANDIDATES.md`의 공개 후보 10개는 전체 수집 후보 목록으로 유지한다. 4종의 최신 완료/미완료는 위 후속 기록을 따른다. 검토 질문은 공개 후보이고 승인 정답은 아니며 비공개 평가 데이터나 운영 규칙으로 자동 등록하지 않는다. 원격 구축·업로드·배포 승인 경계와 TASK 순서는 유지한다.

기록일 2026-11-26. TASK 00 기준 `67fc2bc`; 이후 커밋은 git log 확인. TASK 01 전용 DB와 비공개 버킷 구축·설정 검증 완료. Auth·실자료 이관 검증은 진행 중.

## 시작 전

```powershell
git status --short
git branch --show-current
git pull --ff-only
Get-Content PROJECT_REQUIREMENTS.md
Get-Content AGENTS.md
Get-Content DEVELOPMENT_STATUS.md
```

개발 브랜치: `codex/task-00-cloud-foundation`. main으로 변경하거나 merge/push/배포하지 않는다. 실행 대상 project ref가 문서/환경변수/사용자 승인과 같지 않으면 연결하지 않는다.

## 남은 환경·자료 확인 범위

1. 전용 Free 개발 DB는 추가 연결 계정에서 생성·고정했다. 실제 ref/용도/월 $0 확인일은 ignored 승인 기록을 따른다. 기존 업무 프로젝트와 혼동하지 않는다.
2. core schema/RLS/private bucket 구축은 이번 요청의 승인 범위다. 확정된 독립 개발 대상에서 수행하고 운영 Pages/Actions/Sites/D1의 기준 저장소·Secret은 변경하지 않는다.
3. 공개 출처별 보관 권리·샘플 이관 범위를 확인한다. `DATA_SOURCES.md`의 PDF 1개+DART HTML 1개 약 3.06MB와 연구 묶음 76개 약 27MB는 다른 묶음이다. 내부자료·개인 PDF·메일 이력·실제 평가 정답은 제외한다. 출처 확인을 이용 권리 확인으로 대신하지 않는다.

승인 기록에는 대상 ref·용도·Free 비용 확인일·자료 범위·권한·rollback을 명시한다. 계정 키는 채팅/MD에 전달하지 말고 각 PC의 승인된 환경변수/Secret에 설정한다. `.env.example` 변수명 사용. 인증 토큰/DB 비밀번호는 공개 Git이나 browser에 넣지 않는다.

## 승인 뒤 TASK 01 체크리스트

- [x] CLI 3.3.0 help/version·local 기본 target 확인, CLI로 migration 생성. PGlite 0.6.0 격리 설치로 로컬 PostgreSQL/WASM SQL/RLS 검사. Docker Supabase stack 검증은 별도 미완료.
- [x] 사용자 지정 추가 연결 조직의 Free·월 $0·빈 전용 개발 ref·health와 사용량 확인. 실제 식별자는 ignored 승인 기록.
- [x] 실제 개발 Supabase에 core와 인덱스 migration 적용, hosted SQL 15개/익명 REST 거부·advisors 검증.
- [x] 비공개 버킷 생성, 파일 제한·정책과 익명 버킷 메타데이터 미노출 확인.
- [x] 개발 브랜치를 별도 폴더에 GitHub에서 새로 clone하고 집 PC용 Auth/workspace 연결 확인 명령을 준비했다.
- [x] 프로젝트 Auth 계정과 승인 workspace의 viewer membership을 등록하고 원격 SQL에서 읽기 허용·쓰기 제한 확인.
- [x] 회사 PC에서 실제 프로젝트 Auth 로그인·viewer workspace 조회·비공개 원본 2개 복원 및 공개 접근 거부 확인.
- [ ] 집 PC에서 프로젝트 Auth로 같은 workspace와 원본을 조회.
- [ ] 다른 workspace의 비회원 Auth 세션으로 원본 HTTP 접근 거부 확인. 원격 SQL의 비회원 권한 검사는 기존에 완료.
- [x] trusted membership, workspace 복합 FK, revision 조건 갱신/증가, sources/documents/versions/files/legacy map/jobs와 Storage INSERT/SELECT SQL 구현·로컬 검사.
- [x] 법령 2개에서 승인 배치 staging → 비공개 업로드 → 독립 다운로드 SHA/길이 → 기존 ID/FK → ready 순서 검증.
- [x] `central_ingest.py`의 멱등 staging/finish와 `central_sync.py` 부분 복원 구현. 대시보드 업로드 경로 검증.
- [ ] 권리 확인 후 나머지 74개 연구 원본 및 별도 PDF/DART 후보 이관. 승인 계정의 API 전송 및 전체 backup/restore 검증.
- [ ] 재실행 중복 방지, 다중 PC 동시 편집 충돌, 실패 후 재개, anon/다른 workspace 접근 거부 및 QA/holdout 격리 테스트.
- [ ] 두 번째 깨끗한 개발 환경에서 같은 데이터/원본 조회. 실제 집 PC 검증이 없으면 시뮬레이션과 구분.
- [ ] DB와 Storage를 각각 백업·복원해 검증. 이전 로컬 데이터는 보존.
- [ ] TASK 01 완료 증거·미완료·다음 TASK 02를 MD에 기록. 운영 연결/배포는 별도 승인.

## 승인 전 가능한 로컬 작업

실제 자료 전송 없이 fixture 기반 parser·ID/근거 mapping·권한 테스트 설계를 확장할 수 있다. 로컬 테스트를 원격 DB/Storage 구축 완료로 표시하지 않는다. 상세 inventory를 다른 PC로 복사하려면 별도 승인된 비공개 저장소가 필요하며 공개 repo에는 집계만 남긴다.

현재 문의할 필요가 없는 항목: 신규 프론트엔드 재구축, 유료 모델 전환, 공개 운영 메뉴 복구, 수집 주기 변경. 모두 현재 우선 작업이 아니다.

## 알려진 의존성 점검

기존 esbuild 0.28.0: npm audit low 1건(GHSA-g7r4-m6w7-qqqr). Windows dev server 사용 여부와 0.28.2 패치 적용을 검토한다. baseline 버전은 이번 단계에서 변경하지 않았고 audit fix --force를 실행하지 않았다. 실제 DB 구축 승인과 별개로 로컬 패치·회귀 검증 계획을 기록한다.
