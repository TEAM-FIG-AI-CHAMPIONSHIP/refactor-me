import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";
import { clearAlertHistory } from "@/lib/repository-analysis/failure-alert";
import {
  clearRateLimit,
  takeSlot,
  RATE_LIMIT_FOR_TEST,
} from "@/lib/repository-analysis/rate-limit";

const { MAX_REQUESTS_PER_WINDOW } = RATE_LIMIT_FOR_TEST;

/**
 * 한도를 **어디서** 세는지를 지키는 테스트입니다.
 *
 * `rate-limit.ts` 의 테스트는 세는 법이 맞는지만 봅니다. 정작 이 PR 의 판단은
 * "밖으로 요청을 내보내기 직전에 센다" 는 자리 쪽이고, 그건 라우트에서만
 * 보입니다 — 누가 캐시나 `dryRun` 을 수집 앞으로 옮기거나 한도 검사를
 * 모델 호출 옆으로 미루면 여기서 걸려야 합니다.
 */

beforeEach(() => {
  clearRateLimit();
  /* 기본값으로 막아 둡니다. 스텁을 깜빡한 테스트가 **진짜 GitHub 으로
     나가면** 느려지고, 남의 rate limit 을 태우고, 네트워크가 없는 데서
     깨집니다. 여기서 던지면 그 자리에서 드러납니다. */
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      throw new Error("이 테스트는 fetch 를 스텁하지 않았습니다");
    }),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function post(body: unknown, ip: string): Promise<Response> {
  return POST(
    new Request("http://localhost/api/repository-analysis", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        /* 플랫폼이 채우는 헤더. 테스트마다 다른 값을 써서 서로 안 섞이게 합니다. */
        "x-vercel-forwarded-for": ip,
      },
      body: JSON.stringify(body),
    }),
  );
}

/** 이 클라이언트에게 남은 자리 수. 세어 보려면 다 써 보는 수밖에 없습니다. */
function remainingSlots(ip: string): number {
  let left = 0;
  while (takeSlot(ip).allowed) left += 1;
  return left;
}

