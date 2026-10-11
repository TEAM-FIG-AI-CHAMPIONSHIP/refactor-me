import { describe, expect, it } from "vitest";
import {
  groupByMissing,
  reverseMatch,
  type ReverseCandidate,
} from "./personalize";
import type { ExperienceInput } from "@/types/data";

const input = (...itemIds: string[]): ExperienceInput => ({
  catalogVersion: 4,
  itemIds,
});

/** 판정에 쓰이는 것만 채웁니다 — 그 외 값은 화면 표시용이라 고정해 둡니다. */
const company = (
  slug: string,
  suggestionItemIds: string[][],
  domains: string[] = ["대규모 트랜잭션 처리"],
): ReverseCandidate => ({
  company: { slug, name: slug, status: "published" },
  jobSlug: "backend",
  domains: domains.map((label) => ({ label })),
  suggestionItemIds,
});

const stageOf = (matches: ReturnType<typeof reverseMatch>, slug: string) =>
  matches?.find((m) => m.company.slug === slug)?.stage;

describe("회사를 3단계로 접기 (#165 결정 1 · A안)", () => {
  it("fit 제안이 하나라도 있으면 회사도 fit", () => {
    /* 두 번째 제안은 두 개가 모자라 far 지만, 첫 번째가 fit 이므로 회사는 fit. */
    const matches = reverseMatch(
      [company("toss", [["write-tests"], ["auth-access", "deploy-pipeline"]])],
      input("write-tests"),
    );
    expect(stageOf(matches, "toss")).toBe("fit");
  });

  it("fit 이 없고 step 이 하나라도 있으면 회사는 step", () => {
    const matches = reverseMatch(
      [
        company("naver", [
          ["write-tests", "auth-access"],
          ["a", "b", "c"],
        ]),
      ],
      input("write-tests"),
    );
    expect(stageOf(matches, "naver")).toBe("step");
  });

  it("fit 도 step 도 없으면 far", () => {
    const matches = reverseMatch(
      [company("kakao", [["a", "b"], ["c", "d", "e"]])],
      input("write-tests"),
    );
    expect(stageOf(matches, "kakao")).toBe("far");
  });

  it("제안이 하나도 없는 회사는 far — 빈 배열을 '전부 겹친다' 로 읽지 않는다", () => {
    const matches = reverseMatch([company("empty", [])], input("write-tests"));
    expect(stageOf(matches, "empty")).toBe("far");
  });

  /**
   * 비율로 접지 않는다는 것을 고정합니다. 제안 5개 중 fit 이 1개뿐이어도
   * 회사는 fit 입니다 — "절반 이상" 같은 임계값을 쓰지 않습니다.
   */
  it("제안 5개 중 fit 이 하나뿐이어도 회사는 fit (비율로 접지 않는다)", () => {
    const matches = reverseMatch(
      [
        company("one-fit", [
          ["write-tests"],
          ["a", "b"],
          ["c", "d"],
          ["e", "f"],
          ["g", "h"],
        ]),
      ],
      input("write-tests"),
    );
    expect(stageOf(matches, "one-fit")).toBe("fit");
  });
});

describe("나눌 수 없을 때", () => {
  it("경험이 없으면 null", () => {
    expect(reverseMatch([company("toss", [["write-tests"]])], null)).toBeNull();
  });

  /**
   * 가장 조심할 경우입니다. 억지로 나누면 전 회사가 far 로 몰려서, 나눠 준
   * 것처럼 보이지만 실은 아무것도 나누지 못한 화면이 됩니다.
   */
  it("경험 화면에 들어왔지만 하나도 고르지 않았으면 null", () => {
    expect(reverseMatch([company("toss", [["write-tests"]])], input())).toBeNull();
  });
});

describe("세 칸을 모두 노출하고 줄을 세우지 않는다", () => {
  it("회사를 걸러내지 않는다 — 받은 수만큼 그대로 돌려준다", () => {
    const matches = reverseMatch(
      [
        company("a", [["write-tests"]]),
        company("b", [["write-tests", "x"]]),
        company("c", [["x", "y"]]),
      ],
      input("write-tests"),
    );
    expect(matches).toHaveLength(3);
    expect(matches?.map((m) => m.stage)).toEqual(["fit", "step", "far"]);
  });

  it("받은 순서를 그대로 지킨다 — 칸으로 정렬하지 않는다", () => {
    const matches = reverseMatch(
      [
        company("far-first", [["x", "y"]]),
        company("fit-second", [["write-tests"]]),
      ],
      input("write-tests"),
    );
    expect(matches?.map((m) => m.company.slug)).toEqual([
      "far-first",
      "fit-second",
    ]);
  });
});

