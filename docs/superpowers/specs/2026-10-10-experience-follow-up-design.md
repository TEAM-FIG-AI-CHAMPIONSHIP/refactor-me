# 경험 입력 후속 질문 설계 (#256)

## 왜 하는가

경험 입력(`ExperienceForm`)은 항목을 하나만 골라도 제출된다. 입력이 적으면
결과 화면의 제안 카드가 거의 다 `far`("나중에 만들기")로 쏠리고, 사용자가
실제로 해 본 것이 결과에 드러나지 않는다.

입력이 부족할 때 **답하면 결과가 실제로 바뀌는 질문**만 최대 3개 던져 빈 곳을
채운다.

## 정한 것

| 항목 | 결정 |
|---|---|
| "부족하다"의 기준 | 지금 입력으로 계산한 카드 중 `far` 가 **절반 이상**이고, 카드를 옮길 수 있는 질문이 하나라도 있을 때 |
| 무엇을 묻나 | 아직 안 고른 항목 중 "해 봤다" 고 답하면 카드를 가장 많이 앞 칸으로 옮기는 것 |
| 몇 개 | 최대 3개. 카드를 한 장도 못 옮기는 질문은 내지 않는다 |
| 형태 | 질문마다 "해 봤어요 / 아니요". 맨 아래 "건너뛰기" · "결과 보기" |
| 언제 | "다음" 을 눌렀을 때 같은 화면이 질문 단계로 바뀐다. 충분하면 지금처럼 바로 넘어간다 |
| 범위 | 회사 흐름은 그 회사·직무의 제안, 역매칭 흐름은 그 직무 전체 회사의 제안을 합쳐 계산 |

## 판정 규칙 — `apps/web/src/lib/follow-up.ts`

화면을 모르는 순수 함수 하나.

```ts
export function pickFollowUpQuestions(args: {
  /** 카드마다 전제하는 경험 항목. new 는 coversItemIds, deepen 은 fromItemIds. */
  suggestionItemIds: string[][];
  /** 지금 고른 항목. */
  chosen: string[];
  /** 이 직무에서 고를 수 있는 항목, 카탈로그 순서. */
  askableItemIds: string[];
  /** 이미 물어본 항목(저장소 확인 칸에 올라간 것). 다시 묻지 않는다. */
  alreadyAskedIds: string[];
  max?: number; // 기본 3
}): string[]; // 물을 항목 id. 비어 있으면 질문 단계를 건너뛴다.
```

1. `stageForSuggestion()` 으로 지금 단계를 센다. 카드가 없거나 `far` 비율이
   1/2 미만이면 `[]`.
2. 후보 = `askableItemIds` − `chosen` − `alreadyAskedIds`.
3. 후보마다 "해 봤다" 를 가정했을 때 **단계가 앞으로 가는 카드 수**
   (`far→step`, `far→fit`, `step→fit` 모두 한 장으로 셈)를 센다.
4. 가장 많이 옮기는 후보를 고르고(동점이면 카탈로그 순서), 그 후보를 고른
   것으로 가정해 3으로 돌아간다. `max` 개를 채우거나, 옮기는 카드가 0이면 멈춘다.

단계 판정은 기존 `stageForSuggestion()` 을 그대로 쓴다. 규칙을 두 군데 두지 않는다.

## 화면 — `ExperienceForm` + `FollowUpQuestions`

- `ExperienceForm` 은 새 prop `suggestionItemIds: string[][]` 를 받는다.
- `submit()` 에서 `pickFollowUpQuestions()` 가 항목을 돌려주면 이동하지 않고
  질문 단계로 바꾼다. 빈 배열이면 지금과 같이 이동한다.
- 질문 목록은 질문 단계에 들어갈 때 한 번 정해 고정한다. 답할 때마다 다시
  계산하면 보고 있던 질문이 바뀐다.
- `FollowUpQuestions` (새 컴포넌트, `components/experience/`)
  - 문구는 카탈로그의 `label` 을 질문으로, `description` 을 보조 설명으로 쓴다.
  - "해 봤어요" → 그 항목을 `itemIds` 에 넣고 바로 `saveExperience()`.
    다시 누르면 뺀다.
  - "아니요" → 화면에 답한 표시만 남기고 저장하지 않는다. 저장 형식
    (`ExperienceInput`)은 바꾸지 않는다.
  - "건너뛰기" · "결과 보기" → 둘 다 원래 이동 경로(`doneHref` 또는
    `finishMatchFlow().returnTo`)로 간다. 차이는 답한 것이 있는지뿐이다.
  - "이전" → 경험 고르기 화면으로 돌아간다(이동 없이 단계만 되돌림).
- 답은 같은 저장소(`experience-store`)에 들어가므로 `/me` 와 역매칭 결과가
  별도 연결 없이 바로 반영한다.

## 데이터 전달

페이지는 서버 컴포넌트라 거기서 `string[][]` 만 만들어 넘긴다. 제안 본문·근거는
클라이언트로 보내지 않는다.

- 회사 흐름 `app/companies/[company]/[role]/experience/page.tsx`
  → `getAnalysis(company, role)` 의 `new[].coversItemIds` + `deepen[].fromItemIds`
- 역매칭 흐름 `app/match/[role]/experience/page.tsx`
  → `getAnalysesForJob(role)` 전체를 합친 같은 목록

## 경계 상황

- 카드가 0장(역매칭에서 그 직무 분석이 없음) → 질문 없음.
- 고른 것이 0개 → 지금처럼 "다음" 이 꺼져 있어 질문 단계에 오지 않는다.
- 저장소 확인 칸에서 사용자가 체크를 풀어 둔 항목 → 이미 물어본 것이므로 다시 묻지 않는다.
- 저장 실패(프라이빗 모드) → `saveExperience()` 가 이미 조용히 넘긴다. 질문 단계는 화면 상태로 계속 동작한다.

## 테스트

`apps/web/src/lib/follow-up.test.ts` (vitest)를 먼저 쓴다.

- 입력이 충분하면(`far` < 1/2) `[]`
- 카드를 가장 많이 옮기는 항목이 먼저 온다
- 동점이면 카탈로그 순서
- 앞에서 고른 항목을 가정하고 다음 항목을 고른다(같은 카드를 두 번 세지 않는다)
- 최대 3개
- 이미 고른 항목, 이미 물어본 항목, 이 직무에서 못 고르는 항목은 나오지 않는다
- 카드를 못 옮기는 항목은 나오지 않는다
- 카드가 0장이면 `[]`

화면은 개발 서버로 두 흐름(회사 흐름, 역매칭 흐름 + 저장소 입력)을 직접 확인한다.

## 범위 밖

- "아니요" 답을 저장해 다음에 다시 묻지 않게 하는 것 — 저장 형식을 바꿔야 해서 뺀다.
- 질문 문구를 따로 쓰는 것 — 카탈로그 문구로 먼저 가 보고, 어색하면 카탈로그에 질문용 필드를 더한다.