describe("POST /api/repository-analysis — 한도", () => {
  it("주소가 틀린 요청은 자리를 쓰지 않는다", async () => {
    /* 밖으로 아무것도 안 내보내고 끝나는 실패입니다. 이걸 세면 남이 빈
       요청을 퍼부어 정상 사용자의 자리를 태울 수 있습니다. */
    for (let i = 0; i < 5; i += 1) {
      const response = await post({ url: "", roleId: "backend" }, "1.1.1.1");
      expect(response.status).toBe(400);
    }

    expect(remainingSlots("1.1.1.1")).toBe(MAX_REQUESTS_PER_WINDOW);
  });

  it("본문이 깨진 요청도 자리를 쓰지 않는다", async () => {
    /* 같은 이유입니다 — JSON 이 안 열리면 밖으로 나가는 것이 없습니다.

       `selectableIds.size === 0`(고를 항목 없는 직무) 도 같은 자리에 있지만
       지금 카탈로그로는 닿지 않습니다: `appliesTo` 가 없는 그룹은 모든
       직무에 적용돼서, 모르는 직무를 넣어도 항목이 남습니다. 닿지 않는
       분기를 테스트한 척하지 않고 여기 적어 둡니다. */
    const response = await POST(
      new Request("http://localhost/api/repository-analysis", {
        method: "POST",
        headers: { "x-vercel-forwarded-for": "2.2.2.2" },
        body: "{ 이건 JSON 이 아닙니다",
      }),
    );

    expect(response.status).toBe(400);
    expect(remainingSlots("2.2.2.2")).toBe(MAX_REQUESTS_PER_WINDOW);
  });

  it.each([
    ["하이픈으로 시작", "-meteorqz6"],
    ["공백이 든 값", "meteor qz6"],
    ["40자", "a".repeat(40)],
    ["문자열이 아닌 값", 123],
  ])("GitHub 아이디 모양이 틀리면(%s) 400 이고 자리를 쓰지 않는다 (#372)", async (_label, githubLogin) => {
    /* 틀린 아이디를 버리고 거르지 않은 채 분석하면, 사용자는 자기 파일만 본
       결과라고 믿게 됩니다. 밖으로 나가기 전에 끝나므로 자리도 쓰지 않습니다. */
    const response = await post(
      { url: "https://github.com/a/b", roleId: "backend", githubLogin },
      "1.1.2.1",
    );

    expect(response.status).toBe(400);
    /* 주소가 틀린 것과 갈라 답해야 화면이 아이디 칸을 고치라고 합니다. */
    expect(await response.json()).toEqual({ ok: false, reason: "invalid_github_login" });
    expect(remainingSlots("1.1.2.1")).toBe(MAX_REQUESTS_PER_WINDOW);
  });

  it.each([
    ["@ 를 붙인 아이디", "@meteorqz6"],
    ["빈 아이디", "  "],
    ["null", null],
  ])("%s 는 받아서 수집으로 넘어간다 (#372)", async (_label, githubLogin) => {
    /* 수집에서 404 로 끝나면 아이디 검사는 통과한 것입니다. */
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({}, { status: 404 })),
    );

    const response = await post(
      { url: "https://github.com/a/b", roleId: "backend", githubLogin },
      "1.1.2.2",
    );

    expect(response.status).toBe(404);
  });

  it("수집까지 간 요청은 자리를 쓴다", async () => {
    /* GitHub 이 404 를 주면 라우트는 `not_found_or_private` 로 끝냅니다.
       모델은 못 불렀지만 **밖으로는 이미 나갔습니다.** 그래서 셉니다. */
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({}, { status: 404 })),
    );

    const response = await post(
      { url: "https://github.com/a/b", roleId: "backend" },
      "3.3.3.3",
    );

    expect(response.status).toBe(404);
    expect(remainingSlots("3.3.3.3")).toBe(MAX_REQUESTS_PER_WINDOW - 1);
  });

  it("GitHub 이 토큰을 거절하면 '없는 저장소' 가 아니라 토큰 문제로 답하고 알린다", async () => {
    /* 401 이 404 `not_found_or_private` 로 나가면 사용자는 자기 저장소 탓으로
       알고, 우리는 주소 실수와 섞여 토큰이 끊긴 줄 모릅니다(#339). */
    vi.stubEnv("DISCORD_ALERT_WEBHOOK_URL", "https://discord.test/hook");
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "");
    clearAlertHistory();
    const fetchMock = vi.fn(async (input: string | URL | Request, _init?: RequestInit) =>
      String(input).startsWith("https://discord.test/")
        ? new Response(null, { status: 204 })
        : Response.json({ message: "Bad credentials" }, { status: 401 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const response = await post(
      { url: "https://github.com/a/b", roleId: "backend" },
      "3.3.3.4",
    );

    expect(response.status).toBe(502);
    expect(await response.json()).toMatchObject({
      ok: false,
      reason: "github_auth_failed",
    });
    const alert = fetchMock.mock.calls.find(([input]) =>
      String(input).startsWith("https://discord.test/"),
    );
    expect(alert).toBeDefined();
    const content = JSON.parse(String((alert?.[1] as RequestInit).body)).content;
    expect(content).toContain("github_auth_failed");
    expect(content).toContain("GITHUB_TOKEN");
    /* 저장소 주소는 알림에 싣지 않습니다. */
    expect(content).not.toContain("github.com/a/b");
  });

  it("넘기면 429 와 Retry-After 를 준다", async () => {
    for (let i = 0; i < MAX_REQUESTS_PER_WINDOW; i += 1) takeSlot("4.4.4.4");

    const fetcher = vi.fn(async () => Response.json({}, { status: 404 }));
    vi.stubGlobal("fetch", fetcher);

    const response = await post(
      { url: "https://github.com/a/b", roleId: "backend" },
      "4.4.4.4",
    );

    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({
      ok: false,
      /* `github_rate_limited` 가 아닙니다 — 우리가 막았습니다. */
      reason: "analysis_rate_limited",
    });
    expect(Number(response.headers.get("Retry-After"))).toBeGreaterThan(0);

    /* **이 줄이 자리를 증명합니다.** 거절된 요청은 GitHub 으로 한 번도
       안 나갔습니다. 한도 검사가 수집 뒤로 밀리면 여기서 깨집니다. */
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("dryRun 도 똑같이 센다 — 수집은 이미 나간 뒤다", async () => {
    for (let i = 0; i < MAX_REQUESTS_PER_WINDOW; i += 1) takeSlot("5.5.5.5");

    const response = await post(
      { url: "https://github.com/a/b", roleId: "backend", dryRun: true },
      "5.5.5.5",
    );

    expect(response.status).toBe(429);
  });

  it("클라이언트가 다르면 서로의 자리를 안 먹는다", async () => {
    for (let i = 0; i < MAX_REQUESTS_PER_WINDOW; i += 1) takeSlot("6.6.6.6");

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({}, { status: 404 })),
    );

    expect((await post({ url: "https://github.com/a/b", roleId: "backend" }, "6.6.6.6")).status).toBe(429);
    expect((await post({ url: "https://github.com/a/b", roleId: "backend" }, "7.7.7.7")).status).toBe(404);
  });
});
