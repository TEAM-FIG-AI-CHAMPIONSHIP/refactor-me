import { describe, expect, it } from "vitest";
import { withJosa } from "./josa";

describe("조사 붙이기", () => {
  it("받침이 있으면 앞의 조사", () => {
    expect(withJosa("검색 기반 근거 연결", "이에요", "예요")).toBe(
      "검색 기반 근거 연결이에요",
    );
    expect(withJosa("GS리테일", "은", "는")).toBe("GS리테일은");
  });

  it("받침이 없으면 뒤의 조사", () => {
    expect(withJosa("토스", "은", "는")).toBe("토스는");
    expect(withJosa("스케줄 작업 처리", "을", "를")).toBe("스케줄 작업 처리를");
  });

  it("한글로 끝나지 않으면 받침이 있는 쪽", () => {
    expect(withJosa("NHN Cloud", "이", "가")).toBe("NHN Cloud이");
  });
});
