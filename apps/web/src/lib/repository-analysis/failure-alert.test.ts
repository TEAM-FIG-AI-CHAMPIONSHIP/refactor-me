import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildAlertMessage,
  clearAlertHistory,
  notifyAnalysisFailure,
  shouldAlert,
} from "./failure-alert";

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  clearAlertHistory();
  vi.stubEnv("DISCORD_ALERT_WEBHOOK_URL", "https://discord.test/hook");
  /* Sentry 는 DSN 이 없으면 꺼집니다. 이 테스트는 Discord 쪽만 봅니다. */
  vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "");
  fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function sentContent(call = 0): string {
  const [, init] = fetchMock.mock.calls[call] as [string, RequestInit];
  return JSON.parse(String(init.body)).content;
}

describe("무엇을 알리는가", () => {
  it("우리 쪽 사정으로 실패한 것만 알린다", () => {
    for (const reason of [
      "llm_unavailable",
      "analysis_credit_exhausted",
      "analysis_budget_exceeded",
      "analysis_timeout",
      "invalid_llm_response",
      "github_rate_limited",
      "github_auth_failed",
    ] as const) {
      expect(shouldAlert(reason), reason).toBe(true);
    }
  });

  it("사용자가 고칠 일은 알리지 않는다", async () => {
    /* 이것까지 보내면 채널이 시끄러워져 봐야 할 알림을 놓칩니다. */
    for (const reason of [
      "invalid_url",
      "not_found_or_private",
      "no_usable_evidence",
      "analysis_rate_limited",
    ] as const) {
      expect(await notifyAnalysisFailure(reason, { roleId: "backend" })).toBe("skipped");
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("알림 내용", () => {
  it("키가 거절되면 키 문제라고 말하고 할 일을 적는다", async () => {
    await notifyAnalysisFailure("llm_unavailable", {
      roleId: "backend",
      cause: "key_invalid",
    });

    const content = sentContent();
    expect(content).toContain("llm_unavailable (key_invalid)");
    expect(content).toContain("키를 거절");
    expect(content).toContain("새 키를 Vercel 에 넣은 뒤 다시 배포");
    expect(content).toContain("backend");
  });

  it("저장소 주소를 받지 않는다 — 보낼 길이 없다", () => {
    /* 인자에 주소가 들어갈 자리가 없다는 것이 보장입니다. 누가 자리를 만들면
       이 테스트의 호출이 타입 오류로 깨지지 않으므로, 문구에 주소 모양이
       없는지도 같이 봅니다. */
    const message = buildAlertMessage("analysis_timeout", { roleId: "frontend" });
    expect(message).not.toMatch(/github\.com/);
  });
});

describe("조용한 시간", () => {
  it("같은 이유는 10분 안에 한 번만 보낸다", async () => {
    /* 키가 만료되면 누르는 사람마다 같은 실패가 납니다. */
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-25T05:00:00Z"));
    const context = { roleId: "backend", cause: "key_invalid" } as const;

    expect(await notifyAnalysisFailure("llm_unavailable", context)).toBe("sent");
    expect(await notifyAnalysisFailure("llm_unavailable", context)).toBe("skipped");

    vi.setSystemTime(new Date("2026-11-25T05:11:00Z"));
    expect(await notifyAnalysisFailure("llm_unavailable", context)).toBe("sent");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("이유가 다르면 따로 센다", async () => {
    /* 키 문제에 묻혀 잔액 소진을 놓치면 안 됩니다. */
    await notifyAnalysisFailure("llm_unavailable", { roleId: "backend", cause: "key_invalid" });
    await notifyAnalysisFailure("analysis_credit_exhausted", { roleId: "backend" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
