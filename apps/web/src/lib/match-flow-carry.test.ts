import { describe, expect, it } from "vitest";
import {
  carriedFromFlow,
  carryRepositoryAnalyses,
  releaseDroppedPicks,
  repositoriesToAnalyze,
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
  githubLogin = "",
): MatchFlow {
  return {
    role: "backend",
    returnTo: "/match/backend/result",
    repositories: analyses.map((a) => a.url),
    repositoryKeywords: keywords,
    analyses: Object.fromEntries(analyses.map((a) => [a.url, a])),
    githubLogin,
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

/**
 * 같은 저장소라도 GitHub 아이디마다 고른 파일이 다릅니다(#372). 아이디를 바꾼
 * 사람에게 옛 아이디로 낸 후보를 보여 주면, 서버 캐시 키에 아이디를 넣어 막은
 * 문제가 브라우저 세션에서 되살아납니다.
 */
describe("carriedFromFlow: GitHub 아이디 (#372)", () => {
  const byLogin = (url: string, githubLogin: string | null | undefined) => ({
    ...withVersions(url, CURRENT),
    ...(githubLogin === undefined ? {} : { githubLogin }),
  });

  it("지금 칸의 아이디와 같은 아이디로 낸 분석은 남긴다(대소문자 무시)", () => {
    const carried = carriedFromFlow(
      flow([byLogin("a", "meteorqz6")], { a: ["spring"] }, "meteorqz6"),
      4,
      "MeteorQZ6",
    );

    expect(Object.keys(carried.analyses)).toEqual(["a"]);
  });

  it("아이디를 바꾸면 옛 아이디로 낸 분석은 키워드까지 버린다", () => {
    const carried = carriedFromFlow(
      flow([byLogin("a", "meteorqz6")], { a: ["spring"] }, "meteorqz6"),
      4,
      "DaeunSon",
    );

    expect(carried.analyses).toEqual({});
    expect(carried.repositoryKeywords).toEqual({});
  });

  it("아이디 없이 낸 분석은 아이디를 넣으면 버리고, 비우면 다시 쓴다", () => {
    const withoutLogin = flow([byLogin("a", null)], {});

    expect(carriedFromFlow(withoutLogin, 4, "meteorqz6").analyses).toEqual({});
    expect(Object.keys(carriedFromFlow(withoutLogin, 4, "").analyses)).toEqual(["a"]);
  });

  it("이 칸이 생기기 전에 담긴 분석은 아이디 없이 낸 것으로 본다", () => {
    const legacy = flow([byLogin("a", undefined)], {});

    expect(Object.keys(carriedFromFlow(legacy, 4, "").analyses)).toEqual(["a"]);
    expect(carriedFromFlow(legacy, 4, "meteorqz6").analyses).toEqual({});
  });

  it("아이디를 안 넘기면 흐름에 저장된 아이디를 쓴다", () => {
    /* 저장소 화면이 체크를 풀 때 "고치기 전에 화면에 보였던 분석" 을 이렇게
       꺼냅니다. */
    const saved = flow([byLogin("a", "meteorqz6")], {}, "meteorqz6");

    expect(Object.keys(carriedFromFlow(saved, 4).analyses)).toEqual(["a"]);
  });

  it("버려진 저장소는 다시 분석할 목록에 오른다", () => {
    const carried = carriedFromFlow(
      flow([byLogin("a", "meteorqz6")], {}, "meteorqz6"),
      4,
      "DaeunSon",
    );

    expect(repositoriesToAnalyze(["a"], carried, false)).toEqual(["a"]);
  });
});

/**
 * 이미 본 저장소를 다시 부르지 않는지 보는 자입니다(#204).
 *
 * 모델 비용이 아니라 GitHub 한도를 아끼는 규칙입니다 — 서버 캐시가 맞아도
 * 수집은 이미 끝난 뒤라(캐시 키가 `commitSha` 를 씁니다) 요청 12~13회가
 * 그대로 나갑니다. 미인증 한도가 IP당 시간당 60회입니다.
 */
describe("repositoriesToAnalyze", () => {
  const seen = { analyses: { a: analysis("a", ["spring"]) } };

  it("이미 지금 버전 판정이 있는 주소는 안 부른다", () => {
    expect(repositoriesToAnalyze(["a", "b"], seen, false)).toEqual(["b"]);
  });

  it("`다시 살펴보기` 로 누른 것이면 전부 다시 부른다", () => {
    /* 그 라벨은 분석 뒤 칸을 하나도 안 건드렸을 때만 뜬다. 누른 것은 "같은
       입력으로 새로" 라는 뜻이고, 새 커밋을 볼 수 있는 유일한 자리다. */
    expect(repositoriesToAnalyze(["a", "b"], seen, true)).toEqual(["a", "b"]);
  });

  it("실패한 주소는 따로 챙기지 않아도 다시 불린다", () => {
    /* 실패는 `analyses` 에 담기지 않으므로 저절로 남는다. */
    expect(repositoriesToAnalyze(["a", "실패한주소"], seen, false)).toEqual([
      "실패한주소",
    ]);
  });

  it("옛 버전이라 걸러진 판정은 다시 부른다", () => {
    /* `carriedFromFlow` 가 이미 버전으로 걸러 낸 뒤의 값을 받는다. 그래서
       여기서 버전을 다시 볼 필요가 없다. */
    expect(repositoriesToAnalyze(["a"], { analyses: {} }, false)).toEqual(["a"]);
  });

  it("전부 이미 봤으면 아무것도 안 부른다", () => {
    expect(repositoriesToAnalyze(["a"], seen, false)).toEqual([]);
  });

  it("순서를 바꾸지 않는다", () => {
    expect(repositoriesToAnalyze(["c", "b"], { analyses: {} }, false)).toEqual([
      "c",
      "b",
    ]);
  });
});

describe("releaseDroppedPicks", () => {
  /* 저장소 화면에서 고른 뒤 그 저장소를 지우면, 카드는 사라지는데 체크만
     남았습니다(#309 리뷰). 화면 없이 그 경우를 재현합니다. */
  function found(url: string, ids: string[]): RepositoryAnalysis {
    return {
      ...analysis(url, []),
      candidates: ids.map((experienceId) => ({
        experienceId,
        statement: "",
        confirmationQuestion: "",
        evidenceLevel: "strong_signal" as const,
        evidence: [],
      })),
    };
  }

  const app = found("app", ["write-tests", "error-contract"]);
  const server = found("server", ["write-tests", "container-env"]);

  it("지운 저장소에서만 나온 경험의 체크를 푼다", () => {
    expect(
      releaseDroppedPicks(["container-env"], [app, server], [app]),
    ).toEqual([]);
  });

  it("남은 저장소에서도 나온 경험은 그대로 둔다", () => {
    expect(releaseDroppedPicks(["write-tests"], [app, server], [app])).toEqual([
      "write-tests",
    ]);
  });

  it("저장소 후보가 아니었던 경험(목록에서 직접 고른 것)은 그대로 둔다", () => {
    expect(releaseDroppedPicks(["api-contract"], [app, server], [app])).toEqual(
      ["api-contract"],
    );
  });

  it("다시 살펴봐서 카드가 없어진 경험도 푼다", () => {
    const rerun = found("app", ["write-tests"]);
    expect(
      releaseDroppedPicks(["error-contract", "write-tests"], [app], [rerun]),
    ).toEqual(["write-tests"]);
  });

  it("고른 순서를 바꾸지 않는다", () => {
    expect(
      releaseDroppedPicks(
        ["api-contract", "container-env", "write-tests"],
        [app, server],
        [app],
      ),
    ).toEqual(["api-contract", "write-tests"]);
  });
});
