# 결과 화면 체크박스 강조 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 결과 화면 제안 카드의 단계별 체크박스가 "체크해서 고르는 화면"으로 읽히도록 강조 · 묶음 라벨 · 고른 개수를 더한다. 레이아웃은 그대로 둔다.

**Architecture:** 체크 표시의 모양은 앱 전체가 `ui/CheckMark.tsx` 한 곳에서 정하므로, 강조(크기 · 테두리 굵기 · 대비)는 거기서 바꾸고 `/me` 의 "로드맵에 담기" 토글과 경험 입력 화면도 함께 따라오게 한다. 묶음 라벨과 고른 개수는 결과 화면 `StepList` 안에 머리 줄 하나로 더하고, 개수 계산은 `lib/suggestion-picks.ts` 의 순수 함수로 빼서 테스트한다.

**Tech Stack:** Next.js 16 · React 19 · Tailwind CSS 4 · Vitest 4 (node 환경, `src/**/*.test.ts` 만 — 컴포넌트 렌더 테스트 도구는 없다)

**Spec:** GitHub 이슈 [#253](https://github.com/TEAM-FIG-AI-CHAMPIONSHIP/refactor-me/issues/253) — "결과 화면의 체크박스가 눈에 잘 들어오게 다듬는다 — 레이아웃은 그대로"

## Global Constraints

- 카드 배치(`grid-cols-1 lg:grid-cols-2`)와 카드 안 줄 순서(메타 → 제목 → 해볼 것 → 바닥)는 바꾸지 않는다.
- 체크박스 모양은 `apps/web/src/components/ui/CheckMark.tsx` 한 곳에서만 정한다(`docs/design-system.md` 체크박스 절).
- 제자리에서 켜고 끄는 것의 hover 는 먹색, 옮겨 가는 것만 강조색이다 — 글자 hover 를 강조색으로 바꾸지 않는다.
- 체크는 "담기"이지 완료가 아니다 — 고른 줄에 취소선을 긋지 않는다.
- 대비: 안 고른 체크박스 테두리는 바탕(`--surface`) 대비 **4.5:1 이상**(본문 글자 기준 — 3:1 이면 바꾸기 전 `ink-muted` 도 통과한다), 고른 채움은 바탕 대비 WCAG 1.4.11 **3:1 이상**, 체크 아이콘(`--accent-on`)은 채움(`--accent`) 대비 3:1 이상. 라이트 · 다크 둘 다.
- 좁은 화면(375px)에서 카드 안 어떤 줄도 가로로 넘치지 않는다.
- 커밋 제목 끝에 `(#253)` 을 붙인다.
- 테스트 · 린트 명령은 `apps/web` 에서 실행한다: `npm test`, `npm run lint`, `npm run build`.

## 결정 사항 (이슈의 열린 질문)

- **`/me` 와 표시 방식을 맞추는가?** — 강조(체크 표시 모양)는 맞춘다. `CheckMark` 를 바꾸면 `/me` 의 `PickToggle` 도 그대로 따라온다. 묶음 라벨 · 개수는 `/me` 에 더하지 않는다 — 거기서는 제안 단위 토글 하나라 고를 "묶음"이 없고, 담은 수는 이미 단계 머리(`StageHeader`)가 센다.
- **바구니가 둘인 문제(#193)** — 이번 범위가 아니다. 개수는 결과 화면 바구니(`suggestion-picks`)만 센다.

## Review Focus

- **키보드로 체크할 때 포커스가 안 보인다** — 입력이 `sr-only` 라 전역 `:focus-visible` 윤곽선이 잘린 1px 상자에 그려진다. Tab 으로 왔을 때 네모 주변에 윤곽선이 보여야 한다 → Task 3 의 `peer-focus-visible` 과 수동 확인 단계.
- **바구니에 카드에 없는 줄이 남아 있을 때 개수가 단계 수를 넘는다** — 데이터가 바뀌어 예전 줄이 바구니에 남으면 "6/5" 가 될 수 있다. 카드의 현재 `steps` 와 겹치는 것만 센다 → Task 1 테스트.
- **같은 id 를 다른 조합에서 담았을 때 개수가 섞인다** — 넥스트리 화면 카드가 올리브영에서 담은 수를 보이면 안 된다 → Task 1 테스트(바구니를 넘겨받아 세므로 조합별로 나뉜다).
- **좁은 화면에서 머리 줄(라벨 + 개수)이 넘친다** — 375px 에서 라벨과 개수가 줄바꿈되거나 한 줄에 들어가야 하고 가로 스크롤이 생기면 안 된다 → Task 3 수동 확인.
- **네모가 커지면서 글줄과 세로 중앙이 어긋난다** — `inline` 의 위 여백이 16px 기준(`mt-[5px]`)이라 18px 로 키우면 다시 맞춰야 한다. `/me` 의 `PickToggle` 도 같은 값을 쓴다 → Task 2 수동 확인.

---

### Task 1: 카드 하나에서 고른 개수 세기

**Files:**
- Modify: `apps/web/src/lib/suggestion-picks.ts` (`countPicked` 바로 아래)
- Test: `apps/web/src/lib/suggestion-picks.test.ts` (파일 끝에 `describe` 추가)

**Interfaces:**
- Consumes: 기존 `Picks`, `isPicked(all, id, step)`
- Produces: `export function countPickedIn(all: Picks, id: string, steps: string[]): number` — Task 3 의 `StepList` 가 쓴다.

- [ ] **Step 1: 실패하는 테스트 쓰기**

`apps/web/src/lib/suggestion-picks.test.ts` 맨 위 import 목록에 `countPickedIn` 을 더한다:

```ts
import {
  clearPicks,
  countPicked,
  countPickedIn,
  isPicked,
  picksFor,
  togglePick,
  toMarkdown,
} from "./suggestion-picks";
```

파일 끝에 붙인다:

```ts
describe("카드 하나에서 고른 수", () => {
  const STEPS = ["첫 줄", "둘째 줄", "셋째 줄"];

  it("그 카드에서 고른 줄만 센다", () => {
    togglePick(OLIVE, ID, "제목", "첫 줄", true);
    togglePick(OLIVE, ID, "제목", "셋째 줄", true);
    togglePick(OLIVE, "sg-other", "다른 제목", "다른 줄", true);

    expect(countPickedIn(picksFor(OLIVE), ID, STEPS)).toBe(2);
  });

  it("아무것도 안 골랐으면 0 이다", () => {
    expect(countPickedIn(picksFor(OLIVE), ID, STEPS)).toBe(0);
  });

  /* 데이터가 바뀌어 예전 줄이 바구니에 남아 있어도 "4/3" 이 되면 안 됩니다. */
  it("카드에 없는 줄은 세지 않는다", () => {
    togglePick(OLIVE, ID, "제목", "첫 줄", true);
    togglePick(OLIVE, ID, "제목", "예전에 있던 줄", true);

    expect(countPickedIn(picksFor(OLIVE), ID, STEPS)).toBe(1);
  });

  it("다른 조합에서 같은 id 로 담은 것은 섞이지 않는다", () => {
    togglePick(NEXTREE, ID, "제목", "첫 줄", true);
    togglePick(NEXTREE, ID, "제목", "둘째 줄", true);

    expect(countPickedIn(picksFor(OLIVE), ID, STEPS)).toBe(0);
    expect(countPickedIn(picksFor(NEXTREE), ID, STEPS)).toBe(2);
  });
});
```

- [ ] **Step 2: 실패 확인**

Run (`apps/web`): `npx vitest run src/lib/suggestion-picks.test.ts`
Expected: FAIL — `countPickedIn is not a function` (또는 export 없음 오류)

- [ ] **Step 3: 구현**

`apps/web/src/lib/suggestion-picks.ts` 의 `countPicked` 바로 아래에 더한다:

```ts
/**
 * 카드 하나에서 고른 줄 수.
 *
 * 바구니가 아니라 **카드의 지금 `steps`** 를 기준으로 셉니다. 바구니에는
 * 데이터가 바뀌기 전에 담은 줄이 남아 있을 수 있어서, 바구니 쪽을 세면
 * "4/3 골랐어요" 처럼 전체보다 많아집니다.
 */
export function countPickedIn(all: Picks, id: string, steps: string[]): number {
  return steps.filter((step) => isPicked(all, id, step)).length;
}
```

- [ ] **Step 4: 통과 확인**

Run (`apps/web`): `npx vitest run src/lib/suggestion-picks.test.ts`
Expected: PASS (기존 테스트 포함 전부)

- [ ] **Step 5: 커밋**

```bash
git add apps/web/src/lib/suggestion-picks.ts apps/web/src/lib/suggestion-picks.test.ts
git commit -m "feat: 카드 하나에서 고른 줄 수를 센다 (#253)"
```

---

### Task 2: 체크 표시를 한눈에 들어오게 — `CheckMark` 강조

> **구현 뒤 바뀐 것 (PR #284 리뷰 반영).** 아래 Step 1 의 테스트는 토큰 이름을 직접 집어서, `CheckMark` 를 `border-ink-muted` 로 되돌려도 통과했다. 지금 `checkmark-contrast.test.ts` 는 `CheckMark.tsx` 의 클래스에서 색을 읽고, 안 고른 테두리는 4.5:1 로 검사한다. 아래 코드 블록이 아니라 그 파일을 따른다.

**Files:**
- Modify: `apps/web/src/components/ui/CheckMark.tsx`
- Modify: `apps/web/src/app/companies/[company]/[role]/me/MyStages.tsx:164-167` (주석의 `mt-[5px]` 값)
- Modify: `docs/design-system.md:409-426` (체크박스 절)
- Create: `apps/web/src/lib/checkmark-contrast.test.ts`

**Interfaces:**
- Consumes: `apps/web/src/app/globals.css` 의 `--surface`, `--ink-soft`, `--accent`, `--accent-on` (라이트 1벌 + 다크 2벌, 파일 안 순서대로)
- Produces: `CheckMark` 의 props 는 그대로(`checked`, `placement`). 바뀌는 것은 모양뿐 — `inline` 도 18px, 테두리 1.5px, 안 고른 테두리 `border-ink-soft`.

바꾸는 이유(테두리 1px · 16px · `ink-muted` 는 대비 기준(3.99:1)은 넘지만 본문 글자보다 가볍게 보여 "장식"으로 읽힌다):

| | 전 | 후 |
|---|---|---|
| `inline` 크기 | 16px | 18px (`corner` 와 같음) |
| 테두리 | 1px | 1.5px |
| 안 고른 테두리 | `ink-muted` (라이트 3.99 · 다크 5.18) | `ink-soft` (라이트 7.78 · 다크 9.00) |
| 고른 상태 | `accent` 채움 + 11px 체크 | `accent` 채움 + 12px 체크, 획 2.8 |

- [ ] **Step 1: 대비를 지키는 실패하는 테스트 쓰기**

`apps/web/src/lib/checkmark-contrast.test.ts`:

```ts
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * 체크 표시가 쓰는 색이 바탕 위에서 보이는지 지킵니다.
 *
 * 비텍스트 UI 요소는 WCAG 1.4.11 에 따라 3:1 이상이어야 합니다. 토큰은
 * `globals.css` 에 라이트 1벌, 다크 2벌(시스템 다크 · 직접 고른 다크)이
 * 같은 순서로 적혀 있어서 n 번째끼리 짝을 짓습니다.
 */
const css = readFileSync(
  fileURLToPath(new URL("../app/globals.css", import.meta.url)),
  "utf8",
);

function tokens(name: string): string[] {
  const re = new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`, "g");
  return [...css.matchAll(re)].map((m) => m[1]);
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const surface = tokens("surface");
const THEMES = ["라이트", "시스템 다크", "다크"];

describe("체크 표시 대비", () => {
  it("테마 세 벌이 모두 읽힌다", () => {
    expect(surface).toHaveLength(3);
    expect(tokens("ink-soft")).toHaveLength(3);
    expect(tokens("accent")).toHaveLength(3);
    expect(tokens("accent-on")).toHaveLength(3);
  });

  THEMES.forEach((theme, i) => {
    it(`${theme}: 안 고른 테두리가 바탕 대비 3:1 이상`, () => {
      expect(contrast(tokens("ink-soft")[i], surface[i])).toBeGreaterThanOrEqual(3);
    });
    it(`${theme}: 고른 채움이 바탕 대비 3:1 이상`, () => {
      expect(contrast(tokens("accent")[i], surface[i])).toBeGreaterThanOrEqual(3);
    });
    it(`${theme}: 체크 아이콘이 채움 대비 3:1 이상`, () => {
      expect(contrast(tokens("accent-on")[i], tokens("accent")[i])).toBeGreaterThanOrEqual(3);
    });
  });
});
```

주의: `--accent:` 정규식은 `--accent-ink:` 등과 겹치지 않는다(`--accent` 바로 뒤에 `:` 가 와야 한다). 하지만 `--accent-on:` 은 `tokens("accent-on")` 으로만 잡힌다 — 테스트의 첫 `it` 이 세 벌씩인지 확인해 준다.

- [ ] **Step 2: 테스트 실행**

Run (`apps/web`): `npx vitest run src/lib/checkmark-contrast.test.ts`
Expected: PASS. 이 테스트는 토큰을 고정하는 회귀 테스트다 — 지금 토큰도 이미 기준을 넘는다(계산값: 라이트 7.78 / 5.17 / 5.17, 다크 9.00 / 7.76 / 8.06). FAIL 이면 정규식이 토큰을 잘못 잡은 것이므로 `tokens()` 결과를 출력해 고친다.

- [ ] **Step 3: `CheckMark` 수정**

`apps/web/src/components/ui/CheckMark.tsx` 의 `return` 을 다음으로 바꾼다:

```tsx
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-[18px] items-center justify-center rounded-[2px] border-[1.5px] transition-colors",
        placement === "corner"
          ? "absolute top-3.5 right-3.5"
          : /* 본문(14px · 줄높이 1.8 = 25.2px)의 첫 줄 가운데에 맞춥니다.
               (25.2 − 18) / 2 ≈ 3.6px. */
            "mt-[3.5px] shrink-0",
        checked
          ? "border-accent bg-accent text-accent-on"
          : /* 누를 수 있는 자리에 커서가 오면 테두리도 같이 반응합니다. 카드
               테두리만 바뀌고 네모가 가만히 있으면, 네모가 상관없는 장식으로
               읽힙니다 — 빈 네모를 그린 목적과 반대가 됩니다.

               테두리는 `ink-soft` 입니다. `ink-muted` 도 대비 기준은 넘지만
               1px 흐린 선이라 본문 글자보다 가볍게 보여서, 결과 화면에서
               "체크해서 고르는 곳" 으로 읽히지 않았습니다(#253).

               `group` 은 쓰는 쪽에서 **실제로 눌리는 영역**에 답니다. 확인 칸
               카드처럼 카드 일부만 눌리는 경우가 있어서, 카드 전체에 달면
               안 눌리는 자리에서도 네모가 켜집니다. */
            "border-ink-soft bg-surface group-hover:border-accent",
      )}
    >
      {checked && <CheckIcon size={12} strokeWidth={2.8} />}
    </span>
  );
