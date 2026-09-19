import { describe, expect, it } from "vitest";
import { evidenceLink, primaryEvidence } from "./evidence-link";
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

  it("개요 파일에는 줄 앵커를 붙이지 않는다", () => {
    /* candidates.ts 가 개요 파일의 줄 번호를 `1 ~ 파일 전체 줄 수` 로 덮어쓴다.
       우리가 모르는 범위라 앵커로 칠하면 아는 척하게 된다. */
    expect(
      evidenceLink(
        evidence({ startLine: 1, endLine: 158, outlined: true }),
      ),
    ).toBe(
      "https://github.com/SeoHyun1024/djnago_board/blob/88f71da/polls/views.py",
    );
  });

  it("개요가 아니면 같은 1-158 에도 앵커를 붙인다", () => {
    /* 구분은 줄 번호가 아니라 outlined 다. 예전에는 `1-1` 을 개요의 표식으로
       봤는데, 서버가 그런 값을 만들지 않아 가드가 한 번도 안 걸렸다. */
    expect(evidenceLink(evidence({ startLine: 1, endLine: 158 }))).toMatch(
      /#L1-L158$/,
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

describe("primaryEvidence", () => {
  it("줄 범위가 정확한 근거를 개요 파일 근거보다 먼저 고른다", () => {
    const outlined = evidence({ path: "a.py", outlined: true });
    const exact = evidence({ path: "b.py" });
    expect(primaryEvidence([outlined, exact])).toBe(exact);
  });

  it("모두 개요 파일이면 첫 번째를 고른다", () => {
    const first = evidence({ path: "a.py", outlined: true });
    const second = evidence({ path: "b.py", outlined: true });
    expect(primaryEvidence([first, second])).toBe(first);
  });

  it("근거가 없으면 undefined — 카드가 링크를 생략할 수 있어야 한다", () => {
    expect(primaryEvidence([])).toBeUndefined();
  });
});
