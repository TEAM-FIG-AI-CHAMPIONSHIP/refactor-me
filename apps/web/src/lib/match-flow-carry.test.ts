import { describe, expect, it } from "vitest";
import {
  carriedFromFlow,
  carryRepositoryAnalyses,
  type MatchFlow,
} from "@/lib/match-flow-store";
import type { RepositoryAnalysis } from "@/lib/repository-analysis/browser";
import { currentAnalysisVersions } from "@/lib/repository-analysis/versions";

/**
 * 다음 단계로 넘어갈 때 세션에 남은 분석을 흘리지 않는지 보는 자입니다(#199).
 *
 * 보여 주는 쪽에는 폴백이 있고 저장하는 쪽에만 없어서, 저장소 화면에서 뒤로
 * 갔다 오면 "후보 8개를 찾았어요" 를 본 뒤 확인 화면이 비었습니다. 화면을
 * 띄우지 않고도 그 경우를 그대로 재현할 수 있게 순수 함수로 떼어 둡니다.
 */
function analysis(url: string, keywords: string[]): RepositoryAnalysis {
  return {
    url,
    commitSha: "sha",
    roleId: "backend",
    keywords,
    versions: {
      analysisVersion: 1,
      promptVersion: 4,
      catalogVersion: 4,
      selectionVersion: 13,
    },
    candidates: [],
  };
}

const EMPTY = { analyses: {}, repositoryKeywords: {} };

describe("carryRepositoryAnalyses", () => {
  it("이번에 누른 분석은 그대로 담는다", () => {
    const now = analysis("a", ["next"]);

    const { analyses, keywords } = carryRepositoryAnalyses(
      ["a"],
      { a: now },
      EMPTY,
    );

    expect(analyses).toEqual({ a: now });
    expect(keywords).toEqual({ a: ["next"] });
  });

  it("뒤로 갔다 와서 이번에 안 눌렀어도 세션에 남은 분석은 살아남는다", () => {
    /* 이 PR 전에 깨지던 경우입니다. `statuses` 는 화면의 지역 상태라 다시
       들어오면 비어 있고, 그대로 저장하면 세션이 빈 것으로 덮였습니다. */
    const before = analysis("a", ["spring"]);

    const { analyses, keywords } = carryRepositoryAnalyses(
      ["a"],
      {},
      {
        analyses: { a: before },
        repositoryKeywords: { a: ["spring"] },
      },
    );

    expect(analyses).toEqual({ a: before });
    expect(keywords).toEqual({ a: ["spring"] });
  });

  it("저장소를 하나 더 분석해도 먼저 것이 안 사라진다", () => {
    // 두 번째 저장소만 방금 눌렀습니다. 첫 번째는 세션에만 있습니다.
    const first = analysis("a", ["spring"]);
    const second = analysis("b", ["react"]);

    const { analyses } = carryRepositoryAnalyses(
      ["a", "b"],
      { b: second },
      { analyses: { a: first }, repositoryKeywords: { a: ["spring"] } },
    );

    expect(Object.keys(analyses).sort()).toEqual(["a", "b"]);
  });

  it("같은 주소를 다시 분석했으면 이번 것이 이긴다", () => {
    const before = analysis("a", ["spring"]);
    const now = analysis("a", ["spring", "jpa"]);

    const { analyses, keywords } = carryRepositoryAnalyses(
      ["a"],
      { a: now },
      { analyses: { a: before }, repositoryKeywords: { a: ["spring"] } },
    );

    expect(analyses.a).toBe(now);
    expect(keywords).toEqual({ a: ["spring", "jpa"] });
  });

  it("화면에서 지운 주소는 담지 않는다", () => {
    /* 합치지 않고 지금 목록만 담습니다 — 지운 저장소의 분석이 세션에 남으면
       `saveMatchRepositories` 라는 이름과 동작이 어긋납니다. */
    const gone = analysis("a", ["spring"]);

    const { analyses, keywords } = carryRepositoryAnalyses(
      ["b"],
      {},
      {
        analyses: { a: gone },
        repositoryKeywords: { a: ["spring"] },
      },
    );

    expect(analyses).toEqual({});
    expect(keywords).toEqual({});
  });

  it("분석 없이 키워드만 남은 옛 세션은 키워드를 들고 간다", () => {
    const { analyses, keywords } = carryRepositoryAnalyses(
      ["a"],
      {},
      {
        analyses: {},
        repositoryKeywords: { a: ["spring"] },
      },
    );

    expect(analyses).toEqual({});
    expect(keywords).toEqual({ a: ["spring"] });
  });

  it("키워드는 세션에 적힌 것이 아니라 분석에서 다시 뽑는다", () => {
    // 분석과 키워드가 다른 회차 것이 되지 않게 합니다.
    const now = analysis("a", ["spring", "jpa"]);

    const { keywords } = carryRepositoryAnalyses(
      ["a"],
      { a: now },
      {
        analyses: {},
        repositoryKeywords: { a: ["낡은키워드"] },
      },
    );

    expect(keywords).toEqual({ a: ["spring", "jpa"] });
  });
});

