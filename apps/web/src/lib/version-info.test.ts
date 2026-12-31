import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getExperienceCatalog, listCombinations } from "./data";
import { currentAnalysisVersions } from "./repository-analysis/versions";

/* 버전과 커밋은 모듈을 읽는 순간 정해집니다. 환경변수를 먼저 넣고 새로 읽습니다. */
async function load(env: Record<string, string>) {
  for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
  const { versionInfo } = await import("./version-info");
  return versionInfo();
}

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_APP_VERSION", "");
  vi.stubEnv("NEXT_PUBLIC_APP_COMMIT", "");
  vi.stubEnv("ANTHROPIC_MODEL", "");
});
afterEach(() => vi.unstubAllEnvs());

describe("versionInfo", () => {
  it("배포가 넣은 버전과 커밋을 그대로 낸다", async () => {
    const info = await load({
      NEXT_PUBLIC_APP_VERSION: "v1.2.3",
      NEXT_PUBLIC_APP_COMMIT: "abc123",
    });
    expect(info).toMatchObject({ version: "v1.2.3", commit: "abc123" });
  });

  it("버전을 넣지 않은 빌드는 빈 값이 아니라 unreleased 로 낸다", async () => {
    expect(await load({})).toMatchObject({
      version: "unreleased",
      commit: null,
    });
  });

  it("분석 결과를 가르는 버전 넷과 모델을 모두 싣는다", async () => {
    const info = await load({ ANTHROPIC_MODEL: "model-under-test" });
    expect(info.analysis).toEqual({
      ...currentAnalysisVersions(getExperienceCatalog().version),
      model: "model-under-test",
    });
  });

  it("데이터 기준일은 조합들의 가장 이른 날과 늦은 날이다", async () => {
    const { data } = await load({});
    expect(data.combinations).toBeGreaterThan(0);
    expect(data.combinations).toBeLessThanOrEqual(listCombinations().length);
    expect(data.asOf?.oldest).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(data.asOf?.newest).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(data.asOf!.oldest <= data.asOf!.newest).toBe(true);
  });
});
