import { describe, expect, it } from "vitest";
import { reverseMatch, type ReverseCandidate } from "./personalize";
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

describe("카드 한 줄", () => {
  /* 칸마다 다른 요약(`지금 만들 프로젝트 2개` · `부하 테스트를 새로 다뤄 볼
     프로젝트 1개` · `… 쪽을 자주 다뤄요`)이었던 것을, 모든 칸에서 "이 회사가
     무엇을 하는 곳인지" 로 맞췄습니다. */
  it("칸과 상관없이 첫 번째 영역 이름을 그대로 적는다", () => {
    const matches = reverseMatch(
      [
        company("toss", [["write-tests"]], ["결제 원장과 정산"]),
        company("naver", [["write-tests", "load-test"]], ["검색 품질 개선"]),
        company("kakao", [["x", "y"]], ["대규모 트랜잭션 처리", "검색 품질"]),
      ],
      input("write-tests"),
    );
    expect(matches?.map((m) => [m.stage, m.body])).toEqual([
      ["fit", "결제 원장과 정산"],
      ["step", "검색 품질 개선"],
      ["far", "대규모 트랜잭션 처리"],
    ]);
  });

  it('"자주 다뤄요" 같은 꾸밈말을 붙이지 않는다', () => {
    const matches = reverseMatch(
      [company("kakao", [["x", "y"]], ["대규모 트랜잭션 처리"])],
      input("write-tests"),
    );
    expect(matches?.[0].body).not.toContain("자주");
  });

  it("영역이 하나도 없으면 지어내지 않고 비워 둔다", () => {
    const matches = reverseMatch(
      [company("kakao", [["x", "y"]], [])],
      input("write-tests"),
    );
    expect(matches?.[0].body).toBe("");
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
