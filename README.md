# Refactor.me

기업이 반복해 푸는 문제에서 내 다음 프로젝트를 찾습니다.

기업 기술 블로그, 뉴스, 채용 공고에서 그 회사가 **반복해서 다루는 일**을 뽑아,
개발자 취업 준비자에게 **다음에 만들 프로젝트**를 근거 글과 함께 제안합니다.
GitHub 저장소를 넣으면 코드에서 **이미 만들어 본 것**을 찾아, 회사가 하는 일과
내 경험 사이가 얼마나 먼지 보여 줍니다.

- 서비스: https://refactor-me-web.vercel.app

## 어디부터 눌러 보면 되나

진입 화면에서 두 갈래 중 하나를 고릅니다. 하나만 볼 시간이 있다면
[토스 · 서버·백엔드](https://refactor-me-web.vercel.app/companies/toss/backend)
결과 화면부터 여세요.

### 회사부터 — `/companies`

1. 회사를 고르면 그 자리에서 직무가 펼쳐집니다.
2. 결과 화면 맨 위의 칩이 **이 조직이 반복해서 다루는 일**입니다. 칩마다 근거가 된
   블로그·공고 건수와 그 회사 채용 페이지 링크가 붙습니다.
3. 그 아래 제안이 두 무리로 나옵니다 — **직접 풀어 볼 문제**(회사가 겪은 문제를 내
   프로젝트로)와 **따라 해 볼 사례**(회사가 실제로 쓴 방법을 재현하고 넓히기). 카드마다
   해볼 것 목록과 근거 글이 있고, 카드 하나를 **GitHub 이슈로 만들거나** 담은 것을
   **마크다운 체크리스트**로 내보낼 수 있습니다.
4. 경험을 입력하면(`…/experience`) 같은 제안을 내 경험 기준으로 다시 봅니다(`…/me`).

### 경험부터 — `/match`

1. 직무를 고릅니다.
2. **공개 GitHub 저장소**를 넣습니다(선택). Claude 가 코드를 읽고 경험 후보를
   뽑습니다. 후보마다 근거가 된 파일과 줄이 붙고, **사용자가 직접 확인한 것만**
   경험으로 셉니다.
3. 경험 체크리스트에서 해 본 것을 고릅니다.
4. 회사가 세 칸으로 나뉩니다 — **잘 맞아요(FIT)** · **한 걸음 필요해요(STEP)** ·
   **지금은 거리가 있어요(FAR)**. 점수나 순위는 매기지 않습니다.

경험 입력은 브라우저에만 저장되고, 직무가 달라도 같은 값을 다시 씁니다. 로그인은
없습니다.

## 지금 상태

- **게시본** — 33개 회사, 4개 직무(서버·백엔드, 웹 프론트엔드, 데이터·AI, 모바일)
  가운데 근거가 모인 **79개 조합**이 게시돼 있습니다. 정본은
  [`data/published/index.json`](data/published/index.json) 입니다.
- **파이프라인** — 수집, 영역 추출, 제안 생성, 검증을 거친 결과만 `data/published/` 에
  올립니다. 웹은 DB 나 API 서버 없이 이 JSON 을 빌드 시점에 읽어 정적으로 굽습니다.
- **저장소 분석** — 배포판에서 `POST /api/repository-analysis` 로 돌아갑니다. 흐름과
  기록은 [`docs/repository-analysis.md`](docs/repository-analysis.md) 에 있습니다.

알려진 한계는 숨기지 않고 적어 둡니다.

- 79개 중 15개 조합은 근거 인용이 원문과 일치하는지 **확인할 수 없는** 상태입니다 —
  [`data/README.md`](data/README.md#근거-인용-정확도가-검증되지-않은-조합)
- 영역과 공고는 영역 이름의 토큰이 공고에 들어 있는지로만 이어 붙여서, 상관없는 공고가
  섞일 수 있습니다 — [#236](https://github.com/TEAM-FIG-AI-CHAMPIONSHIP/refactor-me/issues/236)

## Repository structure

- apps: 배포 가능한 애플리케이션 (`apps/web` — Next.js)
- data: 검증을 통과한 게시 데이터(`published/`)와 그 이전 단계의 fixture·연구 자료
- docs: 설계 문서, 화면·디자인 규칙, 아키텍처 결정 기록 — [`docs/README.md`](docs/README.md) 부터
- packages: 애플리케이션과 파이프라인이 공유하는 계약(JSON Schema)
- pipeline: 수집, 분석, 검증, 게시를 맡는 Python 파이프라인 — [`pipeline/README.md`](pipeline/README.md)

## Web development

웹 애플리케이션은 apps/web에 있습니다.

    cd apps/web
    npm install
    npm run dev

테스트, 코드 검사, 프로덕션 빌드는 다음 명령으로 확인합니다.

    npm test
    npm run lint
    npm run build

파이프라인 환경 준비와 테스트는 [`pipeline/README.md`](pipeline/README.md) 를 봅니다.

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
