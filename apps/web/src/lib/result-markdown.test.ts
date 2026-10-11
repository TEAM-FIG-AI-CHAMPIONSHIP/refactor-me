import { describe, expect, it } from "vitest";
import type { Evidence } from "@/types/data";
import {
  exportFileName,
  selectExport,
  toResultMarkdown,
  type ExportCard,
} from "./result-markdown";

const blog = (id: string, title: string, url: string): Evidence => ({
  id,
  title,
  publishedAt: "2026-01-01",
  source: "blog",
  url,
});

const evidence: Record<string, Evidence> = {
  ev1: blog("ev1", "재고 동기화 이야기", "https://tech.example.com/stock"),
  ev2: blog("ev2", "주문 배정 개선기", "https://tech.example.com/order"),
  job1: {
    id: "job1",
    title: "백엔드 개발자",
    publishedAt: "2026-01-01",
    source: "job",
    url: "https://careers.example.com",
  },
};

const NEW: ExportCard[] = [
  {
    id: "n1",
    title: "재고 파이프라인",
    steps: ["이벤트 설계하기", "지연 재기"],
    evidenceIds: ["ev1", "job1"],
  },
  {
    id: "n2",
    title: "알림 서버",
    steps: ["큐 붙이기"],
    evidenceIds: [],
  },
];

const DEEPEN: ExportCard[] = [
  {
    id: "d1",
    title: "배정 엔진 확장",
    from: "주문 관리 API 를 만들었다면",
    steps: ["전략 분리하기", "부하 시험하기"],
    evidenceIds: ["ev2"],
  },
];

const groups = [
  { title: "새 프로젝트 아이디어", cards: NEW },
  { title: "내 프로젝트 업그레이드", cards: DEEPEN },
];

describe("무엇을 내보낼지 고른다", () => {
  it("아무것도 안 골랐으면 내보낼 것이 없다", () => {
    const result = selectExport({ groups, picks: {}, evidence });

    expect(result.count).toBe(0);
    expect(result.groups).toEqual([]);
  });

  it("고른 카드의 고른 줄만 내보낸다", () => {
    const result = selectExport({
      groups,
      picks: { d1: { title: "배정 엔진 확장", steps: ["부하 시험하기"] } },
      evidence,
    });

    expect(result.count).toBe(1);
    expect(result.groups).toEqual([
      {
        title: "내 프로젝트 업그레이드",
        items: [
          {
            title: "배정 엔진 확장",
            from: "주문 관리 API 를 만들었다면",
            steps: ["부하 시험하기"],
            links: [{ title: "주문 배정 개선기", url: "https://tech.example.com/order" }],
          },
        ],
      },
    ]);
  });

  it("고른 줄은 고른 순서가 아니라 카드에 적힌 순서를 따른다", () => {
    const result = selectExport({
      groups,
      picks: { n1: { title: "재고 파이프라인", steps: ["지연 재기", "이벤트 설계하기"] } },
      evidence,
    });

    expect(result.groups[0].items[0].steps).toEqual(["이벤트 설계하기", "지연 재기"]);
  });

  /* 탭을 연 채로 데이터가 바뀌면 바구니에 지금 카드에 없는 줄이 남을 수
     있습니다. 화면에 없는 것을 내보내면 붙여 넣은 사람이 화면과 맞춰 볼 수
     없습니다. */
  it("지금 카드에 없는 줄 · 카드는 고른 것으로 치지 않는다", () => {
    const result = selectExport({
      groups,
      picks: { gone: { title: "사라진 카드", steps: ["옛 줄"] } },
      evidence,
    });

    expect(result.count).toBe(0);
  });

  it("근거 링크는 블로그 글만 싣고, 없는 근거 id 는 건너뛴다", () => {
    const result = selectExport({
      groups: [
        {
          title: "무리",
          cards: [{ id: "x", title: "카드", steps: ["줄"], evidenceIds: ["job1", "missing", "ev1"] }],
        },
      ],
      picks: { x: { title: "카드", steps: ["줄"] } },
      evidence,
    });

    expect(result.groups[0].items[0].links).toEqual([
      { title: "재고 동기화 이야기", url: "https://tech.example.com/stock" },
    ]);
  });

  it("고른 것이 없는 무리는 빠진다", () => {
    const result = selectExport({
      groups,
      picks: { n2: { title: "알림 서버", steps: ["큐 붙이기"] } },
      evidence,
    });

    expect(result.groups.map((g) => g.title)).toEqual(["새 프로젝트 아이디어"]);
  });
});

describe("마크다운으로 만든다", () => {
  it("무리별 절 → 카드 → 체크리스트 → 근거 글 순서다", () => {
    /* 카드의 줄을 모두 고른 경우입니다. */
    const pickAll = Object.fromEntries(
      [...NEW, ...DEEPEN].map((c) => [c.id, { title: c.title, steps: c.steps }]),
    );
    const { groups: selected } = selectExport({ groups, picks: pickAll, evidence });
    const md = toResultMarkdown({
      heading: "GS리테일 · 백엔드 — 다음에 만들 것",
      sourceUrl: "https://refactor.me/companies/gs-retail/backend",
      groups: selected,
    });

    expect(md).toBe(
      [
        "## GS리테일 · 백엔드 — 다음에 만들 것",
        "",
        "> refactor.me 에서 만든 목록이에요 · https://refactor.me/companies/gs-retail/backend",
        "",
        "### 새 프로젝트 아이디어",
        "",
        "#### 재고 파이프라인",
        "- [ ] 이벤트 설계하기",
        "- [ ] 지연 재기",
        "",
        "근거 글",
        "- [재고 동기화 이야기](https://tech.example.com/stock)",
        "",
        "#### 알림 서버",
        "- [ ] 큐 붙이기",
        "",
        "### 내 프로젝트 업그레이드",
        "",
        "#### 배정 엔진 확장",
        "> 출발점: 주문 관리 API 를 만들었다면",
        "- [ ] 전략 분리하기",
        "- [ ] 부하 시험하기",
        "",
        "근거 글",
        "- [주문 배정 개선기](https://tech.example.com/order)",
      ].join("\n"),
    );
  });

  it("출처 주소가 없으면 출처 줄을 넣지 않는다", () => {
    const md = toResultMarkdown({ heading: "제목", groups: [] });
    expect(md).toBe("## 제목");
  });

  it("근거 링크가 제목의 괄호 · 주소의 공백과 괄호에 깨지지 않는다", () => {
    const md = toResultMarkdown({
      heading: "제목",
      groups: [
        {
          title: "무리",
          items: [
            {
              title: "카드",
              steps: ["줄"],
              links: [
                {
                  title: "[번역] 캐시 (1편)",
                  url: "https://tech.example.com/posts/cache (1)",
                },
              ],
            },
          ],
        },
      ],
    });

    expect(md).toContain(
      "- [\\[번역\\] 캐시 (1편)](https://tech.example.com/posts/cache%20%281%29)",
    );
  });
});

describe("파일 이름", () => {
  it("회사 · 직무 slug 로 만든다", () => {
    expect(exportFileName("gs-retail", "backend")).toBe(
      "refactor-me_gs-retail_backend.md",
    );
  });
});
