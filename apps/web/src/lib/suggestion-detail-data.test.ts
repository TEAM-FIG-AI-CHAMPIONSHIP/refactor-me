import { describe, expect, it } from "vitest";
import { getAnalysis, listCombinations } from "@/lib/data";
import { detailParams } from "./suggestion-detail";

/**
 * 게시된 제안이 모두 상세 페이지를 하나씩 갖는지 봅니다. 정적 경로가 빠지면
 * 카드의 "자세히 보기" 가 404 로 갑니다.
 */
describe("게시본의 상세 페이지 경로", () => {
  const combos = listCombinations();
  const problems = detailParams(combos, getAnalysis, "new");
  const cases = detailParams(combos, getAnalysis, "deepen");

  it("모든 제안이 자기 종류의 경로를 정확히 하나씩 갖는다", () => {
    let newCount = 0;
    let deepenCount = 0;
    for (const { company, job } of combos) {
      const analysis = getAnalysis(company, job);
      newCount += analysis?.suggestions.new.length ?? 0;
      deepenCount += analysis?.suggestions.deepen.length ?? 0;
    }
    expect(problems).toHaveLength(newCount);
    expect(cases).toHaveLength(deepenCount);
  });

  it("한 조합 안에서 경로가 겹치지 않는다", () => {
    const keys = [...problems, ...cases].map(
      (p) => `${p.company}/${p.role}/${p.id}`,
    );
    expect(new Set(keys).size).toBe(keys.length);
  });
});
