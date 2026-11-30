import { afterEach, describe, expect, it, vi } from "vitest";
import { sendDiscordAlert } from "./discord";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("sendDiscordAlert", () => {
  it("주소가 없으면 아무 데도 보내지 않는다", async () => {
    /* 값을 안 넣은 로컬 · 테스트 · 팀원 환경이 이 길입니다. */
    vi.stubEnv("DISCORD_ALERT_WEBHOOK_URL", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    expect(await sendDiscordAlert("hello")).toBe("skipped");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("주소가 있으면 본문을 보내고, 사람을 부르지 않게 한다", async () => {
    vi.stubEnv("DISCORD_ALERT_WEBHOOK_URL", "https://discord.test/hook");
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    expect(await sendDiscordAlert("@everyone 분석 실패")).toBe("sent");

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://discord.test/hook");
    expect(JSON.parse(String(init.body))).toEqual({
      content: "@everyone 분석 실패",
      allowed_mentions: { parse: [] },
    });
  });

  it("Discord 가 거절하거나 죽어도 던지지 않는다", async () => {
    /* 알림이 실패했다고 사용자 요청이 실패하면 안 됩니다. */
    vi.stubEnv("DISCORD_ALERT_WEBHOOK_URL", "https://discord.test/hook");

    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 429 })));
    expect(await sendDiscordAlert("x")).toBe("failed");

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("network down");
      }),
    );
    expect(await sendDiscordAlert("x")).toBe("failed");
  });

  it("2,000자 제한에 걸리지 않게 자른다", async () => {
    vi.stubEnv("DISCORD_ALERT_WEBHOOK_URL", "https://discord.test/hook");
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    await sendDiscordAlert("가".repeat(5_000));

    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body)).content.length).toBeLessThan(2_000);
  });
});
