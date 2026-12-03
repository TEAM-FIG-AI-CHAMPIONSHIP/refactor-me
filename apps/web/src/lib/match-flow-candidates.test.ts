import { describe, expect, it } from "vitest";
import { currentCandidates, type MatchFlow } from "@/lib/match-flow-store";
import type { RepositoryAnalysis } from "@/lib/repository-analysis/browser";
import type { AnalysisVersions } from "@/lib/repository-analysis/types";
import {
  ANALYSIS_VERSION_FIELDS,
  currentAnalysisVersions,
} from "@/lib/repository-analysis/versions";

/**
 * 세션에 남은 판정이 지금 것인지 보는 자입니다(#196).
 *
 * 저장된 경험 입력과 서버 캐시는 버전이 다르면 버리는데, 세션의 후보만
 * 아무도 안 보고 있었습니다. 후보의 문장은 모델이 **그때의 카탈로그를 보고**
 * 쓴 것이라, id 는 그대로인데 뜻이 바뀐 항목에서 옛 문장이 새 라벨 옆에
 * 남습니다.
 *
 * 처음에는 `catalogVersion` 하나만 봤고, 리뷰(#197)에서 그것으로 모자란다는
 * 것이 드러났습니다 — `#198` 은 카탈로그를 안 건드린 채 프롬프트에서 항목을
 * 빼고 `PROMPT_VERSION` 만 올립니다. 그래서 **네 버전을 하나씩 흔들어** 봅니다.
 */
const CATALOG_VERSION = 4;

/**
 * 지금 기준을 코드에서 가져옵니다. 숫자를 박아 두면 `PROMPT_VERSION` 이 오를
 * 때마다 이 자가 같이 깨집니다 — 정작 재야 할 것은 "어긋나면 버리는가" 인데
 * 버전을 올린 사람이 테스트 숫자를 고치는 일이 되어 자가 무뎌집니다.
 */
function analysis(
  url: string,
  overrides: Partial<AnalysisVersions> = {},
): RepositoryAnalysis {
  return {
    url,
    commitSha: "sha",
    roleId: "backend",
    keywords: [],
    versions: { ...currentAnalysisVersions(CATALOG_VERSION), ...overrides },
    candidates: [
      {
        experienceId: "http-contract",
        statement: "API 계약을 설계해 봤다",
        evidenceLevel: "strong_signal",
        evidence: [
          {
            repositoryUrl: url,
            commitSha: "sha",
            path: "src/api.ts",
            startLine: 1,
            endLine: 10,
            summary: "엔드포인트 정의",
          },
        ],
        confirmationQuestion: "이 부분을 직접 만드셨나요?",
      },
    ],
  };
}

function flow(analyses: RepositoryAnalysis[], githubLogin = ""): MatchFlow {
  return {
    role: "backend",
    returnTo: "/match/backend/result",
    repositories: analyses.map((a) => a.url),
    repositoryKeywords: {},
    analyses: Object.fromEntries(analyses.map((a) => [a.url, a])),
    githubLogin,
  };
}

describe("currentCandidates", () => {
  it("지금 기준으로 낸 판정은 남긴다", () => {
    const kept = currentCandidates(flow([analysis("a")]), CATALOG_VERSION);

    expect(kept).toHaveLength(1);
    expect(kept[0].candidates[0].experienceId).toBe("http-contract");
  });

  /* 판정을 가르는 값은 넷입니다. 하나라도 안 보면 그 값만 올린 변경이
     세션을 그대로 통과합니다 — `#198` 은 `promptVersion` 만 올립니다. */
  for (const field of ANALYSIS_VERSION_FIELDS) {
    it(`${field} 가 다르면 버린다`, () => {
      const stale = analysis("a", {
        [field]: currentAnalysisVersions(CATALOG_VERSION)[field] + 1,
      });

      expect(currentCandidates(flow([stale]), CATALOG_VERSION)).toEqual([]);
    });
  }

  it("다른 카탈로그 버전의 판정은 버린다", () => {
    // 항목이 없어진 경우는 ExperienceForm 의 allowedItemIds 가 거릅니다.
    // 여기서 막는 것은 id 가 그대로인 채 뜻만 바뀐 경우입니다.
    const stale = flow([analysis("a", { catalogVersion: 3 })]);

    expect(currentCandidates(stale, CATALOG_VERSION)).toEqual([]);
  });

  it("버전이 없는 옛 판정도 버린다", () => {
    /* 예전 판이 쓴 값에는 versions 가 없습니다. 언제 것인지 모르는 판정을
       남겨 두면 지금 것인 척합니다. */
    const withoutVersions = {
      ...analysis("a"),
      versions: undefined,
    } as unknown as RepositoryAnalysis;

    expect(
      currentCandidates(flow([withoutVersions]), CATALOG_VERSION),
    ).toEqual([]);
  });

  it("흐름에 저장된 아이디와 다른 아이디로 낸 판정은 버린다 (#372)", () => {
    const mine = { ...analysis("mine"), githubLogin: "MeteorQZ6" };
    const other = { ...analysis("other"), githubLogin: "DaeunSon" };
    const unfiltered = { ...analysis("unfiltered"), githubLogin: null };

    const kept = currentCandidates(flow([mine, other, unfiltered], "meteorqz6"), CATALOG_VERSION);

    expect(kept.map((entry) => entry.repositoryUrl)).toEqual(["mine"]);
  });

  it("섞여 있으면 지금 것만 남는다", () => {
    const kept = currentCandidates(
      flow([
        analysis("old-catalog", { catalogVersion: 3 }),
        analysis("old-prompt", {
          promptVersion: currentAnalysisVersions(CATALOG_VERSION).promptVersion - 1,
        }),
        analysis("now"),
      ]),
      CATALOG_VERSION,
    );

    expect(kept.map((entry) => entry.repositoryUrl)).toEqual(["now"]);
  });
});
