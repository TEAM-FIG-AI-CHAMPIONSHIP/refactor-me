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

## 근거 인용 정확도가 검증되지 않은 조합

`#145` — 기술 블로그 본문 캐시(`work/tech_blog_engineering_focus_29/manual_content/`)가
6개 회사에서 원문이 아니라 AI 요약체로 채워져 있습니다. 제안의 `evidence.quote` 가
원문에 실제로 있는지 대조하는 검증이 **훼손된 기준과 대조됐다**는 뜻입니다.
검증은 "통과" 라고 보고했지만 그 대조 대상이 원문이 아니었습니다.

아래 **15개 조합(게시 79 중)** 은 인용 정확도가 검증되지 않았습니다. 제안 내용이
틀렸다는 뜻은 아니며, 인용이 원문과 일치하는지 **확인할 수 없는** 상태입니다.

| 조합 | evidence | 제안 | 캐시 오염률 |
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
비율입니다(`#145` 스캔 기준).

`toss` 는 오염률 18% 로 경계였습니다. 해당 3조합(`backend`·`data-ai`·`frontend`,
evidence 30건)은 위 표에 넣지 않았습니다.

### 왜 고치지 않고 적어만 두는가

해소하려면 6개 회사를 `fetch_article_content.py` 로 재수집하고, 새 본문 기준으로
`evidence` 를 전부 재검증하고, 근거가 깨진 제안을 재생성해야 합니다. 남은 일정에
들어가지 않아 **범위 기록으로 갈음합니다.**

### 왜 내리지 않는가

**`#145` 가 말하는 것은 "인용이 틀렸다" 가 아니라 "맞는지 확인할 수 없다" 입니다.**
대조 기준이던 캐시가 원문이 아니었을 뿐, 인용 자체는 맞을 수도 틀릴 수도 있습니다.
실제로 몇 건이 틀렸는지는 재수집해 봐야 알 수 있고, 아직 아무도 모릅니다.

확인되지 않았다는 이유만으로 내리면 재수집이 끝나기 전까지 이 15개는 영영 못
올립니다. 틀린 것이 확인된 페이지와 확인이 안 된 페이지는 다르게 다뤄야 한다고
보고, **내리는 대신 어디가 확인 안 됐는지를 밝혀 둡니다.**

부수적으로, 내렸을 때 실제로 타격이 큰 것은 `mobile` 하나입니다.

| 직무 | 지금 | 내렸을 때 | 감소 |
|---|---:|---:|---:|
| backend | 28 | 22 | 21% |
| data-ai | 30 | 25 | 17% |
| frontend | 14 | 12 | 14% |
| **mobile** | **7** | **5** | **29%** |
| 합계 | 79 | 64 | 19% |

`mobile` 은 직무 하나가 5곳만 남아 목록이 빈 것처럼 보입니다. 나머지 셋은 내려도
화면이 크게 비지는 않으므로, **페이지 수는 내리지 않는 주된 근거가 아닙니다.**

### 이 선택이 지는 위험

내리지 않는 대가는 분명합니다. `kt-cloud/backend` 는 evidence 41건인데 그 회사
캐시의 90% 가 요약체입니다. **누군가 인용문을 원문과 직접 대조하면 어긋나는 것이
나올 수 있습니다.** 그때 답할 말이 이 문서입니다 — 숨긴 것이 아니라 범위를 알고
적어 뒀다는 것.

## 저장하지 않는 것

다음 데이터는 이 저장소에 저장하지 않습니다.

- 기술 블로그와 채용 공고의 본문 전체
- 사용자가 입력한 경험 값
- GitHub README 원문
- API 키와 개인정보
