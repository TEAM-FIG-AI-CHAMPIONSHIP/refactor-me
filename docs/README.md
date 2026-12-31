# Documentation

제품과 기술에 관한 팀의 합의 사항을 기록합니다.

추가할 문서의 예시는 다음과 같습니다.

- collaboration.md: 이슈, 브랜치, PR, 리뷰 협업 규칙
- [`releases.md`](./releases.md): 운영 배포와 버전 번호, 변경 기록, 버전 고정, 되돌리기
- requirements.md: 기능 요구사항과 변경 불가 조건
- screens.md: S1부터 S6까지 화면 정의
- user-flow.md: 사용자 이동 경로와 상태 유지 규칙
- architecture/: 주요 아키텍처 결정 기록
- data-policy.md: 저작권, 개인정보, 게시 데이터 정책

현재 웹 경로와 폴더 구조는
[`architecture/file-structure.md`](./architecture/file-structure.md), 결정 배경은
[`architecture/adr-001-route-structure.md`](./architecture/adr-001-route-structure.md)와
그 일부를 대체한
[`architecture/adr-002-company-personalization-routes.md`](./architecture/adr-002-company-personalization-routes.md)를
기준으로 합니다.

저장소에서 경험 후보를 뽑는 일은 **[`repository-analysis.md`](./repository-analysis.md)**
부터 봅니다 — 전체 목표와 흐름, 그리고 어느 기록이 어디 있는지가 거기 있습니다. 세부는
셋으로 갈라 두었습니다.

- [`repository-evidence.md`](./repository-evidence.md) — 파일을 고르는 **선별기** 버전 이력
- [`repository-analysis/prompt-versions.md`](./repository-analysis/prompt-versions.md) — **프롬프트** 버전 이력
- [`repository-analysis/runs/`](./repository-analysis/runs/) — 한 번 돌릴 때마다의 **실행 기록**
- [`repository-analysis/demo-recording.md`](./repository-analysis/demo-recording.md) — 시연 저장소 **영상 촬영 순서**

경험 카탈로그를 어떤 근거로 다시 짤지는
[`experience-catalog-draft.md`](./experience-catalog-draft.md) 에 정리했습니다.

화면의 디자인 규칙은 [`design-system.md`](./design-system.md), 지금 무엇이
게시돼 있고 알려진 한계가 무엇인지는 루트 [`README.md`](../README.md#지금-상태) 의
"지금 상태" 를 봅니다. 따로 두던 작업 현황 문서(`work-status.md`)는 갱신이 멈춰
코드와 어긋나서 지웠습니다(#224).

회의 중 임시 메모보다 구현과 검수에 계속 사용될 결정을 우선해 기록합니다.
