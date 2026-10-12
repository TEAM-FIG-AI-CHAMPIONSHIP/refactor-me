import { describe, expect, it } from "vitest";
import { roadmapFileName, toRoadmapMarkdown } from "./roadmap-markdown";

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

  it("바로 시작할 수 있는 카드는 화면과 같은 말을 제목 아래에 둔다", () => {
    const md = toRoadmapMarkdown("제목", [
      {
        title: "지금 경험에서 바로 이어지는 프로젝트예요",
        items: [
          {
            title: "설정 빌더",
            from: "환경별 설정을 나눠 봤다면",
            ready: "지금 바로 시작할 수 있어요",
            steps: ["값을 파일로 뺀다"],
          },
        ],
      },
    ]);
    expect(md).toContain(
      [
        "#### 설정 빌더",
        "> 환경별 설정을 나눠 봤다면",
        "> 지금 바로 시작할 수 있어요",
        "- [ ] 값을 파일로 뺀다",
      ].join("\n"),
    );
  });

  it("얻을 경험은 칸 제목이 아니라 프로젝트 아래에 둔다", () => {
    const md = toRoadmapMarkdown("제목", [
      {
        title: "도전해보기",
        items: [
          {
            title: "쿠폰 큐",
            gained: "비동기 작업 분리 · 실패 작업 복구",
            steps: ["큐를 둔다"],
          },
          {
            title: "재처리",
            gained: "모니터링·관측성 구성",
            steps: ["아침 리포트를 만든다"],
          },
        ],
      },
    ]);
    expect(md).toContain("### 도전해보기\n\n#### 쿠폰 큐");
    expect(md).not.toContain("### 도전해보기 —");
    expect(md).toContain(
      "#### 쿠폰 큐\n> 얻을 경험: 비동기 작업 분리 · 실패 작업 복구\n- [ ] 큐를 둔다",
    );
    expect(md).toContain(
      "#### 재처리\n> 얻을 경험: 모니터링·관측성 구성\n- [ ] 아침 리포트를 만든다",
    );
  });
});

describe("로드맵 파일 이름", () => {
  it("결과 화면 내보내기와 같은 꼴에 _roadmap 을 붙인다", () => {
    expect(roadmapFileName("oliveyoung", "frontend")).toBe(
      "refactor-me_oliveyoung_frontend_roadmap.md",
    );
  });
});

describe("로드맵 출처 줄", () => {
  const sections = [
    {
      title: "지금 경험에서 바로 이어지는 프로젝트예요",
      items: [{ title: "결제 원장 떼어내기", steps: ["원장 테이블을 설계한다"] }],
    },
  ];

  /* 회사 결과 화면 내보내기의 출처 줄과 같은 자리 · 같은 꼴입니다. 주소에는
     담은 것이 실려 있어, 붙여 넣은 글에서 열면 담은 상태로 돌아옵니다. */
  it("담은 것을 실은 주소를 제목 바로 아래에 단다", () => {
    const url =
      "https://refactor.me/companies/toss/backend/me?picked=sg-a&v=20260920084523";
    const md = toRoadmapMarkdown("토스 · 서버·백엔드", sections, url);
    expect(md.split("\n\n").slice(0, 2)).toEqual([
      "## 토스 · 서버·백엔드",
      `> refactor.me 에서 만든 로드맵이에요 · ${url}`,
    ]);
  });

  it("주소를 모르면(서버에서 그릴 때) 출처 줄을 넣지 않는다", () => {
    const md = toRoadmapMarkdown("토스 · 서버·백엔드", sections);
    expect(md).not.toContain("refactor.me 에서 만든");
  });
});
