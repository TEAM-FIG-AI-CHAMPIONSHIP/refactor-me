import { describe, expect, it } from "vitest";
import { mePlacement } from "./personalize";
import type { ExperienceInput } from "@/types/data";

const input = (...itemIds: string[]): ExperienceInput => ({
  catalogVersion: 4,
  itemIds,
});

/** 이 직무 경험 입력에 나오는 순서. */
const catalog = ["write-tests", "scheduled-job", "async-jobs", "retry-jobs"];

describe("/me 칸 배치", () => {
  it("고른 경험으로 바로 시작할 수 있으면 지금 바로 시작", () => {
    expect(
      mePlacement(["write-tests"], input("write-tests"), catalog),
    ).toEqual({ bucket: "fit", gainedIds: [] });
  });

  it("직무 안에서 하나 모자라면 다음 목표이고, 그 이름을 적는다", () => {
    expect(
      mePlacement(
        ["write-tests", "scheduled-job"],
        input("write-tests"),
        catalog,
      ),
    ).toEqual({ bucket: "step", gainedIds: ["scheduled-job"] });
  });

  it("직무 안에서 둘 이상 모자라면 도전해보기", () => {
    expect(
      mePlacement(
        ["async-jobs", "retry-jobs"],
        input("write-tests"),
        catalog,
      ).bucket,
    ).toBe("far");
  });

  /**
   * 직무 밖 항목까지 세면 far 가 되지만, 카드에 적을 이름은 하나입니다.
   * 칸 설명은 그 이름 개수와 같아야 합니다.
   */
  it("직무 밖을 빼면 이름이 하나면 다음 목표", () => {
    const placed = mePlacement(
      ["scheduled-job", "outside-role"],
      input("write-tests"),
      catalog,
    );
    expect(placed).toEqual({
      bucket: "step",
      gainedIds: ["scheduled-job"],
    });
  });

  it("모자란 것이 전부 직무 밖이면 이름을 붙이지 않는다", () => {
    expect(
      mePlacement(["outside-role", "also-outside"], input("write-tests"), catalog)
        .bucket,
    ).toBe("unnamed");
  });

  it("요구 경험이 비어 있으면 이름을 붙이지 않는다", () => {
    expect(mePlacement([], input("write-tests"), catalog).bucket).toBe(
      "unnamed",
    );
  });
});