describe("카드 문장", () => {
  it("fit — 지금 시작할 수 있는 과제 개수만 적는다", () => {
    const matches = reverseMatch(
      [company("toss", [["write-tests"], ["write-tests"], ["x", "y"]])],
      input("write-tests"),
    );
    expect(matches?.[0].body).toBe("지금 만들 프로젝트 2개");
  });

  /**
   * 이름과 개수가 **같은 항목에서** 나오는지 고정합니다.
   *
   * 아래 회사는 step 제안이 셋이지만 그중 둘만 `부하 테스트` 가 모자랍니다.
   * 전에는 이름은 `부하 테스트`, 개수는 step 제안 전체(3)를 적어 두 값이
   * 다른 데서 나왔는데, 한 문장으로 합치면 "부하 테스트 하나만 배우면 과제
   * 3개" 라는 거짓말이 됩니다 — 나머지 하나는 `인증·권한` 이 모자라
   * 부하 테스트를 배워도 시작할 수 없습니다(#221).
   */
  it("step — 배울 경험 하나와, 그 하나에 걸린 과제 수를 적는다", () => {
    const matches = reverseMatch(
      [
        company("naver", [
          ["write-tests", "load-test"],
          ["write-tests", "load-test"],
          ["write-tests", "auth-access"],
        ]),
      ],
      input("write-tests"),
      { "load-test": "부하 테스트", "auth-access": "인증·권한" },
    );
    expect(matches?.[0].body).toBe("부하 테스트를 새로 다뤄 볼 프로젝트 2개");
  });

  it("step — 카탈로그에 이름이 없으면 id 를 그대로 둔다 (칸이 비지 않게)", () => {
    const matches = reverseMatch(
      [company("naver", [["write-tests", "unknown-id"]])],
      input("write-tests"),
    );
    expect(matches?.[0].body).toBe("unknown-id을(를) 새로 다뤄 볼 프로젝트 1개");
  });

  it("step 동점이면 카탈로그에서 앞선 경험을 고르고 /me 첫 묶음과 같다", () => {
    /* 제안 순서는 b 가 먼저입니다. 카탈로그는 a 가 앞입니다. 둘 다 1개라
       카드 문장과 묶음 첫 이름이 둘 다 a 여야 합니다. */
    const suggestions = [
      { itemIds: ["write-tests", "b"] },
      { itemIds: ["write-tests", "a"] },
    ];
    const catalogOrder = ["a", "b"];
    const matches = reverseMatch(
      [company("naver", suggestions.map((s) => s.itemIds))],
      input("write-tests"),
      { a: "에이", b: "비" },
      catalogOrder,
    );
    expect(matches?.[0].body).toBe("에이를 새로 다뤄 볼 프로젝트 1개");

    const groups = groupByMissing(
      suggestions,
      input("write-tests"),
      catalogOrder,
      "step",
    );
    expect(groups[0]?.itemId).toBe("a");
  });

  it("step 직무 밖 항목은 세지 않아 카드와 /me 첫 묶음이 같다", () => {
    /* x 는 카탈로그 밖이고 두 번 모자랍니다. a 는 안이고 한 번입니다.
       카드가 x 를 적으면 /me 에는 a 묶음만 있습니다. */
    const suggestions = [
      { itemIds: ["write-tests", "x"] },
      { itemIds: ["write-tests", "x"] },
      { itemIds: ["write-tests", "a"] },
    ];
    const catalogOrder = ["a", "b"];
    const matches = reverseMatch(
      [company("naver", suggestions.map((s) => s.itemIds))],
      input("write-tests"),
      { a: "에이", x: "밖" },
      catalogOrder,
    );
    expect(matches?.[0].body).toBe("에이를 새로 다뤄 볼 프로젝트 1개");

    const groups = groupByMissing(
      suggestions,
      input("write-tests"),
      catalogOrder,
      "step",
    );
    expect(groups.map((group) => group.itemId)).toEqual(["a"]);
  });

  it("step 이 전부 직무 밖이면 묶음 이름을 짓지 않는다", () => {
    const matches = reverseMatch(
      [company("naver", [["write-tests", "x"], ["write-tests", "y"]])],
      input("write-tests"),
      { x: "밖", y: "바깥" },
      ["a"],
    );
    expect(matches?.[0].stage).toBe("step");
    expect(matches?.[0].body).toBe("새로 다뤄 볼 프로젝트 2개");
    expect(
      groupByMissing(
        [
          { itemIds: ["write-tests", "x"] },
          { itemIds: ["write-tests", "y"] },
        ],
        input("write-tests"),
        ["a"],
        "step",
      ),
    ).toEqual([]);
  });

  it("조사는 괄호를 빼고 보고, 한글이 없으면 을(를) 이다", () => {
    const withParen = reverseMatch(
      [company("naver", [["write-tests", "k6"]])],
      input("write-tests"),
      { k6: "부하 테스트(k6)" },
      ["k6"],
    );
    expect(withParen?.[0].body).toBe(
      "부하 테스트(k6)를 새로 다뤄 볼 프로젝트 1개",
    );

    const latin = reverseMatch(
      [company("toss", [["write-tests", "oauth"]])],
      input("write-tests"),
      { oauth: "OAuth 2.0" },
      ["oauth"],
    );
    expect(latin?.[0].body).toBe("OAuth 2.0을(를) 새로 다뤄 볼 프로젝트 1개");
  });

  it("far — 모자란 것을 늘어놓지 않고 이 조직이 다루는 주제를 적는다", () => {
    const matches = reverseMatch(
      [company("kakao", [["x", "y"]], ["대규모 트랜잭션 처리", "검색 품질"])],
      input("write-tests"),
    );
    expect(matches?.[0].body).toBe("대규모 트랜잭션 처리 쪽을 자주 다뤄요");
  });

  it("far — 영역이 하나도 없으면 주제 문장을 지어내지 않는다", () => {
    const matches = reverseMatch(
      [company("kakao", [["x", "y"]], [])],
      input("write-tests"),
    );
    expect(matches?.[0].body).toBe(
      "처음 다뤄 볼 경험이 여럿인 프로젝트예요",
    );
  });

  /**
   * 카드는 **문장이 아니라 요약**입니다. 칸 머리의 설명이 이미 뼈대를
   * 말하므로, 카드마다 다른 것(경험 이름·수)만 남깁니다. `far` 만 문장을
   * 지킵니다 — 세는 자리가 아니라서 뼈대를 걷어내면 라벨만 남습니다(#221).
   */
  it("fit·step 은 요약, far 만 문장", () => {
    const matches = reverseMatch(
      [
        company("toss", [["write-tests"]]),
        company("naver", [["write-tests", "load-test"]]),
        company("kakao", [["x", "y"]], ["대규모 트랜잭션 처리"]),
      ],
      input("write-tests"),
      { "load-test": "부하 테스트" },
    );
    expect(matches?.map((m) => m.body)).toEqual([
      "지금 만들 프로젝트 1개",
      "부하 테스트를 새로 다뤄 볼 프로젝트 1개",
      "대규모 트랜잭션 처리 쪽을 자주 다뤄요",
    ]);
  });

  it("fit 과 far 에는 배울 경험을 적지 않는다 — 셀 것이 아니다", () => {
    const matches = reverseMatch(
      [company("toss", [["write-tests"]]), company("kakao", [["x", "y"]])],
      input("write-tests"),
    );
    expect(matches?.[0].body).not.toContain("하나 ·");
    expect(matches?.[1].body).not.toContain("하나 ·");
  });
});

describe("화면이 그릴 수 있는 모양인지", () => {
  it("카드가 링크를 만들 수 있게 직무와 회사 표시를 그대로 넘긴다", () => {
    const matches = reverseMatch(
      [
        {
          company: {
            slug: "toss",
            name: "토스",
            mark: "토",
            logoSrc: "/companies/toss.png",
            status: "published",
          },
          jobSlug: "backend",
          domains: [{ label: "결제" }],
          suggestionItemIds: [["write-tests"]],
        },
      ],
      input("write-tests"),
    );
    expect(matches?.[0].company).toEqual({
      slug: "toss",
      name: "토스",
      mark: "토",
      logoSrc: "/companies/toss.png",
      status: "published",
    });
    expect(matches?.[0].jobSlug).toBe("backend");
  });
});
