import { describe, expect, it } from "vitest";
import { issueBody, issueUrl, parseRepo } from "./github-issue";

const draft = {
  title: "이벤트 발행 실패 복구 흐름 만들기",
  steps: ["실패를 기록한다", "재시도를 건다"],
  evidence: [{ title: "올리브영 기술블로그", url: "https://example.com/a" }],
  source: {
    companyName: "올리브영",
    jobName: "백엔드",
    url: "/companies/oliveyoung/backend",
  },
};

describe("저장소 주소 읽기", () => {
  it.each([
    ["owner/repo", "owner/repo"],
    ["https://github.com/owner/repo", "owner/repo"],
    ["github.com/owner/repo.git", "owner/repo"],
    ["https://github.com/owner/repo/tree/main/src", "owner/repo"],
    ["https://github.com/owner/repo/", "owner/repo"],
  ])("%s → %s", (input, expected) => {
    expect(parseRepo(input)).toBe(expected);
  });

  it.each(["", "   ", "owner", "https://gitlab.com/owner/repo", "owner/re po"])(
    "못 읽으면 null — %s",
    (input) => {
      expect(parseRepo(input)).toBeNull();
    },
  );
});

describe("이슈 본문", () => {
  it("해볼 것이 태스크 리스트가 되고 근거가 링크로 붙는다", () => {
    const body = issueBody(draft);
    expect(body).toContain("- [ ] 실패를 기록한다");
    expect(body).toContain("- [올리브영 기술블로그](https://example.com/a)");
  });

  it("어디서 온 제안인지 남긴다 — 이슈만 보고도 출처를 알아야 한다", () => {
    expect(issueBody(draft)).toContain(
      "[올리브영 · 백엔드](/companies/oliveyoung/backend) 에서 가져왔어요",
    );
  });

  it("심화 제안은 출발점을 인용으로 맨 앞에 둔다", () => {
    expect(issueBody({ ...draft, from: "A를 만들었다면" })).toMatch(
      /^> A를 만들었다면/,
    );
  });

  it("근거가 없으면 근거 절을 만들지 않는다", () => {
    expect(issueBody({ ...draft, evidence: [] })).not.toContain("### 근거");
  });
});

describe("이슈 주소", () => {
  it("저장소를 모르면 null — 쓰는 쪽이 입력칸을 보여준다", () => {
    expect(issueUrl(null, draft)).toBeNull();
    expect(issueUrl("아무말", draft)).toBeNull();
  });

  it("제목과 본문이 쿼리로 실린다", () => {
    const url = issueUrl("owner/repo", draft)!;
    expect(url.startsWith("https://github.com/owner/repo/issues/new?")).toBe(
      true,
    );
    const params = new URL(url).searchParams;
    expect(params.get("title")).toBe(draft.title);
    expect(params.get("body")).toContain("- [ ] 재시도를 건다");
  });

  /**
   * 한글은 퍼센트 인코딩에서 한 자가 9바이트가 됩니다. 예산은 글자수가 아니라
   * 인코딩 후 바이트로만 이야기합니다. 게시본 최악이 4,435 B 였습니다.
   */
  it("인코딩 후 바이트가 실사용 한계 안에 있다", () => {
    const url = issueUrl("owner/repo", draft)!;
    expect(url.length).toBe(new TextEncoder().encode(url).length);
    expect(url.length).toBeLessThan(8000);
  });
});
