# 회사·집 개발 재현 및 승인 후 중앙 저장소 운영

## 새 PC / 새 Codex 세션

새 Codex 대화에는 [재개 지시문](CODEX_RESUME.md)을 붙여넣는다. [PC 설정 안내](HOME_PC_HANDOFF.md)에서 공유 범위와 로컬 접속 설정을 확인한다. TASK 01 로컬 migration·SQL 및 원본 복원 이력은 [Supabase 개발 기록](supabase/README.md)에 있다.

Git, Node 24.x, Python 3.12 또는 3.13을 준비한 뒤 저장소 루트에서 실행한다.

```powershell
.\scripts\resume-dev.ps1 -Sync -Action Setup
.\scripts\resume-dev.ps1 -Action Pages
```

Setup은 venv 실행 파일을 직접 사용한다. Pages는 ignored 개발 폴더에 빌드한다. 중앙 자료 접수는 개발 설정을 구성한 다음 다른 PowerShell 창에서 `.\scripts\resume-dev.ps1 -Action Intake`로 연다. 브라우저 개인 자료는 Git clone으로 옮겨지지 않는다.

이 저장소 밖의 legacy Python 테스트·원본과 private Sites 소스는 clone에 포함되지 않는다. 필요 시 회사 보안/저장소 권한을 확인해 별도 승인된 위치에서 복구한다. private 앱은 현재 clone으로 전체 재현된다고 주장하지 않는다.

## 로컬 조사 도구

```powershell
# --workspace는 조사할 승인된 작업 폴더. 경로는 실행한 PC에서 지정한다.
python scripts/workspace_inventory.py --workspace <작업폴더> --output .local/task00
```

stdout은 집계만, 상세 파일/샘플 경로는 `.local/task00/`에 저장한다. symlink/junction·비밀파일·dependencies·빌드·tmp·DB cache·외부 폴더·IndexedDB는 조사하지 않는다. 이 도구는 네트워크/SQL/업로드를 수행하지 않으며 `transfer_approved=false`로만 만든다. 원본이 없는 새 clone에서 원본 수가 0이라고 기존 자료가 삭제됐다고 해석하지 않는다.

## 예상 용량·호출량 (계획값과 실측 분리)

- 실측 샘플: PDF+HTML 3,060,820 bytes, 신규 객체 2개 후보. 재시도 제외 최초 upload 2회 + 다운로드 검증 2회, 두 번째 환경 다운로드 2회가 최소 가정이다. DB API/권한 테스트 호출은 추가된다.
- 공식 출처/hash 매칭 파일 합계 약 20.25MB는 중복 사본 포함·권리 미승인이다. 이 값을 전체 이관 승인량으로 쓰지 않는다.
- 초기 샘플 metadata/근거 DB 예산은 5MB 이내를 목표로 설정하되 실제 `pg_total_relation_size`와 인덱스로 측정한다. 아직 실 DB 사용량은 미측정이다.
- 향후 2,000 chunks × 768 float32라는 **가정**이면 벡터 원시 배열은 6,144,000 bytes다. 모델 dimension 확정 전 설계 예시이며 text/row/index/백업 비용은 별도다. 50,000 × 1,536 float32만으로 약 307.2MB가 되므로 처음부터 대규모 embedding/index를 만들지 않는다.
- Free 용량/paused 상태/프로젝트 여유·요금은 TASK 01 직전에 공식 정책과 대상 계정에서 다시 확인한다. 비용 get_cost/명시 Free 상태 확인 없이 생성하지 않는다.

## 승인 후 순서와 rollback

1. 전용 개발 프로젝트 확보 → 읽기 전용 연결 검사 → local schema/RLS 검증 → migration/정책 승인 적용.
2. private originals bucket → 승인 샘플만 staging 업로드 → 독립 다운로드 SHA 검증 → 근거/legacy mapping → ready 전환.
3. 두 환경 조회/권한 거부/동시성/재실행/복원 테스트 결과를 상태 문서에 기록.
4. 실패하면 snapshot/ready 전환을 중단하고 이전 상태로 조회한다. staging 레코드·객체는 오류 표시 후 보존한다. cleanup/삭제는 승인 후 수행한다.

승인된 서울 개발 프로젝트와 비공개 버킷을 사용한다. 운영 수집기나 Secret 변경은 별도 승인 단계다. main push가 자동 배포하므로 개발 작업은 개발 브랜치에서 수행한다.

## 다음 세션 시작 문구

[CODEX_RESUME.md](CODEX_RESUME.md)의 복사 블록을 사용한다.
