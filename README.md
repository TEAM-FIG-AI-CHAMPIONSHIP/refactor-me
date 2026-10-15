# Refactor.me

회사가 다루는 문제에서 내 다음 프로젝트를 찾습니다.

기업 기술 블로그의 최근 글에서 그 회사가 **실제로 다루는 문제**를 뽑아,
개발자 취업 준비자에게 **다음에 만들 프로젝트**를 근거 글과 함께 제안합니다.
GitHub 저장소를 넣으면 코드에서 **이미 만들어 본 것**을 찾아, 내 경험으로 할 수
있는 프로젝트와 새 경험을 얻는 프로젝트를 나누고, 무엇부터 쌓을지 로드맵으로
보여 줍니다.

- 서비스: https://refactor-me-web.vercel.app

## 어디부터 눌러 보면 되나

진입 화면에서 두 갈래 중 하나를 고릅니다. 하나만 볼 시간이 있다면
[토스 · 서버·백엔드](https://refactor-me-web.vercel.app/companies/toss/backend)
결과 화면부터 여세요.

### 회사부터 — `/companies`

1. 회사를 고르면 그 자리에서 직무가 펼쳐집니다.
2. 결과 화면 제목 옆에 그 회사 채용 페이지 링크가 있고, 제목 바로 아래 칩이
   **이 조직이 실제로 다루는 문제**입니다. 칩은 근거 글이 많은 순서입니다.
3. 그 아래 제안이 창 두 개에 나뉘어 나옵니다 — **새 프로젝트 아이디어**(회사가 겪은
   문제로 새 프로젝트를)와 **내 프로젝트 업그레이드**(회사의 문제 해결 방법을 내
   프로젝트에). 카드마다
   해볼 것 목록과 근거 글이 있고, 담은 것을 **마크다운 체크리스트**로 내보낼 수
   있습니다.

### 경험부터 — `/match`

1. 직무를 고릅니다.
2. **공개 GitHub 저장소**를 넣습니다(선택). Claude 가 코드를 읽고 경험 후보를
   뽑습니다. 후보마다 근거가 된 파일과 줄이 붙고, 후보는 **코드에서 찾았어요** ·
   **직접 판단해 주세요** 두 묶음으로 나뉩니다. **사용자가 직접 확인한 것만**
   경험으로 셉니다.
3. 경험 체크리스트에서 해 본 것을 고릅니다.
4. 회사가 세 칸으로 나뉩니다 — **잘 맞아요(FIT)** · **한 걸음 필요해요(STEP)** ·
   **지금은 거리가 있어요(FAR)**. 점수나 순위는 매기지 않습니다.
5. 회사 카드를 누르면 그 회사의 제안을 내 경험 기준으로 다시 본 화면
   (`/match/{직무}/result/{회사}`)으로 갑니다.
   - 맨 위 창이 내 경험과 이 회사 프로젝트를 맞대어, **프로젝트에서 쓰이는 내
     경험**과 **새로 얻을 수 있는 경험**을 나눠 보여 줍니다.
   - 그 아래 프로젝트가 두 묶음으로 나뉩니다 — **이미 해 본 경험으로 할 수 있는
     프로젝트** · **새 경험을 얻는 프로젝트**. 가르는 기준은 "필요한 경험 중 안 해
     본 게 있나" 하나이고, 새 경험 묶음은 새로 얻을 경험이 적은 것부터 놓입니다.
   - 지금 경험으로 바로 할 수 있는 프로젝트가 하나도 없고, 경험이 둘 이상 모자란
     프로젝트가 절반 이상이면 경험을 최대 3개 더 묻습니다. "해 봤어요" 라고 답하면
     프로젝트가 한 단계 가까워지는 경험만 묻고, 답은 화면에 바로 반영됩니다.
   - 맨 아래 **추천 로드맵**으로, 아직 해 보지 않은 경험 가운데 이 회사 프로젝트에
     가장 많이 나오는 것부터 무엇부터 시작하면 좋을지 한눈에 볼 수 있습니다.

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

- 근거 요약 740건 가운데 원문 대조를 측정할 수 있는 703건 중 **678건(96.4%)**이
  기준을 통과했습니다. 기준 미달 25건과 원문 미확보·비한국어 37건은 따로 추적합니다 —
  [`number_table.md`](data/research/number_table/number_table.md)

## 데이터를 어떻게 만들고 지키나

- **새 글만 모은다** — 명령 한 줄로 33개 회사 블로그를 돌며 기준일 이후 글 가운데
  기존 영역 근거와 ID 가 겹치지 않는 글을 새 글로 모읍니다. RSS 를 먼저 보고, 없으면
  sitemap, 본문이 막히면 브라우저로 다시 받습니다. 새 회사는 설정 파일에 한 줄을
  더하면 최근 12개월을 모읍니다 —
  [`pipeline/experiments/incremental_collect`](pipeline/experiments/incremental_collect/README.md)
- **어디서 돌릴 수 있는지 재 봤다** — GitHub Actions 러너에서도 33곳 중 26곳이 그대로
  수집됩니다. 지금은 로컬에서 돌리고 결과를 PR 로 승인합니다 —
  [`access_probe.md`](data/research/incremental_collect/access_probe.md)
- **요약이 원문에 근거하는지 잰다** — 글마다 만든 한 문장 요약이 원문과 얼마나
  겹치는지 음절 단위로 잽니다. 기준치는 감으로 정하지 않고, 자기 글(평균 약 0.73)과
  같은 회사 다른 글(평균 약 0.34)의 분포가 갈리는 지점으로 정했습니다 —
  [`grounding_threshold_calibration.md`](data/research/tech_blog_engineering_focus_29/grounding_threshold_calibration.md)
- **확인하지 못한 것은 탈락으로 세지 않는다** — 판정은 통과 · 실패 · 모름 셋입니다.
  본문 대신 사이드바를 받은 글, 날짜를 모르는 글, 한국어가 아닌 원문은 "모름" 으로
  따로 세고, 죽은 링크(404) · 12개월이 지난 글 · 원문 대신 요약체로 채워진 본문은
  "실패" 입니다 —
  [`collected_article_validation.py`](pipeline/src/career_compass_pipeline/collected_article_validation.py)
- **제안 문구도 검사한다** — 새로 만드는 제안도 같은 쉬운 말 기준(제목 끝맺음,
  괄호 · 코드 이름 대신 뜻)을 프롬프트에 걸고, 게시 직전과 CI 의 게시본 테스트에서
  같은 함수로 다시 확인합니다 —
  [`suggestion_wording.py`](pipeline/src/career_compass_pipeline/suggestion_wording.py)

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

분석 요청은 IP당 시간 15회로 막습니다(`analysis_rate_limited`). 시연용 공개
저장소는 저장소 · 커밋 · 직무 · 버전이 모두 같을 때 미리 확인해 둔 결과로 답해
모델을 다시 부르지 않습니다 — 넣는 법은
[`manual/README.md`](apps/web/src/lib/repository-analysis/manual/README.md) 의
"시연 결과 고정".

## Data policy

수집한 원문, 사용자 경험 입력, GitHub README 원문은 저장소에 커밋하지 않습니다. 웹에는 검증된 구조화 결과와 출처 메타데이터만 제공합니다.
