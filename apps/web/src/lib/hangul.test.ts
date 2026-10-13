import { describe, expect, it } from "vitest";
import { objectParticle } from "./hangul";

describe("objectParticle", () => {
  it("받침이 있으면 을", () => {
    expect(objectParticle("성능 병목 개선")).toBe("을");
    expect(objectParticle("모니터링·관측성 구성")).toBe("을");
  });

  it("받침이 없으면 를", () => {
    expect(objectParticle("배포 자동화")).toBe("를");
  });

  it("끝의 빈칸은 건너뛰고 마지막 글자를 본다", () => {
    expect(objectParticle("장애 원인 분석 ")).toBe("을");
  });

  it("영문 · 숫자로 끝나면 둘 다 적는다", () => {
    expect(objectParticle("CI")).toBe("을(를)");
    expect(objectParticle("OAuth 2")).toBe("을(를)");
    expect(objectParticle("")).toBe("을(를)");
  });
});
