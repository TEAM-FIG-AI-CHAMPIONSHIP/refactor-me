# 시연 영상 촬영 가이드 — `sejong-life-be`

시연 저장소를 넣으면 모델을 부르지 않고 **고정해 둔 분석 결과**가 나옵니다(#269).
이 문서는 영상 찍을 때 옆에 띄워 두고 그대로 따라가는 순서입니다.

| 항목 | 값 |
| --- | --- |
| 저장소 | `https://github.com/greedy-team/sejong-life-be` |
| 기준 커밋 | `develop` 의 `f0b8998` |
| 직무 | 서버·백엔드 (`backend`) |
| 고정한 결과 | Haiku 4.5 `baseline-1`, 후보 8개 — 코드 대조로 8/8 맞음(#264) |

## 왜 모델을 안 부르나

`POST /api/repository-analysis` 는 GitHub 에서 파일을 모은 뒤, 모델을 부르기 전에
캐시를 먼저 봅니다. 메모리 캐시에 없으면 `pinned-results.json` 을 봅니다.

```text
readCache(key) ?? readPinned(key)   // key = 저장소 URL + 커밋 + 직무 + 버전 4개
```

그래서 **아래 네 가지가 모두 같을 때만** 고정 결과가 나옵니다. 하나라도 다르면
실제 모델 호출로 넘어갑니다.

- 저장소 기본 브랜치의 최신 커밋이 `f0b8998` 이다
- 직무가 `backend` 다
- 분석·프롬프트·카탈로그·선별기 버전이 1 · 5 · 4 · 14 다
- (URL 끝의 `/` 나 `.git` 차이는 상관없음)

다른 저장소를 넣으면 평소대로 모델을 부릅니다.

## 찍기 전 확인

1. **어디서 찍나** — #269 가 머지된 배포 주소, 또는 이 브랜치의 로컬
   (`apps/web` 에서 `npm run dev` → `http://localhost:3000`).
2. **커밋이 그대로인가** — 저장소 `develop` 에 새 커밋이 올라오면 고정이 깨집니다.

   ```bash
   gh api repos/greedy-team/sejong-life-be/commits/develop --jq .sha
   # f0b8998e9c9c7e4d4aaa8175f14acc6de04fbb75 이어야 함
   ```

3. **`GITHUB_TOKEN` 이 있나** — 고정 결과를 쓰더라도 커밋 확인과 파일 수집은 GitHub 를
   부릅니다. 토큰이 없으면 시간당 60회 제한에 금방 걸립니다.
4. **브라우저 상태 비우기** — 확인한 경험은 브라우저 `localStorage` 의
   `refactor.me.experience.v1` 에 남습니다(§13). 테이크마다 시크릿 창을 새로 열거나,
   결과 화면의 `지우기` 를 누르고 시작합니다.
5. **횟수 제한** — 저장소 분석은 IP 당 시간당 15회입니다. 고정 결과도 1회로 셉니다.
   리허설을 여러 번 했다면 남은 횟수를 생각해 둡니다.

## 촬영 순서

| # | 화면 | 할 일 | 보이는 것 |
| --- | --- | --- | --- |
| 1 | `/` | `경험부터 시작하기` 클릭 | "내 경험으로 회사 찾기" 카드 |
| 2 | `/match` | `서버·백엔드` 카드 클릭 | 28곳 매칭 가능 |
| 3 | `/match/backend/repository` | 저장소 링크 입력 → `저장소 분석하기` | "저장소를 살펴보는 중이에요." 뒤 몇 초 만에 `Java` `Shell` `Dockerfile` · "경험 후보 8개를 찾았어요." |
| 4 | 같은 화면 | `경험 입력` 클릭 | — |
| 5 | `/match/backend/experience` | "저장소에서 찾은 것" 8개를 하나씩 체크 | `맞는 것만 골라 주세요 · 8/8` |
| 6 | 같은 화면 | 맨 아래 `맞는 회사 찾기` | — |
| 7 | `/match/backend/result` | `지금 바로 시작`에서 `비바리퍼블리카 / 토스` 클릭 | 지금 바로 시작 18곳 · 다음 목표 10곳 · 도전해보기 0곳, 토스 `지금 만들 프로젝트 1개` |
| 8 | `/companies/toss/backend/me` | 맨 위 질문 칸은 답하지 않고 지나감 → 맨 아래 `전체 제안 보기` | 맨 위 `몇 가지만 더 물어볼게요` — 성능 병목 개선 · 스케줄 작업 · 복잡한 규칙 구현(#256, 카드 10장 중 5장이 도전해보기라 뜸). 그 아래 지금 바로 시작 프로젝트 1개 — 설정 빌더, 이어지는 내 경험: 환경별 설정 분리 · 배포 자동화 · 자동화 테스트 작성. 다음 목표 경험 3가지 — 성능 병목 개선 2 · 코드 품질 자동화 1 · 네트워크·접근 경계 설계 1. 도전해보기 경험 10가지 |
| 9 | `/companies/toss/backend` | 스크롤하며 제안 확인 | 결제 원장 · 결제창 API · MCP 서버 · DB 프록시 · 설정 빌더 |

5번에서 나오는 후보 8개(위 3개는 "코드에서 찾았어요", 아래 5개는 "직접 판단해 주세요"):

| 경험 | 근거 파일 | 비고 |
| --- | --- | --- |
| 데이터 관계 설계 | `place/entity/Place.java` | |
| 배포 자동화 | `deploy/prod/deploy.sh` | Blue-Green 배포 |
| 공통 오류 처리 | `exception/GlobalExceptionHandler.java` | |
| 동시성 제어 | `review/ReviewService.java` | `@Retryable` + 비관적 잠금 |
| 실행 환경 재현 | `deploy/prod/deploy.sh` | |
| 환경별 설정 분리 | `common/jwt/JwtTokenProvider.java` | 근거가 약함 — 아래 참고 |
| 의존성 경계 설계 | `place/PlaceService.java` | |
| 자동화 테스트 작성 | `meeting/MeetingProfileServiceTest.java` | |

결과 화면의 숫자 읽는 법:

- **지금 바로 시작 `지금 만들 프로젝트 N개`** — 해 본 경험이 그대로 이어지는 프로젝트가 N개.
- **다음 목표 `X를 새로 다뤄 볼 프로젝트 N개`** — 처음 다뤄 볼 경험 X에 걸린 프로젝트가 N개.
- **도전해보기** — 두 가지 이상 모자란 프로젝트만 있는 회사.

## 촬영 중 주의

- **팀 프로젝트입니다.** 커밋 작성자가 6명이라 "제가 만든"보다 "저희 팀이 만든"이 맞습니다.
  체크 질문이 "직접 ~하셨나요?" 라고 묻는 것도 이 때문이라고 설명하면 자연스럽습니다.
- **`환경별 설정 분리` 의 `근거 보기` 는 누르지 않습니다.** 경험 자체는 맞지만
  (실제 근거는 `deploy/dev`·`deploy/prod` 와 `SPRING_PROFILES_ACTIVE`) 링크는
  `JwtTokenProvider.java` 로 갑니다. 근거를 보여 주려면 `배포 자동화`·`공통 오류 처리`·
  `동시성 제어` 를 누릅니다. 링크는 `f0b8998` 고정 주소라 저장소가 바뀌어도 그대로입니다.
- 체크박스는 카드 아무 데나 눌러도 체크됩니다. `근거 보기` 링크만 피하면 됩니다.
- `인증과 권한 분리` 는 모델이 놓쳤지만 실제로 있는 경험입니다(`AuthInterceptor`).
  보여 주고 싶다면 아래 "어느 직무든 해볼 수 있는 것" 목록에서 직접 체크합니다. 이걸
  체크하면 STEP 에 있던 `당근마켓 / 당근` 이 FIT 으로 옮겨 가는지 미리 확인해 둡니다.

## 고정이 안 먹었을 때

증상: 3번에서 10~20초 넘게 걸리거나 후보 구성이 위 표와 다릅니다.

1. 개발자 도구 Network → `repository-analysis` 응답에서 `cached` 를 봅니다.
   `true` 이고 `usage` 가 `null` 이면 고정 결과, `false` 면 모델을 부른 것입니다.
2. `false` 라면 커밋이 바뀌었는지(위 `gh api`) 먼저 봅니다.
3. 커밋이 바뀌었으면 새 커밋으로 다시 재고 고정합니다(약 $0.02, 1분). Claude API 를
   실제로 부르므로 `apps/web/.env.local` 에 `ANTHROPIC_API_KEY` 가 있어야 하고,
   `analysis:measure` 는 #267 에 있어서 그 브랜치가 함께 있어야 합니다.

   ```bash
   cd apps/web
   ONLY=sejong-life-be RUN_ID=demo-<날짜> npm run analysis:measure
   RUN_ID=demo-<날짜> KEY=sejong-life-be REVIEWED_BY=<이름> NOTE="<커밋> 재고정" npm run analysis:pin
   ```

   새 후보 8개는 반드시 눈으로 다시 확인하고 커밋합니다.
4. 시간이 없으면 모델이 바로 부른 결과로 찍어도 흐름은 같습니다. 다만 후보 구성과
   FIT·STEP 숫자가 이 문서와 달라질 수 있습니다.
