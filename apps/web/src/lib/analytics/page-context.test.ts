import { describe, expect, it } from "vitest";
import { routes } from "@/lib/routes";
import { pageContext } from "./page-context";

describe("pageContext", () => {
  it("routes.ts 가 만드는 주소를 모두 화면 이름으로 읽는다", () => {
    expect(pageContext(routes.home)).toEqual({ screen: "home" });
    expect(pageContext(routes.companies)).toEqual({ screen: "companies" });
    expect(pageContext(routes.companyResult("toss", "backend"))).toEqual({
      screen: "company_result",
      company: "toss",
      role: "backend",
    });
    expect(pageContext(routes.match)).toEqual({ screen: "match_role" });
    expect(pageContext(routes.matchRepository("frontend"))).toEqual({
      screen: "match_repository",
      role: "frontend",
    });
    expect(pageContext(routes.matchExperience("frontend"))).toEqual({
      screen: "match_experience",
      role: "frontend",
    });
    expect(pageContext(routes.matchResult("data-ai"))).toEqual({
      screen: "match_result",
      role: "data-ai",
    });
    expect(pageContext(routes.matchCompany("mobile", "kakao"))).toEqual({
      screen: "match_company",
      role: "mobile",
      company: "kakao",
    });
  });

  it("끝의 빗금과 인코딩된 글자를 견딘다", () => {
    expect(pageContext("/companies/")).toEqual({ screen: "companies" });
    expect(pageContext("/companies/%EC%98%A4%EB%8A%98/backend")).toEqual({
      screen: "company_result",
      company: "오늘",
      role: "backend",
    });
    // 깨진 인코딩은 던지지 않고 그대로 둔다
    expect(pageContext("/companies/%E0%A4%A/backend").company).toBe("%E0%A4%A");
  });

  it("모르는 주소는 other 로 떨어뜨리고 회사 · 직무를 붙이지 않는다", () => {
    expect(pageContext("/dev/error-lab")).toEqual({ screen: "other" });
    expect(pageContext("/companies/toss")).toEqual({ screen: "other" });
    expect(pageContext("/match/backend/me")).toEqual({ screen: "other" });
    expect(pageContext("/match/backend/result/toss/extra")).toEqual({
      screen: "other",
    });
  });
});
