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
    /* async 만 가진 사람. lock 은 p1 · p2 둘에 나와 이 회사가 가장 자주 쓰는
       경험이고, p1 은 lock 하나만 새로 배우면 됩니다. */
    const roadmap = roadmapSteps(map);

    it("가장 자주 나오는 경험을, 새로 배울 게 가장 적은 프로젝트로 채운다", () => {
      expect(roadmap.steps[0]).toEqual({
        projectId: "p1",
        problemId: "ev-a",
        have: [{ id: "async" }],
        gainedIds: ["lock"],
        readyAfter: 1,
        demand: { id: "lock", projects: 2 },
      });
    });

    it("앞 단계에서 얻은 경험은 어느 단계에서 얻었는지 적는다", () => {
      expect(roadmap.steps[1]).toMatchObject({
        projectId: "p2",
        have: [{ id: "lock", step: 1 }],
        gainedIds: ["retry"],
        readyAfter: 2,
        demand: { id: "retry", projects: 1 },
      });
    });

    it("지금 할 수 있는 수와 전체 수를 함께 준다", () => {
      expect(roadmap.readyNow).toBe(0);
      expect(roadmap.total).toBe(2);
    });

    it("새로 얻을 경험이 있는 프로젝트가 더 없으면 멈추고, 단계 수를 넘기지 않는다", () => {
      expect(roadmap.steps).toHaveLength(2);
      expect(roadmapSteps(map, 1).steps).toHaveLength(1);
    });
  });
});
