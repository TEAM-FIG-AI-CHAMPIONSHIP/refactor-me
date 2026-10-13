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
    it("하고 나면 바로 할 수 있는 프로젝트가 가장 많아지는 프로젝트를 고른다", () => {
      /* async 만 가진 사람. p1 을 하면 p1 하나지만, p2 를 하면 lock · retry 를
         얻어 p1 까지 둘이 됩니다. */
      const roadmap = roadmapSteps(map);
      expect(roadmap.steps[0]).toEqual({
        projectId: "p2",
        problemId: "ev-a",
        haveIds: [],
        gainedIds: ["lock", "retry"],
        readyAfter: 2,
      });
    });

    it("지금 바로 할 수 있는 수와 전체 수를 함께 준다", () => {
      const roadmap = roadmapSteps(map);
      expect(roadmap.readyNow).toBe(0);
      expect(roadmap.total).toBe(2);
    });

    it("새로 얻을 경험이 있는 프로젝트가 더 없으면 멈춘다", () => {
      expect(roadmapSteps(map).steps).toHaveLength(1);
    });

    /* x 는 A · B 둘에 들어가 가장 많이 필요하지만, A 를 해도 바로 할 수 있는
       건 A 하나입니다. C 를 하면 w 를 얻어 C · D 둘이 됩니다. F 는 q 하나만
       얻으면 됩니다. */
    const ev = [
      { id: "e", title: "글", url: "https://e", source: "blog" as const },
    ];
    const wide = connectionMap({
      projects: [
        { id: "A", title: "A", evidenceIds: ["e"], itemIds: ["x", "y"] },
        { id: "B", title: "B", evidenceIds: ["e"], itemIds: ["x", "z"] },
        { id: "C", title: "C", evidenceIds: ["e"], itemIds: ["w"] },
        { id: "D", title: "D", evidenceIds: ["e"], itemIds: ["w"] },
        { id: "F", title: "F", evidenceIds: ["e"], itemIds: ["q"] },
      ],
      evidence: ev,
      chosen: [],
      candidateItemIds: ["x", "y", "z", "w", "q"],
    });
    const steps = roadmapSteps(wide).steps;

    it("가장 많이 필요한 경험보다, 바로 할 수 있는 수가 가장 많이 느는 프로젝트를 고른다", () => {
      expect(steps[0]).toMatchObject({ projectId: "C", readyAfter: 2 });
    });

    it("늘어나는 수가 같으면 새로 얻을 경험이 적은 프로젝트를 고른다", () => {
      /* 둘째 단계에서 A(x · y)와 F(q)는 둘 다 하나씩 더 엽니다. */
      expect(steps[1]).toMatchObject({
        projectId: "F",
        gainedIds: ["q"],
        readyAfter: 3,
      });
      expect(steps[2]).toMatchObject({ projectId: "A", readyAfter: 4 });
    });

    it("단계 수를 넘기지 않는다", () => {
      expect(steps).toHaveLength(3);
      expect(roadmapSteps(wide, 1).steps).toHaveLength(1);
    });
  });
});
