import { describe, expect, it } from "vitest";
import { stageForSuggestion } from "./personalize";
import type { ExperienceInput } from "@/types/data";

const input = (...itemIds: string[]): ExperienceInput => ({
  catalogVersion: 3,
  itemIds,
});

describe("제안을 3단계로 나누기", () => {
  it("적힌 항목을 모두 고랐으면 이미 한 것", () => {
    const { stage } = stageForSuggestion(
      ["write-tests", "auth-access"],
      input("write-tests", "auth-access", "deploy-pipeline"),
    );
    expect(stage).toBe("fit");
  });

  it("하나만 모자라면 다음 단계이고, 무엇이 모자란지 함께 준다", () => {
    const { stage, missing } = stageForSuggestion(
      ["write-tests", "auth-access"],
      input("write-tests"),
    );
    expect(stage).toBe("step");
    expect(missing).toEqual(["auth-access"]);
  });

  it("둘 이상 모자라면 아직 빈 곳", () => {
    const { stage } = stageForSuggestion(
      ["write-tests", "auth-access", "deploy-pipeline"],
      input("write-tests"),
    );
    expect(stage).toBe("far");
  });

  /**
   * 세는 것은 겹친 개수가 아니라 **모자란 개수**입니다. 항목 하나만 쓰는
   * 제안은 그 하나가 없어도 여전히 한 걸음 거리입니다 — 겹치는 게 없다고
   * 해서 먼 것은 아닙니다.
   */
  it("항목 하나만 쓰는 제안은 그 하나가 없어도 다음 단계", () => {
    const { stage, missing } = stageForSuggestion(
      ["write-tests"],
      input("motion"),
    );
    expect(stage).toBe("step");
    expect(missing).toEqual(["write-tests"]);
  });

  /**
   * 빈 배열을 "모자란 게 없다" 로 읽으면 `fit` 이 됩니다. 지금 게시본의 제안
   * 대부분이 빈 배열이라, 그렇게 두면 화면이 "당신은 이미 다 해봤다" 고
   * 말하게 됩니다. 판정할 근거가 없는 것과 겹치는 것은 다릅니다.
   */
  it("적힌 항목이 없으면 이미 한 것으로 치지 않는다", () => {
    const { stage } = stageForSuggestion([], input("write-tests"));
    expect(stage).toBe("far");
  });

  it("경험을 안 골랐으면 전부 아직 빈 곳", () => {
    const { stage } = stageForSuggestion(["write-tests"], null);
    expect(stage).toBe("far");
  });
});
