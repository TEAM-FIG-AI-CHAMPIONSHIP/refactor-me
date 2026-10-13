import { describe, expect, it } from "vitest";
import {
  connectionMap,
  featuredPath,
  focusPath,
  untangle,
} from "./connection-map";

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

  it("프로젝트를 고르면 그 프로젝트를 거친 선만 켠다", () => {
    const path = focusPath(map, { kind: "project", id: "p1" });
    expect([...path.nodes].sort()).toEqual(
      ["item:async", "item:lock", "problem:ev-a", "project:p1"].sort(),
    );
    expect(path.edges.has("ev-b>lock")).toBe(false);
    expect(path.edges.has("ev-a>async")).toBe(true);
  });

  it("경험을 고르면 그 경험으로 들어오고 나가는 선만 켠다", () => {
    const path = focusPath(map, { kind: "item", id: "retry" });
    expect(path.nodes.has("project:p2")).toBe(true);
    expect(path.nodes.has("item:lock")).toBe(false);
    expect([...path.edges].sort()).toEqual(
      ["ev-a>retry", "ev-b>retry", "retry>p2"].sort(),
    );
  });

  it("문제를 고르면 그 글을 인용한 프로젝트와 그 경험을 켠다", () => {
    const path = focusPath(map, { kind: "problem", id: "ev-b" });
    expect(path.nodes.has("project:p2")).toBe(true);
    expect(path.nodes.has("project:p1")).toBe(false);
    expect(path.nodes.has("problem:ev-a")).toBe(false);
    expect(path.edges.has("ev-b>retry")).toBe(true);
  });

  it("대표 길은 해 본 경험이 닿고 가장 많이 필요한 빈 경험을 채우는 프로젝트다", () => {
    expect(featuredPath(map)).toEqual({
      problemId: "ev-a",
      haveIds: ["async"],
      missingIds: ["lock"],
      projectId: "p1",
    });
  });

  it("해 본 경험이 닿는 프로젝트가 없으면 빈 경험을 채우는 짧은 길을 고른다", () => {
    const none = connectionMap({
      projects,
      evidence,
      chosen: [],
      candidateItemIds: catalog,
    });
    expect(featuredPath(none)).toMatchObject({
      projectId: "p1",
      haveIds: [],
      /* 지도 가운데 열 순서 — 빈 경험은 많이 필요한 것부터입니다. */
      missingIds: ["lock", "async"],
    });
  });

  it("경험이 이어지는 프로젝트가 없으면 길을 세우지 않는다", () => {
    const empty = connectionMap({
      projects: [{ id: "p", title: "t", evidenceIds: ["ev-a"], itemIds: [] }],
      evidence,
      chosen: [],
      candidateItemIds: catalog,
    });
    expect(featuredPath(empty)).toBeNull();
  });

  it("그릴 때는 이어진 경험의 평균 자리로 문제와 프로젝트를 세운다", () => {
    /* 경험 순서: async(0) lock(1) retry(2).
       ev-a → async · lock · retry (평균 1), ev-b → lock · retry (평균 1.5)
       p1 → async · lock (0.5), p2 → lock · retry (1.5) */
    const drawn = untangle(map);
    expect(drawn.problems.map((p) => p.id)).toEqual(["ev-a", "ev-b"]);
    expect(drawn.projects.map((p) => p.id)).toEqual(["p1", "p2"]);

    const flipped = untangle({
      ...map,
      problems: [...map.problems].reverse(),
      projects: [...map.projects].reverse(),
    });
    expect(flipped.problems.map((p) => p.id)).toEqual(["ev-a", "ev-b"]);
    expect(flipped.projects.map((p) => p.id)).toEqual(["p1", "p2"]);
  });

  it("다시 세워도 경험 열과 선은 그대로다", () => {
    const drawn = untangle(map);
    expect(drawn.items).toBe(map.items);
    expect(drawn.problemItem).toBe(map.problemItem);
    expect(drawn.itemProject).toBe(map.itemProject);
  });
});
