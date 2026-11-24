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
