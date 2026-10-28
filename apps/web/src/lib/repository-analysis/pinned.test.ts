import { describe, expect, it } from "vitest";
import { getExperienceCatalog } from "@/lib/data";
import { selectableExperienceIds } from "@/lib/experience-prompt";
import { pinnedResults, readPinned, type PinnedResult } from "./pinned";

const [first] = pinnedResults();

describe("고정 결과", () => {
  it("저장소 · 트리 · 직무 · 버전이 모두 같을 때만 돌려준다", () => {
    expect(readPinned(first)).toEqual(first.candidates);

    expect(readPinned({ ...first, treeSha: "0".repeat(40) })).toBeNull();
    expect(readPinned({ ...first, roleId: "frontend" })).toBeNull();
    expect(
      readPinned({
        ...first,
        versions: { ...first.versions, promptVersion: first.versions.promptVersion + 1 },
      }),
    ).toBeNull();
  });

  it("커밋이 달라도 트리가 같으면 돌려준다", () => {
    /* 시연 저장소에 파일이 그대로인 머지 커밋(9cc3e8e)이 쌓이자 커밋 키로는
       맞지 않아 모델을 다시 불렀습니다. */
    const otherCommit: PinnedResult = { ...first, commitSha: "0".repeat(40) };
    expect(readPinned(otherCommit)).toEqual(first.candidates);
  });

  it("넣어 둔 후보가 라우트 검증을 통과한 모양 그대로다", () => {
    /* 손으로 고친 파일이 들어와도 화면이 받는 것은 검증을 거친 것이어야
       합니다. 넣을 때(`analysis:pin`) 검증하지만 파일은 그 뒤에도 고칠 수
       있어서 여기서 한 번 더 봅니다. */
    const catalog = getExperienceCatalog();
    for (const result of pinnedResults()) {
      const selectable = selectableExperienceIds(catalog, result.roleId);
      expect(result.candidates.length).toBeGreaterThan(0);
      for (const candidate of result.candidates) {
        expect(selectable.has(candidate.experienceId)).toBe(true);
        expect(candidate.evidence.length).toBeGreaterThan(0);
        for (const evidence of candidate.evidence) {
          expect(evidence.repositoryUrl).toBe(result.repositoryUrl);
          expect(evidence.commitSha).toBe(result.commitSha);
        }
      }
    }
  });
});
