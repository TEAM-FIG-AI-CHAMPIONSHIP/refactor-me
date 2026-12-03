import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  analyzeRepository,
  settleAnalyses,
  UNEXPECTED_FAILURE_MESSAGE,
  type AnalysisOutcome,
  type RepositoryAnalysis,
} from "./browser";
import type { RepositoryAnalysisResponse } from "./types";

/**
 * 여기서 재는 것은 **실패해도 흐름이 안 막히는가**입니다.
 *
 * 결정 로그 11 이 "분석 실패 시 직접 입력으로 진행" 이라 정했고, §12.3 은
 * "세 저장소 중 하나가 실패해도 성공 결과는 유지한다" 고 정했습니다. 그러려면
 * 이 함수가 어떤 경우에도 던지지 않아야 합니다 — 하나가 던지면 `Promise.all`
 * 이 나머지 결과까지 버립니다.
 */

function mockFetch(
  body: unknown,
  ok = true,
  headers: HeadersInit = {},
  /* 실제 응답에는 늘 상태 코드가 붙습니다. 안 싣고 두면 `undefined` 가 흘러
     다녀서, 코드를 보고 이유를 고르는 자리가 테스트에서 안 눌립니다. */
  status = ok ? 200 : 502,
): void {
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        ({
          ok,
          status,
          headers: new Headers(headers),
          json: async () => body,
        }) as unknown as Response,
    ),
  );
}

/**
 * 플랫폼이 끼어든 응답 — 본문이 우리 JSON 이 아닙니다.
 *
 * `maxDuration` 에 걸려 함수가 잘리면 응답을 만드는 것은 우리 라우트가 아니라
 * 플랫폼이고, 본문은 HTML 에러 페이지입니다. 그래서 `response.json()` 이
 * `SyntaxError` 를 던집니다 — 여기서 재현하는 것이 그 자리입니다.
 */
function mockBodilessResponse(status: number): void {
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        ({
          ok: false,
          status,
          headers: new Headers(),
          json: async () => {
            throw new SyntaxError("Unexpected token '<'");
          },
        }) as unknown as Response,
    ),
  );
}