/**
 * 세션에서 무엇을 들고 갈지 고르는 쪽(#200 리뷰).
 *
 * 옛 판정은 확인 화면이 버리는데, 그 판정에서 나온 키워드만 남으면 저장소가
 * "아직 안 살펴본" 상태로 보이면서 칩은 붙어 있습니다.
 */
/* 상수를 베껴 적으면 버전이 오를 때 이 자가 조용히 낡습니다. 지금 코드가
   붙이는 값을 그대로 씁니다. */
const CURRENT = currentAnalysisVersions(4);

function flow(
  analyses: RepositoryAnalysis[],
  keywords: Record<string, string[]>,
): MatchFlow {
  return {
    role: "backend",
    returnTo: "/match/backend/result",
    repositories: analyses.map((a) => a.url),
    repositoryKeywords: keywords,
    analyses: Object.fromEntries(analyses.map((a) => [a.url, a])),
  };
}

function withVersions(
  url: string,
  versions: RepositoryAnalysis["versions"],
): RepositoryAnalysis {
  return { ...analysis(url, ["spring"]), versions };
}

describe("carriedFromFlow", () => {
  it("지금 기준의 판정과 그 키워드는 남는다", () => {
    const now = withVersions("a", CURRENT);

    const carried = carriedFromFlow(flow([now], { a: ["spring"] }), 4);

    expect(Object.keys(carried.analyses)).toEqual(["a"]);
    expect(carried.repositoryKeywords).toEqual({ a: ["spring"] });
  });

  it("옛 판정은 키워드까지 같이 버린다", () => {
    /* 판정만 버리면 저장소가 "아직 안 살펴본" 으로 보이는데 칩은 남습니다. */
    const old = withVersions("a", {
      ...CURRENT,
      promptVersion: CURRENT.promptVersion - 1,
    });

    const carried = carriedFromFlow(flow([old], { a: ["spring"] }), 4);

    expect(carried.analyses).toEqual({});
    expect(carried.repositoryKeywords).toEqual({});
  });

  it("분석이 아예 없던 주소의 키워드는 그대로 둔다", () => {
    // 분석 없이 키워드만 남은 옛 세션. 버릴 판정이 애초에 없습니다.
    const carried = carriedFromFlow(flow([], { a: ["spring"] }), 4);

    expect(carried.repositoryKeywords).toEqual({ a: ["spring"] });
  });

  it("카탈로그 판이 다르면 버린다", () => {
    const old = withVersions("a", { ...CURRENT, catalogVersion: 3 });

    expect(carriedFromFlow(flow([old], { a: ["spring"] }), 4).analyses).toEqual(
      {},
    );
  });

  it("흐름이 없으면 빈 것을 준다", () => {
    expect(carriedFromFlow(null, 4)).toEqual({
      analyses: {},
      repositoryKeywords: {},
    });
  });
});
