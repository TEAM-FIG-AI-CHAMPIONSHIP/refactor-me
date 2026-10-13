import { describe, expect, it } from "vitest";
import { meDiff } from "./me-diff";
import type { ExperienceInput } from "@/types/data";

const input = (...itemIds: string[]): ExperienceInput => ({
  catalogVersion: 5,
  itemIds,
});

/** 이 직무 경험 입력에 나오는 순서. */
const catalog = ["a", "b", "c", "d", "e", "f"];

const card = (id: string, domainId: string, ...itemIds: string[]) => ({
  id,
  domainId,
  itemIds,
});

describe("/me diff", () => {
  const cards = [
    card("ready", "d1", "a"),
    card("one", "d1", "a", "c"),
    card("two", "d2", "b", "c", "d"),
    card("far", "d2", "c", "e"),
  ];
  const diff = meDiff(cards, input("a", "b", "f"), catalog, ["d1", "d2"]);

  it("양쪽에 있는 경험은 통하는 경험이고, 많이 쓰인 순서다", () => {
    expect(diff.shared).toEqual([
      { itemId: "a", count: 2 },
      { itemId: "b", count: 1 },
    ]);
  });

  it("내 쪽에만 있는 경험은 이 회사에 안 나오는 경험이다", () => {
    expect(diff.mineOnly).toEqual(["f"]);
  });

  it("회사 쪽에만 있는 경험은 많이 나오는 순서이고, 하나만 채우면 열리는 수를 센다", () => {
    expect(diff.wanted).toEqual([
      { itemId: "c", count: 3, unlocks: 1 },
      { itemId: "d", count: 1, unlocks: 0 },
      { itemId: "e", count: 1, unlocks: 0 },
    ]);
  });

  it("다 갖춘 카드는 채우기가 아니라 보여 주기 쪽에 둔다", () => {
    expect(diff.ready.map((row) => row.id)).toEqual(["ready"]);
  });

  it("채울 카드는 얻을 경험 중 가장 많이 나오는 것 하나에만 두고, 하나만 채우면 되는 카드가 먼저다", () => {
    expect(
      diff.fill.map((group) => ({
        itemId: group.itemId,
        ids: group.cards.map((row) => row.id),
        unlocks: group.unlocks,
      })),
    ).toEqual([{ itemId: "c", ids: ["one", "two", "far"], unlocks: 1 }]);
  });

  it("카드 한 장뿐인 경험은 묶음을 세우지 않고 맨 뒤 하나로 모은다", () => {
    const spread = meDiff(
      [
        card("p", "d1", "a", "c"),
        card("q", "d1", "a", "c"),
        card("r", "d1", "d"),
      ],
      input("a"),
      catalog,
    );
    expect(
      spread.fill.map((group) => [
        group.itemId,
        group.cards.map((row) => row.id),
      ]),
    ).toEqual([
      ["c", ["p", "q"]],
      [null, ["r"]],
    ]);
  });

  it("보여 주기는 내 경험이 닿은 영역마다, 닿은 카드가 많은 영역부터", () => {
    expect(diff.show).toEqual([
      {
        domainId: "d1",
        mine: [{ itemId: "a", count: 2 }],
        total: 2,
        touched: 2,
      },
      {
        domainId: "d2",
        mine: [{ itemId: "b", count: 1 }],
        total: 2,
        touched: 1,
      },
    ]);
  });

  it("직무 밖 경험은 diff 에 넣지 않는다", () => {
    const outside = meDiff(
      [card("x", "d1", "a", "zz")],
      input("a", "yy"),
      catalog,
    );
    expect(outside.mineOnly).toEqual([]);
    expect(outside.wanted).toEqual([]);
    /* 모자란 것이 직무 밖뿐이면 이름 없는 묶음으로 갑니다. */
    expect(outside.fill.map((group) => group.itemId)).toEqual([null]);
  });

  it("통하는 경험이 없으면 보여 주기 영역도 없다", () => {
    const none = meDiff(cards, input("f"), catalog);
    expect(none.shared).toEqual([]);
    expect(none.show).toEqual([]);
  });
});
