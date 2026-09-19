import { describe, expect, it } from "vitest";
import { evidenceLabel, evidenceLink } from "./evidence-link";
import type { CandidateEvidence } from "./types";

/**
 * 설계 §5.1 — 확인을 요청하려면 그 자리를 볼 수 있어야 합니다. 링크가 엉뚱한
 * 곳을 가리키면 물어본 것이 아니라 물어본 척한 것이 됩니다.
 */

function evidence(over: Partial<CandidateEvidence> = {}): CandidateEvidence {
  return {
    repositoryUrl: "https://github.com/SeoHyun1024/djnago_board",
    commitSha: "88f71da",
    path: "polls/views.py",
    startLine: 54,
    endLine: 57,
    summary: "detail 뷰",
    ...over,
  };
}

describe("evidenceLink", () => {
  it("커밋 sha 로 고정해 연다 — 브랜치로 걸면 나중에 다른 코드가 보인다", () => {
    expect(evidenceLink(evidence())).toBe(
      "https://github.com/SeoHyun1024/djnago_board/blob/88f71da/polls/views.py#L54-L57",
    );
  });

  it("한 줄짜리는 범위가 아니라 한 줄로 가리킨다", () => {
    expect(evidenceLink(evidence({ startLine: 9, endLine: 9 }))).toMatch(
      /#L9$/,
    );
  });

  it("개요 파일 인용(1-1)은 줄 앵커를 붙이지 않는다", () => {
    /* 선별기가 큰 파일을 개요로 줄이면 줄 번호가 사라져 인용이 1-1 이 된다.
       거기에 #L1 을 걸면 모르는 자리를 아는 척 가리키게 된다. */
    expect(evidenceLink(evidence({ startLine: 1, endLine: 1 }))).toBe(
      "https://github.com/SeoHyun1024/djnago_board/blob/88f71da/polls/views.py",
    );
  });

  it("경로에 공백·한글이 있어도 열린다", () => {
    const link = evidenceLink(
      evidence({ path: "docs/설계 노트.md", startLine: 2, endLine: 3 }),
    );
    expect(link).toContain("/blob/88f71da/docs/%EC%84%A4%EA%B3%84%20%EB%85%B8%ED%8A%B8.md");
  });

  it("경로 구분자는 인코딩하지 않는다 — 하면 디렉터리가 파일 이름이 된다", () => {
    expect(evidenceLink(evidence({ path: "a/b/c.ts" }))).toContain("/a/b/c.ts");
  });
});

describe("evidenceLabel", () => {
  it("경로와 줄 범위를 그대로 읽힌다", () => {
    expect(evidenceLabel(evidence())).toBe("polls/views.py:54-57");
  });

  it("시작과 끝이 같으면 한 번만 적는다", () => {
    expect(evidenceLabel(evidence({ startLine: 9, endLine: 9 }))).toBe(
      "polls/views.py:9",
    );
  });
});
