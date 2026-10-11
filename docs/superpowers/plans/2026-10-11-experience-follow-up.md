# 경험 입력 후속 질문 Implementation Plan

> **폐기된 계획입니다. 이 문서로 구현하지 마세요.** 처음 계획(경험 입력의 "다음" 뒤 질문 단계)을 기록으로 남겨 둔 것입니다. 실제 구현은 #277 에 맞춰 **`/me` 맨 위에서만** 묻고, 경험 입력 화면은 `main` 과 같습니다. 기준은 스펙 `docs/superpowers/specs/2026-10-10-experience-follow-up-design.md` 입니다.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 경험 입력이 부족해 결과 카드가 `far` 로 쏠릴 때, 답하면 카드를 앞 칸으로 옮기는 질문을 최대 3개 던져 빈 곳을 채운다(#256).

**Architecture:** 순수 함수 `pickFollowUpQuestions()` 가 기존 `stageForSuggestion()` 으로 단계를 세고 탐욕적으로 질문 항목을 고른다. `ExperienceForm` 은 "다음" 에서 이 함수를 불러, 질문이 있으면 같은 화면을 질문 단계(`FollowUpQuestions`)로 바꾼다. 두 페이지(서버 컴포넌트)는 카드별 전제 항목 목록(`string[][]`)만 만들어 넘긴다.

**Tech Stack:** Next.js 16 (App Router), React 19, TypeScript, Tailwind, vitest (node 환경, `src/**/*.test.ts`)

**Spec:** `docs/superpowers/specs/2026-10-10-experience-follow-up-design.md`

## Global Constraints

- 질문을 띄우는 조건: 카드 중 `far` 비율이 **1/2 이상**이고, 카드를 옮기는 질문이 하나 이상 있을 때
- 질문 수: **최대 3개**. 카드를 한 장도 못 옮기는 질문은 내지 않는다
- 단계 판정은 `stageForSuggestion()` (`src/lib/personalize.ts`) 하나만 쓴다
- 답 형태: "해 봤어요 / 아니요". 하단 "건너뛰기" · 결과로 가는 버튼
- "아니요" 는 저장하지 않는다. `ExperienceInput` 형식은 바꾸지 않는다
- 저장소 확인 칸(`CandidateConfirm`)에 올라간 항목은 다시 묻지 않는다
- 클라이언트로는 `string[][]` 만 보낸다. 제안 본문·근거는 보내지 않는다
- 모든 명령은 `apps/web` 에서 실행한다
- 커밋 제목 끝에 `(#256)` 을 붙이고, 본문 끝에 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` 을 단다

## Review Focus

- 질문 단계를 한 번 거친 뒤 "이전" → 다시 "다음": 같은 질문을 또 띄우지 말고 바로 결과로 가야 한다 (Task 2, 수동 확인 3)
- "해 봤어요" 를 눌렀다가 "아니요" 로 바꾸면 그 항목이 저장된 입력에서 빠져야 한다 (Task 2, 수동 확인 4)
- 다른 직무에서 고른 옛 항목이 남아 있어도 이 직무에서 못 고르는 항목은 묻지 않는다 (Task 1 테스트 "이 직무에서 못 고르는 항목")
- 카드에 적힌 항목이 카탈로그에 없는 id 여도 그 id 를 질문으로 내지 않는다 (Task 1 같은 테스트)
- 역매칭에서 그 직무 분석이 0건이면 질문 없이 바로 넘어간다 (Task 1 테스트 "카드가 0장")

---

### Task 1: 판정 함수 `pickFollowUpQuestions` 와 `suggestionItemIdsOf`

**Files:**
- Create: `apps/web/src/lib/follow-up.ts`
- Test: `apps/web/src/lib/follow-up.test.ts`

**Interfaces:**
- Consumes: `stageForSuggestion(itemIds: string[], input: ExperienceInput | null): { stage: Stage; missing: string[] }` 와 `type Stage = "fit" | "step" | "far"` (`@/lib/personalize`), `Analysis`, `ExperienceInput` (`@/types/data`)
- Produces:
  - `export const MAX_FOLLOW_UP = 3`
  - `export function suggestionItemIdsOf(analyses: Analysis[]): string[][]`
  - `export function pickFollowUpQuestions(args: { suggestionItemIds: string[][]; chosen: string[]; askableItemIds: string[]; alreadyAskedIds: string[]; max?: number }): string[]`

- [ ] **Step 1: 실패하는 테스트 작성**

`apps/web/src/lib/follow-up.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { pickFollowUpQuestions, suggestionItemIdsOf } from "./follow-up";
import type { Analysis } from "@/types/data";

