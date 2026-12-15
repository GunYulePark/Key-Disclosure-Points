# 집 PC에서 개발 이어가기

확인일 2026-11-30. 두 PC는 GitHub의 개발 브랜치와 서울의 같은 Supabase 개발 프로젝트를 사용한다. 회사 PC를 켜 둘 필요는 없다. 변경한 코드는 개발 브랜치에 commit/push한다. 각 PC의 로컬 설정과 원본 캐시는 별도로 관리한다. 새 Codex 대화에는 [재개 지시문](CODEX_RESUME.md)을 붙여넣는다.

## 현재 공유되는 범위

| 항목 | 집 PC에서의 상태 |
|---|---|
| 코드·요구사항·진행 기록·검토 결과·테스트·연구 메타데이터 | Git clone으로 확보 가능 |
| 최신 사례 결과 | `CASE_REVIEW_02.md`, `research/priority-case-pack-v2.json`, `research/case-followup-facts.json` |
| 조사 원본 76개, 27,024,097 bytes | 회사 PC 캐시에 76개 보관. 집 PC에서 Supabase로부터 법령 HTML 2개 복원 가능. 나머지 74개는 보관 근거 확인 중 |
| Supabase 중앙 DB·private 원본 Storage | 전용 Free DB와 비공개 버킷 생성 완료. 회사 PC에서 실제 viewer 로그인으로 법령 원본 2개 복원 확인. 집 PC의 실제 로그인·복원 검증 예정 |
| 중앙 자료 접수와 참고 사이트 | 동일 개발 작업공간의 DB에 사이트 9개 등록. 조회는 viewer 이상, 접수는 editor 이상 |
| 중앙 규정·공시 근거 검색 | 승인한 개발 연결 구성 후 `./scripts/resume-dev.ps1 -Action Intake`와 [중앙 공시 근거 검색](http://127.0.0.1:8770/#search)에서 기존 viewer로 조회. 집 PC 실제 확인 예정 |
| 환경변수·인증·API 키·브라우저 개인 업로드 | Git으로 공유하지 않음. 집 PC에서 필요한 연결을 별도 설정 |
| 저장소 밖 legacy/private Sites 소스·로컬 데이터 | 이 저장소의 clone에 포함되지 않음 |

집에서도 코드 수정·메타데이터 검증·로컬 테스트는 가능하다. 원본 byte/본문/페이지를 다시 대조하려면 승인된 경로로 동일 원본을 확보해야 한다. 원본이 없을 때 `--cache` 검증 성공이나 전체 환경 재현 완료로 보고하지 않는다.

### 세 회사의 공개 사례 원문 복원

[개발판 공개 출처 목록](research/monitored-disclosure-sources.json)에 종근당·종근당홀딩스·경보제약의 KIND 공시와 법무부 가이드 PDF의 주소·판본·해시가 있다. 집 PC에서도 해당 공개 사이트에서 같은 원문을 내려받아 로컬에 보관할 수 있다.

```powershell
python -X utf8 scripts/restore_monitored_sources.py
python -X utf8 scripts/restore_monitored_sources.py --check-only
```

기본 캐시는 `.local/monitored-sources`다. 출처 응답의 해시가 변경되면 새 판본으로 처리하기 전에 목록과 원문을 대조한다. `--source`로 원하는 목록 ID만 복원할 수 있다. 기존 중앙 개발 DB의 법령 2개는 아래 중앙 복원 절차를 사용한다.

### 공개 공시 검토실과 검색 인덱스 복원

아래 명령은 세 회사의 DART 결산배당·자기주식과 2023년 2월 21일 이후의 정정 검토, 투자·계약·실적 등 업무 공시의 원문과 네 로컬 인덱스를 복원한다. `.local`의 확인된 원문을 먼저 재사용한다. 캐시가 없으면 DART·KIND 공식 원문, 금융위 보도자료, 경보제약 급여에 관한 기관 공지와 XLSX 첨부, 법무부 전자주총 가이드, 로컬 E5 모델의 공개 가중치를 내려받는다. 원문·인덱스는 해당 PC에 저장하며 개발 DB 로그인이나 모델 API 키가 필요하지 않다.

```powershell
.\scripts\resume-dev.ps1 -Action Setup
.\scripts\resume-dev.ps1 -Action RestorePublicReview
.\scripts\resume-dev.ps1 -Action Pages
```

개발판의 [공시 질문](http://127.0.0.1:4175/Key-Disclosure-Points/#chat)과 [정정 검토](http://127.0.0.1:4175/Key-Disclosure-Points/#changes-revision-review)를 연다. 브라우저의 담당자 메모는 별도 로컬 기록이다. 복원이 실패한 단계는 터미널에 표시되며 다른 단계도 계속 시도한다. 원문 서버가 응답하면 같은 복원 명령을 다시 실행할 수 있다.

같은 PC에서 복원을 다시 실행하면 설치된 검색 의존성의 버전·잠금 파일과 실제 로드를 검사한다. 검사에 통과한 설치를 재사용한다. 잠금 파일이 바뀌어 재설치가 필요한 경우 기존 미리보기가 윈도우에서 파일을 사용 중이면 종료하고 다시 실행한다. [npm 잠금 파일](https://docs.npmjs.com/files/package-lock.json.html/) · [npm ci](https://docs.npmjs.com/cli/commands/npm-ci/)

업무 공시의 KIND 대응 원문까지 새 PC에서 받아 검증하려면 공개 원문 복원 후 다음 명령을 실행한다. 공개 목록의 접수와 시각을 대조하고, 대응 DART 행과 원문 위치를 확인한다.

```powershell
.\.venv\Scripts\python.exe -X utf8 scripts/check_event_kind_rows.py --restore --cache .local/event-search/event-kind-originals
```

최근 공시 후보를 갱신하려면 `.\scripts\resume-dev.ps1 -Action RefreshRecentFilings`를 실행하고 정정 검토에서 **새로 고침**을 선택한다. DART와 KIND는 각각의 조회 기간·성공·실패를 화면에 표시한다. 목록에서 찾은 접수에서 본문과 검증된 원문 행을 확인할 수 있다.

개발판 주소가 4188인 기존 링크를 사용할 때는 `.\scripts\resume-dev.ps1 -Action Pages -Port 4188`로 실행한다. `127.0.0.1` 주소는 개발판을 실행 중인 PC에서 연다.

세 회사의 접수·원문·미확인·기록을 확인하려면 `.\scripts\resume-dev.ps1 -Action Pages -Port 4174`를 실행하고 [세 회사 공시 인수 검토](http://127.0.0.1:4174/Key-Disclosure-Points/#changes-review-handoff)를 연다. 12월 15일 같은 PC의 새 GitHub 복제본 `8fbbcaa`에서 배당 90개, 자기주식 38개, 정정 123개, 업무 공시 1,011개의 인덱스를 재현했고 HTTP 검색·답변 55건을 확인했다. 실제 집 PC에서는 네 공개 인덱스 복원과 승인된 viewer 로그인을 확인한다. [회사별 인수 절차](NEXT_TASK.md#세-회사-공시-담당자의-인수-검증)

2026년 12월 14일의 같은 PC 새 클론은 DART 연결이 끊겨 처음 두 검색 인덱스까지만 복원했다. 같은 PC에서 이미 검증한 공개 원문과 정정 스냅샷을 재사용해 배당 90개, 자기주식 38개, 정정 123개, 업무 공시 839개를 재생성했다. 별도 서버 업무 질문은 46/46이다. 원문 캐시 없이 집 PC에서 다시 내려받는 절차와 기존 viewer 인증은 확인 대기다. [현재 상태](DEVELOPMENT_STATUS.md#2026-12-14--새-클론의-공개-원문-복원과-실제-dart-연결-실패)

2026년 12월 12일 같은 PC의 새 GitHub 클론에서 원문·모델 캐시를 복사하지 않고 세 인덱스를 복원했다. 배당 83개, 자기주식 36개, 정정 71개 청크의 해시가 기존 검증과 같았고 각 검색에서 원문 인용을 확인했다. 집 PC 자체의 브라우저와 중앙 개발 DB 인증은 해당 환경에서 확인한다.

종근당 제14기 배당 안내와 주총 의결권 공시, 종근당·경보제약의 2025년 의결권 공시를 포함하면 결산배당은 원문 33건과 구조 청크 88개다. 같은 복원 절차에 포함되며, 33건을 빈 캐시에서 다시 검증했다. [새 공시의 로컬 수집](RAG_DESIGN.md#연말-배당-안내와-의결권-공시의-로컬-수집)

정정 공시의 초기 복원은 2026년 12월 12일까지 검증한 22개 접수를 읽어 112개 구조 청크를 확인한다. 로컬 캐시의 SHA-256이 일치하면 기존 원문을 사용한다. 새 PC에서는 고정한 접수의 공식 원문을 직접 받아 대조한다. 같은 PC의 별도 클론에서 배당 88개, 자기주식 38개와 함께 정정 원본을 새로 받아 고정 인덱스의 SHA-256을 재현했다. 세 검색 경로와 정정 원문 스냅샷의 HTTP 응답을 확인했다. 집 PC에서는 네트워크 연결과 중앙 DB 인증을 별도로 확인한다. [정정 접수 목록](research/revision-review-sources.json)

정정 공시를 한국시간 오늘까지 갱신하려면 `.\scripts\resume-dev.ps1 -Action RefreshRevisions`를 실행한다. `-Through 2026-12-12`를 붙여 최신 공개본 이후의 확인 기준일을 지정할 수 있다. 검증한 수집본과 검색 인덱스가 함께 열리며 이전 공개본은 `.local/revision-review/releases`에 남는다. 조회 실패가 표시되면 최근 확인 결과를 읽거나 추가 확인 메모를 남길 수 있다.

투자·계약·실적 등 업무 공시는 배곧 부지 취득과 품목허가 최초·정정, 2024년 결산의 감사 전 공시 다섯 건을 포함해 53건, 원문 근거 562개다. 같은 PC의 별도 GitHub 클론에서 562행의 지문과 배당 88청크·자기주식 38청크·정정 123행을 복원했다. 답변 하단의 **검색 후보와 원문 위치**에서 각 접수의 해당 행을 연다. [업무 공시 접수 목록](research/public-event-sources.json)

이후 배곧 해명·분기보고서, 공급계약과 회사채를 포함한 업무 공시 64건·627개 근거를 같은 PC의 별도 GitHub 클론에서 복원했다. DART가 응답하지 않던 시도에서는 업무 공시 단계가 멈췄고, 서비스가 다시 응답한 뒤 해당 단계와 네 인덱스를 재현했다. KIND의 회사별 목록, 접수 뷰어, 연결 목록과 본문을 받아 검증한다. 집 PC 자체의 공개 원문 복원과 개발 DB 인증은 실제 해당 환경에서 검증한다. [판본별 두 기관의 원문](RAG_DESIGN.md#kind와-dart에서-확인한-같은-판본)

같은 별도 클론에서 홀딩스 3분기 자금 사용과 종근당 자기주식 신탁 원문을 추가로 내려받았다. 배당 88개, 자기주식 38개, 정정 123개와 업무 공시 69건·656행의 인덱스를 확인했다. 업무 공시 지문은 `d404b6415d0f8ef75bdc20ee3a05369a0bf8df413eb824ec9eeff40ac9ee91fb`다. 기관 공지 원문은 `python -X utf8 scripts/check_kyongbo_court_notices.py --cache .local/kb-appeal-notices`로 별도 확인한다.

2026년 12월 13일 같은 PC의 별도 GitHub 클론을 `0cf0b52`로 갱신하고 종근당 무상증자의 새 원문을 해당 클론에서 직접 받았다. 네 인덱스는 배당 88개, 자기주식 38개, 정정 123개와 업무 공시 74건·677행으로 복원됐다. 업무 공시 지문은 `d6e24d53d582a8b2cb0564427d6e1568824886b93dd2f2caad26766304350219`다. 실제 집 PC와 승인된 중앙 DB viewer의 인수는 해당 환경에서 확인한다. [공개 원문 검증](RAG_DESIGN.md#종근당-무상증자의-권배락과-실제-주식-발행)

같은 PC의 별도 클론을 `9539183`으로 갱신한 뒤 비어 있는 원문 저장 경로에서 DART와 KIND 자료를 다시 내려받았다. 업무 공시 74건·677행과 같은 인덱스 지문을 확인했다.

2026년 12월 13일 별도 새 클론에서 `b08c3ce`의 `Setup`을 실행해 HTML 파서 설치와 Python 162개 테스트를 확인했다. 이후 `f8d7404`에서 원문과 모델 캐시가 빈 상태로 `RestorePublicReview`를 실행했다. 배당 88개, 자기주식 38개, 정정 123개, 업무 공시·금융위 보도자료·경보제약 KIND 대응 문단을 포함한 검색 청크 685개를 확인했다. 업무 공시 인덱스 지문은 `1c8683488c9a08b30d06e2497080cbbc5f703ba3c04c26a57664fec16b221144`이다.

같은 PC의 새 GitHub 클론 `c445706`에서 `Setup`과 `RestorePublicReview`를 끝까지 실행했다. 거래소 영문공시 개정 통보와 두 첨부를 포함해 배당 88개, 자기주식 38개, 정정 123개와 업무 검색 788개를 복원했다. 업무 인덱스 지문은 `c22b9b77ee871bd1c55f78f2f5c472c767cec32c604821cb3a4cd58eb82d634b`이며 새 클론의 HTTP 검색은 12/12다. [검증 질문](NEXT_TASK.md#거래소-영문공시-개정-통보와-조문-위치)

같은 PC의 원본 캐시를 복사하지 않은 새 GitHub 클론 `3e858bf`에서 네 공개 검색 인덱스를 복원했다. 배당 88개, 자기주식 38개, 정정 123개와 업무 검색 796개를 확인했다. 영문 주총결과와 국문 표결을 추가한 업무 인덱스 지문은 `78730effca1a29c0f23b606a7b08bafee760e0943007f28b02b5f0546e3a60ac`이며 해당 새 클론의 검색과 답변은 15/15였다. [영문 원문 재현](NEXT_TASK.md#세-회사의-영문-주총결과-및-국문-원문)

같은 PC에서 원본 캐시가 비어 있는 `7ff97ee`의 새 GitHub 클론을 복원했다. 공모자금 표의 단위·기준일을 포함한 업무 검색 청크 797개와 지문 `526818ee014941838b2ead0806efb60699d6f53587acf081ecb2b1fb1943eaba`를 확인했다. 해당 새 클론의 HTTP 검색과 답변은 세 회사 인수 질문 5/5다. [인수 질문 재현](NEXT_TASK.md#인수-질문의-출처와-검토표-재확인)

`e878786`의 새 GitHub 클론에서 캐시 없이 `Setup`과 네 인덱스의 `RestorePublicReview`를 실행했다. 법무부 공식 PDF의 문답 7개를 포함한 업무 공시 청크 692개와 지문 `2de2648ce752c977d083e53c0df5cabe032551f51f053d43b4ac0e2e3fc31717`을 재현했다. 별도 로컬 서버에서 PDF 검색 10/10을 확인했다. PDF 원본과 문답 전문은 `.local`에 저장한다.

`2f6b836`의 새 GitHub 클론에서도 공개 원문과 모델 캐시를 복사하지 않고 `Setup`과 `RestorePublicReview`를 완료했다. 배당 88개, 자기주식 38개, 정정 123개, 업무 공시 766개다. 자산 인덱스 포함 지문 `ee1cdcbdaf9c40d93879f6ebdfdd01c544187d543d7c9097b97c4343d32f808b`와 별도 서버의 자산 질문 16/16을 재현했다. 실제 집 PC와 중앙 DB viewer 인증은 별도 인수 항목이다.

금감원 공시서식을 다시 확인하려면 `.\scripts\resume-dev.ps1 -Action RefreshFormReview`를 실행하고 개발판의 `#rules-form-revisions`를 새로 고친다. 조회가 실패하면 화면에 그 시각과 마지막으로 확인한 판본이 나타난다. 목록·PDF와 검증 결과는 `.local/form-revision-review`에 저장한다.

규정 검색 전체를 갱신하려면 `.\scripts\resume-dev.ps1 -Action RefreshRuleSearch`를 실행한다. 금감원 서식, 거래소 공시규정·시행세칙, 거래소 지배구조 및 제약·바이오 가이드라인, 법령·고시의 공식 원문을 각자의 `.local` 폴더로 받는다. [공시 규정 RAG 적재 현황](http://127.0.0.1:4174/Key-Disclosure-Points/#rules-search-status)에서 최신 확인일과 인덱스를 대조한다. 중앙에서 복원할 수 있는 자료는 별도 승인된 법령 원본 2건이다.

DART 원문을 받는 동안 KIND 공시 목록을 확인할 수 있다. 공개 검토 복원으로 Python 의존성을 설치한 PC에서 `.\.venv\Scripts\python.exe -X utf8 scripts/scan_kind_review_candidates.py`를 실행한다. 개발판의 최근 정정 검토에서 **KIND에서 찾은 공시 후보**를 연다. 종근당 12월 11일 배당 안내·의결권 설정에서 같은 공시의 두 기관 원문을 연다. [검증한 네 원문 행과 재검증 명령](RAG_DESIGN.md#연말-배당-안내와-의결권-공시의-로컬-수집)

## 집 PC 시작 순서

1. Git, Node 24.x, Python 3.12 또는 3.13과 Codex를 준비한다.
2. 처음에는 아래 명령으로 개발 브랜치를 복제한다.

```powershell
git clone --branch codex/task-00-cloud-foundation https://github.com/GunYulePark/Key-Disclosure-Points.git
cd Key-Disclosure-Points
.\scripts\resume-dev.ps1 -Sync -Action Setup
```

3. 같은 폴더를 Codex에서 열고 [재개 지시문](CODEX_RESUME.md)을 붙여넣는다. Setup은 lockfile 의존성·Python 가상환경을 준비하고 TypeScript와 Python 테스트를 실행한다. 처음 준비한 뒤에는 `.\scripts\resume-dev.ps1 -Sync`로 작업 시작 전 변경사항을 확인한다. 미커밋 변경이나 분기 충돌이 있으면 동기화는 멈춘다.

기존 복제본은 `git status -sb`로 로컬 작업을 확인한다. 변경사항이 없고 현재 브랜치가 `main`이라면 `git switch codex/task-00-cloud-foundation`으로 전환한다. 개발 브랜치가 로컬에 없다는 오류가 나오면 `git fetch origin refs/heads/codex/task-00-cloud-foundation:refs/remotes/origin/codex/task-00-cloud-foundation`으로 추적 브랜치를 받은 뒤 전환한다. 구버전 복제본에 스크립트 파일이 없으면 개발 브랜치에서 `git pull --ff-only origin codex/task-00-cloud-foundation`으로 한 번 가져온다.

### 개발 화면 열기

각 서버는 별도 PowerShell 창에서 실행한다. 각 창에서 `Ctrl+C`로 서버를 종료한다. 이미 같은 주소에서 해당 기능이 실행 중이면 그 창을 사용한다.

| 실행 명령 | 주소와 용도 |
|---|---|
| `.\scripts\resume-dev.ps1 -Action Pages` | [공시 개발판](http://127.0.0.1:4175/Key-Disclosure-Points/#rules) |
| `.\scripts\resume-dev.ps1 -Action Intake` | [중앙 자료 접수](http://127.0.0.1:8770/#intake)와 인증 원문 뷰어. 아래 로컬 접속 설정 필요 |

## 회사와 집 사이를 오갈 때

- 시작: `git status --short` → 현재 브랜치 확인 → 작업 폴더가 깨끗할 때 `git pull --ff-only` → 상태·다음 작업 문서 읽기.
- 종료: 필요한 검증 → 진행/다음 작업 MD 갱신 → 비밀정보·원본 제외 확인 → 선택 stage → 개발 브랜치 commit/push → push 성공 확인. main push/merge는 배포하므로 하지 않는다.
- 한 PC의 미커밋·미push 변경은 다른 PC에 없으며, 두 PC에서 동시에 같은 부분을 수정하면 충돌을 정리해야 한다. 클라우드 동기화 폴더에 저장소 전체를 복제하는 방식 대신 Git으로 코드를 교환한다.

## 중앙 공유 구축의 다음 단계

서울 전용 개발 DB와 비공개 버킷을 재사용한다. `supabase/README.md`에 적용된 migration과 검증 이력이 있다. 동일 개발 대상의 접속 설정을 집 PC에 한 번 구성한다.

### 집 PC에서 개발 DB 연결 확인

1. Supabase 대시보드에서 기존 `key-disclosure-points-dev`를 열어 Project URL과 publishable key를 확인한다. 대시보드에서 같은 DB의 테이블을 조회할 수 있다. 앱에는 개발 프로젝트에서 만든 Auth 계정을 사용한다. 해당 계정은 2026-11-27 사용자 승인으로 `editor` 권한을 받았다.
2. 회사 PC 저장소의 `.local/task01/approved-target.json`과 `.local/task01/intake-preview-env.json`을 집 PC의 같은 상대 경로에 승인된 경로로 복사한다. 첫 파일은 승인 대상 식별자, 두 번째는 개발 URL·publishable key 및 선택적인 회사 아이디 매핑이다. 복사가 불가하면 관리자에게 동일 개발 프로젝트의 ref·workspace UUID·publishable key를 확인해 아래 형식으로 작성한다. 기존 개발 Auth 이메일로 로그인할 때 회사 아이디 매핑은 생략할 수 있다.
3. 아래 명령으로 실제 개발 Auth와 작업공간을 검증한다. 터미널 로그인에는 프로젝트 Auth 이메일과 비밀번호를 직접 입력한다.

```powershell
.\scripts\resume-dev.ps1 -Action CheckDb
```

#### 승인 경로로 파일을 복사하기 어려운 경우

```powershell
# 승인 관리자가 확인한 값만 사용한다.
if ((Test-Path .local/task01/approved-target.json) -or (Test-Path .local/task01/intake-preview-env.json)) {
  throw '기존 설정이 있습니다. 기존 파일을 확인한 후 빠진 값만 구성하세요.'
}
$kdpRef = '<approved-project-ref>'
$kdpWorkspace = '<approved-workspace-uuid>'
$kdpKey = '<development-publishable-key>'
New-Item -ItemType Directory -Path .local/task01 -Force | Out-Null
@{approved=$true; purpose='kdp-development'; project_ref=$kdpRef; workspace_id=$kdpWorkspace} |
  ConvertTo-Json | Set-Content -Encoding utf8 .local/task01/approved-target.json
@{APP_ENV='development'; CENTRAL_STORE_MODE='supabase'; SUPABASE_DEV_PROJECT_REF=$kdpRef;
  SUPABASE_DEV_URL="https://$kdpRef.supabase.co"; SUPABASE_DEV_WORKSPACE_ID=$kdpWorkspace;
  SUPABASE_DEV_PUBLISHABLE_KEY=$kdpKey} |
  ConvertTo-Json | Set-Content -Encoding utf8 .local/task01/intake-preview-env.json
```

`workspace_visible: true`와 자신의 `member_role`이 출력되면 집 PC의 프로젝트 Auth 세션으로 승인된 workspace를 읽은 것이다. 원문 카탈로그 조회 권한이 있는 작업공간 계정으로는 아래 명령을 실행하여 이미 이관한 두 원본을 내려받고 해시·길이·인용 위치를 대조할 수 있다.

```powershell
.\scripts\resume-dev.ps1 -Action RestoreOriginals
```

처음 복원하면 `restored: 2`, 이미 같은 파일이 캐시에 있으면 `cached_verified`로 기록된다. 좌표 조회는 이관된 원문 버전·SHA-256·정규화한 문자 범위를 출력한다.

복원한 원본은 [원문 검토 로컬 미리보기](EVIDENCE_VIEWER.md)에서 바로 열 수 있다. 로컬 미리보기 서버는 캐시를 읽으므로 두 파일을 Supabase에서 받은 뒤 시작한다. 원격 복원 여부를 별도로 증명하려면 새로운 빈 캐시 폴더로 두 파일을 받거나, `verify_original_restore.py`에서 임시 빈 폴더를 사용하는 인증 검사를 실행한다.

화면에서 원본을 읽기만 할 때는 위와 같은 개발 환경변수로 [Supabase 원본 모드](EVIDENCE_VIEWER.md#supabase-원본-직접-열기)를 실행하면 된다. Auth 로그인 후 필요한 원본을 서버에서 직접 읽는다. 집 PC의 직접 읽기와 빈 폴더 복원은 각각 확인한다.

2026-11-27 회사 PC에서는 임시 검사로 원본 2개·679,729바이트, 인용 4개, 공개 접근 거부 2개를 확인했다. 임시 검사 서버는 성공 결과를 저장하면 종료한다. 주소가 이후 열리지 않아도 `.local/task01/viewer-restore-check.json`에서 검증 결과를 확인할 수 있다. 이 결과는 집 PC에서의 검증과 별개다.

## 중앙 자료 접수

위 개발 대상과 publishable key를 설정한 PowerShell에서 같은 개발 브랜치를 갱신하고 실행한다.

```powershell
.\scripts\resume-dev.ps1 -Action Intake
```

[중앙 자료 접수](http://127.0.0.1:8770/#intake)에 개발 프로젝트 Auth로 로그인한다. 편집 권한을 부여받은 계정으로 PDF 원본·텍스트·공시 링크·참고 사이트를 등록하고 같은 작업공간에서 조회할 수 있다. PDF 원본 크기 제한은 10MiB다. PDF·텍스트·링크의 검토 포인트는 중앙 DB에 저장된다. 접수 상세의 사례 링크를 열려면 `NEXT_TASK.md`의 Pages 개발판도 4175번 포트에 실행한다. 회사 PC가 꺼져 있어도 집 PC에서 같은 개발 DB를 사용한다. 실제 PDF 접수·집 PC 재열기 시험 결과는 별도로 기록한다.

목표는 GitHub에 코드·개발 기록, 승인된 독립 Supabase 개발 DB에 구조화 데이터, private Storage에 승인된 원본을 두는 것이다. 기존 계정의 active 프로젝트 2개는 다른 업무용이므로 임의로 재사용·중지·삭제하거나 유료 전환하지 않는다. TASK 01의 승인된 개발 ref를 확인하고 private bucket/Auth·샘플 이관 범위와 권리를 검증한다. 약 27MB 연구 원본 전체 업로드는 기존 3.06MB 샘플 이관과 다른 범위다.

## 회사 PC를 끄는 것과 자동 실행

공개 GitHub Pages는 회사 PC와 별도로 서비스된다. 저장소에는 GitHub Actions의 평일 오전 8시(한국시간) 일정이 설정돼 있다. 실제 실행/성공 여부는 Actions 기록과 Secret 상태로 확인하며, 스케줄 정의만으로 AI 분석 성공을 보장하지 않는다. 로컬 Codex 작업·미push 파일은 회사 PC를 끄면 집 PC로 자동 이어지지 않는다. 원격 접속을 위해 회사 PC를 켜 두는 방식을 전제로 하지 않는다.

## 회사 아이디 로그인

개발 Supabase Auth에 회사별 계정 3개와 `editor` 멤버십이 등록돼 있다. 기존 전체 계정의 scope는 NULL이다. 집 PC에서는 현재 회사별 아이디와 Auth 이메일이 담긴 회사 PC의 ignored 서버 설정을 승인된 경로로 복제한다. 별도 환경변수로 입력할 때는 실제 Auth 주소와 철자까지 일치하는지 확인한다.

| 회사 | 화면 아이디 환경변수 | Auth 이메일 환경변수 | 개발 멤버십 범위 |
|---|---|---|---|
| 종근당 | `KDP_SIGNIN_CKD_ID` | `KDP_SIGNIN_CKD_EMAIL` | `ckd` |
| 종근당홀딩스 | `KDP_SIGNIN_CKDHD_ID` | `KDP_SIGNIN_CKDHD_EMAIL` | `hold` |
| 경보제약 | `KDP_SIGNIN_KBP_ID` | `KDP_SIGNIN_KBP_EMAIL` | `kb` |

양쪽 PC의 비공개 서버 실행 환경에 같은 Auth 이메일 매핑을 설정한다. 비밀번호는 이 매핑과 저장소에 넣지 않는다. 서버를 시작한 뒤 회사 아이디와 비밀번호로 [중앙 자료 접수](http://127.0.0.1:8770/#intake)에 로그인한다. 회사 계정은 기본 선택인 회사 전용 또는 3사 공통으로 접수할 수 있다. 다른 회사의 자료·PDF·검토 포인트는 열리지 않는다.
