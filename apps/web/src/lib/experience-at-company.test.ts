import { describe, expect, it } from "vitest";
import { experienceAtCompany } from "./personalize";
import type { ExperienceInput } from "@/types/data";

const input = (...itemIds: string[]): ExperienceInput => ({
  catalogVersion: 4,
  itemIds,
});

/** 이 직무 경험 입력에 나오는 순서. */
const catalog = ["write-tests", "scheduled-job", "async-jobs", "retry-jobs"];

describe("/me 맨 위 요약", () => {
  it("고른 경험 중 이 회사 프로젝트에 쓰이는 것만 고른다", () => {
    const result = experienceAtCompany(
      [["write-tests", "async-jobs"], ["write-tests"]],
      input("write-tests", "scheduled-job"),
      catalog,
    );
    expect(result.chosenIds).toEqual(["write-tests", "scheduled-job"]);
    expect(result.usedIds).toEqual(["write-tests"]);
  });

  it("직무 밖에서 고른 것은 세지 않는다", () => {
    const result = experienceAtCompany(
      [["write-tests", "outside"]],
      input("write-tests", "outside"),
      catalog,
    );
    expect(result.chosenIds).toEqual(["write-tests"]);
    expect(result.usedIds).toEqual(["write-tests"]);
  });

  it("안 해 본 경험을 많이 들어가는 것부터, 같은 수는 경험 목록 순서로 센다", () => {
    const { often } = experienceAtCompany(
      [
        ["retry-jobs", "async-jobs"],
        ["retry-jobs", "scheduled-job"],
        ["async-jobs", "retry-jobs"],
        ["scheduled-job"],
      ],
      input("write-tests"),
      catalog,
    );
    expect(often).toEqual([
      { id: "retry-jobs", count: 3 },
      { id: "scheduled-job", count: 2 },
      { id: "async-jobs", count: 2 },
    ]);
  });

  it("해 본 경험과 직무 밖 경험은 많이 들어가도 세지 않는다", () => {
    const { often } = experienceAtCompany(
      [
        ["write-tests", "outside"],
        ["write-tests", "outside", "async-jobs"],
      ],
      input("write-tests"),
      catalog,
    );
    expect(often).toEqual([{ id: "async-jobs", count: 1 }]);
  });

  it("한 프로젝트에 같은 경험이 두 번 적혀도 한 번으로 센다", () => {
    const { often } = experienceAtCompany(
      [["async-jobs", "async-jobs"]],
      input(),
      catalog,
    );
    expect(often).toEqual([{ id: "async-jobs", count: 1 }]);
  });
});