const pick = (
  suggestionItemIds: string[][],
  chosen: string[],
  askableItemIds: string[],
  alreadyAskedIds: string[] = [],
) =>
  pickFollowUpQuestions({
    suggestionItemIds,
    chosen,
    askableItemIds,
    alreadyAskedIds,
  });

describe("후속 질문 고르기", () => {
  it("far 가 절반 미만이면 묻지 않는다", () => {
    // a 를 골라 [a] 는 fit, [a,b] 는 step, [c,d] 만 far → 1/3
    expect(pick([["a"], ["a", "b"], ["c", "d"]], ["a"], ["a", "b", "c", "d"])).toEqual([]);
  });

  it("카드가 0장이면 묻지 않는다", () => {
    expect(pick([], ["a"], ["a", "b"])).toEqual([]);
  });

  it("카드를 가장 많이 옮기는 항목부터 묻는다", () => {
    // c 는 두 장(far→step), a 는 한 장
    const cards = [["a", "b"], ["c", "d"], ["c", "e"]];
    expect(pick(cards, [], ["a", "b", "c", "d", "e"])[0]).toBe("c");
  });

  it("옮기는 수가 같으면 카탈로그 순서를 따른다", () => {
    const cards = [["a", "b"], ["c", "d"]];
    expect(pick(cards, [], ["c", "a", "b", "d"])[0]).toBe("c");
  });

  it("앞 질문을 해 봤다고 가정하고 다음 질문을 고른다", () => {
    // 처음엔 c·d 가 둘씩 옮긴다. c 를 가정하면 d 는 같은 두 장을 step→fit 으로 옮긴다.
    // a 는 한 장뿐이라 d 다음이다.
    const cards = [["a", "b"], ["c", "d"], ["c", "d"]];
    expect(pick(cards, [], ["a", "b", "c", "d"])).toEqual(["c", "d", "a"]);
  });

  it("최대 3개까지만 묻는다", () => {
    const cards = [["a", "b"], ["c", "d"], ["e", "f"], ["g", "h"]];
    expect(pick(cards, [], ["a", "b", "c", "d", "e", "f", "g", "h"])).toHaveLength(3);
  });

  it("카드를 못 옮기는 항목은 묻지 않는다", () => {
    // [b,c,d] 는 하나를 더해도 여전히 far. a 하나만 옮긴다.
    const cards = [["a"], ["a"], ["b", "c", "d"], ["b", "c", "d"]];
    expect(pick(cards, [], ["a", "b", "c", "d"])).toEqual(["a"]);
  });

  it("이미 고른 항목과 이미 물어본 항목은 다시 묻지 않는다", () => {
    // a 를 골라도 [d,e] · [f,g] 가 far 라 절반 이상이 남는다
    const cards = [["a", "b"], ["a", "c"], ["d", "e"], ["f", "g"]];
    const all = ["a", "b", "c", "d", "e", "f", "g"];
    // a 는 이미 골랐고 b 는 저장소 확인 칸에서 물어봤다
    const ids = pick(cards, ["a"], all, ["b"]);
    expect(ids.length).toBeGreaterThan(0);
    expect(ids).not.toContain("a");
    expect(ids).not.toContain("b");
  });

  it("이 직무에서 못 고르는 항목은 카드에 적혀 있어도 묻지 않는다", () => {
    // gone 은 카탈로그에 없거나 다른 직무 항목이다
    const cards = [["gone", "a"], ["gone", "b"], ["c", "d"]];
    expect(pick(cards, [], ["a", "b", "c", "d"])).not.toContain("gone");
  });
});

