import { describe, expect, it } from "vitest";
import { foldView, splitFolded, unfoldedOrder } from "./suggestion-fold";

const card = (id: string, domainId: string) => ({ id, domainId });
const ids = (items: { id: string }[]) => items.map((item) => item.id);

describe("splitFolded", () => {
  it("4장 이하는 접지 않는다", () => {
    const items = [
      card("a", "d1"),
      card("b", "d1"),
      card("c", "d2"),
      card("d", "d2"),
    ];
    const { shown, folded } = splitFolded(items);
    expect(ids(shown)).toEqual(["a", "b", "c", "d"]);
    expect(folded).toEqual([]);
  });

  it("영역이 겹치지 않게 영역마다 앞에서 한 장씩 고르고, 원래 순서를 지킨다", () => {
    const items = [
      card("a", "d1"),
      card("b", "d1"),
      card("c", "d1"),
      card("d", "d2"),
      card("e", "d3"),
      card("f", "d4"),
      card("g", "d2"),
    ];
    const { shown, folded } = splitFolded(items);
    expect(ids(shown)).toEqual(["a", "d", "e", "f"]);
    expect(ids(folded)).toEqual(["b", "c", "g"]);
  });

  it("영역이 4개보다 적으면 영역을 번갈아 고른다", () => {
    const items = [
      card("a", "d1"),
      card("b", "d1"),
      card("c", "d1"),
      card("d", "d2"),
      card("e", "d2"),
      card("f", "d1"),
    ];
    const { shown, folded } = splitFolded(items);
    // d1 · d2 · d1 · d2 순서로 a · d · b · e → 원래 순서로 놓으면 a · b · d · e
    expect(ids(shown)).toEqual(["a", "b", "d", "e"]);
    expect(ids(folded)).toEqual(["c", "f"]);
  });

  it("first 를 주면 그 카드 안에서 먼저 번갈아 고르고, 남는 자리를 나머지로 채운다", () => {
    // 경험과 맞는 g1 g2 g3 은 모두 d1, 안 맞는 u1 u2 는 d2 · d3
    const items = [
      card("g1", "d1"),
      card("g2", "d1"),
      card("g3", "d1"),
      card("u1", "d2"),
      card("u2", "d3"),
    ];
    // 한 층이면 맞는 g3 이 접히고 안 맞는 u1 · u2 가 펼쳐진다
    expect(ids(splitFolded(items).folded)).toEqual(["g3"]);
    // 두 층이면 맞는 카드 셋이 먼저, 남은 한 자리를 나머지에서
    const { shown, folded } = splitFolded(items, {
      first: new Set(["g1", "g2", "g3"]),
    });
    expect(ids(shown)).toEqual(["g1", "g2", "g3", "u1"]);
    expect(ids(folded)).toEqual(["u2"]);
  });

  it("맞는 카드가 4장 이상이면 펼친 4장이 모두 맞는 카드다", () => {
    const items = [
      card("g1", "d1"),
      card("g2", "d2"),
      card("g3", "d1"),
      card("g4", "d2"),
      card("g5", "d1"),
      card("u1", "d3"),
    ];
    const { shown } = splitFolded(items, {
      first: new Set(["g1", "g2", "g3", "g4", "g5"]),
    });
    expect(ids(shown)).toEqual(["g1", "g2", "g3", "g4"]);
  });

  it("first 를 여러 층으로 주면 앞 층부터 채운다", () => {
    // /me: 얻을 경험 0개 r1, 1개 s1 s2 s3(모두 d1), 2개 f1 · f2(d2 · d3)
    const items = [
      card("r1", "d1"),
      card("s1", "d1"),
      card("s2", "d1"),
      card("s3", "d1"),
      card("f1", "d2"),
      card("f2", "d3"),
    ];
    // 0개짜리만 한 층으로 넘기면, 남은 자리를 영역을 번갈아 고르다 1개짜리
    // s2 · s3 을 접고 2개짜리 f1 · f2 를 펼친다
    expect(ids(splitFolded(items, { first: new Set(["r1"]) }).shown)).toEqual([
      "r1",
      "s1",
      "f1",
      "f2",
    ]);
    // 층마다 넘기면 0개 → 1개 순서로 채워 2개짜리는 접힌다
    const { shown, folded } = splitFolded(items, {
      first: [
        new Set(["r1"]),
        new Set(["s1", "s2", "s3"]),
        new Set(["f1", "f2"]),
      ],
    });
    expect(ids(shown)).toEqual(["r1", "s1", "s2", "s3"]);
    expect(ids(folded)).toEqual(["f1", "f2"]);
  });

  it("id 가 겹쳐도 끝난다", () => {
    const items = [card("a", "d1"), card("a", "d1"), card("b", "d2")];
    expect(ids(splitFolded(items).shown)).toEqual(["a", "a", "b"]);
  });

  it("같은 입력이면 늘 같은 결과다", () => {
    const items = Array.from({ length: 9 }, (_, i) =>
      card(`s${i}`, `d${i % 3}`),
    );
    expect(splitFolded(items)).toEqual(splitFolded(items));
  });
});

