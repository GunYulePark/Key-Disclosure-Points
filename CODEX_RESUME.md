# 새 Codex 대화에서 개발 이어가기

회사 PC와 집 PC 모두 [같은 개발 브랜치](https://github.com/GunYulePark/Key-Disclosure-Points/tree/codex/task-00-cloud-foundation)를 사용합니다. [집 PC 설정](HOME_PC_HANDOFF.md)을 확인한 뒤 아래 블록을 새 Codex 대화에 붙여넣으세요.

```text
GunYulePark/Key-Disclosure-Points의 개발을 이어서 진행해줘.
Git 기준 폴더는 Key-Disclosure-Points이며 작업 브랜치는 codex/task-00-cloud-foundation이다.
git status와 현재 브랜치를 먼저 확인해. 깨끗한 개발 브랜치면 scripts/resume-dev.ps1 -Sync로 fast-forward만 해. 구버전 복제본에 스크립트가 없을 때는 git pull --ff-only origin codex/task-00-cloud-foundation으로 한 번 가져와. 로컬 변경이 있으면 보존해.

AGENTS.md, PROJECT_REQUIREMENTS.md 전체, ROADMAP.md, DEVELOPMENT_STATUS.md, NEXT_TASK.md, HOME_PC_HANDOFF.md를 읽어. 사례의 근거를 확인할 때는 CASE_REVIEW_01.md와 CASE_REVIEW_02.md를 같이 봐.
NEXT_TASK.md에서 미완료 작업을 이어가. 기능 우선순위는 규정 시행일과 최신 유효 정정본의 본문·첨부를 대조해 실제 수정 후보를 찾아내는 것이다. 종근당과 종근당홀딩스의 반기 자기주식보고서처럼 최신 정정본에 반영된 건은 다시 열지 않도록 확인해. 결과에는 대상 회사·공시 판본·수정 위치·근거·중요도를 연결하고, 일반 GPT와의 비교 성능은 같은 자료로 실측하기 전까지 미측정으로 표시해.

처음 사용하는 PC에서는 scripts/resume-dev.ps1 -Action Setup으로 의존성과 테스트를 준비해. 공시 개발 화면은 -Action Pages, 중앙 접수는 -Action Intake로 연다.
중앙 자료는 기존 서울 key-disclosure-points-dev와 승인된 작업공간만 사용해. HOME_PC_HANDOFF.md의 로컬 설정 두 파일이 없고 같은 Supabase 관리 연결이 있다면, 승인된 프로젝트와 작업공간을 읽기 전용으로 확인한 뒤 publishable key만 사용해 로컬 설정을 준비해. 대상을 확인할 수 없으면 공개 자료와 로컬 검증을 진행해. 인증은 기존 프로젝트 Auth를 사용하고 비밀번호는 사용자가 직접 입력할 수 있게 해.
중앙 저장소에 실제로 이관된 법령 원본은 두 개다. 나머지 원본이나 회사 PC 로컬 자료가 집 PC에 있는지 확인하기 전까지 복원 완료로 표시하지 마. 기존 기능과 데이터는 유지해.
비공개 자료, 인증정보, API 키, 미승인 원본 및 평가 정답을 GitHub에 올리지 마. 운영 변경·배포·유료 전환·삭제·미승인 이관은 별도 승인 대상이다.
검증 결과와 다음 단계를 DEVELOPMENT_STATUS.md, NEXT_TASK.md, CHANGELOG.md에 기록하고 필요한 파일만 개발 브랜치에 commit/push해. main push/merge 및 운영 workflow 수동 실행은 하지 마.
```
