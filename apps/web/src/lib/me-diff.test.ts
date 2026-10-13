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
  domainId: "d1",
  itemIds,
});

const ids = (rows: { id: string }[]) => rows.map((row) => row.id);

describe("/me diff", () => {
  const cards = [
    card("ready", "a"),
    card("one", "a", "c"),
    card("two", "b", "c", "d"),
    card("far", "c", "e"),
    card("lone", "e", "d"),
  ];
  const diff = meDiff(cards, input("a", "b", "f"), catalog, 2);

  it("고른 경험을 이 회사 프로젝트에 쓰이는 것과 안 나오는 것으로 나눈다", () => {
    expect(diff.chosenCount).toBe(3);
    expect(diff.used).toEqual([
      { itemId: "a", count: 2 },
      { itemId: "b", count: 1 },
    ]);
    expect(diff.unused).toEqual(["f"]);
  });

  it("안 해 본 경험은 많이 나오는 것부터 위 몇 개만 올리고 나머지는 수로 센다", () => {
    expect(diff.often).toEqual([
      { itemId: "c", count: 3 },
      { itemId: "d", count: 2 },
    ]);
    expect(diff.moreWanted).toBe(1);
  });

  it("필요한 경험을 다 해 본 프로젝트는 바로 시작 묶음이다", () => {
    expect(ids(diff.ready)).toEqual(["ready"]);
  });

  it("얻는 경험마다 묶고, 두 경험을 얻는 프로젝트는 두 묶음에 다 나온다", () => {
    expect(diff.gains.map((group) => [group.itemId, ids(group.cards)])).toEqual(
      [
        ["c", ["one", "two", "far"]],
        ["d", ["two", "lone"]],
      ],
    );
  });

  it("칩의 수와 묶음의 카드 수가 같다", () => {
    for (const group of diff.gains) {
      const chip = diff.often.find((o) => o.itemId === group.itemId);
      expect(group.cards).toHaveLength(chip?.count ?? -1);
    }
  });

  it("두 번 이상 나오는 경험만 올리고, 그런 게 없을 때만 한 번 나오는 것을 올린다", () => {
    const spread = meDiff(
      [card("p", "a", "c"), card("q", "a", "c"), card("r", "d")],
      input("a"),
      catalog,
    );
    expect(spread.often).toEqual([{ itemId: "c", count: 2 }]);
    expect(ids(spread.rest)).toEqual(["r"]);

    const once = meDiff([card("p", "c"), card("q", "d")], input("a"), catalog);
    expect(once.often.map((o) => o.itemId)).toEqual(["c", "d"]);
  });

  it("위 묶음 어디에도 안 든 프로젝트는 그 밖의 프로젝트다", () => {
    const narrow = meDiff(cards, input("a", "b", "f"), catalog, 1);
    expect(ids(narrow.rest)).toEqual(["lone"]);
  });

  it("직무 밖 경험은 세지 않는다", () => {
    const outside = meDiff([card("x", "a", "zz")], input("a", "yy"), catalog);
    expect(outside.chosenCount).toBe(1);
    expect(outside.unused).toEqual([]);
    expect(outside.often).toEqual([]);
    /* 모자란 것이 직무 밖뿐이면 그 밖의 프로젝트로 갑니다. */
    expect(ids(outside.rest)).toEqual(["x"]);
  });
});
