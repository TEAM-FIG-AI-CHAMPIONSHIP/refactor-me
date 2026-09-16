# Data

웹 애플리케이션과 데이터 파이프라인 사이의 파일 기반 경계입니다.

## Directories

- fixtures/: 파이프라인 완성 전 프론트 개발과 테스트에 사용하는 가짜 데이터. 자세한 내용은 [fixtures/README.md](fixtures/README.md)
- published/: 검증을 통과해 웹에 제공할 최종 구조화 데이터. 아직 비어 있고(`.gitkeep`만 존재) 채워지기 전까지 웹은 fixtures로 폴백합니다
- research/: 회사·직무 범위를 정하기 위해 만든, 공유 가능한 통계·요약 결과. 파이프라인 중간 산출물이지만 근거 자료로 남기려고 Git에 커밋합니다. 웹 빌드는 이 디렉터리를 읽지 않습니다. 자세한 내용은 [research/README.md](research/README.md)
- work/: 수집 원문과 분석 중간 결과. Git에는 커밋하지 않습니다 (`.gitignore`)

raw, intermediate 디렉터리도 work와 같은 이유로 Git에는 커밋하지 않습니다.

## Top-level files

- experience.json: 경험 입력 화면(F-05)이 읽는 체크리스트 항목. 자세한 내용은 [README-experience.md](README-experience.md)
- role-catalog.json: 직무(상위 4개 고정)와 세부 트랙 카탈로그. `packages/contracts/schemas/role-catalog.schema.json` 계약의 실제 데이터입니다

다음 데이터는 이 저장소에 저장하지 않습니다.

- 기술 블로그와 채용 공고의 본문 전체
- 사용자가 입력한 경험 값
- GitHub README 원문
- API 키와 개인정보
