import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  beginMatchFlow,
  finishMatchFlow,
  matchExit,
  saveMatchRepositories,
  type MatchFlow,
} from "@/lib/match-flow-store";
import { routes } from "@/lib/routes";

/**
 * `/me` 에서 경험을 넣으러 갔다가 그 회사 화면으로 돌아오는 길(#312 리뷰).
 *
 * `beginMatchFlow` 와 `useMatchExit` 의 분기는 #163 에서 한 번 지웠다가 되살린
 * 코드라, 다음에 또 지울 때 바로 걸리도록 고정해 둡니다. 세션 저장소는 이
 * 시험 환경(node)에 없어서 가짜를 끼웁니다.
 */
function fakeSessionStorage() {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  };
}

beforeEach(() => {
  vi.stubGlobal("window", {
    sessionStorage: fakeSessionStorage(),
    addEventListener: () => {},
    removeEventListener: () => {},
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/* 쿼리는 예전에 공유한 링크의 것입니다. 화면은 읽지 않지만 온 주소 그대로
   돌아와야 합니다. */
const ME = "/match/frontend/result/toss?picked=abc&v=20261012";
const REPO = "https://github.com/a/b";

describe("beginMatchFlow → finishMatchFlow", () => {
  it("회사 화면에서 들어오면 경험을 다 넣고 그 주소로 돌아간다 — 쿼리까지", () => {
    beginMatchFlow("frontend", ME);
    expect(finishMatchFlow("frontend").returnTo).toBe(ME);
  });

  it("같은 직무로 진행 중이던 흐름은 저장소와 키워드를 두고 돌아갈 곳만 바꾼다", () => {
    saveMatchRepositories("frontend", [REPO], { [REPO]: ["TypeScript"] });
    beginMatchFlow("frontend", ME);

    const finished = finishMatchFlow("frontend");
    expect(finished.returnTo).toBe(ME);
    expect(finished.repositories).toEqual([REPO]);
    expect(finished.repositoryKeywords).toEqual({ [REPO]: ["TypeScript"] });
  });

  it("다른 직무의 흐름은 이어받지 않는다", () => {
    saveMatchRepositories("backend", [REPO], { [REPO]: ["Java"] });
    beginMatchFlow("frontend", ME);

    const finished = finishMatchFlow("frontend");
    expect(finished.returnTo).toBe(ME);
    expect(finished.repositories).toEqual([]);
  });

  it("바깥 주소는 돌아갈 곳으로 받지 않고 역매칭 결과로 보낸다", () => {
    beginMatchFlow("frontend", "https://example.com/me");
    expect(finishMatchFlow("frontend").returnTo).toBe(
      routes.matchResult("frontend"),
    );

    beginMatchFlow("frontend", "//example.com/me");
    expect(finishMatchFlow("frontend").returnTo).toBe(
      routes.matchResult("frontend"),
    );
  });

  it("돌아갈 곳을 적지 않은 보통 흐름은 역매칭 결과로 간다", () => {
    saveMatchRepositories("frontend", [], {});
    expect(finishMatchFlow("frontend").returnTo).toBe(
      routes.matchResult("frontend"),
    );
  });

  it("끝나면 흐름을 지워, 다음 흐름이 이 돌아갈 곳을 물려받지 않는다", () => {
    beginMatchFlow("frontend", ME);
    finishMatchFlow("frontend");

    saveMatchRepositories("frontend", [], {});
    expect(finishMatchFlow("frontend").returnTo).toBe(
      routes.matchResult("frontend"),
    );
  });
});

describe("matchExit — 1단계와 나가기 버튼", () => {
  const flow = (returnTo: string): MatchFlow => ({
    role: "frontend",
    returnTo,
    repositories: [],
    repositoryKeywords: {},
    analyses: {},
    githubLogin: "",
  });

  it("회사 화면에서 들어왔으면 그 화면으로 나간다", () => {
    expect(matchExit(flow(ME))).toEqual({ href: ME, label: "회사 화면" });
  });

  /* 회사 화면은 역매칭 결과 아래(`…/result/{회사}`)라 결과 목록과 앞자리가
     같습니다. 목록 뒤에 `/` 가 이어지는 것만 회사 화면입니다(#336 리뷰). */
  it("쿼리가 붙은 결과 목록은 회사 화면으로 보지 않는다", () => {
    expect(matchExit(flow(`${routes.matchResult("frontend")}?from=x`))).toEqual({
      href: routes.match,
      label: "직무 선택",
    });
  });

  it("주소를 옮기기 전에 적힌 예전 회사 화면 주소도 회사 화면으로 나간다", () => {
    const legacy = "/companies/toss/frontend/me?picked=abc";
    expect(matchExit(flow(legacy))).toEqual({
      href: legacy,
      label: "회사 화면",
    });
  });

  it("역매칭 결과로 돌아가는 흐름이면 직무 선택으로 나간다", () => {
    expect(matchExit(flow(routes.matchResult("frontend")))).toEqual({
      href: routes.match,
      label: "직무 선택",
    });
  });

  it("흐름이 없으면 직무 선택으로 나간다", () => {
    expect(matchExit(null)).toEqual({
      href: routes.match,
      label: "직무 선택",
    });
  });
});

/**
 * GitHub 아이디는 흐름에 하나 담기고(#372), 세션을 읽을 때 옛 값은 "아이디 없이
 * 낸 것" 으로 읽힙니다. 화면은 이 값으로 세션 분석을 다시 쓸지 가릅니다.
 */
describe("GitHub 아이디를 세션에 담고 읽기 (#372)", () => {
  const KEY = "refactor.me.match-flow.v1";
  const stored = () =>
    JSON.parse(String(window.sessionStorage.getItem(KEY))) as { githubLogin?: unknown };
  const analysis = {
    url: "https://github.com/a/b",
    commitSha: "sha",
    roleId: "frontend",
    keywords: [],
    versions: { analysisVersion: 1, promptVersion: 6, catalogVersion: 5, selectionVersion: 15 },
    candidates: [
      {
        experienceId: "http-contract",
        statement: "s",
        evidenceLevel: "strong_signal" as const,
        evidence: [
          {
            repositoryUrl: "https://github.com/a/b",
            commitSha: "sha",
            path: "src/a.ts",
            startLine: 1,
            endLine: 2,
            summary: "s",
          },
        ],
        confirmationQuestion: "q",
      },
    ],
  };

  it("저장소를 담을 때 넘긴 아이디를 흐름에 남긴다", () => {
    saveMatchRepositories("frontend", [], {}, {}, "meteorqz6");

    expect(stored().githubLogin).toBe("meteorqz6");
  });

  it("아이디를 안 넘기고 담으면 같은 직무 흐름의 아이디를 그대로 둔다", () => {
    saveMatchRepositories("frontend", [], {}, {}, "meteorqz6");
    saveMatchRepositories("frontend", [], {});

    expect(stored().githubLogin).toBe("meteorqz6");
  });

  it("다른 직무로 담으면 아이디를 물려받지 않는다", () => {
    saveMatchRepositories("frontend", [], {}, {}, "meteorqz6");
    saveMatchRepositories("backend", [], {});

    expect(stored().githubLogin).toBe("");
  });

  it("같은 직무로 다시 들어와도 아이디를 그대로 둔다", () => {
    saveMatchRepositories("frontend", [], {}, {}, "meteorqz6");
    beginMatchFlow("frontend", "/match/frontend/result/toss");

    expect(stored().githubLogin).toBe("meteorqz6");
  });

  it("이 칸이 생기기 전에 담긴 분석은 아이디 없이, 거르지 않고 낸 것으로 읽는다", () => {
    window.sessionStorage.setItem(
      KEY,
      JSON.stringify({
        role: "frontend",
        returnTo: "/match/frontend/result",
        repositories: [analysis.url],
        repositoryKeywords: {},
        analyses: { [analysis.url]: analysis },
      }),
    );

    const { analyses } = finishMatchFlow("frontend");

    expect(analyses[analysis.url]).toMatchObject({
      githubLogin: null,
      authorship: { status: "not_requested" },
    });
  });

  it("아이디로 낸 분석은 그 아이디와 결과를 그대로 읽는다", () => {
    const filtered = {
      ...analysis,
      githubLogin: "meteorqz6",
      authorship: {
        status: "applied",
        login: "meteorqz6",
        checkedFileCount: 40,
        authoredFileCount: 5,
        unreadableFileCount: 0,
        unlinkedLineShare: 0,
      } as const,
    };
    saveMatchRepositories("frontend", [analysis.url], {}, { [analysis.url]: filtered }, "meteorqz6");

    expect(finishMatchFlow("frontend").analyses[analysis.url]).toMatchObject({
      githubLogin: "meteorqz6",
      authorship: { status: "applied", authoredFileCount: 5 },
    });
  });
});