```

같은 파일의 `placement` 문서 주석에서 `inline` 설명을 고친다:

```tsx
   * `inline` 글줄 앞에 놓습니다. 크기는 `corner` 와 같고 첫 글줄 가운데에
   *          맞춰 위 여백만 둡니다.
```

- [ ] **Step 4: `/me` 주석의 값 맞추기**

`apps/web/src/app/companies/[company]/[role]/me/MyStages.tsx` 의 `PickToggle` 주석에서

```
의 inline 이 `mt-[5px]` 로 글줄 중앙에 맞춰져 있어서, 줄을
         `items-center` 로 두면 그 5px 이 그대로 아래로 밀립니다 — 그래서
```

를

```
의 inline 이 `mt-[3.5px]` 로 글줄 중앙에 맞춰져 있어서, 줄을
         `items-center` 로 두면 그 여백이 그대로 아래로 밀립니다 — 그래서
```

로 바꾼다. 코드는 바꾸지 않는다.

- [ ] **Step 5: 디자인 시스템 문서 고치기**

`docs/design-system.md` 체크박스 절의 마지막 항목

```
- 자리는 두 가지입니다. `corner` 는 카드 오른쪽 위(18px), `inline` 은 글줄
  앞(16px). 크기 말고는 전부 같습니다
```

을 다음으로 바꾼다:

```
- **글자보다 가볍게 보이지 않게 합니다.** 18px 네모에 1.5px 테두리, 안 고른
  테두리는 `ink-soft` 입니다. 1px `ink-muted` 는 대비 기준(3:1)은 넘었지만
  본문보다 흐려 결과 화면이 "고르는 화면" 으로 읽히지 않았습니다(#253).
  대비는 `lib/checkmark-contrast.test.ts` 가 라이트 · 다크 모두 지킵니다
- 자리는 두 가지입니다. `corner` 는 카드 오른쪽 위, `inline` 은 글줄 앞.
  크기(18px)를 포함해 자리 말고는 전부 같습니다
```

- [ ] **Step 6: 테스트 · 린트 · 수동 확인**

Run (`apps/web`): `npm test && npm run lint`
Expected: 전부 PASS, 린트 오류 0

수동 확인 (`npm run dev` 후 브라우저, 라이트 · 다크 각각):
- 결과 화면(`/companies/<회사>/<직무>`) 단계 줄: 네모가 첫 글줄 가운데에 서 있다.
- `/me` 의 "로드맵에 담기": 네모와 글자 가운데가 맞는다.
- 경험 입력 카탈로그 카드 · 확인 칸(`corner`): 자리가 바뀌지 않았다.

- [ ] **Step 7: 커밋**

```bash
git add apps/web/src/components/ui/CheckMark.tsx \
  "apps/web/src/app/companies/[company]/[role]/me/MyStages.tsx" \
  apps/web/src/lib/checkmark-contrast.test.ts docs/design-system.md
git commit -m "feat: 체크 표시를 키우고 테두리를 진하게 해 고르는 자리로 읽히게 한다 (#253)"
```

---

### Task 3: 묶음 라벨 · 고른 개수 · 키보드 포커스 — `StepList`

> **구현 뒤 바뀐 것 (PR #284 리뷰 반영).** 아래 코드 블록은 처음 구현한 그대로 두고, 그 뒤 커밋에서 다음이 바뀌었다. 이 계획을 다시 따를 때는 아래 코드의 문구 · 간격이 아니라 이 목록을 따른다.
> - 라벨: `이번에 해볼 것을 골라 담으세요` → `해볼 것 고르기`
> - 개수: 화면에는 `2/6` 만, `골랐어요` 는 `sr-only` 로 스크린리더에만. `aria-atomic="true"` 추가, 0일 때 색 `ink-muted` → `ink-soft`
> - 간격: 묶음에 `mt-2.5`(제목과 24px), 라벨 → 목록 `gap-3`, 항목 사이 `gap-4`
> - `/me` 담기 문구는 담은 뒤에도 `로드맵에 담기` 로 고정

**Files:**
- Modify: `apps/web/src/components/result/SuggestionCards.tsx:57-120` (`StepList`)

**Interfaces:**
- Consumes: Task 1 의 `countPickedIn(all: Picks, id: string, steps: string[]): number`, Task 2 의 `CheckMark`(props 그대로)
- Produces: 없음 (`StepList` 의 props 는 그대로라 `NewSuggestions` · `DeepenSuggestions` 는 고치지 않는다)

- [ ] **Step 1: import 더하기**

`SuggestionCards.tsx` 의 import 를 바꾼다:

```tsx
import {
  countPickedIn,
  isPicked,
  togglePick,
  usePicks,
} from "@/lib/suggestion-picks";
```

- [ ] **Step 2: `StepList` 교체**

`StepList` 함수 전체(문서 주석 포함)를 다음으로 바꾼다:

```tsx
/**
 * 해볼 것 목록.
 *
 * 체크는 담아 두는 것이지 완료 표시가 아닙니다. 그래서 고른 줄에 취소선을
 * 긋지 않습니다 — 취소선은 "끝냈다" 는 뜻이라, 이제 막 하기로 한 일에
 * 그으면 반대로 읽힙니다.
 *
 * 목록 위에 머리 줄을 둡니다. 체크박스만 늘어서 있으면 읽는 목록인지 고르는
 * 목록인지가 눌러 봐야 드러났습니다(#253). 왼쪽은 무엇을 고르는지, 오른쪽은
 * 이 카드에서 몇 개를 골랐는지입니다. 수는 체크하는 즉시 바뀝니다.
 */
function StepList({
  scope,
  id,
  title,
  steps,
}: {
  scope: Scope;
  id: string;
  title: string;
  steps: string[];
}) {
  const picks = usePicks(scope);
  const prefix = useId();
  const labelId = `${prefix}-label`;
  const count = countPickedIn(picks, id, steps);

  return (
    <div role="group" aria-labelledby={labelId} className="flex flex-col gap-2">
      {/* 줄바꿈을 허락합니다 — 좁은 화면에서 개수가 아래 줄로 내려가도 가로로
          넘치지 않게 합니다. 세는 이름은 고딕, 수는 고정폭입니다(`/me` 단계
          머리와 같은 규칙). */}
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <p id={labelId} className="text-caption text-ink-soft">
          이번에 해볼 것을 골라 담으세요
        </p>
        <p
          aria-live="polite"
          className={cn(
            "flex items-baseline gap-1 text-caption",
            count > 0 ? "text-ink" : "text-ink-muted",
          )}
        >
          <span className="font-mono text-meta tabular-nums">
            {count}/{steps.length}
          </span>
          골랐어요
        </p>
      </div>
      <ul className="flex flex-col gap-2.5">
        {steps.map((step, index) => {
          const inputId = `${prefix}-${index}`;
          const checked = isPicked(picks, id, step);
          return (
            <li key={step} className="flex items-start gap-2.5">
              {/* `peer` 를 답니다. 입력이 `sr-only` 라 전역 `:focus-visible`
                  윤곽선이 잘린 1px 상자에 그려져 보이지 않습니다 — Tab 으로
                  왔을 때는 옆 label 에 윤곽선을 대신 그립니다. */}
              <input
                id={inputId}
                type="checkbox"
                checked={checked}
                onChange={(event) =>
                  togglePick(scope, id, title, step, event.target.checked)
                }
                className="peer sr-only"
              />
              {/* 체크 표시는 `CheckMark` 한 곳에서 정합니다. 경험 입력의
                  카탈로그 카드·확인 칸과 같은 모양이어야 합니다 — 한 사람이 세
                  화면을 지나가는데 고르는 방식이 다르게 보이면 안 됩니다.
                  `group` 은 hover 가 눌리는 영역에서만 켜지도록 label 에 답니다. */}
              <label
                htmlFor={inputId}
                /* 글자도 함께 반응합니다. 네모 테두리만 바뀌면 움직인 티가 덜
                   납니다.

                   먹색입니다 — 이 제품의 약속은 옮겨 가는 것(링크·새 탭)만
                   강조색이고, 제자리에서 켜고 끄는 것은 먹색입니다. 체크는
                   옮겨 가지 않습니다. */
                className="group flex cursor-pointer items-start gap-2.5 rounded-[2px] text-body-sm text-ink-soft transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent hover:text-ink"
              >
                <CheckMark checked={checked} placement="inline" />
                <span className={cn(checked && "text-ink")}>{step}</span>
              </label>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
```

설명:
- 바깥 `div` 가 하나 늘지만 카드의 `gap-3.5` 흐름 안에서 기존 `ul` 자리를 그대로 차지하므로 카드 배치와 줄 순서는 바뀌지 않는다.
- `role="group"` + `aria-labelledby` 로 스크린리더도 "해볼 것 고르기, 그룹" 으로 읽는다.
- 개수의 `aria-live="polite"` 는 체크할 때 "2/5 골랐어요" 를 읽어 준다.

- [ ] **Step 3: 타입 · 테스트 · 린트 · 빌드**

Run (`apps/web`): `npm test && npm run lint && npm run build`
Expected: 테스트 전부 PASS, 린트 오류 0, 빌드 성공

- [ ] **Step 4: 수동 확인 (완료 기준 그대로)**

`npm run dev` 후 결과 화면(`/companies/<회사>/<직무>`)에서, 라이트 · 다크 각각:

1. 각 카드 해볼 것 위에 "해볼 것 고르기" 와 오른쪽 "0/N" 이 보인다("골랐어요" 는 화면에 없고 스크린리더만 읽는다).
2. 줄 하나를 체크하면 즉시 "1/N" 으로 바뀌고 글자가 먹색(`ink`)이 된다. 체크를 풀면 줄어든다.
3. 페이지 아래 내보내기(`PickedExport`)의 "N개 담겼어요" 합계와 카드별 수의 합이 같다. 단, 탭을 연 채로 데이터(`steps`)가 바뀐 경우에는 다를 수 있다 — 합계와 내보내기는 바구니 전체를 센다(`countPickedIn` 주석).
4. Tab 으로 체크박스에 오면 해당 줄에 파란 윤곽선이 보이고, Space 로 체크된다.
5. DevTools 기기 모드 375px: 카드 안에서 가로 스크롤이 생기지 않고, 머리 줄이 좁으면 개수가 아래 줄로 내려간다.
6. 데스크톱(lg 이상) 2열 배치, 카드 바닥(이슈 · 근거 줄) 높이 맞춤이 전과 같다.
7. `/me` 화면은 머리 줄이 생기지 않고 "로드맵에 담기" 네모만 커졌다.

- [ ] **Step 5: 커밋**

```bash
git add apps/web/src/components/result/SuggestionCards.tsx
git commit -m "feat: 해볼 것 위에 고르는 목록이라는 라벨과 고른 개수를 둔다 (#253)"
```
