import { describe, expect, it } from "vitest";
import { mergeRepositoryCandidates } from "./merge";
import type { ExperienceCandidate, EvidenceLevel } from "./types";

/**
 * 설계 결정 로그 4 를 잽니다 — 중복은 접고 출처는 남깁니다.
 */

function candidate(
  experienceId: string,
  repositoryUrl: string,
  paths: string[],
  evidenceLevel: EvidenceLevel = "strong_signal",
): ExperienceCandidate {
  return {
    experienceId,
    statement: `${experienceId} 를 해 봤다 (${repositoryUrl})`,
    evidenceLevel,
    evidence: paths.map((path, index) => ({
      repositoryUrl,
      commitSha: `sha-${repositoryUrl}`,
      path,
      startLine: 1 + index,
      endLine: 10 + index,
      summary: `${path} 근거`,
    })),
    confirmationQuestion: `${repositoryUrl} 의 이 부분을 직접 만드셨나요?`,
  };
}

describe("mergeRepositoryCandidates", () => {
  it("같은 경험 id 는 하나로 접고 근거는 전부 남긴다", () => {
    const merged = mergeRepositoryCandidates([
      { repositoryUrl: "a", candidates: [candidate("http-contract", "a", ["a/routes.ts"])] },
      { repositoryUrl: "b", candidates: [candidate("http-contract", "b", ["b/api.ts"])] },
    ]);

    expect(merged).toHaveLength(1);
    expect(merged[0].evidence.map((e) => e.path)).toEqual([
      "a/routes.ts",
      "b/api.ts",
    ]);
    // 접어도 어느 저장소에서 왔는지 남아야 합니다 — 완전 통합을 기각한 이유입니다.
    expect(merged[0].repositoryUrls).toEqual(["a", "b"]);
    expect(merged[0].evidence.map((e) => e.repositoryUrl)).toEqual(["a", "b"]);
  });

  it("한쪽이 강한 근거면 합친 것도 강한 근거다", () => {
    const merged = mergeRepositoryCandidates([
      {
        repositoryUrl: "a",
        candidates: [candidate("auth-access", "a", ["a/dep.json"], "needs_confirmation")],
      },
      {
        repositoryUrl: "b",
        candidates: [candidate("auth-access", "b", ["b/login.ts"], "strong_signal")],
      },
    ]);

    // 근거를 더 모았는데 등급이 떨어지면 안 됩니다. 구현은 여전히 있습니다.
    expect(merged[0].evidenceLevel).toBe("strong_signal");
  });

  it("둘 다 확인 필요면 확인 필요로 남는다", () => {
    const merged = mergeRepositoryCandidates([
      {
        repositoryUrl: "a",
        candidates: [candidate("auth-access", "a", ["a/dep.json"], "needs_confirmation")],
      },
      {
        repositoryUrl: "b",
        candidates: [candidate("auth-access", "b", ["b/dep.json"], "needs_confirmation")],
      },
    ]);

    expect(merged[0].evidenceLevel).toBe("needs_confirmation");
  });

  it("문장과 확인 질문은 먼저 온 저장소의 것을 지킨다", () => {
    const merged = mergeRepositoryCandidates([
      { repositoryUrl: "a", candidates: [candidate("http-contract", "a", ["a/x.ts"])] },
      { repositoryUrl: "b", candidates: [candidate("http-contract", "b", ["b/y.ts"])] },
    ]);

    // 뒤엣것으로 덮으면 저장소 순서만 바뀌어도 화면 글자가 바뀝니다.
    expect(merged[0].statement).toContain("(a)");
    expect(merged[0].confirmationQuestion).toContain("a 의");
  });

  it("같은 저장소를 두 번 넣어도 근거가 겹치지 않는다", () => {
    const one = candidate("http-contract", "a", ["a/routes.ts"]);
    const merged = mergeRepositoryCandidates([
      { repositoryUrl: "a", candidates: [one] },
      { repositoryUrl: "a", candidates: [one] },
    ]);

    expect(merged[0].evidence).toHaveLength(1);
    expect(merged[0].repositoryUrls).toEqual(["a"]);
  });

  it("강한 근거를 먼저, 그다음 근거가 많은 것을 앞에 둔다", () => {
    const merged = mergeRepositoryCandidates([
      {
        repositoryUrl: "a",
        candidates: [
          candidate("weak", "a", ["a/1.ts"], "needs_confirmation"),
          candidate("one-evidence", "a", ["a/2.ts"]),
          candidate("two-evidence", "a", ["a/3.ts", "a/4.ts"]),
        ],
      },
    ]);

    expect(merged.map((c) => c.experienceId)).toEqual([
      "two-evidence",
      "one-evidence",
      "weak",
    ]);
  });

  it("점수가 같으면 id 순으로 늘 같은 순서를 낸다", () => {
    // 순서가 흔들리면 뒤로 갔다 오면 목록이 뒤집힙니다.
    const merged = mergeRepositoryCandidates([
      {
        repositoryUrl: "a",
        candidates: [
          candidate("zebra", "a", ["a/1.ts"]),
          candidate("alpha", "a", ["a/2.ts"]),
        ],
      },
    ]);

    expect(merged.map((c) => c.experienceId)).toEqual(["alpha", "zebra"]);
  });

  it("저장소 하나만 넣어도 그대로 돈다", () => {
    const merged = mergeRepositoryCandidates([
      { repositoryUrl: "a", candidates: [candidate("http-contract", "a", ["a/x.ts"])] },
    ]);

    expect(merged).toHaveLength(1);
    expect(merged[0].repositoryUrls).toEqual(["a"]);
  });

  it("빈 입력은 빈 목록을 낸다", () => {
    expect(mergeRepositoryCandidates([])).toEqual([]);
    expect(
      mergeRepositoryCandidates([{ repositoryUrl: "a", candidates: [] }]),
    ).toEqual([]);
  });

  it("원본 후보를 건드리지 않는다", () => {
    // 세션 저장소에서 꺼낸 것을 그대로 넘길 수 있어야 합니다.
    const original = candidate("http-contract", "a", ["a/x.ts"]);
    mergeRepositoryCandidates([
      { repositoryUrl: "a", candidates: [original] },
      { repositoryUrl: "b", candidates: [candidate("http-contract", "b", ["b/y.ts"])] },
    ]);

    expect(original.evidence).toHaveLength(1);
  });
});
