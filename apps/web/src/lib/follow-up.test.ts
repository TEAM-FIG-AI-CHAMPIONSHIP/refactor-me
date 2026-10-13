import { afterEach, describe, expect, it, vi } from "vitest";
import { applyAnswer, cardsOf, pickFollowUpQuestions } from "./follow-up";
import {
  markFollowUpShown,
  rememberRepositoryAsked,
  repositoryAskedIds,
  wasFollowUpShown,
} from "./follow-up-shown";
import type { Analysis } from "@/types/data";

const pick = (
  cards: string[][],
  chosen: string[],
  askableItemIds: string[],
  alreadyAskedIds: string[] = [],
) =>
  pickFollowUpQuestions({
    cards,
    chosen,
    askableItemIds,
    alreadyAskedIds,
  });

describe("후속 질문 고르기", () => {
  it("far 가 절반 미만이면 묻지 않는다", () => {
    // a 를 골라 [a] 는 fit, [a,b] 는 step, [c,d] 만 far → 1/3
    expect(pick([["a"], ["a", "b"], ["c", "d"]], ["a"], ["a", "b", "c", "d"])).toEqual([]);
  });

  it("지금 바로 시작(fit) 카드가 하나라도 있으면 far 가 절반 이상이어도 묻지 않는다", () => {
    // a 를 골라 [a] 는 fit. 나머지 셋은 far 라 3/4 지만 묻지 않는다.
    const cards = [["a"], ["b", "c"], ["d", "e"], ["f", "g"]];
    expect(pick(cards, ["a"], ["a", "b", "c", "d", "e", "f", "g"])).toEqual([]);
  });

  it("카드가 0장이면 묻지 않는다", () => {
    expect(pick([], ["a"], ["a", "b"])).toEqual([]);
  });

  it("카드를 가장 많이 옮기는 항목부터 묻는다", () => {
    // c 는 두 장(far→step), a 는 한 장
    const cards = [["a", "b"], ["c", "d"], ["c", "e"]];
    expect(pick(cards, [], ["a", "b", "c", "d", "e"])[0]).toBe("c");
  });

  it("옮기는 수가 같으면 카탈로그 순서를 따른다", () => {
    const cards = [["a", "b"], ["c", "d"]];
    expect(pick(cards, [], ["c", "a", "b", "d"])[0]).toBe("c");
  });

  it("앞 질문을 해 봤다고 가정하고 다음 질문을 고른다", () => {
    // 처음엔 c·d 가 둘씩 옮긴다. c 를 가정하면 d 는 같은 두 장을 step→fit 으로 옮긴다.
    // a 는 한 장뿐이라 d 다음이다.
    const cards = [["a", "b"], ["c", "d"], ["c", "d"]];
    expect(pick(cards, [], ["a", "b", "c", "d"])).toEqual(["c", "d", "a"]);
  });

  it("최대 3개까지만 묻는다", () => {
    const cards = [["a", "b"], ["c", "d"], ["e", "f"], ["g", "h"]];
    expect(pick(cards, [], ["a", "b", "c", "d", "e", "f", "g", "h"])).toHaveLength(3);
  });

  it("카드를 못 옮기는 항목은 묻지 않는다", () => {
    // [b,c,d] 는 하나를 더해도 여전히 far. a 하나만 옮긴다.
    const cards = [["a"], ["a"], ["b", "c", "d"], ["b", "c", "d"]];
    expect(pick(cards, [], ["a", "b", "c", "d"])).toEqual(["a"]);
  });

  it("앞 질문에 아니요 해도 혼자서 카드를 옮기는 항목만 묻는다", () => {
    // c 를 가정해야만 d·e 가 [c,d,e] 를 옮긴다. c 에 아니요 면 d·e 는 아무것도 못 옮긴다.
    const cards = [["c", "x"], ["c", "y"], ["c", "d", "e"], ["c", "d", "e"]];
    expect(pick(cards, [], ["c", "d", "e", "x", "y"])).toEqual(["c", "x", "y"]);
  });

  it("이미 고른 항목과 이미 물어본 항목은 다시 묻지 않는다", () => {
    // a 를 골라도 [d,e] · [f,g] 가 far 라 절반 이상이 남는다
    const cards = [["a", "b"], ["a", "c"], ["d", "e"], ["f", "g"]];
    const all = ["a", "b", "c", "d", "e", "f", "g"];
    // a 는 이미 골랐고 b 는 저장소 확인 칸에서 물어봤다
    const ids = pick(cards, ["a"], all, ["b"]);
    expect(ids.length).toBeGreaterThan(0);
    expect(ids).not.toContain("a");
    expect(ids).not.toContain("b");
  });

  it("이 직무에서 못 고르는 항목은 카드에 적혀 있어도 묻지 않는다", () => {
    // gone 은 카탈로그에 없거나 다른 직무 항목이다
    const cards = [["gone", "a"], ["gone", "b"], ["c", "d"]];
    expect(pick(cards, [], ["a", "b", "c", "d"])).not.toContain("gone");
  });
});