const success: RepositoryAnalysisResponse = {
  ok: true,
  authorship: { status: "not_requested" },
  analysisVersion: 1,
  repository: {
    url: "https://github.com/a/b",
    commitSha: "sha",
    keywords: ["TypeScript"],
  },
  candidates: [
    {
      experienceId: "http-contract",
      statement: "엔드포인트를 설계해 봤다",
      evidenceLevel: "strong_signal",
      evidence: [
        {
          repositoryUrl: "https://github.com/a/b",
          commitSha: "sha",
          path: "src/routes.ts",
          startLine: 1,
          endLine: 20,
          summary: "라우터",
        },
      ],
      confirmationQuestion: "직접 만드셨나요?",
    },
  ],
  versions: {
    analysisVersion: 1,
    promptVersion: 2,
    catalogVersion: 3,
    selectionVersion: 12,
  },
  usage: null,
  cached: true,
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("analyzeRepository", () => {
  it("성공하면 §13.1 이 보관하라는 모양으로 돌려준다", async () => {
    mockFetch(success);

    const outcome = await analyzeRepository("https://github.com/a/b", "backend");

    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.analysis).toEqual({
      url: "https://github.com/a/b",
      commitSha: "sha",
      roleId: "backend",
      keywords: ["TypeScript"],
      versions: success.ok ? success.versions : undefined,
      candidates: success.ok ? success.candidates : [],
      githubLogin: null,
      authorship: { status: "not_requested" },
    });
  });

  it("GitHub 아이디를 넣으면 다듬어서 싣고, 분석에 그 아이디와 거른 결과를 남긴다 (#372)", async () => {
    const authorship = {
      status: "applied",
      login: "meteorqz6",
      checkedFileCount: 40,
      authoredFileCount: 5,
      unreadableFileCount: 0,
      unlinkedLineShare: 0,
    } as const;
    mockFetch({ ...success, authorship });

    const outcome = await analyzeRepository("https://github.com/a/b", "backend", " @meteorqz6 ");

    const [, init] = vi.mocked(fetch).mock.calls[0];
    expect(JSON.parse(String(init?.body))).toEqual({
      url: "https://github.com/a/b",
      roleId: "backend",
      githubLogin: "meteorqz6",
    });
    expect(outcome.ok && outcome.analysis).toMatchObject({ githubLogin: "meteorqz6", authorship });
  });

  it("아이디 칸이 비었으면 아이디를 싣지 않는다", async () => {
    mockFetch(success);

    await analyzeRepository("https://github.com/a/b", "backend", "  ");

    const [, init] = vi.mocked(fetch).mock.calls[0];
    expect(JSON.parse(String(init?.body))).not.toHaveProperty("githubLogin");
  });

  it("응답에 거른 결과가 없거나 이상하면 거르지 않은 것으로 읽는다 (#372)", async () => {
    /* 모를 때 "걸렀다" 로 읽으면 팀원 코드가 섞인 후보를 내 것만 본 결과로
       보여 줍니다. */
    mockFetch({ ...success, authorship: { status: "filtered-ish" } });

    const outcome = await analyzeRepository("https://github.com/a/b", "backend", "meteorqz6");

    expect(outcome.ok && outcome.analysis.authorship).toEqual({ status: "not_requested" });
  });

  it.each([
    ["invalid_github_login", "GitHub 아이디를 다시 확인해 주세요"],
    ["no_authored_files", "아이디를 확인하거나"],
    ["unlinked_commit_email", "커밋 이메일을 GitHub 계정에 등록한 뒤 다시 살펴보거나"],
  ])("%s 는 아이디 칸을 어떻게 하면 되는지 말한다 (#372)", async (reason, phrase) => {
    mockFetch({ ok: false, reason }, false, {}, reason === "invalid_github_login" ? 400 : 422);

    const outcome = await analyzeRepository("https://github.com/a/b", "backend", "meteorqz6");

    expect(outcome.ok).toBe(false);
    if (outcome.ok) return;
    expect(outcome.reason).toBe(reason);
    expect(outcome.message).toContain(phrase);
    /* 저장소 탓이 아니라서 건너뛴다고 하지 않습니다. */
    expect(outcome.message).not.toContain("건너뛸게요");
  });

  it("커밋이 계정과 이어지지 않았을 때만 아이디를 비우고 다시 보라고 한다 (#379 리뷰)", async () => {
    /* 본인 저장소라 비우면 분석을 이어 갈 수 있습니다. 짠 파일이 0개인 경우는
       아이디가 틀렸거나 남의 저장소라, 비우라고 하면 남의 코드를 보게 됩니다. */
    const messageOf = async (reason: string) => {
      mockFetch({ ok: false, reason }, false, {}, 422);
      const outcome = await analyzeRepository("https://github.com/a/b", "backend", "meteorqz6");
      return outcome.ok ? "" : outcome.message;
    };

    expect(await messageOf("unlinked_commit_email")).toContain("아이디를 비우고");
    expect(await messageOf("no_authored_files")).not.toContain("비우고");
  });

  it("실패 이유를 사람이 읽을 문구로 바꾼다", async () => {
    mockFetch({ ok: false, reason: "not_found_or_private" }, false);

    const outcome = await analyzeRepository("https://github.com/a/b", "backend");

    expect(outcome.ok).toBe(false);
    if (outcome.ok) return;
    expect(outcome.reason).toBe("not_found_or_private");
    // 사용자가 할 수 있는 일을 말해야 합니다 — 상태 코드나 내부 이름이 아니라.
    expect(outcome.message).toContain("건너뛸게요");
  });

  /**
   * #172 — 새 이유 둘이 기존 이유로 뭉개지지 않는가.
   *
   * 뭉개지면 화면 문구가 틀립니다. 우리가 건 한도인데 GitHub 탓을 하거나,
   * 기다려도 안 풀리는 상태에 "잠시 뒤 다시 시도해 주세요" 를 답니다. 둘 다
   * 사용자가 계속 재시도하게 만들고, 재시도는 GitHub 예산을 태웁니다.
   */
  it("우리가 건 한도를 GitHub 탓으로 돌리지 않는다", async () => {
    mockFetch({ ok: false, reason: "analysis_rate_limited" }, false);

    const outcome = await analyzeRepository("https://github.com/a/b", "backend");

    expect(outcome.ok).toBe(false);
    if (outcome.ok) return;
    expect(outcome.reason).toBe("analysis_rate_limited");
    expect(outcome.message).not.toContain("GitHub");
    /* 창이 한 시간이라 "잠시 뒤" 는 거짓말입니다. */
    expect(outcome.message).not.toContain("잠시 뒤");
  });

  it("한도 문구는 Retry-After 가 말하는 만큼만 기다리라고 한다", async () => {
    mockFetch({ ok: false, reason: "analysis_rate_limited" }, false, {
      "Retry-After": "600",
    });

    const outcome = await analyzeRepository("https://github.com/a/b", "backend");

    expect(outcome.ok).toBe(false);
    if (outcome.ok) return;
    expect(outcome.message).toContain("10분");
  });

  it("Retry-After 가 없으면 얼마나 기다리라고 말하지 않는다", async () => {
    /* 모르면서 아는 척하면 문구가 거짓말을 합니다. */
    mockFetch({ ok: false, reason: "analysis_rate_limited" }, false);

    const outcome = await analyzeRepository("https://github.com/a/b", "backend");

    expect(outcome.ok).toBe(false);
    if (outcome.ok) return;
    expect(outcome.message).not.toContain("뒤에 다시 할 수 있어요");
  });

  it("잔액이 마른 상태에 '잠시 뒤' 를 붙이지 않는다", async () => {
    mockFetch({ ok: false, reason: "analysis_credit_exhausted" }, false);

    const outcome = await analyzeRepository("https://github.com/a/b", "backend");

    expect(outcome.ok).toBe(false);
    if (outcome.ok) return;
    expect(outcome.reason).toBe("analysis_credit_exhausted");
    expect(outcome.message).not.toContain("잠시 뒤");
    /* 대신 갈 길을 알려 줘야 합니다 — 결정 로그 11(직접 입력으로 진행). */
    expect(outcome.message).toContain("직접 골라");
  });

  /**
   * #215 — 플랫폼이 끊었을 때 화면이 무슨 말을 하는가.
   *
   * `maxDuration` 에 걸리면 응답을 만드는 것은 우리가 아니라 플랫폼이고,
   * 본문은 우리 JSON 이 아닙니다. 전에는 그 파싱 실패가 네트워크 단절과 같은
   * `catch` 로 들어와 `llm_unavailable`("잠시 뒤 다시 시도해 주세요") 이
   * 나갔습니다. 느린 저장소는 다시 눌러도 같은 자리에서 또 끊기는데, 문구가
   * 기다리면 풀릴 것처럼 말하니 재시도가 한도 한 자리와 GitHub 호출 최대
   * 12회를 태웁니다(#213).
   */
  it("플랫폼이 끊으면 시간이 모자랐다고 말한다", async () => {
    mockBodilessResponse(504);

    const outcome = await analyzeRepository("https://github.com/a/b", "backend");

    expect(outcome.ok).toBe(false);
    if (outcome.ok) return;
    expect(outcome.reason).toBe("analysis_cut_short");
    expect(outcome.message).toContain("오래 걸려");
    /* 기다린다고 풀리는 것이 아니라 시간이 모자란 것입니다. */
    expect(outcome.message).not.toContain("잠시 뒤");
  });

  /**
   * 같은 저장소면 다시 눌러도 같은 자리에서 또 잘립니다. 재시도를 권하면
   * 그 한 번마다 한도 한 자리와 GitHub 호출 최대 12회가 나갑니다(#219).
   */
  it("플랫폼이 끊은 것은 다시 누르라 하지 않고 갈 길을 준다", async () => {
    mockBodilessResponse(504);

    const outcome = await analyzeRepository("https://github.com/a/b", "backend");

    if (outcome.ok) throw new Error("실패여야 합니다");
    expect(outcome.message).not.toContain("다시 시도");
    expect(outcome.message).toContain("직접 골라");
  });

  it("408 도 같은 자리로 읽는다", async () => {
    mockBodilessResponse(408);

    const outcome = await analyzeRepository("https://github.com/a/b", "backend");

    expect(outcome).toMatchObject({ ok: false, reason: "analysis_cut_short" });
  });

  /**
   * 갈라 놓은 반대쪽입니다. 우리 라우트가 보낸 `analysis_timeout` 은 GitHub
   * 8초 · 모델 시계에서 온 **일시적인** 것이라 재시도가 맞습니다. 상태 코드가
   * 같은 504 라고 잘린 것으로 읽으면 이번에는 풀릴 것을 못 하게 막습니다.
   */
  it("우리가 보낸 타임아웃은 상태 코드가 같아도 다시 시도를 권한다", async () => {
    mockFetch({ ok: false, reason: "analysis_timeout" }, false, {}, 504);

    const outcome = await analyzeRepository("https://github.com/a/b", "backend");

    if (outcome.ok) throw new Error("실패여야 합니다");
    expect(outcome.reason).toBe("analysis_timeout");
    expect(outcome.message).toContain("다시 시도");
  });

  /**
   * 반대쪽 못도 박습니다. 본문을 못 읽었다고 **전부** 타임아웃으로 돌리면,
   * 이번에는 죽은 함수(502)를 "오래 걸렸어요" 라고 말하게 됩니다. 틀린 원인을
   * 말하는 것은 방향만 바뀌었을 뿐 같은 종류의 실수입니다.
   */
  it("본문을 못 읽어도 시간 문제가 아니면 타임아웃이라 하지 않는다", async () => {
    mockBodilessResponse(502);

    const outcome = await analyzeRepository("https://github.com/a/b", "backend");

    expect(outcome).toMatchObject({ ok: false, reason: "analysis_interrupted" });
    if (outcome.ok) return;
    expect(outcome.message).not.toContain("오래 걸려");
  });

  /**
   * 죽은 함수는 그 저장소 탓이면 다시 눌러도 또 죽습니다. 일시적일 수도 있어
   * 한 번은 권하되, 기다리면 풀린다고 약속하지 않고 그다음 길을 줍니다(#219).
   */
  it("함수가 죽은 것은 한 번만 더 권하고 그다음 길을 준다", async () => {
    mockBodilessResponse(502);

    const outcome = await analyzeRepository("https://github.com/a/b", "backend");

    if (outcome.ok) throw new Error("실패여야 합니다");
    expect(outcome.message).not.toContain("잠시 뒤");
    expect(outcome.message).toContain("직접 골라");
  });

  it("네트워크가 끊겨도 던지지 않는다", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("network down");
      }),
    );

    // 던지면 Promise.all 이 나머지 저장소 결과까지 버립니다.
    const outcome = await analyzeRepository("https://github.com/a/b", "backend");

    /* 단절은 응답 자체가 없어서 볼 상태 코드도 없습니다. 위의 504 와 **다른
       이유로 남아야 합니다** — 둘을 다시 뭉치면 #215 가 그대로 돌아옵니다. */
    expect(outcome).toMatchObject({ ok: false, reason: "llm_unavailable" });
  });

  it("본문이 JSON 으로 읽혀도 504 면 시간 문제로 읽는다", async () => {
    /* 플랫폼이나 그 앞의 프록시가 JSON 으로 에러를 줄 수도 있습니다. 그때
       `llm_unavailable` 로 못 박으면 #215 를 뒷문으로 다시 여는 셈입니다. */
    mockFetch({ error: "gateway timeout" }, false, {}, 504);

    const outcome = await analyzeRepository("https://github.com/a/b", "backend");

    expect(outcome).toMatchObject({ ok: false, reason: "analysis_cut_short" });
  });

  /**
   * 이 함수의 계약은 **던지지 않는 것**입니다. 부르는 쪽이 저장소 셋을
   * `Promise.all` 로 묶어서, 하나가 던지면 성공한 나머지 결과까지 버려집니다
   * (§12.3·결정 로그 11).
   *
   * `data.ok` 만 믿으면 그 계약이 깨집니다 — 상태 코드가 실패를 말하는데
   * 본문이 `ok: true` 로 읽히면 성공 갈래로 들어가 `data.repository.url` 에서
   * `TypeError` 가 납니다.
   */
  it("본문이 ok: true 라 해도 상태 코드가 실패면 던지지 않는다", async () => {
    mockFetch({ ok: true }, false, {}, 504);

    const outcome = await analyzeRepository("https://github.com/a/b", "backend");

    expect(outcome).toMatchObject({ ok: false, reason: "analysis_cut_short" });
  });

  /**
   * `JSON.parse("null")` 은 **성공합니다** — `mockBodilessResponse` 와 달리
   * `json()` 의 `catch` 를 그냥 지나가서, 바로 아래에서 `data.ok` 를 읽다
   * 던집니다.
   *
   * 던지면 결과를 잃는 데서 끝나지 않습니다. `RepositoryForm` 이
   * `setAnalyzing(false)` 를 성공 경로에서만 부르고 `try/finally` 도 없어서,
   * 화면이 "저장소를 살펴보는 중이에요." 에서 멈추고 누를 버튼도 없습니다.
   */
  it("본문이 JSON null 로 읽혀도 던지지 않는다", async () => {
    mockFetch(null, false, {}, 504);

    const outcome = await analyzeRepository("https://github.com/a/b", "backend");

    expect(outcome).toMatchObject({ ok: false, reason: "analysis_cut_short" });
  });

  it("성공 상태인데 본문이 JSON null 이어도 던지지 않는다", async () => {
    /* 200 이면 `!response.ok` 가 단락 평가로 걸러 주지도 않습니다 — 실패
       상태와 **다른 줄**에서 던지므로 따로 못 박습니다. */
    mockFetch(null, true, {}, 200);

    const outcome = await analyzeRepository("https://github.com/a/b", "backend");

    expect(outcome).toMatchObject({ ok: false, reason: "llm_unavailable" });
  });

  it("모르는 실패 이유는 그대로 화면에 내보내지 않는다", async () => {
    /* 못 박지 않고 상태 코드로 되돌아갑니다 — 우리 라우트의 기본 실패
       코드인 502 라 `analysis_interrupted` 입니다. */
    mockFetch({ ok: false, reason: "서버가 새로 만든 이유" }, false);

    const outcome = await analyzeRepository("https://github.com/a/b", "backend");

    expect(outcome).toMatchObject({ ok: false, reason: "analysis_interrupted" });
  });

  it("상태 코드가 아무것도 말하지 않으면 지금은 못 한다고 말한다", async () => {
    mockFetch({ ok: false, reason: "서버가 새로 만든 이유" }, false, {}, 503);

    const outcome = await analyzeRepository("https://github.com/a/b", "backend");

    expect(outcome).toMatchObject({ ok: false, reason: "llm_unavailable" });
  });

  /**
   * 함수가 죽으면 플랫폼은 대부분 500 을 줍니다(`FUNCTION_INVOCATION_FAILED`).
   * 우리 라우트는 500 을 보내지 않으니, 500 은 늘 우리가 답하지 못한
   * 것입니다. 502 와 같은 자리로 읽어야 "잠시 뒤" 가 가장 자주 나올 자리에서
   * 빠집니다(#228 리뷰).
   */
  it("500 도 함수가 죽은 것으로 읽는다", async () => {
    mockBodilessResponse(500);

    const outcome = await analyzeRepository("https://github.com/a/b", "backend");

    expect(outcome).toMatchObject({ ok: false, reason: "analysis_interrupted" });
    if (outcome.ok) return;
    expect(outcome.message).not.toContain("잠시 뒤");
  });

  /**
   * 이유를 고르는 자가 프로토타입까지 보면, 본문의 `reason` 이 우리 목록에
   * 없는데도 통과해 문구 자리에 함수가 들어갑니다(#228 리뷰).
   */
  it.each(["constructor", "__proto__", "toString"])(
    "본문의 이유가 %s 여도 목록에 있는 것으로 보지 않는다",
    async (reason) => {
      mockFetch({ ok: false, reason }, false, {}, 503);

      const outcome = await analyzeRepository("https://github.com/a/b", "backend");

      expect(outcome).toMatchObject({ ok: false, reason: "llm_unavailable" });
      if (outcome.ok) return;
      expect(typeof outcome.message).toBe("string");
    },
  );

  it("직무를 요청에 실어 보낸다", async () => {
    mockFetch(success);

    await analyzeRepository("https://github.com/a/b", "data-ai");

    const [, init] = vi.mocked(fetch).mock.calls[0];
    expect(JSON.parse(String(init?.body))).toEqual({
      url: "https://github.com/a/b",
      roleId: "data-ai",
    });
  });
});