describe("카드별 전제 항목 모으기", () => {
  it("new 는 coversItemIds, deepen 은 fromItemIds 를 여러 분석에 걸쳐 모은다", () => {
    const analysis = (news: string[][], deepens: string[][]) =>
      ({
        suggestions: {
          new: news.map((coversItemIds) => ({ coversItemIds })),
          deepen: deepens.map((fromItemIds) => ({ fromItemIds })),
        },
      }) as unknown as Analysis;

    expect(
      suggestionItemIdsOf([analysis([["a"]], [["b", "c"]]), analysis([["d"]], [])]),
    ).toEqual([["a"], ["b", "c"], ["d"]]);
  });
});
```

- [ ] **Step 2: 실패 확인**

Run: `npx vitest run src/lib/follow-up.test.ts`
Expected: FAIL — `Failed to resolve import "./follow-up"`

- [ ] **Step 3: 구현**

`apps/web/src/lib/follow-up.ts`:

```ts
import type { Analysis, ExperienceInput } from "@/types/data";
import { stageForSuggestion, type Stage } from "@/lib/personalize";

/**
 * 경험 입력이 모자랄 때 더 물어볼 항목을 고릅니다(#256).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * "모자라다" 는 고른 개수가 아니라 **결과**로 봅니다. 지금 입력으로 나눈 카드
 * 중 `far` 가 절반 이상이면 모자란 것입니다 — 결과 화면이 거의 "나중에
 * 만들기" 로만 채워지는 상태가 이 이슈가 풀려는 문제라서입니다.
 *
 * 무엇을 물을지도 결과로 정합니다. "해 봤다" 고 답하면 카드를 가장 많이 앞
 * 칸으로 옮기는 항목부터, 하나 고를 때마다 그 항목을 고른 것으로 가정하고
 * 다시 셉니다. 카드를 한 장도 못 옮기는 질문은 답해도 화면이 그대로라 내지
 * 않습니다.
 *
 * 단계 판정은 `stageForSuggestion()` 을 그대로 씁니다. 여기서 규칙을 따로
 * 두면 질문이 약속한 변화와 결과 화면이 어긋날 수 있습니다.
 * ─────────────────────────────────────────────────────────────────────────
 */

export const MAX_FOLLOW_UP = 3;

/** `far` 가 이 비율 이상이면 묻습니다. */
const FAR_SHARE = 0.5;

const RANK: Record<Stage, number> = { far: 0, step: 1, fit: 2 };

/**
 * 카드마다 전제하는 경험 항목. 화면이 단계를 나눌 때 쓰는 것과 같은 필드입니다
 * — new 는 `coversItemIds`, deepen 은 `fromItemIds`.
 *
 * 서버 페이지에서 이 목록만 만들어 클라이언트로 넘깁니다. 본문·근거까지
 * 넘기면 경험 입력 화면이 읽지도 않는 글이 번들에 실립니다.
 */
export function suggestionItemIdsOf(analyses: Analysis[]): string[][] {
  return analyses.flatMap((analysis) => [
    ...analysis.suggestions.new.map((s) => s.coversItemIds),
    ...analysis.suggestions.deepen.map((s) => s.fromItemIds),
  ]);
}

/** `stageForSuggestion()` 은 itemIds 만 봅니다. 버전은 판정과 상관없습니다. */
const asInput = (itemIds: string[]): ExperienceInput => ({
  catalogVersion: 0,
  itemIds,
});

function movedCount(cards: string[][], chosen: string[], extra: string) {
  const before = asInput(chosen);
  const after = asInput([...chosen, extra]);
  return cards.filter(
    (ids) =>
      RANK[stageForSuggestion(ids, after).stage] >
      RANK[stageForSuggestion(ids, before).stage],
  ).length;
}

