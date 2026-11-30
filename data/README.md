# Data

웹 애플리케이션과 데이터 파이프라인 사이의 파일 기반 경계입니다.

## Directories

- fixtures/: 파이프라인 완성 전 프론트 개발과 테스트에 사용하는 가짜 데이터. 자세한 내용은 [fixtures/README.md](fixtures/README.md)
- published/: 검증을 통과해 웹에 제공할 최종 구조화 데이터. `#161` 로 79개 회사×직무가 들어왔습니다. 여기 없는 조합은 웹이 fixtures로 폴백합니다
- research/: 회사·직무 범위를 정하기 위해 만든, 공유 가능한 통계·요약 결과. 파이프라인 중간 산출물이지만 근거 자료로 남기려고 Git에 커밋합니다. 웹 빌드는 이 디렉터리를 읽지 않습니다. 자세한 내용은 [research/README.md](research/README.md)
- work/: 수집 원문과 분석 중간 결과. Git에는 커밋하지 않습니다 (`.gitignore`)

raw, intermediate 디렉터리도 work와 같은 이유로 Git에는 커밋하지 않습니다.

## Top-level files

- experience.json: 경험 입력 화면(F-05)이 읽는 체크리스트 항목. 자세한 내용은 [README-experience.md](README-experience.md)
- role-catalog.json: 직무(상위 4개 고정)와 세부 트랙 카탈로그. `packages/contracts/schemas/role-catalog.schema.json` 계약의 실제 데이터입니다

## fixtures 와 published 중 어느 쪽을 읽는가

`lib/data.ts` 의 `sourceDir()` 는 **`published` 에 회사 폴더가 있으면 그쪽을,
없으면 `fixtures` 를 읽습니다.** 파이프라인 산출물이 들어오면 코드를 고치지
않아도 넘어갑니다.

`published` 에 없는 조합은 **`fixtures` 가 곧 실제 화면입니다.** 검증 전 임시
자리가 아니라, 여기 넣은 값이 그대로 배포에 나갑니다.

`fixtures/index.json`(112조합)은 재분류 **이전** 목록이고, 지금 선언의 정본은
`published/index.json`(79조합)입니다. 둘이 어긋나 있는 배경은 `#134` 에 있습니다.

라우트는 `index.json` 이 아니라 **파일 목록**에서 생성됩니다 —
`listCombinations()` 가 디렉터리를 읽고, `dynamicParams = false` 라서 파일이
없는 회사×직무는 라우트 자체가 없습니다. `index.json` 의 `jobs` 와 실제 파일이
어긋나면 목록에서는 눌리는데 404 가 납니다.

어디까지 이어져 있고 무엇이 비어 있는지는 이슈
[#134](https://github.com/TEAM-FIG-AI-CHAMPIONSHIP/refactor-me/issues/134)
에 있습니다. 숫자가 자주 바뀌어 여기 옮겨 적지 않습니다.

## 근거 요약의 원문 대조 — #145 재검증 완료

`#145` — 기술 블로그 본문 캐시(`work/tech_blog_engineering_focus_29/manual_content/`)가
6개 회사에서 원문이 아니라 AI 요약체로 채워져 있던 문제. 아래 **15개 조합(게시 79 중)**
이 그 영향으로 인용 정확도가 검증되지 않은 채로 있었습니다.

**#241에서 원문을 다시 받아 요약(engineering_focus)↔원문 대조로 재검증을
완료했습니다.** 제안의 `evidence.quote` 자체를 원문과 대조한 것은 아닙니다 —
quote는 engineering_focus에서 뽑히므로, 요약이 원문에 근거하는지를 봅니다.
자세한 내용과 회사별 수치는
[`research/tech_blog_engineering_focus_29/145_revalidation.md`](research/tech_blog_engineering_focus_29/145_revalidation.md).

| 상태 | 건수 | 뜻 |
|---|---:|---|
| 확인됨(pass) | 157 | 요약이 원문에 근거함을 확인 |
| 경계 케이스(fail) | 11 | 같은 주제를 다른 말로 쓴 경계 케이스 — 캘리브레이션 놓침률(4.2%)과 비슷한 비율(6.0%) |
| 원문 확보 실패(unknown) | 14 | 전부 컴투스 — `#245`의 "관련글" 위젯 추출 문제, `#145`와는 다른 원인 |
| **합계** | **182** | |

5개 회사(kt-cloud·line-plus·oliveyoung·kurly·hancom)의 `#145` 오염 자체는
이번 스프린트가 시작되기 전에 이미 고쳐져 있었던 것으로 확인됐습니다 — 아래
과거 오염률 표는 그 시점의 기록으로만 남깁니다. 지금 실제로 원문을 못 구하는
건 컴투스뿐입니다. 컴투스도 11/30 #359 에서 "관련글" 영역을 빼고 다시 받아, 게시본 근거
740건 가운데 원문을 못 구한 글은 이제 없습니다.

<details>
<summary>과거 기록 — 재검증 전 캐시 오염률(`#145` 스캔 기준, 지금 상태와 다름)</summary>

| 조합 | evidence | 제안 | 캐시 오염률(당시) |
|---|---:|---:|---:|
| `kt-cloud/backend` | 41 | 12 | 90% |
| `kt-cloud/data-ai` | 14 | 9 | 90% |
| `line-plus/data-ai` | 34 | 11 | 84% |
| `line-plus/backend` | 20 | 12 | 84% |
| `line-plus/mobile` | 3 | 6 | 84% |
| `oliveyoung/backend` | 19 | 11 | 69% |
| `oliveyoung/frontend` | 4 | 6 | 69% |
| `kurly/data-ai` | 4 | 7 | 67% |
| `kurly/backend` | 3 | 6 | 67% |
| `kurly/frontend` | 3 | 6 | 67% |
| `hancom/data-ai` | 8 | 8 | 41% |
| `hancom/backend` | 5 | 7 | 41% |
| `com2us/data-ai` | 12 | 9 | 33% |
| `com2us/backend` | 10 | 10 | 33% |
| `com2us/mobile` | 2 | 4 | 33% |
| **합계** | **182** | **124** | |

오염률은 캐시의 첫 문장이 `~다룬다/~사례다/~설명한다` 같은 3인칭 요약체로 끝나는
비율입니다(`#145` 스캔 기준). `toss` 는 오염률 18% 로 경계였고 해당 3조합
(`backend`·`data-ai`·`frontend`, evidence 30건)은 이 표에 넣지 않았습니다 — 아직
재검증 대상이 아닙니다.

</details>

### 당시 "내리지 않는다" 판단은 맞았다

재검증 전에는 "`#145`가 말하는 건 인용이 틀렸다가 아니라 맞는지 확인할 수 없다는
뜻" 이라며, 확인 안 됐다는 이유만으로 15개 조합을 내리지 않고 범위를 밝혀 두는
쪽을 택했습니다. 재검증 결과 **182건 중 157건(86%)이 실제로 근거가 맞았고**,
틀린 쪽에 가까운 것도 "경계 케이스"(11건, 같은 주제를 다른 말로 쓴 것)였습니다 —
당시 판단대로 미리 내렸다면 멀쩡히 정상인 근거 157건까지 같이 없앴을 뻔했습니다.

## 저장하지 않는 것

다음 데이터는 이 저장소에 저장하지 않습니다.

- 기술 블로그와 채용 공고의 본문 전체
- 사용자가 입력한 경험 값
- GitHub README 원문
- API 키와 개인정보
