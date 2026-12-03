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
const reportError = vi.hoisted(() =>
  vi.fn(async (_error: unknown, _reason: string): Promise<void> => undefined),
);

vi.mock("@/lib/error-tracking/report", () => ({
  reportHandledServerError: reportError,
}));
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

const applied = (login: string, unreadableFileCount = 0): AuthorshipFilter => ({
  status: "applied",
  login,
  checkedFileCount: 2,
  authoredFileCount: 1,
  unreadableFileCount,
  unlinkedLineShare: 0,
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
  reportError.mockClear();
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

  it("blame 을 일부 받지 못한 결과는 저장하지 않는다 (#376 리뷰)", async () => {
    /* 저장하면 같은 사람이 30분 동안 다시 넣어도 파일이 빠진 결과를 받습니다. */
    collect.mockResolvedValue(bundle(applied("meteorqz6", 1)));

    expect(await (await post("meteorqz6")).json()).toMatchObject({ cached: false });
    expect(await (await post("meteorqz6")).json()).toMatchObject({ cached: false });
    expect(callAnalysis).toHaveBeenCalledTimes(2);
  });

  it("가려내지 못했거나 일부만 가려냈으면 이유만 Sentry 에 남긴다 (#376 리뷰)", async () => {
    collect.mockResolvedValue(
      bundle({ status: "unavailable", login: "meteorqz6", reason: "unauthorized" }),
    );
    await post("meteorqz6");
    collect.mockResolvedValue(bundle(applied("meteorqz6", 1)));
    await post("meteorqz6");

    expect(reportError.mock.calls.map((call) => call[1])).toEqual([
      "authorship_unavailable:unauthorized",
      "authorship_partial",
    ]);
    /* 누가 무엇을 분석했는지는 남기지 않습니다(`failure-alert.ts`). */
    const messages = reportError.mock.calls.map((call) => String(call[0]));
    expect(messages.join(" ")).not.toMatch(/meteorqz6|acme\/demo/);
  });

  it("문제없이 가려냈거나 아이디가 없으면 Sentry 에 남기지 않는다", async () => {
    collect.mockResolvedValue(bundle(applied("meteorqz6")));
    await post("meteorqz6");
    collect.mockResolvedValue(bundle({ status: "not_requested" }));
    await post();

    expect(reportError).not.toHaveBeenCalled();
  });
});

describe("POST /api/repository-analysis: 걸렀더니 고를 파일이 없을 때 (#372)", () => {
  const nothingKept = (unlinkedLineShare: number): RepositoryEvidenceBundle => ({
    ...bundle({
      status: "applied",
      login: "meteorqz6",
      checkedFileCount: 40,
      authoredFileCount: 0,
      unreadableFileCount: 0,
      unlinkedLineShare,
    }),
    files: [],
    selectedFileCount: 0,
  });

  it("짠 파일이 없으면 저장소 탓이 아니라 아이디 쪽 이유로 답한다", async () => {
    collect.mockResolvedValue(nothingKept(0.1));

    const response = await post("meteorqz6");

    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ ok: false, reason: "no_authored_files" });
    expect(callAnalysis).not.toHaveBeenCalled();
  });

  it("받은 줄의 절반 이상이 계정과 연결되지 않았으면 커밋 이메일 문제로 답한다 (#376 리뷰)", async () => {
    collect.mockResolvedValue(nothingKept(0.5));

    const response = await post("meteorqz6");

    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ ok: false, reason: "unlinked_commit_email" });
  });

  it("아이디 없이 고를 파일이 없으면 전처럼 볼 만한 코드가 없다고 답한다", async () => {
    collect.mockResolvedValue({ ...bundle({ status: "not_requested" }), files: [] });

    const response = await post();

    expect(await response.json()).toEqual({ ok: false, reason: "no_usable_evidence" });
  });
});
