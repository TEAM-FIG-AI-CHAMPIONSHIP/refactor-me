import { describe, expect, it } from "vitest";
import { splitFolded } from "./suggestion-fold";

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

  it("체크한 카드는 접힌 쪽에 있어도 보인다", () => {
    const items = [
      card("a", "d1"),
      card("b", "d2"),
      card("c", "d3"),
      card("d", "d4"),
      card("e", "d1"),
      card("f", "d2"),
    ];
    const { shown, folded } = splitFolded(items, new Set(["f"]));
    expect(ids(shown)).toEqual(["a", "b", "c", "d", "f"]);
    expect(ids(folded)).toEqual(["e"]);
  });

  it("같은 입력이면 늘 같은 결과다", () => {
    const items = Array.from({ length: 9 }, (_, i) =>
      card(`s${i}`, `d${i % 3}`),
    );
    expect(splitFolded(items)).toEqual(splitFolded(items));
  });
});
