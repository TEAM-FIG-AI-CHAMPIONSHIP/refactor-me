# 고른 제안 상세 페이지 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 제안 카드 한 장을 펼쳐 보는 상세 페이지 두 종류(직접 풀어볼 문제 `/problems/{id}`, 따라 해 볼 사례 `/cases/{id}`)를 만들고, 결과 화면·`/me` 카드에서 "자세히 보기"로 들어가게 한다.

**Architecture:** 상세 페이지는 주소(회사·직무·제안 id)만으로 게시본(`getAnalysis`)에서 제안·근거·영역을 찾는 서버 페이지다. 브라우저에만 있는 경험과 체크 바구니를 쓰는 칸(필요한 경험, 해볼 것, 이슈 버튼)만 클라이언트 컴포넌트다. 데이터를 찾고 링크를 만드는 규칙은 `lib/suggestion-detail.ts` 의 순수 함수로 모아 vitest 로 확인한다.

**Tech Stack:** Next.js 16 (App Router), React 19, TypeScript, Tailwind v4, vitest 4

**Spec:** `docs/superpowers/specs/2026-10-11-picked-next-pages-design.md`

## Global Constraints

- 콘텐츠는 **지금 게시본 데이터만** 쓴다. 후속 생성 필드 자리(완료 조건·힌트, 회사가 푼 순서)는 화면에 빈 칸·"준비 중"으로 그리지 않는다.
- 주소: `/companies/{회사}/{직무}/problems/{id}` (= `suggestions.new`), `/companies/{회사}/{직무}/cases/{id}` (= `suggestions.deepen`).
- 해볼 것 체크는 결과 화면과 같은 바구니: `suggestion-picks` 의 `togglePick(scopeOf(company, role), …)`. `/me` 의 `?picked=` 는 **읽기만** 하고 쓰지 않는다.
- `/me` 에서 들어오면 링크에 `?from=me&picked=…&v=…` 를 싣고, "←" 링크는 `/me?picked=…&v=…` 로 돌아간다. 담은 것이 없으면 `?from=me` 만 싣는다.
- 근거 글은 `source: "blog"` 만 그린다(#281).
- `primary` 버튼은 한 화면에 하나다(`docs/design-system.md`). 이 페이지에는 `primary` 를 두지 않는다.
- 옮겨 가는 것(링크)만 강조색, 제자리에서 켜고 끄는 것은 먹색이다(`SuggestionCards.tsx`/`MyStages.tsx` 주석의 규칙).
- 커밋 제목 끝에 `(#254)` 를 붙이고, 본문 끝에 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` 를 둔다.
- 이 저장소의 주석은 "왜"를 한국어 존댓말 문장으로 길게 적는다. 새 코드도 결정의 이유를 같은 말투로 적는다.

모든 명령은 `apps/web` 에서 실행한다.

## Review Focus

- **재생성으로 사라진 id / 다른 종류의 id**(사례 id 로 `/problems/…`를 열 때): 틀린 제안이 아니라 404가 나오고, 404 화면에 그 조합 결과로 돌아가는 링크가 있어야 한다 → Task 1 `findNew`/`findDeepen`·`resultPathOf` 테스트, Task 3 Step 7 수동 확인.
- **`/me` 에서 아무것도 안 담고 들어왔다 돌아갈 때**: `picked=`·`v=` 가 빈 값으로 붙지 않아야 한다(빈 `picked=` 와 옛 `v` 가 붙으면 `/me` 가 "다시 골라 주세요" 를 띄운다) → Task 1 `fromMeQuery`·`detailBack` 테스트.
- **영역에 제안이 하나뿐이거나 마지막 제안일 때**: "같은 영역 다른 …" 링크가 처음으로 돌지 않고 사라져야 한다 → Task 1 `nextInDomain` 테스트.
- **근거 id 가 evidence 목록에 없거나 공고(`job`)일 때**: 빈 줄이나 공고 제목이 나오면 안 된다 → Task 1 `blogEvidence` 테스트.
- **경험을 안 넣은 사람**: 필요한 경험 칸이 "전부 없음"으로 보이면 안 되고, 비교하러 가는 링크가 보여야 한다 → Task 3 `PrereqExperience` 의 `hasInput` 분기, Step 7 수동 확인.

---

## File Structure

| 파일 | 상태 | 역할 |
|---|---|---|
| `src/lib/routes.ts` | 수정 | `companyProblem` · `companyCase` · `suggestionDetail` 주소 |
| `src/lib/suggestion-detail.ts` | 신규 | 상세 페이지용 순수 함수(찾기, 다음 제안, 근거, 정적 경로, 돌아가기 링크) |
| `src/lib/suggestion-detail.test.ts` | 신규 | 위 함수 단위 테스트 |
| `src/lib/suggestion-detail-data.test.ts` | 신규 | 실제 게시본으로 정적 경로가 빠짐없이 나오는지 |
| `src/components/result/StepList.tsx` | 신규(이동) | `SuggestionCards.tsx` 안의 체크 줄을 꺼내 상세 페이지와 같이 씀 |
| `src/components/result/SuggestionCards.tsx` | 수정 | `StepList` import, `CardIssue` → `SuggestionIssue` 로 export, 카드에 "자세히 보기" |
| `src/components/detail/DetailSection.tsx` | 신규 | 상세 페이지 절 제목 + 본문 |
| `src/components/detail/EvidenceList.tsx` | 신규 | 근거 글 목록(펼친 상태) |
| `src/components/detail/PrereqExperience.tsx` | 신규 | 필요한 경험 × 내 경험 대조(클라이언트) |
| `src/components/detail/DetailNotFound.tsx` | 신규 | 상세 페이지 404 (결과로 돌아가는 링크) |
| `src/components/detail/DetailShell.tsx` | 신규 | 머리글·본문 폭·하단 이동·푸터 공통 틀 |
| `src/app/companies/[company]/[role]/problems/[id]/page.tsx` | 신규 | 문제 페이지 |
| `src/app/companies/[company]/[role]/problems/[id]/not-found.tsx` | 신규 | `DetailNotFound` 연결 |
| `src/app/companies/[company]/[role]/cases/[id]/page.tsx` | 신규 | 사례 페이지 |
| `src/app/companies/[company]/[role]/cases/[id]/not-found.tsx` | 신규 | `DetailNotFound` 연결 |
| `src/app/companies/[company]/[role]/page.tsx` | 수정 | 카드 컴포넌트에 `company`·`role` 전달 |
| `src/app/companies/[company]/[role]/me/MyStages.tsx` | 수정 | `Item.kind`, 카드에 "자세히 보기" |

---

### Task 1: 주소와 상세 페이지 규칙 (순수 함수)

**Files:**
- Modify: `src/lib/routes.ts`
- Create: `src/lib/suggestion-detail.ts`
- Test: `src/lib/suggestion-detail.test.ts`, `src/lib/suggestion-detail-data.test.ts`

**Interfaces:**
- Produces:
  - `routes.companyProblem(company: string, role: string, id: string): string`
  - `routes.companyCase(company: string, role: string, id: string): string`
  - `routes.suggestionDetail(kind: SuggestionKind, company: string, role: string, id: string): string`
  - `type SuggestionKind = "new" | "deepen"`
  - `findNew(analysis: Analysis, id: string): NewSuggestion | null`
  - `findDeepen(analysis: Analysis, id: string): DeepenSuggestion | null`
  - `nextInDomain(analysis: Analysis, kind: SuggestionKind, id: string): string | null`
  - `firstNewInDomain(analysis: Analysis, domainId: string): NewSuggestion | null`
  - `blogEvidence(analysis: Analysis, ids: string[]): Evidence[]`
  - `detailParams(combos: { company: string; job: string }[], load: (company: string, job: string) => Analysis | null, kind: SuggestionKind): { company: string; role: string; id: string }[]`
  - `type DetailQuery = { from?: string; picked?: string; v?: string }`
  - `readDetailQuery(raw: Record<string, string | string[] | undefined>): DetailQuery`
  - `fromMeQuery(picked: string, version: string): string` — 항상 `?from=me…` 로 시작
  - `carryQuery(query: DetailQuery): string` — `/me` 에서 왔으면 `fromMeQuery(...)`, 아니면 `""`
  - `detailBack(company: string, role: string, query: DetailQuery): { href: string; label: string }`
  - `resultPathOf(pathname: string): string | null`

- [ ] **Step 1: 실패하는 단위 테스트 작성**

`src/lib/suggestion-detail.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import type { Analysis } from "@/types/data";
import { routes } from "./routes";
import {
  blogEvidence,
  carryQuery,
  detailBack,
  detailParams,
  findDeepen,
  findNew,
  firstNewInDomain,
  fromMeQuery,
  nextInDomain,
  readDetailQuery,
  resultPathOf,
} from "./suggestion-detail";

const newOf = (id: string, domainId: string) => ({
  id,
  title: `문제 ${id}`,
  body: "",
  steps: ["한다"],
  domainId,
  coversItemIds: ["a"],
  evidenceIds: [],
});

const deepenOf = (id: string, domainId: string) => ({
  id,
  from: "A를 해 봤다면",
  to: `사례 ${id}`,
  body: "",
  steps: ["한다"],
  domainId,
  fromItemIds: ["a"],
  evidenceIds: [],
});

const analysis: Analysis = {
  company: { slug: "oliveyoung", name: "CJ올리브영" },
  job: { slug: "backend", name: "서버·백엔드" },
  generatedAt: "2026-10-01T00:00:00Z",
  window: { from: "", to: "" },
  domains: [],
  suggestions: {
    new: [newOf("n1", "d1"), newOf("n2", "d2"), newOf("n3", "d1")],
    deepen: [deepenOf("c1", "d1"), deepenOf("c2", "d2")],
  },
  evidence: [
    { id: "ev-blog", title: "블로그 글", publishedAt: "2026-07-01", source: "blog", url: "https://b" },
    { id: "ev-job", title: "공고", publishedAt: "", source: "job", url: "https://j" },
  ],
};

describe("주소", () => {
  it("종류별로 다른 경로를 만든다", () => {
    expect(routes.companyProblem("oliveyoung", "backend", "n1")).toBe(
      "/companies/oliveyoung/backend/problems/n1",
    );
    expect(routes.companyCase("oliveyoung", "backend", "c1")).toBe(
      "/companies/oliveyoung/backend/cases/c1",
    );
    expect(routes.suggestionDetail("new", "oliveyoung", "backend", "n1")).toBe(
      routes.companyProblem("oliveyoung", "backend", "n1"),
    );
    expect(routes.suggestionDetail("deepen", "oliveyoung", "backend", "c1")).toBe(
      routes.companyCase("oliveyoung", "backend", "c1"),
    );
  });
});

describe("제안 찾기", () => {
  it("종류가 맞는 id 만 찾는다 — 사례 id 로 문제를 찾으면 없다", () => {
    expect(findNew(analysis, "n1")?.title).toBe("문제 n1");
    expect(findNew(analysis, "c1")).toBeNull();
    expect(findDeepen(analysis, "c1")?.to).toBe("사례 c1");
    expect(findDeepen(analysis, "n1")).toBeNull();
  });

  it("재생성으로 사라진 id 는 없다", () => {
    expect(findNew(analysis, "sg-gone")).toBeNull();
  });
});

describe("같은 영역 다음 제안", () => {
  it("같은 종류·같은 영역에서 게시본 순서상 다음 것", () => {
    expect(nextInDomain(analysis, "new", "n1")).toBe("n3");
  });

  it("마지막이면 처음으로 돌지 않는다", () => {
    expect(nextInDomain(analysis, "new", "n3")).toBeNull();
  });

  it("영역에 자기 하나뿐이면 없다", () => {
    expect(nextInDomain(analysis, "new", "n2")).toBeNull();
    expect(nextInDomain(analysis, "deepen", "c1")).toBeNull();
  });

  it("다른 종류의 id 는 없다", () => {
    expect(nextInDomain(analysis, "new", "c1")).toBeNull();
  });

  it("사례의 출발점이 없을 때 권할 같은 영역 문제", () => {
    expect(firstNewInDomain(analysis, "d1")?.id).toBe("n1");
    expect(firstNewInDomain(analysis, "d9")).toBeNull();
  });
});

describe("근거 글", () => {
  it("블로그만, 목록에 있는 것만 적힌 순서대로", () => {
    expect(
      blogEvidence(analysis, ["ev-missing", "ev-job", "ev-blog"]).map((e) => e.id),
    ).toEqual(["ev-blog"]);
  });
});

describe("정적 경로", () => {
  it("종류별로 모든 제안을 한 번씩 낸다", () => {
    const combos = [
      { company: "oliveyoung", job: "backend" },
      { company: "gone", job: "backend" },
    ];
    const load = (company: string) => (company === "oliveyoung" ? analysis : null);
    expect(detailParams(combos, load, "new")).toEqual([
      { company: "oliveyoung", role: "backend", id: "n1" },
      { company: "oliveyoung", role: "backend", id: "n2" },
      { company: "oliveyoung", role: "backend", id: "n3" },
    ]);
    expect(detailParams(combos, load, "deepen").map((p) => p.id)).toEqual(["c1", "c2"]);
  });
});

describe("/me 에서 들어오고 돌아가기", () => {
  it("담은 것이 있으면 picked 와 v 를 같이 싣는다", () => {
    expect(fromMeQuery("n1,c1", "20261001")).toBe(
      "?from=me&picked=n1%2Cc1&v=20261001",
    );
  });

  it("담은 것이 없으면 빈 picked·v 를 싣지 않는다", () => {
    expect(fromMeQuery("", "20261001")).toBe("?from=me");
  });

  it("검색 값은 문자열 하나만 받는다", () => {
    expect(
      readDetailQuery({ from: "me", picked: ["a", "b"], v: "1", other: "x" }),
    ).toEqual({ from: "me", picked: undefined, v: "1" });
  });

  it("/me 에서 왔으면 담은 것을 들고 /me 로 돌아간다", () => {
    expect(
      detailBack("oliveyoung", "backend", { from: "me", picked: "n1", v: "20261001" }),
    ).toEqual({
      href: "/companies/oliveyoung/backend/me?picked=n1&v=20261001",
      label: "내 경험 기준으로",
    });
  });

  it("/me 에서 담은 것 없이 왔으면 쿼리 없이 /me 로", () => {
    expect(detailBack("oliveyoung", "backend", { from: "me" }).href).toBe(
      "/companies/oliveyoung/backend/me",
    );
  });

  it("그 밖에는 결과 화면으로", () => {
    expect(detailBack("oliveyoung", "backend", {})).toEqual({
      href: "/companies/oliveyoung/backend",
      label: "전체 제안으로",
    });
  });

  it("다음 제안으로 옮겨 가도 /me 로 돌아갈 값을 이어 싣는다", () => {
    expect(carryQuery({ from: "me", picked: "n1", v: "1" })).toBe(
      "?from=me&picked=n1&v=1",
    );
    expect(carryQuery({ from: "match" })).toBe("");
    expect(carryQuery({})).toBe("");
  });
});

describe("404 에서 돌아갈 결과 화면", () => {
  it("상세 주소에서 조합 결과 주소를 꺼낸다", () => {
    expect(resultPathOf("/companies/oliveyoung/backend/problems/sg-x")).toBe(
      "/companies/oliveyoung/backend",
    );
    expect(resultPathOf("/companies/oliveyoung/backend/cases/sg-x/")).toBe(
      "/companies/oliveyoung/backend",
    );
  });

  it("상세 주소가 아니면 없다", () => {
    expect(resultPathOf("/companies/oliveyoung/backend")).toBeNull();
    expect(resultPathOf("/nope")).toBeNull();
  });
});
```

- [ ] **Step 2: 실패 확인**

Run: `npx vitest run src/lib/suggestion-detail.test.ts`
Expected: FAIL — `Failed to resolve import "./suggestion-detail"`

- [ ] **Step 3: 주소 추가**

`src/lib/routes.ts` 에서 `companyExperience` 항목 바로 뒤에 넣는다. 파일 맨 위 import 에 `import type { SuggestionKind } from "./suggestion-detail";` 를 추가한다(타입 import 라 순환 의존이 생기지 않는다).

```ts
  /** 직접 풀어볼 문제(`suggestions.new`) 한 장을 펼친 화면. */
  companyProblem: (company: string, role: string, id: string) =>
    `/companies/${segment(company)}/${segment(role)}/problems/${segment(id)}`,
  /** 따라 해 볼 사례(`suggestions.deepen`) 한 장을 펼친 화면. */
  companyCase: (company: string, role: string, id: string) =>
    `/companies/${segment(company)}/${segment(role)}/cases/${segment(id)}`,
  /**
   * 제안 종류로 상세 주소를 고릅니다. 카드를 그리는 쪽은 종류만 알고 있어서
   * 쓰는 곳마다 갈래를 다시 적으면 한쪽이 틀려도 잡히지 않습니다.
   */
  suggestionDetail: (
    kind: SuggestionKind,
    company: string,
    role: string,
    id: string,
  ) =>
    kind === "new"
      ? `/companies/${segment(company)}/${segment(role)}/problems/${segment(id)}`
      : `/companies/${segment(company)}/${segment(role)}/cases/${segment(id)}`,
```

- [ ] **Step 4: 순수 함수 구현**

`src/lib/suggestion-detail.ts`:

```ts
import type {
  Analysis,
  DeepenSuggestion,
  Evidence,
  NewSuggestion,
} from "@/types/data";
import { routes } from "./routes";

/**
 * 제안 한 장을 펼친 상세 페이지의 규칙(#254).
 *
 * 상세 페이지는 주소(회사·직무·제안 id)만 받습니다. 제안 id 는 #192 이후
 * 내용 해시라 재생성을 넘어도 다른 제안을 가리키지 않으므로, 저장소나 쿼리로
 * 제안을 실어 나르지 않고 게시본에서 다시 찾습니다. 못 찾으면 404 입니다 —
 * 틀린 제안을 보여 주는 것보다 낫습니다.
 *
 * 서버 페이지와 클라이언트 카드가 같이 쓰므로 `"use client"` 도 `server-only`
 * 도 달지 않습니다.
 */
export type SuggestionKind = "new" | "deepen";

/** 종류가 맞아야 찾습니다. 사례 id 로 문제 주소를 열면 404 여야 합니다. */
export function findNew(analysis: Analysis, id: string): NewSuggestion | null {
  return analysis.suggestions.new.find((s) => s.id === id) ?? null;
}

export function findDeepen(
  analysis: Analysis,
  id: string,
): DeepenSuggestion | null {
  return analysis.suggestions.deepen.find((s) => s.id === id) ?? null;
}

/**
 * 같은 종류·같은 영역에서 게시본 순서상 다음 제안.
 *
 * 마지막이면 처음으로 돌지 않습니다. 돌면 영역에 둘뿐일 때 두 장이 서로를
 * "다른 문제" 라고 끝없이 가리킵니다.
 */
export function nextInDomain(
  analysis: Analysis,
  kind: SuggestionKind,
  id: string,
): string | null {
  const list: { id: string; domainId: string }[] = analysis.suggestions[kind];
  const index = list.findIndex((s) => s.id === id);
  if (index === -1) return null;
  const { domainId } = list[index];
  return list.slice(index + 1).find((s) => s.domainId === domainId)?.id ?? null;
}

/** 사례의 출발점 경험이 없을 때 대신 권할 같은 영역의 문제. */
export function firstNewInDomain(
  analysis: Analysis,
  domainId: string,
): NewSuggestion | null {
  return analysis.suggestions.new.find((s) => s.domainId === domainId) ?? null;
}

/**
 * 제안에 적힌 근거 중 블로그 글만, 적힌 순서대로.
 *
 * 공고 근거는 게시본에서 빠졌지만(#281) 예전 산출물을 읽을 때도 공고 제목이
 * 회사 글처럼 보이면 안 됩니다. 목록에 없는 id 는 조용히 건너뜁니다.
 */
export function blogEvidence(analysis: Analysis, ids: string[]): Evidence[] {
  const byId = new Map(analysis.evidence.map((e) => [e.id, e]));
  return ids.flatMap((id) => {
    const found = byId.get(id);
    return found && found.source === "blog" ? [found] : [];
  });
}

/** 상세 페이지의 `generateStaticParams`. 불러오기를 받아 테스트에서 바꿔 끼웁니다. */
export function detailParams(
  combos: { company: string; job: string }[],
  load: (company: string, job: string) => Analysis | null,
  kind: SuggestionKind,
): { company: string; role: string; id: string }[] {
  return combos.flatMap(({ company, job }) =>
    (load(company, job)?.suggestions[kind] ?? []).map((s) => ({
      company,
      role: job,
      id: s.id,
    })),
  );
}

export type DetailQuery = { from?: string; picked?: string; v?: string };

/** 같은 키가 둘 이상 붙은 주소는 무엇을 뜻했는지 알 수 없어 읽지 않습니다. */
export function readDetailQuery(
  raw: Record<string, string | string[] | undefined>,
): DetailQuery {
  const one = (value: string | string[] | undefined) =>
    typeof value === "string" ? value : undefined;
  return { from: one(raw.from), picked: one(raw.picked), v: one(raw.v) };
}

/**
 * `/me` 카드에서 상세로 갈 때 붙이는 쿼리.
 *
 * `/me` 는 담은 것을 주소에만 둡니다(`roadmap-picks.ts`). 상세로 넘어갔다가
 * "←" 로 돌아올 때 그 값이 없으면 담아 둔 것을 말없이 잃습니다(#185 와 같은
 * 규칙). 담은 것이 없으면 빈 `picked=` 를 싣지 않습니다 — 판(`v`)만 남은
 * 주소는 `/me` 가 "다시 골라 주세요" 로 읽습니다.
 */
export function fromMeQuery(picked: string, version: string): string {
  const search = new URLSearchParams({ from: "me" });
  if (picked && version) {
    search.set("picked", picked);
    search.set("v", version);
  }
  return `?${search.toString()}`;
}

/** 상세에서 상세로 옮겨 갈 때 `/me` 로 돌아갈 값을 이어 싣습니다. */
export function carryQuery(query: DetailQuery): string {
  return query.from === "me"
    ? fromMeQuery(query.picked ?? "", query.v ?? "")
    : "";
}

/** "←" 링크. `/me` 에서 왔으면 담은 것을 들고 `/me` 로 돌아갑니다. */
export function detailBack(
  company: string,
  role: string,
  query: DetailQuery,
): { href: string; label: string } {
  if (query.from === "me") {
    const search = new URLSearchParams();
    if (query.picked && query.v) {
      search.set("picked", query.picked);
      search.set("v", query.v);
    }
    const tail = search.toString();
    return {
      href: `${routes.companyResultForMe(company, role)}${tail ? `?${tail}` : ""}`,
      label: "내 경험 기준으로",
    };
  }
  return { href: routes.companyResult(company, role), label: "전체 제안으로" };
}

/**
 * 상세 주소에서 그 조합의 결과 주소를 꺼냅니다. `not-found` 는 params 를 받지
 * 못해서 404 화면이 주소창에서 돌아갈 곳을 찾습니다.
 */
export function resultPathOf(pathname: string): string | null {
  const match = pathname.match(
    /^(\/companies\/[^/]+\/[^/]+)\/(?:problems|cases)\/[^/]+\/?$/,
  );
  return match ? match[1] : null;
}
```

- [ ] **Step 5: 통과 확인**

Run: `npx vitest run src/lib/suggestion-detail.test.ts`
Expected: PASS (전부)

- [ ] **Step 6: 실제 게시본 대조 테스트 작성**

`src/lib/suggestion-detail-data.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { getAnalysis, listCombinations } from "@/lib/data";
import { detailParams } from "./suggestion-detail";

/**
 * 게시된 제안이 모두 상세 페이지를 하나씩 갖는지 봅니다. 정적 경로가 빠지면
 * 카드의 "자세히 보기" 가 404 로 갑니다.
 */
describe("게시본의 상세 페이지 경로", () => {
  const combos = listCombinations();
  const problems = detailParams(combos, getAnalysis, "new");
  const cases = detailParams(combos, getAnalysis, "deepen");

  it("모든 제안이 자기 종류의 경로를 정확히 하나씩 갖는다", () => {
    let newCount = 0;
    let deepenCount = 0;
    for (const { company, job } of combos) {
      const analysis = getAnalysis(company, job);
      newCount += analysis?.suggestions.new.length ?? 0;
      deepenCount += analysis?.suggestions.deepen.length ?? 0;
    }
    expect(problems).toHaveLength(newCount);
    expect(cases).toHaveLength(deepenCount);
  });

  it("한 조합 안에서 경로가 겹치지 않는다", () => {
    const keys = [...problems, ...cases].map(
      (p) => `${p.company}/${p.role}/${p.id}`,
    );
    expect(new Set(keys).size).toBe(keys.length);
  });
});
```

- [ ] **Step 7: 통과 확인**

Run: `npx vitest run src/lib/suggestion-detail-data.test.ts`
Expected: PASS. 두 번째 테스트가 실패하면 new 와 deepen 이 같은 id 를 쓰는 조합이 있다는 뜻이다 — 멈추고 보고한다(스펙의 "종류별 주소" 전제가 깨진다).

- [ ] **Step 8: 커밋**

```bash
git add src/lib/routes.ts src/lib/suggestion-detail.ts src/lib/suggestion-detail.test.ts src/lib/suggestion-detail-data.test.ts
git commit -m "$(printf 'feat: 제안 상세 페이지의 주소와 찾기 규칙을 둔다 (#254)\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>')"
```

---

### Task 2: 체크 줄과 이슈 줄을 카드 밖으로 꺼낸다

동작은 바꾸지 않는 이동이다. 상세 페이지가 같은 체크 줄과 이슈 버튼을 써야 한다.

**Files:**
- Create: `src/components/result/StepList.tsx`
- Modify: `src/components/result/SuggestionCards.tsx`

**Interfaces:**
- Produces:
  - `StepList({ scope: Scope; id: string; title: string; steps: string[] })` — `"use client"`, `src/components/result/StepList.tsx`
  - `SuggestionIssue({ title: string; from?: string; steps: string[]; evidenceIds: string[]; evidence: Record<string, Evidence>; source: Source; catalogVersion: number })` — `SuggestionCards.tsx` 에서 export (지금의 `CardIssue` 이름만 바꿈)
  - `Source` 타입은 지금처럼 `SuggestionCards.tsx` 에서 export

- [ ] **Step 1: `StepList` 를 새 파일로 옮긴다**

`SuggestionCards.tsx` 의 `StepList` 함수 **위 주석부터 함수 끝까지**(지금 약 l.55–125, "체크는 담아 두는 것이지 완료 표시가 아닙니다" 주석 포함)를 잘라 `src/components/result/StepList.tsx` 에 붙이고, 함수 앞에 `export` 를 붙인다. 파일 머리:

```tsx
"use client";

import { useId } from "react";
import { CheckMark } from "@/components/ui/CheckMark";
import { cn } from "@/lib/cn";
import { isPicked, togglePick, usePicks } from "@/lib/suggestion-picks";
import type { Scope } from "@/lib/picks-scope";
```

- [ ] **Step 2: `SuggestionCards.tsx` 정리**

- `import { StepList } from "@/components/result/StepList";` 추가.
- 더 이상 쓰지 않는 import 제거: `useId`, `CheckMark`, `isPicked`, `togglePick` (단 `usePicks` 는 카드 테두리에 계속 쓰므로 남긴다).
- `function CardIssue(` 를 `export function SuggestionIssue(` 로 바꾸고, 파일 안의 `<CardIssue` 두 곳을 `<SuggestionIssue` 로 바꾼다.

- [ ] **Step 3: 확인**

Run: `npx tsc --noEmit && npm run lint && npx vitest run`
Expected: 타입 에러 0, lint 에러 0, 테스트 전부 PASS

- [ ] **Step 4: 커밋**

```bash
git add src/components/result/StepList.tsx src/components/result/SuggestionCards.tsx
git commit -m "$(printf 'refactor: 체크 줄과 이슈 줄을 카드 밖에서도 쓰게 꺼낸다 (#254)\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>')"
```

---

### Task 3: 공통 틀과 "직접 풀어볼 문제" 페이지

**Files:**
- Create: `src/components/detail/DetailSection.tsx`, `src/components/detail/EvidenceList.tsx`, `src/components/detail/PrereqExperience.tsx`, `src/components/detail/DetailNotFound.tsx`, `src/components/detail/DetailShell.tsx`
- Create: `src/app/companies/[company]/[role]/problems/[id]/page.tsx`, `src/app/companies/[company]/[role]/problems/[id]/not-found.tsx`

**Interfaces:**
- Consumes: Task 1 의 `findNew`, `nextInDomain`, `blogEvidence`, `detailParams`, `readDetailQuery`, `carryQuery`, `detailBack`, `resultPathOf`, `routes.companyProblem`; Task 2 의 `StepList`, `SuggestionIssue`, `Source`
- Produces (Task 4 가 그대로 씀):
  - `DetailSection({ title: string; caption?: string; children: ReactNode })`
  - `EvidenceList({ items: Evidence[] })`
  - `PrereqExperience({ itemIds: string[]; itemLabels: Record<string, string>; catalogVersion: number; experienceHref: string; fallback?: { title: string; href: string } })`
  - `DetailNotFound()` — 기본 export 아님, named
  - `DetailShell({ companyName: string; jobName: string; command: string; chip?: string; heading: ReactNode; back: { href: string; label: string }; next?: { href: string; label: string }; children: ReactNode })`
  - `itemLabelsOf(catalog: ExperienceCatalog): Record<string, string>` — `DetailShell.tsx` 에서 export

- [ ] **Step 1: `DetailSection`**

`src/components/detail/DetailSection.tsx`:

```tsx
import type { ReactNode } from "react";

/**
 * 상세 페이지의 절 하나. 결과 화면의 묶음 제목(`GroupTitle`)과 같은 머리를
 * 씁니다 — 카드에서 넘어온 사람이 같은 제품 안이라고 읽어야 합니다.
 *
 * 나중에 생성할 필드(완료 조건·힌트, 회사가 푼 순서)는 이 절을 하나 더
 * 끼우는 것으로 들어옵니다. 지금은 그 자리를 비워 두지 않습니다 — 빈 칸은
 * "준비 중" 이라고 말하는 것과 같고, 언제 채워질지 약속할 수 없습니다.
 */
export function DetailSection({
  title,
  caption,
  children,
}: {
  title: string;
  caption?: string;
  children: ReactNode;
}) {
  return (
    <section className="flex max-w-3xl flex-col gap-3.5">
      <div className="flex flex-wrap items-baseline gap-3 border-b border-line-strong pb-2.5">
        <h2 className="text-h2 font-semibold text-ink">{title}</h2>
        {caption && (
          <span className="text-caption text-ink-muted">{caption}</span>
        )}
      </div>
      {children}
    </section>
  );
}
```

- [ ] **Step 2: `EvidenceList`**

`src/components/detail/EvidenceList.tsx`:

```tsx
import type { Evidence } from "@/types/data";
import { ExternalIcon } from "@/components/ui/icons";

/**
 * 근거 글을 펼친 채로 보여 줍니다. 카드에서는 접어 두었지만(`EvidenceLinks`)
 * 상세 페이지는 "이 제안이 어디서 왔나" 를 보러 온 자리라 접지 않습니다.
 *
 * 본문은 싣지 않습니다(`types/data.ts` 의 `Evidence`). 제목·발행 연월·원문
 * 링크까지입니다. 발행일이 빈 글은 연월을 생략합니다.
 */
export function EvidenceList({ items }: { items: Evidence[] }) {
  return (
    <ul className="flex flex-col gap-2.5">
      {items.map((item) => (
        <li key={item.id} className="flex flex-col gap-0.5">
          <a
            href={item.url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-start gap-1.5 text-body-sm"
          >
            {item.title}
            <ExternalIcon size={12} strokeWidth={1.5} className="mt-1 shrink-0" />
          </a>
          {item.publishedAt && (
            <span className="font-mono text-meta text-ink-muted tabular-nums">
              {item.publishedAt.slice(0, 7).replace("-", ".")}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
```

- [ ] **Step 3: `PrereqExperience`**

`src/components/detail/PrereqExperience.tsx`:

```tsx
"use client";

import Link from "next/link";
import { useExperience } from "@/lib/experience-store";
import { cn } from "@/lib/cn";

/**
 * 이 제안을 시작하려면 있어야 하는 경험과 내 경험을 대조합니다.
 *
 * 경험은 브라우저에만 있어서 이 칸만 클라이언트에서 그립니다. 경험을 안
 * 넣었으면 대조하지 않습니다 — 전부 "아직 없음" 으로 그리면 사실이 아닌
 * 말을 하게 됩니다. 대신 넣으러 가는 링크를 둡니다.
 *
 * `fallback` 은 사례 페이지가 씁니다. 사례는 출발점 경험이 있어야 성립하므로
 * (`DeepenSuggestion.fromItemIds`), 모자라면 같은 영역의 문제 한 장을 권합니다.
 */
export function PrereqExperience({
  itemIds,
  itemLabels,
  catalogVersion,
  experienceHref,
  fallback,
}: {
  itemIds: string[];
  itemLabels: Record<string, string>;
  catalogVersion: number;
  experienceHref: string;
  fallback?: { title: string; href: string };
}) {
  const input = useExperience(catalogVersion);
  const hasInput = !!input && input.itemIds.length > 0;
  const chosen = new Set(input?.itemIds ?? []);
  const missing = itemIds.filter((id) => !chosen.has(id));

  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-1.5">
        {itemIds.map((id) => {
          const have = hasInput && chosen.has(id);
          return (
            <li key={id} className="flex items-start gap-2 text-body-sm">
              {hasInput && (
                <span
                  aria-hidden="true"
                  className={cn("font-mono", have ? "text-accent" : "text-ink-muted")}
                >
                  {have ? "✓" : "○"}
                </span>
              )}
              <span className={have ? "text-ink" : "text-ink-soft"}>
                {itemLabels[id] ?? id}
                {hasInput && (
                  <span className="text-ink-muted">
                    {have ? " · 해 봤어요" : " · 아직 없어요"}
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ul>

      {!hasInput && (
        <Link href={experienceHref} className="self-start text-body-sm font-medium">
          내 경험 넣고 비교하기 →
        </Link>
      )}

      {hasInput && missing.length > 0 && fallback && (
        <p className="text-body-sm break-keep text-ink-soft">
          이 사례는 위 경험이 있을 때 성립해요. 먼저{" "}
          <Link href={fallback.href}>{fallback.title}</Link> 부터 만들어 보세요.
        </p>
      )}
    </div>
  );
}
```

- [ ] **Step 4: `DetailNotFound`**

`src/components/detail/DetailNotFound.tsx`:

```tsx
"use client";

import { usePathname } from "next/navigation";
import { resultPathOf } from "@/lib/suggestion-detail";
import { routes } from "@/lib/routes";
import { ButtonLink } from "@/components/ui/Button";
import { Empty } from "@/components/ui/state/Empty";
import { PageWidth } from "@/components/ui/PageWidth";
import { AppHeader } from "@/components/ui/AppHeader";

/**
 * 상세 페이지 404. 제안이 다시 만들어지면 옛 id 는 사라집니다(내용 해시라
 * 다른 제안을 가리키지는 않습니다). 링크를 받아 온 사람이 그 회사 결과로
 * 돌아갈 수 있어야 합니다. `not-found` 는 params 를 못 받아 주소창에서 찾습니다.
 */
export function DetailNotFound() {
  const back = resultPathOf(usePathname() ?? "") ?? routes.companies;
  return (
    <>
      <AppHeader />
      <main className="grow py-12 lg:py-14">
        <PageWidth className="flex max-w-3xl flex-col gap-4">
          <Empty
            title="이 프로젝트를 찾을 수 없어요"
            description="제안이 새로 만들어지면서 주소가 바뀌었을 수 있어요. 이 회사의 전체 제안에서 다시 골라 주세요."
          />
          <ButtonLink href={back} className="self-start">
            전체 제안 보기
          </ButtonLink>
        </PageWidth>
      </main>
    </>
  );
}
```

- [ ] **Step 5: `DetailShell`**

`src/components/detail/DetailShell.tsx`:

```tsx
import type { ReactNode } from "react";
import type { ExperienceCatalog } from "@/types/data";
import { AppHeader } from "@/components/ui/AppHeader";
import { PageWidth } from "@/components/ui/PageWidth";
import { CommandLine } from "@/components/ui/CommandLine";
import { Chip } from "@/components/ui/Chip";
import { ButtonLink } from "@/components/ui/Button";
import { StepNav } from "@/components/ui/StepNav";
import { DataSourceNote } from "@/components/ui/DataSourceNote";
import { ArrowLeftIcon, ArrowRightIcon } from "@/components/ui/icons";
import { dataSource } from "@/lib/data";

/**
 * 두 상세 페이지의 공통 틀. 머리글·제목 블록·하단 이동·출처 줄이 같고, 그
 * 사이 절의 **순서**만 페이지마다 다릅니다(문제는 "내가 만들 것", 사례는
 * "회사가 한 일" 이 먼저).
 *
 * 세로 리듬은 결과 화면과 같습니다 — 제목 블록 안 gap-3, 블록 사이 gap-11.
 */
export function DetailShell({
  companyName,
  jobName,
  command,
  chip,
  heading,
  back,
  next,
  children,
}: {
  companyName: string;
  jobName: string;
  command: string;
  chip?: string;
  heading: ReactNode;
  back: { href: string; label: string };
  next?: { href: string; label: string };
  children: ReactNode;
}) {
  return (
    <>
      <AppHeader
        right={
          <span className="text-body-sm text-ink-soft">
            {companyName} · {jobName}
          </span>
        }
      />
      <main className="grow py-12 lg:py-14">
        <PageWidth className="flex flex-col gap-11">
          <div className="flex max-w-3xl flex-col gap-3">
            <CommandLine>{command}</CommandLine>
            {chip && (
              <div>
                <Chip>{chip}</Chip>
              </div>
            )}
            {heading}
          </div>

          {children}

          <StepNav
            align={next ? "between" : "end"}
            back={
              <ButtonLink variant="secondary" href={back.href}>
                <ArrowLeftIcon size={14} strokeWidth={1.7} />
                {back.label}
              </ButtonLink>
            }
            next={
              next && (
                <ButtonLink variant="secondary" href={next.href}>
                  {next.label}
                  <ArrowRightIcon size={16} />
                </ButtonLink>
              )
            }
          />
        </PageWidth>
      </main>
      <footer className="mt-auto">
        <DataSourceNote source={dataSource()} />
      </footer>
    </>
  );
}

/** 경험 항목 id → 이름. Map 은 서버 경계를 못 넘어 평범한 객체로 만듭니다. */
export function itemLabelsOf(catalog: ExperienceCatalog): Record<string, string> {
  return Object.fromEntries(
    catalog.groups.flatMap((group) =>
      group.items.map((item) => [item.id, item.label]),
    ),
  );
}
```

- [ ] **Step 6: 문제 페이지와 404**

`src/app/companies/[company]/[role]/problems/[id]/not-found.tsx`:

```tsx
import { DetailNotFound } from "@/components/detail/DetailNotFound";

export default function NotFound() {
  return <DetailNotFound />;
}
```

`src/app/companies/[company]/[role]/problems/[id]/page.tsx`:

```tsx
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getAnalysis, getExperienceCatalog, listCombinations } from "@/lib/data";
import { routes } from "@/lib/routes";
import { scopeOf } from "@/lib/picks-scope";
import {
  blogEvidence,
  carryQuery,
  detailBack,
  detailParams,
  findNew,
  nextInDomain,
  readDetailQuery,
} from "@/lib/suggestion-detail";
import { DetailShell, itemLabelsOf } from "@/components/detail/DetailShell";
import { DetailSection } from "@/components/detail/DetailSection";
import { EvidenceList } from "@/components/detail/EvidenceList";
import { PrereqExperience } from "@/components/detail/PrereqExperience";
import { StepList } from "@/components/result/StepList";
import { SuggestionIssue } from "@/components/result/SuggestionCards";

type Props = {
  params: Promise<{ company: string; role: string; id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/* `dynamicParams` 를 끄지 않습니다. 끄면 재생성으로 사라진 id 가 이 폴더의
   `not-found` 가 아니라 앱 기본 404 로 가서, 그 회사 결과로 돌아갈 링크가
   없어집니다. 모르는 id 는 아래 `notFound()` 가 받습니다. */
export function generateStaticParams() {
  return detailParams(listCombinations(), getAnalysis, "new");
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { company, role, id } = await params;
  const analysis = getAnalysis(company, role);
  const suggestion = analysis && findNew(analysis, id);
  if (!analysis || !suggestion) return { title: "직접 풀어볼 문제" };
  return { title: `${suggestion.title} · ${analysis.company.name}` };
}

export default async function ProblemPage({ params, searchParams }: Props) {
  const { company, role, id } = await params;
  const query = readDetailQuery(await searchParams);
  const analysis = getAnalysis(company, role);
  if (!analysis) notFound();
  const suggestion = findNew(analysis, id);
  if (!suggestion) notFound();

  const catalog = getExperienceCatalog();
  const links = blogEvidence(analysis, suggestion.evidenceIds);
  const domain = analysis.domains.find((d) => d.id === suggestion.domainId);
  const nextId = nextInDomain(analysis, "new", id);
  const evidence = Object.fromEntries(analysis.evidence.map((e) => [e.id, e]));

  return (
    <DetailShell
      companyName={analysis.company.name}
      jobName={analysis.job.name}
      command={`refactor problem ${id}`}
      chip={domain?.label}
      heading={
        <h1 className="text-display font-semibold text-balance">
          {suggestion.title}
        </h1>
      }
      back={detailBack(company, role, query)}
      next={
        nextId
          ? {
              href: `${routes.companyProblem(company, role, nextId)}${carryQuery(query)}`,
              label: "같은 영역 다른 문제",
            }
          : undefined
      }
    >
      <DetailSection title="무엇을 만드나">
        <p className="text-body text-pretty break-keep text-ink-soft">
          {suggestion.body}
        </p>
      </DetailSection>

      <DetailSection title="시작하려면 필요한 경험">
        <PrereqExperience
          itemIds={suggestion.coversItemIds}
          itemLabels={itemLabelsOf(catalog)}
          catalogVersion={catalog.version}
          experienceHref={routes.companyExperience(company, role)}
        />
      </DetailSection>

      <DetailSection
        title="해볼 것"
        caption="체크하면 전체 제안 화면의 체크리스트에 담겨요"
      >
        <StepList
          scope={scopeOf(company, role)}
          id={suggestion.id}
          title={suggestion.title}
          steps={suggestion.steps}
        />
      </DetailSection>

      {links.length > 0 && (
        <DetailSection title="이 문제가 나온 회사 글">
          <EvidenceList items={links} />
        </DetailSection>
      )}

      <div className="max-w-3xl">
        <SuggestionIssue
          title={suggestion.title}
          steps={suggestion.steps}
          evidenceIds={suggestion.evidenceIds}
          evidence={evidence}
          source={{
            companyName: analysis.company.name,
            jobName: analysis.job.name,
            url: routes.companyProblem(company, role, id),
          }}
          catalogVersion={catalog.version}
        />
      </div>
    </DetailShell>
  );
}
```

- [ ] **Step 7: 타입·린트·빌드·눈으로 확인**

Run: `npx tsc --noEmit && npm run lint && npm run build`
Expected: 에러 0. 빌드 로그 경로 목록에 `/companies/[company]/[role]/problems/[id]` 가 있다.

`npm run start` 로 띄운 뒤(기본 3000번) 아래를 확인한다. 실제 id 는 `python3 -c "import json;d=json.load(open('../../data/published/afinit/backend.json'));print(d['suggestions']['new'][0]['id'], d['suggestions']['deepen'][0]['id'])"` 로 얻는다.

1. `/companies/afinit/backend/problems/{new id}` — 제목·영역 칩·"무엇을 만드나"(body)·필요한 경험·해볼 것·회사 글·이슈 버튼·"← 전체 제안으로" 가 보인다.
2. 경험을 넣지 않은 브라우저에서 필요한 경험 칸에 ✓/○ 없이 이름만 있고 "내 경험 넣고 비교하기 →" 가 보인다.
3. `/companies/afinit/backend/problems/{deepen id}` 와 `/companies/afinit/backend/problems/sg-gone` — "이 프로젝트를 찾을 수 없어요" 와 "전체 제안 보기"(→ `/companies/afinit/backend`)가 보인다.
4. `?from=me&picked=x&v=1` 을 붙여 열면 "← 내 경험 기준으로" 가 `/companies/afinit/backend/me?picked=x&v=1` 로 간다.
5. 해볼 것 한 줄 체크 → "← 전체 제안으로" 로 이동 → 같은 카드의 같은 줄이 체크돼 있고 아래 체크리스트에 담겨 있다.

3번에서 앱 기본 404 가 나오면 `dynamicParams` 가 꺼져 있거나 `not-found.tsx` 위치가 틀린 것이다 — 고친 뒤 다시 확인한다.

- [ ] **Step 8: 커밋**

```bash
git add src/components/detail "src/app/companies/[company]/[role]/problems"
git commit -m "$(printf 'feat: 직접 풀어볼 문제 상세 페이지를 만든다 (#254)\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>')"
```

---

### Task 4: "따라 해 볼 사례" 페이지

**Files:**
- Create: `src/app/companies/[company]/[role]/cases/[id]/page.tsx`, `src/app/companies/[company]/[role]/cases/[id]/not-found.tsx`

**Interfaces:**
- Consumes: Task 1 의 `findDeepen`, `firstNewInDomain`, `nextInDomain`, `blogEvidence`, `detailParams`, `readDetailQuery`, `carryQuery`, `detailBack`, `routes.companyCase`, `routes.companyProblem`; Task 3 의 `DetailShell`, `itemLabelsOf`, `DetailSection`, `EvidenceList`, `PrereqExperience`, `DetailNotFound`; Task 2 의 `StepList`, `SuggestionIssue`

- [ ] **Step 1: 404 연결**

`src/app/companies/[company]/[role]/cases/[id]/not-found.tsx`:

```tsx
import { DetailNotFound } from "@/components/detail/DetailNotFound";

export default function NotFound() {
  return <DetailNotFound />;
}
```

- [ ] **Step 2: 사례 페이지**

`src/app/companies/[company]/[role]/cases/[id]/page.tsx`:

```tsx
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getAnalysis, getExperienceCatalog, listCombinations } from "@/lib/data";
import { routes } from "@/lib/routes";
import { scopeOf } from "@/lib/picks-scope";
import {
  blogEvidence,
  carryQuery,
  detailBack,
  detailParams,
  findDeepen,
  firstNewInDomain,
  nextInDomain,
  readDetailQuery,
} from "@/lib/suggestion-detail";
import { DetailShell, itemLabelsOf } from "@/components/detail/DetailShell";
import { DetailSection } from "@/components/detail/DetailSection";
import { EvidenceList } from "@/components/detail/EvidenceList";
import { PrereqExperience } from "@/components/detail/PrereqExperience";
import { StepList } from "@/components/result/StepList";
import { SuggestionIssue } from "@/components/result/SuggestionCards";

type Props = {
  params: Promise<{ company: string; role: string; id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/* `dynamicParams` 를 끄지 않는 이유는 문제 페이지와 같습니다 — 사라진 id 가
   이 폴더의 `not-found` 로 와야 돌아갈 링크가 있습니다. */
export function generateStaticParams() {
  return detailParams(listCombinations(), getAnalysis, "deepen");
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { company, role, id } = await params;
  const analysis = getAnalysis(company, role);
  const suggestion = analysis && findDeepen(analysis, id);
  if (!analysis || !suggestion) return { title: "따라 해 볼 사례" };
  return { title: `${suggestion.to} · ${analysis.company.name}` };
}

export default async function CasePage({ params, searchParams }: Props) {
  const { company, role, id } = await params;
  const query = readDetailQuery(await searchParams);
  const analysis = getAnalysis(company, role);
  if (!analysis) notFound();
  const suggestion = findDeepen(analysis, id);
  if (!suggestion) notFound();

  const catalog = getExperienceCatalog();
  const links = blogEvidence(analysis, suggestion.evidenceIds);
  const domain = analysis.domains.find((d) => d.id === suggestion.domainId);
  const nextId = nextInDomain(analysis, "deepen", id);
  const starter = firstNewInDomain(analysis, suggestion.domainId);
  const evidence = Object.fromEntries(analysis.evidence.map((e) => [e.id, e]));
  const carry = carryQuery(query);

  return (
    <DetailShell
      companyName={analysis.company.name}
      jobName={analysis.job.name}
      command={`refactor case ${id}`}
      chip={domain?.label}
      heading={
        /* 카드의 `FromTo` 와 같은 위계입니다 — "…해 봤다면" 은 작게, 그다음
           어디까지 갈지가 제목입니다. */
        <div className="flex flex-col gap-1">
          <p className="text-body text-ink-muted">{suggestion.from}</p>
          <h1 className="text-display font-semibold text-balance">
            {suggestion.to}
          </h1>
        </div>
      }
      back={detailBack(company, role, query)}
      next={
        nextId
          ? {
              href: `${routes.companyCase(company, role, nextId)}${carry}`,
              label: "같은 영역 다른 사례",
            }
          : undefined
      }
    >
      {/* 사례는 회사가 한 일을 따라가는 것이라 근거 글이 맨 위입니다. 원문을
          먼저 읽어야 아래 단계가 무엇을 재현하는지 보입니다. */}
      {links.length > 0 && (
        <DetailSection
          title="회사가 실제로 한 일"
          caption="원문을 먼저 읽고 아래를 따라 해 보세요"
        >
          <EvidenceList items={links} />
        </DetailSection>
      )}

      <DetailSection title="왜 해 보나">
        <p className="text-body text-pretty break-keep text-ink-soft">
          {suggestion.body}
        </p>
      </DetailSection>

      <DetailSection title="출발점">
        <PrereqExperience
          itemIds={suggestion.fromItemIds}
          itemLabels={itemLabelsOf(catalog)}
          catalogVersion={catalog.version}
          experienceHref={routes.companyExperience(company, role)}
          fallback={
            starter
              ? {
                  title: starter.title,
                  href: `${routes.companyProblem(company, role, starter.id)}${carry}`,
                }
              : undefined
          }
        />
      </DetailSection>

      <DetailSection
        title="따라 하기"
        caption="체크하면 전체 제안 화면의 체크리스트에 담겨요"
      >
        <StepList
          scope={scopeOf(company, role)}
          id={suggestion.id}
          title={suggestion.to}
          steps={suggestion.steps}
        />
      </DetailSection>

      <div className="max-w-3xl">
        <SuggestionIssue
          title={suggestion.to}
          from={suggestion.from}
          steps={suggestion.steps}
          evidenceIds={suggestion.evidenceIds}
          evidence={evidence}
          source={{
            companyName: analysis.company.name,
            jobName: analysis.job.name,
            url: routes.companyCase(company, role, id),
          }}
          catalogVersion={catalog.version}
        />
      </div>
    </DetailShell>
  );
}
```

`StepList` 의 `title` 은 결과 화면 `DeepenSuggestions` 와 같은 `s.to` 다 — 같아야 같은 바구니 항목으로 담긴다.

- [ ] **Step 3: 타입·린트·빌드·눈으로 확인**

Run: `npx tsc --noEmit && npm run lint && npm run build`
Expected: 에러 0. 경로 목록에 `/companies/[company]/[role]/cases/[id]` 가 있다.

`npm run start` 후:
1. `/companies/afinit/backend/cases/{deepen id}` — from(작게)·to(제목)·"회사가 실제로 한 일"이 맨 위·왜 해 보나·출발점·따라 하기·이슈 버튼이 보인다.
2. 경험 입력에서 출발점 경험을 **빼고** 저장한 뒤 다시 열면 "이 사례는 위 경험이 있을 때 성립해요. 먼저 … 부터" 와 같은 영역 문제 링크가 보이고, 누르면 `/problems/…` 로 간다.
3. `/companies/afinit/backend/cases/{new id}` — 상세 404 가 보인다.

- [ ] **Step 4: 커밋**

```bash
git add "src/app/companies/[company]/[role]/cases"
git commit -m "$(printf 'feat: 따라 해 볼 사례 상세 페이지를 만든다 (#254)\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>')"
```

---

### Task 5: 결과 화면과 `/me` 카드에 "자세히 보기"

**Files:**
- Modify: `src/components/result/SuggestionCards.tsx`
- Modify: `src/app/companies/[company]/[role]/page.tsx` (약 l.296–321, `NewSuggestions`·`DeepenSuggestions` 호출부)
- Modify: `src/app/companies/[company]/[role]/me/MyStages.tsx` (`Item` 타입 l.115, `items` 만드는 곳, `renderRows`, `SuggestionRow`)

**Interfaces:**
- Consumes: Task 1 의 `routes.suggestionDetail`, `fromMeQuery`
- Produces:
  - `NewSuggestions`·`DeepenSuggestions` 에 필수 prop `company: string; role: string` 추가
  - `DetailLink({ href: string })` — `SuggestionCards.tsx` 에서 export
  - `MyStages` 의 `Item` 에 `kind: SuggestionKind` 추가, `SuggestionRow` 에 `detailHref: string` prop 추가

- [ ] **Step 1: `DetailLink` 와 결과 카드**

`SuggestionCards.tsx` 에 import 추가:

```tsx
import Link from "next/link";
import { ArrowRightIcon } from "@/components/ui/icons";   // 기존 icons import 줄에 합친다
import { routes } from "@/lib/routes";
```

`CardFooter` 위에 추가:

```tsx
/**
 * 카드 한 장을 상세 페이지로 펼치는 링크(#254). 카드에는 제안 설명(`body`)과
 * 전제 경험이 들어갈 자리가 없어서, 고른 것을 가지고 "그래서 무엇부터" 를
 * 보려면 한 장을 따로 열어야 합니다.
 *
 * 옮겨 가는 것이라 강조색입니다(기본 링크 색). 체크와 무관하게 늘 보입니다 —
 * 담기 바구니를 읽지도 쓰지도 않습니다.
 */
export function DetailLink({ href }: { href: string }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-1.5 text-body-sm font-medium"
    >
      자세히 보기
      <ArrowRightIcon size={14} />
    </Link>
  );
}
```

`NewSuggestions` 와 `DeepenSuggestions` 의 props 타입과 구조 분해에 `company: string; role: string;` 을 추가하고, 각 카드의 `CardFooter issue={…}` 를 아래처럼 감싼다(`NewSuggestions` 는 `"new"`, `DeepenSuggestions` 는 `"deepen"`):

```tsx
              issue={
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <DetailLink
                    href={routes.suggestionDetail("new", company, role, s.id)}
                  />
                  <SuggestionIssue
                    title={s.title}
                    steps={s.steps}
                    evidenceIds={s.evidenceIds}
                    evidence={evidence}
                    source={source}
                    catalogVersion={catalogVersion}
                  />
                </div>
              }
```

(`DeepenSuggestions` 쪽 `SuggestionIssue` 는 지금처럼 `title={s.to}`·`from={s.from}` 을 유지한다.)

- [ ] **Step 2: 결과 페이지에서 넘기기**

`src/app/companies/[company]/[role]/page.tsx` 의 `<NewSuggestions` 와 `<DeepenSuggestions` 에 각각 `company={company}` `role={role}` 를 추가한다.

- [ ] **Step 3: `/me` 카드**

`MyStages.tsx`:

- import 추가: `import type { SuggestionKind } from "@/lib/suggestion-detail";`, `import { fromMeQuery } from "@/lib/suggestion-detail";`, `import { DetailLink } from "@/components/result/SuggestionCards";`, `routes` 가 import 돼 있지 않으면 `import { routes } from "@/lib/routes";`.
- `type Item` 에 `kind: SuggestionKind;` 추가.
- `items` 배열: new 쪽 객체에 `kind: "new" as const,`, deepen 쪽 객체에 `kind: "deepen" as const,` 추가.
- `SuggestionRow` props 에 `detailHref: string` 추가, `{issue}` 바로 앞에 `<DetailLink href={detailHref} />` 를 넣는다(같은 `flex-wrap` 줄 안).
- `renderRows` 안 `<SuggestionRow` 에 추가:

```tsx
          detailHref={`${routes.suggestionDetail(
            item.kind,
            analysis.company.slug,
            analysis.job.slug,
            item.id,
          )}${fromMeQuery([...picks.picked].join(","), dataVersion)}`}
```

`dataVersion` 은 `/me` 가 주소의 `v` 로 쓰는 값과 같다(`roadmap-picks.ts` 의 `write`). `RoadmapExport` 의 `PickedItem` 으로 넘기는 매핑은 `kind` 를 쓰지 않으므로 손대지 않는다.

- [ ] **Step 4: 전체 확인**

Run: `npx tsc --noEmit && npm run lint && npx vitest run && npm run build`
Expected: 에러 0, 테스트 전부 PASS, 빌드 성공

`npm run start` 후:
1. `/companies/afinit/backend` — "직접 풀어 볼 문제" 카드의 "자세히 보기" → `/problems/…`, "따라 해 볼 사례" 카드의 것 → `/cases/…`.
2. 경험을 넣고 `/companies/afinit/backend/me` 에서 카드 두 장 "로드맵에 담기" → 다른 카드 "자세히 보기" → 주소에 `from=me&picked=…&v=…` → "← 내 경험 기준으로" → 담은 두 장이 그대로 담겨 있다.
3. `/me` 에서 아무것도 안 담고 "자세히 보기" → 주소가 `?from=me` 로 끝나고, 돌아가면 "다시 골라 주세요" 문구가 **없다**.

- [ ] **Step 5: 커밋**

```bash
git add src/components/result/SuggestionCards.tsx "src/app/companies/[company]/[role]/page.tsx" "src/app/companies/[company]/[role]/me/MyStages.tsx"
git commit -m "$(printf 'feat: 결과 화면과 /me 카드에서 상세 페이지로 이어지게 한다 (#254)\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>')"
```

---

## 이 계획 밖 (spec 의 후속 이슈)

- 체크한 것 모아 보기(`/problems?ids=…`) — #193 이후
- 파이프라인 생성 필드(완료 조건·힌트, 회사가 푼 순서)
- #255 시각화 연결
