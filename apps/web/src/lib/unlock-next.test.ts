import { describe, expect, it } from "vitest";
import { unlockNext } from "./personalize";
import type { ExperienceInput } from "@/types/data";

const input = (...itemIds: string[]): ExperienceInput => ({
  catalogVersion: 4,
  itemIds,
});

/** 이 직무에서 고를 수 있는 항목. 순서가 곧 카탈로그 순서입니다. */
const candidates = [
  "write-tests",
  "auth-access",
  "deploy-pipeline",
  "async-queue",
];

describe("하나만 더 익히면 무엇이 열리는지", () => {
  it("하나만 모자란 제안의 그 항목을 열리는 것으로 센다", () => {
    const unlocks = unlockNext(
      [["write-tests", "auth-access"]],
      input("write-tests"),
      candidates,
    );
    expect(unlocks).toEqual([{ itemId: "auth-access", opens: 1, nears: 0 }]);
  });

  it("같은 항목에 걸린 제안이 여럿이면 합쳐 센다", () => {
    const unlocks = unlockNext(
      [
        ["write-tests", "auth-access"],
        ["deploy-pipeline", "auth-access"],
      ],
      input("write-tests", "deploy-pipeline"),
      candidates,
    );
    expect(unlocks).toEqual([{ itemId: "auth-access", opens: 2, nears: 0 }]);
  });

  /**
   * `far` 는 모자란 것이 2개 이상이라 하나를 더해도 최선이 `step` 입니다.
   * 그래서 이쪽은 `opens` 가 아니라 `nears` 로 셉니다.
   */
  it("둘 모자란 제안은 열리는 것이 아니라 가까워지는 것으로 센다", () => {
    const unlocks = unlockNext(
      [["write-tests", "auth-access"]],
      input(),
      candidates,
    );
    expect(unlocks).toEqual([
      { itemId: "write-tests", opens: 0, nears: 1 },
      { itemId: "auth-access", opens: 0, nears: 1 },
    ]);
  });

  it("셋 이상 모자란 제안은 하나로 칸이 안 바뀌므로 세지 않는다", () => {
    const unlocks = unlockNext(
      [["write-tests", "auth-access", "deploy-pipeline"]],
      input(),
      candidates,
    );
    expect(unlocks).toEqual([]);
  });

  it("열리는 것이 많은 항목이 먼저 오고, 동점이면 가까워지는 것으로 가른다", () => {
    const unlocks = unlockNext(
      [
        ["auth-access"],
        ["auth-access", "write-tests"],
        ["deploy-pipeline"],
        ["deploy-pipeline", "async-queue"],
        ["write-tests", "async-queue"],
      ],
      input(),
      candidates,
    );
    /* auth-access·deploy-pipeline 은 opens 1 로 동점이고, nears 는 각각 1 로
       또 동점이라 카탈로그 순서가 가릅니다. */
    expect(unlocks.map((u) => u.itemId)).toEqual([
      "auth-access",
      "deploy-pipeline",
      "write-tests",
      "async-queue",
    ]);
    expect(unlocks[0]).toEqual({ itemId: "auth-access", opens: 1, nears: 1 });
  });

  it("하나도 못 여는 항목은 목록에 넣지 않는다", () => {
    const unlocks = unlockNext(
      [["write-tests", "auth-access"]],
      input("write-tests"),
      candidates,
    );
    expect(unlocks.map((u) => u.itemId)).not.toContain("deploy-pipeline");
  });

  it("이미 고른 항목은 후보가 아니다", () => {
    const unlocks = unlockNext(
      [["write-tests", "auth-access"]],
      input("write-tests", "auth-access"),
      candidates,
    );
    expect(unlocks).toEqual([]);
  });

  /**
   * 적힌 항목이 없는 제안은 `stageForSuggestion()` 이 `far` 로 둡니다. 빈
   * 배열을 "모자란 게 없다" 로 읽으면 `fit` 인 제안과 섞입니다.
   */
  it("적힌 항목이 없는 제안은 세지 않는다", () => {
    const unlocks = unlockNext([[]], input("write-tests"), candidates);
    expect(unlocks).toEqual([]);
  });

  it("경험이 없으면 권할 것도 없다", () => {
    expect(unlockNext([["write-tests"]], null, candidates)).toEqual([]);
  });

  /**
   * 직무 밖 항목은 이 화면에서 고를 수조차 없으니 권하면 안 됩니다. 다만
   * **모자란 개수를 셀 때는 빼지 않습니다** — 빼고 세면 "하나만 모자라다" 가
   * 거짓이 됩니다.
   */
  it("직무 밖 항목은 권하지 않지만, 모자란 개수에는 넣고 센다", () => {
    const unlocks = unlockNext(
      [["write-tests", "motion"]],
      input(),
      candidates,
    );
    /* 둘 모자라므로 nears. 후보인 write-tests 만 올라오고 motion 은 빠집니다. */
    expect(unlocks).toEqual([{ itemId: "write-tests", opens: 0, nears: 1 }]);
  });

  it("모자란 하나가 직무 밖이면 그 제안은 열 수 없다", () => {
    const unlocks = unlockNext([["motion"]], input(), candidates);
    expect(unlocks).toEqual([]);
  });
});
