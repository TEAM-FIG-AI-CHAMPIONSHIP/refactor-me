import { describe, expect, it } from "vitest";
import { groupByMissing, ungrouped } from "./personalize";
import type { ExperienceInput } from "@/types/data";

const input = (...itemIds: string[]): ExperienceInput => ({
  catalogVersion: 4,
  itemIds,
});

const candidates = [
  "write-tests",
  "auth-access",
  "deploy-pipeline",
  "async-queue",
];

const s = (id: string, ...itemIds: string[]) => ({ id, itemIds });

describe("제안을 모자란 역량으로 묶기", () => {
  it("step 은 모자란 것이 딱 하나인 제안만 모으고, 그 하나가 묶음 이름이다", () => {
    const groups = groupByMissing(
      [s("a", "write-tests", "auth-access"), s("b", "auth-access")],
      input("write-tests"),
      candidates,
      "step",
    );
    expect(groups).toEqual([
      { itemId: "auth-access", suggestions: [s("a", "write-tests", "auth-access"), s("b", "auth-access")] },
    ]);
  });

  it("far 는 모자란 것이 둘 이상인 제안을 모은다", () => {
    const groups = groupByMissing(
      [s("a", "write-tests", "auth-access")],
      input(),
      candidates,
      "far",
    );
    expect(groups.map((g) => g.itemId)).toEqual(["write-tests", "auth-access"]);
  });

  /**
   * 모자란 것이 셋이면 셋 다 "이 제안이 요구하는 역량" 입니다. 어느 쪽으로
   * 세어도 거짓이 아니고, 화면은 "제안 N개가 이걸 써요" 로 읽습니다.
   */
  it("far 에서 한 제안이 여러 묶음에 들어간다", () => {
    const groups = groupByMissing(
      [s("a", "write-tests", "auth-access", "async-queue")],
      input(),
      candidates,
      "far",
    );
    expect(groups).toHaveLength(3);
    for (const group of groups) {
      expect(group.suggestions.map((x) => x.id)).toEqual(["a"]);
    }
  });

  it("딸린 제안이 많은 묶음이 먼저 오고, 동점이면 카탈로그 순서", () => {
    const groups = groupByMissing(
      [
        s("a", "auth-access", "write-tests"),
        s("b", "auth-access", "deploy-pipeline"),
        s("c", "write-tests", "async-queue"),
      ],
      input(),
      candidates,
      "far",
    );
    /* write-tests(a·c)와 auth-access(a·b)가 둘 다 2개로 동점이라 카탈로그
       순서가 가릅니다 — 후보 배열에서 write-tests 가 앞입니다. */
    expect(groups[0]).toMatchObject({ itemId: "write-tests" });
    expect(groups[0].suggestions).toHaveLength(2);
    expect(groups.map((g) => g.itemId)).toEqual([
      "write-tests",
      "auth-access",
      "deploy-pipeline",
      "async-queue",
    ]);
  });

  it("직무 밖 항목은 묶음 이름이 되지 않는다", () => {
    const groups = groupByMissing(
      [s("a", "write-tests", "motion")],
      input(),
      candidates,
      "far",
    );
    expect(groups.map((g) => g.itemId)).toEqual(["write-tests"]);
  });

  it("경험이 없으면 묶을 수 없다", () => {
    expect(groupByMissing([s("a", "write-tests")], null, candidates, "step")).toEqual([]);
  });

  it("적힌 역량이 없는 제안은 어느 묶음에도 안 들어간다", () => {
    expect(groupByMissing([s("a")], input("write-tests"), candidates, "far")).toEqual([]);
    expect(groupByMissing([s("a")], input("write-tests"), candidates, "step")).toEqual([]);
  });
});

describe("어느 묶음에도 못 들어간 제안", () => {
  it("모자란 역량이 전부 직무 밖이면 여기로 온다", () => {
    expect(
      ungrouped([s("a", "motion")], input(), candidates).map((x) => x.id),
    ).toEqual(["a"]);
  });

  it("이미 다 갖춘 제안은 여기 오지 않는다", () => {
    expect(
      ungrouped([s("a", "write-tests")], input("write-tests"), candidates),
    ).toEqual([]);
  });

  it("묶일 수 있는 제안은 여기 오지 않는다", () => {
    expect(
      ungrouped([s("a", "write-tests", "motion")], input(), candidates),
    ).toEqual([]);
  });
});
