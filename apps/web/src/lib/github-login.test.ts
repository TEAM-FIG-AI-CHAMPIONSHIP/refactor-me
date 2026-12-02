import { describe, expect, it } from "vitest";
import { cleanGithubLogin, isGithubLogin, sameGithubLogin } from "./github-login";

describe("cleanGithubLogin", () => {
  it("앞뒤 공백과 앞에 붙은 @ 를 지운다", () => {
    /* 프로필에서 `@아이디` 를 그대로 복사해 넣는 경우입니다. */
    expect(cleanGithubLogin("  @meteorqz6 ")).toBe("meteorqz6");
  });

  it("가운데 @ 는 지우지 않는다", () => {
    expect(cleanGithubLogin("a@b")).toBe("a@b");
  });
});

describe("isGithubLogin", () => {
  it.each(["meteorqz6", "Ji-Woo-Kim", "a", "a".repeat(39), "0day"])("%s 는 받는다", (login) => {
    expect(isGithubLogin(login)).toBe(true);
  });

  it.each([
    ["빈 값", ""],
    ["하이픈으로 시작", "-meteorqz6"],
    ["공백", "meteor qz6"],
    ["40자", "a".repeat(40)],
    ["밑줄", "meteor_qz6"],
    ["@ 가 남은 값", "@meteorqz6"],
  ])("%s 는 받지 않는다", (_label, login) => {
    expect(isGithubLogin(login)).toBe(false);
  });
});

describe("sameGithubLogin", () => {
  it("대소문자와 앞의 @ 는 가리지 않는다", () => {
    expect(sameGithubLogin("MeteorQZ6", "@meteorqz6")).toBe(true);
  });

  it("아이디를 넣지 않은 것끼리는 같다", () => {
    /* 이 칸이 생기기 전에 세션에 담긴 분석(`undefined`)과 아이디 칸이 빈
       지금 화면(`""`)은 같은 조건으로 낸 것입니다. */
    expect(sameGithubLogin(undefined, "")).toBe(true);
    expect(sameGithubLogin(null, "  ")).toBe(true);
  });

  it("한쪽만 아이디가 있으면 다르다", () => {
    expect(sameGithubLogin(null, "meteorqz6")).toBe(false);
    expect(sameGithubLogin("meteorqz6", "")).toBe(false);
  });

  it("다른 아이디는 다르다", () => {
    expect(sameGithubLogin("meteorqz6", "DaeunSon")).toBe(false);
  });
});
