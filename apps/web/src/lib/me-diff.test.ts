import { describe, expect, it } from "vitest";
import { meDiff } from "./me-diff";
import type { ExperienceInput } from "@/types/data";

const input = (...itemIds: string[]): ExperienceInput => ({
  catalogVersion: 5,
  itemIds,
});

/** 이 직무 경험 입력에 나오는 순서. */
const catalog = ["a", "b", "c", "d", "e", "f"];

const card = (id: string, ...itemIds: string[]) => ({
  id,
  domainId: id === "far" ? "d2" : "d1",
  itemIds,
});

const ids = (rows: { id: string }[]) => rows.map((row) => row.id);

describe("/me diff", () => {
  const cards = [
    card("ready", "a"),
    card("two", "b", "c", "d"),
    card("one", "a", "c"),
    card("far", "c", "e"),
  ];
  const diff = meDiff(cards, input("a", "b", "f"), catalog);

  it("고른 경험을 이 회사 프로젝트에 쓰이는 것과 안 나오는 것으로 나눈다", () => {
    expect(diff.chosenCount).toBe(3);
    expect(diff.used).toEqual([
      { itemId: "a", count: 2, domainIds: ["d1"] },
      { itemId: "b", count: 1, domainIds: ["d1"] },
    ]);
    expect(diff.unused).toEqual(["f"]);
  });

  it("안 해 본 경험은 많이 나오는 순서다", () => {
    expect(diff.wanted).toEqual([
      { itemId: "c", count: 3, domainIds: ["d1", "d2"] },
      { itemId: "d", count: 1, domainIds: ["d1"] },
      { itemId: "e", count: 1, domainIds: ["d2"] },
    ]);
  });

  it("필요한 경험을 다 해 본 프로젝트와 안 해 본 경험이 있는 프로젝트로 나눈다", () => {
    expect(ids(diff.ready)).toEqual(["ready"]);
    expect(ids(diff.grow)).toEqual(["one", "two", "far"]);
  });

  it("얻을 경험을 이름으로 적을 수 없는 프로젝트는 맨 뒤다", () => {
    const outside = meDiff(
      [card("x", "a", "zz"), card("y", "c")],
      input("a", "yy"),
      catalog,
    );
    expect(outside.chosenCount).toBe(1);
    expect(outside.unused).toEqual([]);
    expect(ids(outside.grow)).toEqual(["y", "x"]);
  });
});