export function pickFollowUpQuestions({
  suggestionItemIds,
  chosen,
  askableItemIds,
  alreadyAskedIds,
  max = MAX_FOLLOW_UP,
}: {
  /** 카드마다 전제하는 경험 항목(`suggestionItemIdsOf()`). */
  suggestionItemIds: string[][];
  /** 지금 고른 항목. */
  chosen: string[];
  /** 이 직무에서 고를 수 있는 항목, 카탈로그 순서. 동점이면 이 순서를 따릅니다. */
  askableItemIds: string[];
  /** 저장소 확인 칸에서 이미 물어본 항목. 다시 묻지 않습니다. */
  alreadyAskedIds: string[];
  max?: number;
}): string[] {
  if (suggestionItemIds.length === 0) return [];

  const now = asInput(chosen);
  const far = suggestionItemIds.filter(
    (ids) => stageForSuggestion(ids, now).stage === "far",
  ).length;
  if (far / suggestionItemIds.length < FAR_SHARE) return [];

  const skip = new Set([...chosen, ...alreadyAskedIds]);
  const pool = askableItemIds.filter((id) => !skip.has(id));

  const assumed = [...chosen];
  const picked: string[] = [];
  while (picked.length < max) {
    let best: string | null = null;
    let bestMoved = 0;
    for (const id of pool) {
      if (picked.includes(id)) continue;
      const moved = movedCount(suggestionItemIds, assumed, id);
      if (moved > bestMoved) {
        best = id;
        bestMoved = moved;
      }
    }
    if (best === null) break;
    picked.push(best);
    assumed.push(best);
  }
  return picked;
}
```

- [ ] **Step 4: 통과 확인**

Run: `npx vitest run src/lib/follow-up.test.ts`
Expected: PASS (10 tests)

- [ ] **Step 5: 커밋**

```bash
git add src/lib/follow-up.ts src/lib/follow-up.test.ts
git commit -m "feat: 경험이 모자랄 때 물어볼 항목을 결과 기준으로 고른다 (#256)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: 질문 단계 화면과 두 페이지 연결

**Files:**
- Create: `apps/web/src/components/experience/FollowUpQuestions.tsx`
- Modify: `apps/web/src/components/experience/ExperienceForm.tsx` (props, `submit`, 렌더)
- Modify: `apps/web/src/app/companies/[company]/[role]/experience/page.tsx` (`<ExperienceForm>` 호출)
- Modify: `apps/web/src/app/match/[role]/experience/page.tsx` (`<ExperienceForm>` 호출)

**Interfaces:**
- Consumes: Task 1 의 `pickFollowUpQuestions`, `suggestionItemIdsOf`. 기존 `Button` (`variant: "primary" | "secondary" | "ghost"`), `cardStyle(variant, { selected?, className? })`, `StepNav({ back, next })`, `getAnalysesForJob(job): Analysis[]`
- Produces:
  - `export type FollowUpAnswer = "yes" | "no"`
  - `export function FollowUpQuestions(props: { items: ExperienceItem[]; answers: Record<string, FollowUpAnswer>; onAnswer: (id: string, answer: FollowUpAnswer) => void })`
  - `ExperienceForm` 에 필수 prop `suggestionItemIds: string[][]`

이 프로젝트에는 컴포넌트 테스트가 없습니다(vitest 가 `src/**/*.test.ts`, node 환경만 돕니다). 판정은 Task 1 에서 테스트했고, 여기서는 타입 검사·린트·빌드와 개발 서버 수동 확인으로 검증합니다.

- [ ] **Step 1: `FollowUpQuestions` 작성**

`apps/web/src/components/experience/FollowUpQuestions.tsx`:

