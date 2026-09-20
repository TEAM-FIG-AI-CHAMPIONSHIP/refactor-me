import { describe, expect, it } from "vitest";
import { evidenceBadge } from "./evidence-badge";

/**
 * 배지 문구가 "사용자가 했다" 로 읽히지 않는지, 색만으로 갈리지 않는지 봅니다(#218).
 */
describe("evidenceBadge", () => {
  it("두 등급의 말과 테두리 모양이 다르다 — 색만으로 가르지 않는다", () => {
    const found = evidenceBadge("strong_signal");
    const uncertain = evidenceBadge("needs_confirmation");

    expect(found.label).not.toBe(uncertain.label);
    expect(found.kind).toBe("found");
    expect(uncertain.kind).toBe("uncertain");
  });

  it("사용자가 했다고 단정하는 말을 쓰지 않는다", () => {
    for (const level of ["strong_signal", "needs_confirmation"] as const) {
      const { label } = evidenceBadge(level);
      expect(label).not.toMatch(/확인됨|하셨|했습니다|검증/);
    }
  });
});
