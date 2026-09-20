import { describe, expect, it } from "vitest";
import { toRoadmapMarkdown } from "./roadmap-markdown";

describe("로드맵 마크다운", () => {
  it("칸으로 묶고, 칸 이름 뒤에 한 걸음 역량을 덧붙인다", () => {
    const md = toRoadmapMarkdown("올리브영 · 백엔드", [
      {
        title: "하나만 더 하면 열려요",
        note: "도메인 계층 분리",
        items: [{ title: "도메인 경계 다시 긋기", steps: ["모듈로 옮긴다"] }],
      },
    ]);
    expect(md).toBe(
      [
        "## 올리브영 · 백엔드",
        "",
        "### 하나만 더 하면 열려요 — 도메인 계층 분리",
        "",
        "#### 도메인 경계 다시 긋기",
        "- [ ] 모듈로 옮긴다",
      ].join("\n"),
    );
  });

  /** 할 일이 없는 절이 제목만 달고 남으면 붙여 넣은 사람이 빠졌다고 읽습니다. */
  it("빈 칸은 넣지 않는다", () => {
    const md = toRoadmapMarkdown("제목", [
      { title: "비어 있음", items: [] },
      { title: "있음", items: [{ title: "할 것", steps: ["하나"] }] },
    ]);
    expect(md).not.toContain("비어 있음");
    expect(md).toContain("### 있음");
  });

  it("심화 제안의 출발점을 인용으로 남긴다", () => {
    const md = toRoadmapMarkdown("제목", [
      {
        title: "칸",
        items: [
          { title: "갈 곳", from: "A를 만들었다면", steps: ["하나"] },
        ],
      },
    ]);
    expect(md).toContain("#### 갈 곳\n> A를 만들었다면\n- [ ] 하나");
  });

  it("아무것도 안 담았으면 제목만 남는다", () => {
    expect(toRoadmapMarkdown("제목", [])).toBe("## 제목");
  });
});