describe("/me 카드 모으기", () => {
  it("new 는 coversItemIds, deepen 은 fromItemIds 를 카드 한 장씩 모은다", () => {
    const analysis = {
      suggestions: {
        new: [{ coversItemIds: ["a"] }],
        deepen: [{ fromItemIds: ["b", "c"] }],
      },
    } as unknown as Analysis;

    expect(cardsOf(analysis)).toEqual([["a"], ["b", "c"]]);
  });
});

describe("답 반영하기", () => {
  it("해 봤어요 는 항목을 넣고 답을 남긴다", () => {
    expect(applyAnswer({ answers: {}, itemIds: ["x"] }, "a", "yes")).toEqual({
      answers: { a: "yes" },
      itemIds: ["x", "a"],
    });
  });

  it("같은 답을 다시 누르면 답을 지우고, 해 봤어요 였으면 항목도 뺀다", () => {
    expect(applyAnswer({ answers: { a: "yes" }, itemIds: ["x", "a"] }, "a", "yes")).toEqual({
      answers: {},
      itemIds: ["x"],
    });
  });

  it("해 봤어요 에서 아니요 로 바꾸면 항목을 뺀다", () => {
    expect(applyAnswer({ answers: { a: "yes" }, itemIds: ["a"] }, "a", "no")).toEqual({
      answers: { a: "no" },
      itemIds: [],
    });
  });

  it("아니요 는 저장된 항목을 건드리지 않는다", () => {
    const state = { answers: {}, itemIds: ["x"] };
    expect(applyAnswer(state, "a", "no").itemIds).toBe(state.itemIds);
  });
});

describe("질문을 이미 보여 줬는지", () => {
  const memory = new Map<string, string>();
  const storage = {
    getItem: (k: string) => memory.get(k) ?? null,
    setItem: (k: string, v: string) => void memory.set(k, v),
  };

  afterEach(() => {
    vi.unstubAllGlobals();
    memory.clear();
  });

  it("보여 준 결과 주소만 기억한다", () => {
    vi.stubGlobal("sessionStorage", storage);
    expect(wasFollowUpShown("/match/b/result/a")).toBe(false);
    markFollowUpShown("/match/b/result/a");
    expect(wasFollowUpShown("/match/b/result/a")).toBe(true);
    expect(wasFollowUpShown("/match/d/result/c")).toBe(false);
  });

  it("저장소 확인 칸에 올렸던 항목은 마지막 제출 것으로 기억한다", () => {
    vi.stubGlobal("sessionStorage", storage);
    expect(repositoryAskedIds()).toEqual([]);
    rememberRepositoryAsked(["a", "b"]);
    expect(repositoryAskedIds()).toEqual(["a", "b"]);
    rememberRepositoryAsked(["c"]);
    expect(repositoryAskedIds()).toEqual(["c"]);
  });

  it("저장소를 못 쓰면 보여 준 적도, 물어본 것도 없는 것으로 본다", () => {
    expect(wasFollowUpShown("/match/b/result/a")).toBe(false);
    expect(() => markFollowUpShown("/match/b/result/a")).not.toThrow();
    expect(repositoryAskedIds()).toEqual([]);
    expect(() => rememberRepositoryAsked(["a"])).not.toThrow();
  });
});