```tsx
"use client";

import type { ExperienceItem } from "@/types/data";
import { Button } from "@/components/ui/Button";
import { cardStyle } from "@/components/ui/Card";

export type FollowUpAnswer = "yes" | "no";

/**
 * 경험이 모자랄 때 "다음" 뒤에 한 번 더 묻는 칸(#256).
 *
 * 무엇을 물을지는 `pickFollowUpQuestions()` 가 정합니다. 여기는 그리기만
 * 합니다. 문구는 카탈로그의 `label` · `description` 을 그대로 씁니다 —
 * 질문용 문장을 따로 두면 같은 항목이 두 이름을 갖게 됩니다.
 *
 * "아니요" 는 저장하지 않습니다. 고르지 않은 것과 같은 뜻이라 저장 형식을
 * 바꿀 이유가 없고, 화면에 답한 표시만 남깁니다.
 */
export function FollowUpQuestions({
  items,
  answers,
  onAnswer,
}: {
  items: ExperienceItem[];
  answers: Record<string, FollowUpAnswer>;
  onAnswer: (id: string, answer: FollowUpAnswer) => void;
}) {
  return (
    <section className="flex flex-col gap-3.5" aria-labelledby="follow-up-title">
      <div className="flex flex-wrap items-baseline gap-2.5 border-b border-line-strong pb-2.5">
        <h2
          id="follow-up-title"
          className="text-h3 font-semibold sm:text-[1.125rem]"
        >
          몇 가지만 더 물어볼게요
        </h2>
        <p className="font-mono text-caption text-ink-muted">
          해 봤다고 답하면 결과에 바로 반영돼요
        </p>
      </div>

      <ul className="flex flex-col gap-3">
        {items.map((item) => {
          const answer = answers[item.id];
          return (
            <li
              key={item.id}
              className={cardStyle("static", {
                selected: answer === "yes",
                className:
                  "flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between",
              })}
            >
              <div className="flex min-w-0 flex-col gap-1">
                <p className="text-body font-medium">{item.label}, 해 봤나요?</p>
                {item.description && (
                  <p className="text-body-sm text-ink-soft">{item.description}</p>
                )}
              </div>
              <div
                role="group"
                aria-label={`${item.label} 답하기`}
                className="flex shrink-0 gap-2"
              >
                <Button
                  variant={answer === "yes" ? "primary" : "secondary"}
                  aria-pressed={answer === "yes"}
                  onClick={() => onAnswer(item.id, "yes")}
                >
                  해 봤어요
                </Button>
                <Button
                  variant={answer === "no" ? "primary" : "secondary"}
                  aria-pressed={answer === "no"}
                  onClick={() => onAnswer(item.id, "no")}
                >
                  아니요
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
```

- [ ] **Step 2: `ExperienceForm` 에 질문 단계 연결**

`apps/web/src/components/experience/ExperienceForm.tsx`:

(a) import 추가:

```tsx
import {
  FollowUpQuestions,
  type FollowUpAnswer,
} from "@/components/experience/FollowUpQuestions";
import { pickFollowUpQuestions } from "@/lib/follow-up";
```

(b) props 에 `suggestionItemIds` 추가 — 구조 분해에 `suggestionItemIds,` 를 넣고 타입에:

```tsx
  /**
   * 결과 화면이 나눌 카드마다 전제하는 경험 항목(`suggestionItemIdsOf()`).
   * 경험이 모자란지, 무엇을 더 물을지 정하는 데만 씁니다(#256).
   */
  suggestionItemIds: string[][];
```

(c) `const [draft, setDraft] = ...` 아래에 상태 추가:

```tsx
  /* 질문은 한 번만 정합니다. 답할 때마다 다시 고르면 보고 있던 질문이
     바뀝니다. "이전" 으로 돌아가도 지우지 않아서, 다시 "다음" 을 누르면
     또 묻지 않고 바로 넘어갑니다. */
  const [followUp, setFollowUp] = useState<{
    ids: string[];
    answers: Record<string, FollowUpAnswer>;
  } | null>(null);
  const [asking, setAsking] = useState(false);
```

(d) 기존 `submit` 을 `leave` 로 이름을 바꾸고(본문 그대로), 그 위에 새 `submit` 과 `answer` 를 둡니다:

```tsx
  const submit = () => {
    if (!canSubmit) return;
    if (followUp === null) {
      const ids = pickFollowUpQuestions({
        suggestionItemIds,
        chosen: itemIds,
        askableItemIds: [...allowedItemIds],
        alreadyAskedIds: askable.map((c) => c.experienceId),
      });
      if (ids.length > 0) {
        setFollowUp({ ids, answers: {} });
        setAsking(true);
        window.scrollTo({ top: 0 });
        return;
      }
    }
    leave();
  };

  const answer = (id: string, value: FollowUpAnswer) => {
    if (!followUp) return;
    setFollowUp({ ...followUp, answers: { ...followUp.answers, [id]: value } });
    const has = itemIds.includes(id);
    if (value === "yes" && !has) persist({ ...current, itemIds: [...itemIds, id] });
    if (value === "no" && has) persist({ ...current, itemIds: itemIds.filter((x) => x !== id) });
  };

  const leave = () => {
    /* (기존 submit 본문에서 첫 줄 `if (!canSubmit) return;` 을 뺀 나머지 그대로) */
  };
```

