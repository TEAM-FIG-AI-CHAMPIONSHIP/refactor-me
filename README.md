# Dev Career Compass

기업 기술 블로그, 뉴스, 채용 공고를 분석해 개발자 취업 준비자가 다음 프로젝트 방향을 결정하도록 돕는 서비스입니다.

## Repository structure

- apps: 배포 가능한 애플리케이션
- data: 프론트용 fixture와 검증을 통과한 게시 데이터
- docs: 제품 요구사항, 화면 흐름, 아키텍처 결정 기록
- packages: 애플리케이션과 파이프라인이 공유하는 계약
- pipeline: 수집, 분석, 검증, 게시를 담당할 Python 파이프라인

## Web development

웹 애플리케이션은 apps/web에 있습니다.

    cd apps/web
    npm install
    npm run dev

코드 검사와 프로덕션 빌드는 다음 명령으로 확인합니다.

    npm run lint
    npm run build

## Deployment

현재 기본 Next.js 애플리케이션은 Vercel에 배포되어 있습니다.

- Production: https://refactor-me-web.vercel.app

`main`에 push하면 `.github/workflows/vercel-deploy.yml`이 프로덕션으로 올립니다.
**같은 워크플로를 손으로 돌리면(`workflow_dispatch`) preview로 나갑니다** —
프로덕션을 갱신하려면 경로 필터에 걸리는 커밋이 `main`에 들어가야 합니다.

저장소 분석(`POST /api/repository-analysis`)은 Vercel 프로젝트 환경변수를 읽습니다.

- `ANTHROPIC_API_KEY` — 없으면 분석이 통째로 실패합니다. `dryRun`으로 확인할 수
  있습니다: 응답의 `tokenCountError`가 `no_key`면 키가 안 붙은 것이고, `billing`이면
  키는 있고 잔액이 없는 것입니다. 둘은 다른 문제라 화면에서도 갈라 말합니다.
- `GITHUB_TOKEN` — 없어도 동작하지만 GitHub API를 익명으로 부릅니다. 익명은 IP당
  시간 60회이고 서버리스 IP는 공유라, 분석이 `github_rate_limited`로 막힐 수 있습니다.

## Data policy

수집한 원문, 사용자 경험 입력, GitHub README 원문은 저장소에 커밋하지 않습니다. 웹에는 검증된 구조화 결과와 출처 메타데이터만 제공합니다.