/**
 * `RepositoryForm` 이 기대는 바닥입니다(#220).
 *
 * 폼은 결과를 받아 칸마다 그리고 세션에 담는데, 그 사이 무엇이 던지면
 * 성공한 저장소까지 잃었습니다. 여기서는 `analyze` 가 **약속을 어겨도**
 * 성공한 결과가 남는지, 그리고 부른 저장소마다 끝난 모양이 하나씩 오는지를
 * 봅니다 — 하나라도 빠지면 그 칸에 "살펴보는 중이에요…" 가 영영 남습니다.
 */
describe("settleAnalyses", () => {
  const A = "https://github.com/a/a";
  const B = "https://github.com/b/b";
  const C = "https://github.com/c/c";

  /* 던진 것은 콘솔에 남깁니다. 테스트 출력을 덮지 않게 받아 두고, 남겼는지는
     아래에서 따로 봅니다. */
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const analysisOf = (url: string): RepositoryAnalysis => ({
    url,
    commitSha: "sha",
    roleId: "backend",
    keywords: ["TypeScript"],
    versions: {
      analysisVersion: 1,
      promptVersion: 2,
      catalogVersion: 3,
      selectionVersion: 12,
    },
    candidates: [],
  });

  it("하나가 던져도 성공한 나머지는 남는다", async () => {
    const results = await settleAnalyses([A, B, C], async (url) => {
      if (url === B) throw new TypeError("다음 뒷문");
      return { ok: true, analysis: analysisOf(url) };
    });

    expect(results[A]).toEqual({ kind: "done", analysis: analysisOf(A) });
    expect(results[C]).toEqual({ kind: "done", analysis: analysisOf(C) });
    expect(results[B]).toEqual({
      kind: "error",
      message: UNEXPECTED_FAILURE_MESSAGE,
    });
  });

  it("async 가 아닌 함수가 그 자리에서 던져도 같다", async () => {
    const analyze = ((url: string) => {
      if (url === A) throw new Error("동기");
      return Promise.resolve({ ok: true, analysis: analysisOf(url) });
    }) as (url: string) => Promise<AnalysisOutcome>;

    const results = await settleAnalyses([A, B], analyze);

    expect(results[A]?.kind).toBe("error");
    expect(results[B]?.kind).toBe("done");
  });

  it("모양이 깨진 결과가 와도 던지지 않는다", async () => {
    const results = await settleAnalyses(
      [A],
      async () => undefined as unknown as AnalysisOutcome,
    );

    expect(results[A]).toEqual({
      kind: "error",
      message: UNEXPECTED_FAILURE_MESSAGE,
    });
  });

  it("부른 저장소마다 끝난 모양이 하나씩 온다", async () => {
    const results = await settleAnalyses([A, B, C], async (url) => {
      if (url === A) throw new Error("던짐");
      if (url === B)
        return { ok: false, reason: "llm_unavailable", message: "서버 문구" };
      return { ok: true, analysis: analysisOf(url) };
    });

    expect(Object.keys(results).sort()).toEqual([A, B, C].sort());
  });

  it("서버가 준 실패는 그 문구를 그대로 둔다", async () => {
    const results = await settleAnalyses([A], async () => ({
      ok: false,
      reason: "not_found_or_private",
      message: "비공개 저장소이거나 찾을 수 없어요",
    }));

    expect(results[A]).toEqual({
      kind: "error",
      message: "비공개 저장소이거나 찾을 수 없어요",
    });
  });

  it("던진 저장소에는 기다리라 하지 않고 직접 고르는 길을 준다", () => {
    /* 무엇이 던졌는지 모르면서 "잠시 뒤" 를 붙이면 안 풀릴 것을 계속
       두드리게 됩니다(#213 · #217 과 같은 자리). */
    expect(UNEXPECTED_FAILURE_MESSAGE).not.toContain("잠시 뒤");
    expect(UNEXPECTED_FAILURE_MESSAGE).toContain("직접 골라");
  });

  it("던진 것을 버리지 않고 어느 저장소였는지와 함께 남긴다", async () => {
    /* 화면 문구는 "예상하지 못한 문제" 까지만 말합니다. 원인을 찾을 단서는
       여기 하나뿐이라, 무엇이 던졌는지가 그대로 남아야 합니다(#226 리뷰). */
    const thrown = new TypeError("다음 뒷문");

    await settleAnalyses([A, B], async (url) => {
      if (url === A) throw thrown;
      return { ok: true, analysis: analysisOf(url) };
    });

    expect(console.error).toHaveBeenCalledTimes(1);
    expect(console.error).toHaveBeenCalledWith(
      expect.any(String),
      A,
      thrown,
    );
  });

  it("서버가 준 실패는 던진 것이 아니라 남기지 않는다", async () => {
    await settleAnalyses([A], async () => ({
      ok: false,
      reason: "llm_unavailable",
      message: "서버 문구",
    }));

    expect(console.error).not.toHaveBeenCalled();
  });

  it("부를 것이 없으면 빈 결과를 돌려준다", async () => {
    const analyze = vi.fn();

    expect(await settleAnalyses([], analyze)).toEqual({});
    expect(analyze).not.toHaveBeenCalled();
  });
});