describe("foldView", () => {
  const items = [
    card("a", "d1"),
    card("b", "d2"),
    card("c", "d3"),
    card("d", "d4"),
    card("e", "d1"),
    card("f", "d2"),
  ];

  it("접으면 4장과 남은 수, 펼치면 모두를 보인다", () => {
    const closed = foldView(items, { open: false, keep: new Set() });
    expect(ids(closed.visible)).toEqual(["a", "b", "c", "d"]);
    expect(closed.hiddenCount).toBe(2);
    expect(closed.showToggle).toBe(true);
    const open = foldView(items, { open: true, keep: new Set() });
    expect(ids(open.visible)).toEqual(["a", "b", "c", "d", "e", "f"]);
  });

  it("펼친 상태에서 접힌 쪽 카드를 체크해도 순서가 그대로다", () => {
    const before = foldView(items, { open: true, keep: new Set() });
    const after = foldView(items, { open: true, keep: new Set(["f"]) });
    expect(ids(after.visible)).toEqual(ids(before.visible));
  });

  it("체크한 카드는 접어도 남고, 접힌 카드가 없으면 토글을 숨긴다", () => {
    const one = foldView(items, { open: false, keep: new Set(["f"]) });
    expect(ids(one.visible)).toEqual(["a", "b", "c", "d", "f"]);
    expect(one.hiddenCount).toBe(1);
    const all = foldView(items, { open: false, keep: new Set(["e", "f"]) });
    expect(all.hiddenCount).toBe(0);
    expect(all.showToggle).toBe(false);
  });

  it("접은 화면은 펼친 화면의 앞부분이라, 토글해도 위 카드가 칸을 옮기지 않는다", () => {
    // b 는 a 와 같은 영역이라 처음 4장(a x y z)에 들지 않는다. b 를 체크한 채 접음
    const items = [
      card("a", "d1"),
      card("b", "d1"),
      card("c", "d1"),
      card("x", "d2"),
      card("y", "d3"),
      card("z", "d4"),
    ];
    const keep = new Set(["b"]);
    const closed = foldView(items, { open: false, keep });
    const open = foldView(items, { open: true, keep });
    expect(ids(closed.visible)).toEqual(["a", "x", "y", "z", "b"]);
    expect(ids(open.visible)).toEqual(["a", "x", "y", "z", "b", "c"]);
    expect(ids(open.visible).slice(0, closed.visible.length)).toEqual(
      ids(closed.visible),
    );
  });
});

describe("unfoldedOrder", () => {
  /* 내보내기가 화면과 같은 순서를 쓰는지 봅니다(#325 리뷰). c 는 a · b 와
     같은 영역이라 처음 4장에 들지 못하고, 펼치면 맨 뒤에 붙습니다. */
  it("다 펼친 화면처럼 고른 4장 다음에 접혀 있던 카드를 둔다", () => {
    const items = [
      card("a", "d1"),
      card("b", "d1"),
      card("c", "d1"),
      card("d", "d2"),
      card("e", "d3"),
    ];
    expect(ids(unfoldedOrder(items, { first: new Set(["a"]) }))).toEqual([
      "a",
      "b",
      "d",
      "e",
      "c",
    ]);
    expect(ids(unfoldedOrder(items))).toEqual(
      ids(foldView(items, { open: true, keep: new Set() }).visible),
    );
  });

  it("4장 이하는 넘겨받은 순서 그대로다", () => {
    const items = [card("a", "d1"), card("b", "d1"), card("c", "d2")];
    expect(ids(unfoldedOrder(items))).toEqual(["a", "b", "c"]);
  });
});
