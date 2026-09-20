import { describe, expect, it } from "vitest";
import {
  ANALYSIS_VERSION_FIELDS,
  currentAnalysisVersions,
  isCurrentAnalysis,
} from "./versions";

/**
 * 버전이 하나 더 늘 때 **두 장치가 같이 움직이게** 하는 자입니다.
 *
 * 이 구멍의 뿌리는 값이 빠진 것이 아니라 목록이 둘이었던 것입니다 — 서버
 * 캐시는 넷을 보고 세션 후보는 하나를 봤습니다. 이제 목록은 하나뿐이라,
 * 그 하나가 `AnalysisVersions` 를 다 덮는지만 재면 됩니다.
 */
describe("ANALYSIS_VERSION_FIELDS", () => {
  it("AnalysisVersions 의 필드를 하나도 빠뜨리지 않는다", () => {
    /* `currentAnalysisVersions` 는 `AnalysisVersions` 를 돌려주므로 필드를
       더하면 타입이 먼저 막습니다. 그 뒤 이 자가 "목록에도 넣었는가" 를
       묻습니다. 빠뜨리면 그 값은 "달라도 같은 결과로 친다" 가 됩니다. */
    expect([...ANALYSIS_VERSION_FIELDS].sort()).toEqual(
      Object.keys(currentAnalysisVersions(1)).sort(),
    );
  });
});

describe("isCurrentAnalysis", () => {
  const CATALOG_VERSION = 4;
  const now = currentAnalysisVersions(CATALOG_VERSION);

  it("지금 기준이면 참이다", () => {
    expect(isCurrentAnalysis(now, CATALOG_VERSION)).toBe(true);
  });

  for (const field of ANALYSIS_VERSION_FIELDS) {
    it(`${field} 가 다르면 거짓이다`, () => {
      const stale = { ...now, [field]: now[field] + 1 };
      expect(isCurrentAnalysis(stale, CATALOG_VERSION)).toBe(false);
    });
  }

  it("버전이 없으면 거짓이다", () => {
    expect(isCurrentAnalysis(undefined, CATALOG_VERSION)).toBe(false);
  });
});
