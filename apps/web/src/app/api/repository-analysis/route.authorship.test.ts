import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthorshipFilter, RepositoryEvidenceBundle } from "@/lib/github-repository";
import { clearCache } from "@/lib/repository-analysis/cache";
import { clearRateLimit } from "@/lib/repository-analysis/rate-limit";
import type { ExperienceCandidate } from "@/lib/repository-analysis/types";

/**
 * 사용자가 짠 파일만 고른 결과(#372)를 라우트가 **어느 칸에 저장하는지** 지키는
 * 테스트입니다.
 *
 * `cache.test.ts` 는 키 모양만 봅니다. 정작 "실제로 걸렀을 때만 아이디를 키에 넣는다"
 * 는 판단은 라우트에 있어서, 수집과 모델 호출을 가짜로 바꾸고 라우트를 끝까지
 * 돌립니다. 모델 호출 수가 곧 캐시를 비켜 간 횟수입니다.
 */

const collect = vi.hoisted(() => vi.fn());
const callAnalysis = vi.hoisted(() => vi.fn());

vi.mock("@/lib/github-repository", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/github-repository")>()),
  collectRepositoryEvidence: collect,
}));
vi.mock("@/lib/repository-analysis/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/repository-analysis/client")>()),
  callAnalysis,
}));
vi.mock("@/lib/repository-analysis/candidates", () => ({
  reviewCandidates: () => ({ candidates: [CANDIDATE], rejected: [], downgraded: [] }),
}));

const { POST } = await import("./route");

const CANDIDATE: ExperienceCandidate = {
  experienceId: "http-contract",
  statement: "엔드포인트를 설계해 봤습니다",
  evidenceLevel: "needs_confirmation",
  evidence: [],
  confirmationQuestion: "직접 만드셨나요?",
};

function bundle(authorship: AuthorshipFilter): RepositoryEvidenceBundle {
  return {
    repository: {
      owner: "acme",
      repo: "demo",
      url: "https://github.com/acme/demo",
      defaultBranch: "main",
      commitSha: "commit-sha",
      treeSha: "tree-sha",
      treeTruncated: false,
    },
    selectionVersion: 15,
    languages: { TypeScript: 100 },
    files: [
      {
        path: "src/routes.ts",
        sha: "routes",
        type: "blob",
        size: 20,
        kind: "source",
        score: 1,
        content: "export const routes = [];",
        truncated: false,
        outlined: false,
        lineCount: 1,
        startLine: 1,
        endLine: 1,
        sourceUrl: "https://github.com/acme/demo/blob/commit-sha/src/routes.ts#L1",
      },
    ] as RepositoryEvidenceBundle["files"],
    selectedFileCount: 1,
    omittedFileCount: 0,
    omittedFiles: [],
    description: null,
    authorship,
  };
}

const applied = (login: string): AuthorshipFilter => ({
  status: "applied",
  login,
  checkedFileCount: 2,
  authoredFileCount: 1,
});

let ipCount = 0;
function post(githubLogin?: string): Promise<Response> {
  ipCount += 1;
  return POST(
    new Request("http://localhost/api/repository-analysis", {
      method: "POST",
      headers: { "content-type": "application/json", "x-vercel-forwarded-for": `9.9.9.${ipCount}` },
      body: JSON.stringify({ url: "https://github.com/acme/demo", roleId: "backend", githubLogin }),
    }),
  );
}

beforeEach(() => {
  clearCache();
  clearRateLimit();
  collect.mockReset();
  callAnalysis.mockReset();
  callAnalysis.mockResolvedValue({
    ok: true,
    raw: { candidates: [CANDIDATE] },
    usage: { inputTokens: 1, outputTokens: 1 },
  });
});

describe("POST /api/repository-analysis: 사용자가 짠 파일만 고르기 (#372)", () => {
  it("받은 아이디를 수집에 넘기고, 걸렀는지를 응답에 싣는다", async () => {
    collect.mockResolvedValue(bundle(applied("meteorqz6")));

    const response = await post("@meteorqz6");

    expect(collect).toHaveBeenCalledWith("https://github.com/acme/demo", "backend", {
      githubLogin: "meteorqz6",
    });
    expect(await response.json()).toMatchObject({
      ok: true,
      authorship: applied("meteorqz6"),
    });
  });

  it("아이디가 없으면 수집에 아무것도 넘기지 않는다", async () => {
    collect.mockResolvedValue(bundle({ status: "not_requested" }));

    await post();

    expect(collect).toHaveBeenCalledWith("https://github.com/acme/demo", "backend", {});
  });

  it("걸렀을 때는 사람마다 따로 저장하고, 같은 사람이 다시 넣으면 저장한 결과를 쓴다", async () => {
    collect.mockResolvedValue(bundle(applied("meteorqz6")));
    expect(await (await post("meteorqz6")).json()).toMatchObject({ cached: false });

    /* 같은 저장소, 같은 트리, 같은 직무라도 다른 사람이면 모델을 다시 부릅니다. */
    collect.mockResolvedValue(bundle(applied("DaeunSon")));
    expect(await (await post("DaeunSon")).json()).toMatchObject({ cached: false });

    /* 아이디 없이 넣은 사람에게도 걸러 낸 결과가 나가면 안 됩니다. */
    collect.mockResolvedValue(bundle({ status: "not_requested" }));
    expect(await (await post()).json()).toMatchObject({ cached: false });

    collect.mockResolvedValue(bundle(applied("MeteorQZ6")));
    expect(await (await post("MeteorQZ6")).json()).toMatchObject({ cached: true });

    expect(callAnalysis).toHaveBeenCalledTimes(3);
  });

  it("가려내지 못해 거르지 않은 결과는 아이디 없이 고른 결과와 같은 칸을 쓴다", async () => {
    collect.mockResolvedValue(bundle({ status: "not_requested" }));
    await post();

    collect.mockResolvedValue(
      bundle({ status: "unavailable", login: "meteorqz6", reason: "timeout" }),
    );
    const response = await post("meteorqz6");

    expect(await response.json()).toMatchObject({
      cached: true,
      /* 화면이 "가려내지 못했어요" 를 알릴 수 있게 그대로 싣습니다. */
      authorship: { status: "unavailable", reason: "timeout" },
    });
    expect(callAnalysis).toHaveBeenCalledTimes(1);
  });
});
