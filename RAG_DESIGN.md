# 합병 공시 RAG 시범

2026년 12월 9일 기준으로 기존 사이트의 개발 챗봇에 일반 주권상장법인의 합병 검토를 추가했다. 12월 1~9일 이사회 결의를 대상으로 공정가액, 이사회 의견서, 외부평가와 완전자회사 예외, 계열 거래의 이해관계, 주식매수청구 자료를 찾는다. 조건은 사용자가 입력한다. 12월 8일과 9일에는 같은 질문으로 다른 규정 판본을 확인할 수 있다.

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

- [공개 근거 요약](research/merger-rag/corpus.json)에 자료 14건을 조항·조건·공시 항목·예고·사례 단위로 수록했다. 공식 링크와 위치는 있지만 원문 파일이나 위치 좌표를 복제하지 않는다.
- [SQL 모델](research/merger-rag/schema.sql)은 PostgreSQL과 pgvector 384차원 벡터를 사용한다. 조건이 규칙을 적용하는 관계, 규칙의 예외, 공시 서류와 실제 사례를 잇는 관계의 방향과 양 끝 자료 유형을 제한한다. 결의일로 구·신판을 먼저 제한한 뒤 키워드와 코사인 검색 순위를 RRF로 결합한다. 연결 근거는 한 단계까지만 확장한다.
- 회사가 실제로 조건을 충족하는지와 거래 유형을 확인하기 위한 시범 도구다. 결의일이 없거나 질문과 입력값이 모순되거나 판본 범위를 벗어나면 보류한다. 대상별 전체 예외, 최신 고시·서식의 정확한 첨부 위치, 신규 규정 자동 수집·관계 승인, 회사 권한을 적용한 중앙 검색, 제출은 별도로 남아 있다.
- 개발 Supabase와 운영 환경에는 적용 전이다. SQL은 로컬 PGlite의 실제 PostgreSQL 벡터 확장에서 검증했다. 중앙 이관에서는 기존 원본·인용 ID 연결, RLS, 판본 고정, 재임베딩 및 인덱스 비용을 검증한다.

## 초기 검증

합성 질문 26개 중 20개는 자료 검색, 6개는 범위·사실 충돌·날짜 확인 사례다. 동일 자료에서 상위 4개 내 관련 근거를 하나 이상 찾은 문항은 키워드 19/20, 벡터 19/20, 결합 20/20이다. 두 근거가 모두 필요한 6문항에서는 각각 4/6, 4/6, 6/6이었다. 관계 확장은 추가 후보를 표시했지만 이 표본에서는 점수가 더 오르지 않았다. 판본 분기 20/20, 전체 상태 26/26을 재현했다. 담당자 검증·독립 홀드아웃·기존 챗봇 및 일반 GPT 대비 업무 효과·확정 고시 전수 검증은 아직 측정하지 않았다.

평가 명령은 `node scripts/merger-rag/evaluate.mjs .local/merger-rag/questions.json`이다. 파일은 평가 레코드 배열이며 `input`의 `question`, `eventDate`, `affiliated`, `whollyOwnedNoShares`와 예상 `status`를 지정한다. 정상 검색의 예상 판본 `era`와 근거 ID 목록 `evidence`도 기록한다. 승인 평가 정답 파일과 개별 결과는 Git에 추가하지 않는다.

## 실제 합병 공시 원문 대조

4176번 개발판의 **실제 합병 공시와 정정 사례**에서 본문 항목, 첨부 선택 목록, 정정표, 감독당국의 명령을 확인한다. 사례는 관찰 자료이며 승인 점수에 합산하지 않는다. 화면에는 관련 사실의 요약과 DART 원문 위치만 포함하고, 원본 HTML이나 PDF를 Git에 복제하지 않는다.

| 공시 | 확인한 근거 | 정정 검토에 사용할 기준 |
|---|---|---|
| 메디포스트·이뮤니크 | 12.7 본문에 산정 방식과 외부평가를 기재했다. 평가의견서와 이사회 의견서를 각각 첨부했고, 12.8에는 날인 계약서를 붙였다. [최초본](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261207000380) · [첨부정정](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261208000352) | 첨부만 달라진 경우 수정 항목과 날인본을 확인한다. 외부평가와 이사회 의견서를 계약서 판본과 별도로 검증한다. |
| 카카오·카카오인베스트먼트 | 전량 보유와 미발행을 밝혀 종전 외부평가 예외를 적용했고, 최초본은 이사회 의견서를 첨부했다. 12.8 정정표에서 합병기일을 2027.2.1에서 3.1로 변경했다. [8.21 최초본](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260821000052) · [12.8 정정본](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261208000125) | 본문의 이사회 결의일과 변경계약일·접수일을 각각 확인한다. 이사회 의견서의 첨부는 외부평가 미해당과 구별해 확인한다. |
| HLB생명과학·HLB | 11.19 본문의 6번 항목에서 자발적 외부평가를 설명하고 18번으로 연결했다. 12.8 정정명령은 중요 누락 또는 허위 기재를 확인하되 구체적인 대상 항목을 열거하지 않았다. [최초본](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261119000371) · [정정명령](https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261208100012) | 실제 명령은 우선순위를 높인다. 명령문에서 특정하지 않은 누락 내용을 추정해 수정안으로 올리지 않는다. |

금감원 공개 목록에서 확인한 작성기준은 11.13 시행본이다. 제12-2-2조 외부평가 요약 기준은 인쇄 263쪽(PDF 269쪽), 주요사항보고서 회사합병 결정 별지 제38-44호의 목록은 인쇄 386쪽(PDF 392쪽)이다. 12.9 적용 개정 고시 최종문과 개정 별지 서식은 아직 확보하지 못했다. [금감원 작성기준](https://dart.fss.or.kr/info/selectGuide.do?seqno=452) · [금융위 고시 목록](https://www.fsc.go.kr/po040200) · [개정 법률](https://law.go.kr/LSW/lsRvsDocListP.do?chrClsCd=010202&lsId=010513&lsRvsGubun=all)

공시 후보는 `py -3.13 scripts/merger_filing_scan.py --date 2026-12-09`로 조회한다. 입력은 접수일이며 이사회 결의일은 원문에서 확인한다. 2026.12.9 오전 9시 50분의 당일 조회에서 대상 보고서가 0건이었다. 직전 영업일의 주요사항보고서·합병 등 증권신고서·소액공모 접수에서는 합병 제목 7건(12.7)과 5건(12.8)을 찾았다. 동일 거래의 복수 판본이 포함될 수 있다.
