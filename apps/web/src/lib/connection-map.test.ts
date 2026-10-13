import { describe, expect, it } from "vitest";
import { connectionMap, roadmapSteps } from "./connection-map";

const evidence = [
  { id: "ev-a", title: "배치 부하", url: "https://a", source: "blog" as const },
  { id: "ev-b", title: "중복 결제", url: "https://b", source: "blog" as const },
  {
    id: "ev-unused",
    title: "안 쓰인 글",
    url: "https://c",
    source: "blog" as const,
  },
];

const projects = [
  {
    id: "p1",
    title: "워크플로",
    evidenceIds: ["ev-a"],
    itemIds: ["async", "lock"],
  },
  {
    id: "p2",
    title: "멱등 결제",
    evidenceIds: ["ev-b", "ev-a"],
    itemIds: ["lock", "retry", "outside"],
  },
];

const catalog = ["async", "lock", "retry"];

const map = connectionMap({
  projects,
  evidence,
  chosen: ["async"],
  candidateItemIds: catalog,
});

describe("연결 지도", () => {
  it("문제는 인용된 근거 글만, 처음 인용된 순서로 둔다", () => {
    expect(map.problems.map((p) => p.id)).toEqual(["ev-a", "ev-b"]);
  });

  it("가진 경험이 먼저, 비어 있는 경험은 많이 들어가는 것부터 둔다", () => {
    expect(map.items).toEqual([
      { id: "async", have: true, projectCount: 1 },
      { id: "lock", have: false, projectCount: 2 },
      { id: "retry", have: false, projectCount: 1 },
    ]);
  });

  it("직무 밖 경험은 지도에 올리지 않는다", () => {
    expect(map.items.map((i) => i.id)).not.toContain("outside");
    expect(map.itemProject.map((e) => e.from)).not.toContain("outside");
  });

  it("프로젝트는 얻을 경험이 적은 것부터 둔다", () => {
    expect(map.projects.map((p) => [p.id, p.gainedIds])).toEqual([
      ["p1", ["lock"]],
      ["p2", ["lock", "retry"]],
    ]);
  });

  it("문제 → 경험 선은 그 선을 만든 프로젝트를 기억한다", () => {
    const edge = map.problemItem.find(
      (e) => e.from === "ev-a" && e.to === "lock",
    );
    expect(edge?.via).toEqual(["p1", "p2"]);
  });

  describe("추천 로드맵", () => {
    it("아직 없는 경험을 이 회사 프로젝트에 많이 나오는 것부터 둔다", () => {
      expect(roadmapSteps(map)).toEqual([
        { id: "lock", projects: 2 },
        { id: "retry", projects: 1 },
      ]);
    });

    it("앞 단계 경험과 한 프로젝트에 함께 나온 경험도 빼지 않는다", () => {
      /* 빈 경험이면 p2 하나에 lock · retry 가 같이 들어 있습니다. 프로젝트를
         골라 경험을 함께 얻은 것으로 치면 retry 가 빠졌습니다. */
      const empty = connectionMap({
        projects,
        evidence,
        chosen: [],
        candidateItemIds: catalog,
      });
      expect(roadmapSteps(empty).map((s) => s.id)).toEqual([
        "lock",
        "async",
        "retry",
      ]);
    });

    it("단계 수를 넘기지 않는다", () => {
      expect(roadmapSteps(map, 1)).toHaveLength(1);
    });
  });
});
