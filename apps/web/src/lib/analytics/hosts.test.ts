import { describe, expect, it } from "vitest";
import { POSTHOG_RELAY_PATH, posthogRegion, posthogRewrites } from "./hosts";

describe("posthogRegion", () => {
  it("유럽 주소일 때만 유럽으로 보낸다", () => {
    expect(posthogRegion("https://eu.i.posthog.com").ingest).toBe(
      "https://eu.i.posthog.com",
    );
    expect(posthogRegion(" https://eu.i.posthog.com/ ").ui).toBe(
      "https://eu.posthog.com",
    );
  });

  it("비어 있거나 다른 값이면 미국으로 보낸다", () => {
    expect(posthogRegion(undefined).ingest).toBe("https://us.i.posthog.com");
    expect(posthogRegion("").ingest).toBe("https://us.i.posthog.com");
    expect(posthogRegion("https://us.i.posthog.com").assets).toBe(
      "https://us-assets.i.posthog.com",
    );
  });
});

describe("posthogRewrites", () => {
  /* 받는 서버로 넘기는 줄이 먼저 오면 꾸러미 파일 요청까지 받는 서버로 가서
     PostHog 안내와 어긋납니다. */
  it("꾸러미 파일 경로를 받는 서버 경로보다 먼저 둔다", () => {
    const rules = posthogRewrites(undefined);
    expect(rules.map((r) => r.source)).toEqual([
      `${POSTHOG_RELAY_PATH}/static/:path*`,
      `${POSTHOG_RELAY_PATH}/array/:path*`,
      `${POSTHOG_RELAY_PATH}/:path*`,
    ]);
    expect(rules.at(-1)?.destination).toBe("https://us.i.posthog.com/:path*");
  });

  it("지역을 바꾸면 세 줄이 모두 같은 지역으로 간다", () => {
    const rules = posthogRewrites("https://eu.i.posthog.com");
    for (const rule of rules) {
      expect(rule.destination).toMatch(/^https:\/\/eu(-assets)?\.i\.posthog\.com\//);
    }
  });
});