`allowedItemIds` 는 `groups.flatMap(...)` 으로 만든 `Set` 이라 카탈로그 순서를 지킵니다.

(e) 렌더 — `return (` 바로 앞에 질문 단계 분기를 넣습니다:

```tsx
  if (asking && followUp) {
    const itemById = new Map(
      groups.flatMap((g) => g.items).map((item) => [item.id, item]),
    );
    return (
      <div className="flex flex-col gap-11">
        <FollowUpQuestions
          items={followUp.ids.flatMap((id) => itemById.get(id) ?? [])}
          answers={followUp.answers}
          onAnswer={answer}
        />
        <StepNav
          back={
            <Button variant="secondary" onClick={() => setAsking(false)}>
              <ArrowLeftIcon size={14} strokeWidth={1.7} />
              경험 고르기
            </Button>
          }
          next={
            <>
              <Button variant="ghost" onClick={leave}>
                건너뛰기
              </Button>
              <Button variant="primary" onClick={leave}>
                {doneLabel ?? "맞는 회사 찾기"}
              </Button>
            </>
          }
        />
      </div>
    );
  }
```

- [ ] **Step 3: 두 페이지에서 prop 넘기기**

`apps/web/src/app/companies/[company]/[role]/experience/page.tsx` — import 에 `import { suggestionItemIdsOf } from "@/lib/follow-up";` 추가, `<ExperienceForm` 에:

```tsx
            suggestionItemIds={suggestionItemIdsOf([analysis])}
```

`apps/web/src/app/match/[role]/experience/page.tsx` — import 를 `import { getAnalysesForJob, getExperienceCatalog, listRoles } from "@/lib/data";` 로 바꾸고 `import { suggestionItemIdsOf } from "@/lib/follow-up";` 추가, 호출을:

```tsx
          <ExperienceForm
            catalog={catalog}
            role={role}
            suggestionItemIds={suggestionItemIdsOf(getAnalysesForJob(role))}
          />
```

- [ ] **Step 4: 정적 검사와 테스트**

Run: `npx tsc --noEmit && npm run lint && npm test`
Expected: 오류 없음, 모든 테스트 PASS

- [ ] **Step 5: 개발 서버 수동 확인**

Run: `npm run dev` 후 브라우저에서 확인. 시작 전 개발자 도구에서 `localStorage.removeItem("refactor.me.experience.v1")`.

1. 회사 흐름 `/companies/{회사}/{직무}/experience` — 항목 하나만 고르고 "다음" → 질문 단계가 나오고 질문이 3개 이하다
2. "해 봤어요" 하나 누르고 "내 경험 기준으로 보기" → `/me` 에서 그 항목이 반영되어 카드가 앞 칸으로 옮겨졌다
3. 경험 화면으로 돌아와 다시 "다음" → 질문 단계에서 "경험 고르기" → 다시 "다음": 질문 없이 바로 넘어간다
4. 질문 단계에서 "해 봤어요" → "아니요" 로 바꾸면 위 카탈로그로 돌아갔을 때 그 항목 체크가 풀려 있다
5. 카탈로그를 많이 골라 `far` 가 절반 아래면 "다음" 이 바로 넘어간다
6. 역매칭 흐름 `/match/{직무}/repository` → 저장소 입력 → 경험 화면에서 저장소 후보만 확인하고 "다음" → 질문에 저장소 확인 칸 항목이 나오지 않는다
7. 좁은 화면(375px)에서 질문 카드의 버튼이 넘치지 않는다

- [ ] **Step 6: 커밋**

```bash
git add src/components/experience/FollowUpQuestions.tsx src/components/experience/ExperienceForm.tsx "src/app/companies/[company]/[role]/experience/page.tsx" "src/app/match/[role]/experience/page.tsx"
git commit -m "feat: 경험이 모자라면 다음 전에 짧은 질문으로 채운다 (#256)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```
