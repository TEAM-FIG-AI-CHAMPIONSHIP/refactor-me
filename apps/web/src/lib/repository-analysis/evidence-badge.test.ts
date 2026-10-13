import { describe, expect, it } from "vitest";
import { EVIDENCE_GROUP_ORDER, evidenceGroup } from "./evidence-badge";

/**
 * 묶음 문구가 "사용자가 했다" 로 읽히지 않는지, 둘이 서로 다른 일을 요구하는지
 * 봅니다(#218 · #330).
 */
describe("evidenceGroup", () => {
  it("두 등급의 제목과 설명이 다르다 — 색만으로 가르지 않는다", () => {
    const found = evidenceGroup("strong_signal");
    const uncertain = evidenceGroup("needs_confirmation");

    expect(found.label).not.toBe(uncertain.label);
    expect(found.description).not.toBe(uncertain.description);
    expect(found.kind).toBe("found");
    expect(uncertain.kind).toBe("uncertain");
  });

  it("사용자가 했다고 단정하는 말을 쓰지 않는다", () => {
    for (const level of EVIDENCE_GROUP_ORDER) {
      const { label, description } = evidenceGroup(level);
      expect(label).not.toMatch(/확인됨|하셨|했습니다|검증/);
      expect(description).not.toMatch(/확인됨|하셨|했습니다|검증/);
    }
  });

  it("근거가 확실한 묶음을 먼저 놓는다", () => {
    expect(EVIDENCE_GROUP_ORDER).toEqual([
      "strong_signal",
      "needs_confirmation",
    ]);
  });
});
