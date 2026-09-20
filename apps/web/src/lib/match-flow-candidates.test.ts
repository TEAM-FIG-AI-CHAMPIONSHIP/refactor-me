import { describe, expect, it } from "vitest";
import { candidatesForCatalog, type MatchFlow } from "@/lib/match-flow-store";
import type { RepositoryAnalysis } from "@/lib/repository-analysis/browser";

/**
 * 세션에 남은 판정이 지금 카탈로그 것인지 보는 자입니다(#196).
 *
 * 저장된 경험 입력과 서버 캐시는 버전이 다르면 버리는데, 세션의 후보만
 * 아무도 안 보고 있었습니다. 후보의 문장은 모델이 **그때의 카탈로그를 보고**
 * 쓴 것이라, id 는 그대로인데 뜻이 바뀐 항목에서 옛 문장이 새 라벨 옆에
 * 남습니다.
 */
function analysis(url: string, catalogVersion: number): RepositoryAnalysis {
  return {
    url,
    commitSha: "sha",
    roleId: "backend",
    keywords: [],
    versions: {
      analysisVersion: 1,
      promptVersion: 4,
      catalogVersion,
      selectionVersion: 13,
    },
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

function flow(analyses: RepositoryAnalysis[]): MatchFlow {
  return {
    role: "backend",
    returnTo: "/match/backend/result",
    repositories: analyses.map((a) => a.url),
    repositoryKeywords: {},
    analyses: Object.fromEntries(analyses.map((a) => [a.url, a])),
  };
}

describe("candidatesForCatalog", () => {
  it("같은 카탈로그 버전의 판정은 남긴다", () => {
    const kept = candidatesForCatalog(flow([analysis("a", 4)]), 4);

    expect(kept).toHaveLength(1);
    expect(kept[0].candidates[0].experienceId).toBe("http-contract");
  });

  it("다른 카탈로그 버전의 판정은 버린다", () => {
    // 항목이 없어진 경우는 ExperienceForm 의 allowedItemIds 가 거릅니다.
    // 여기서 막는 것은 id 가 그대로인 채 뜻만 바뀐 경우입니다.
    expect(candidatesForCatalog(flow([analysis("a", 3)]), 4)).toEqual([]);
  });

  it("버전이 없는 옛 판정도 버린다", () => {
    /* 예전 판이 쓴 값에는 versions 가 없습니다. 언제 것인지 모르는 판정을
       남겨 두면 지금 것인 척합니다. */
    const stale = analysis("a", 4);
    const withoutVersions = {
      ...stale,
      versions: undefined,
    } as unknown as RepositoryAnalysis;

    expect(candidatesForCatalog(flow([withoutVersions]), 4)).toEqual([]);
  });

  it("섞여 있으면 지금 버전만 남는다", () => {
    const kept = candidatesForCatalog(
      flow([analysis("old", 3), analysis("now", 4)]),
      4,
    );

    expect(kept.map((entry) => entry.repositoryUrl)).toEqual(["now"]);
  });
});
