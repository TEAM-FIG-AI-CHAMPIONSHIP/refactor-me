import { describe, expect, it } from "vitest";
import type { Analysis } from "@/types/data";
import { routes } from "./routes";
import {
  blogEvidence,
  carryQuery,
  detailBack,
  detailParams,
  findDeepen,
  findNew,
  firstNewInDomain,
  fromMeQuery,
  nextInDomain,
  readDetailQuery,
  resultPathOf,
} from "./suggestion-detail";

const newOf = (id: string, domainId: string) => ({
  id,
  title: `문제 ${id}`,
  body: "",
  steps: ["한다"],
  domainId,
  coversItemIds: ["a"],
  evidenceIds: [],
});

const deepenOf = (id: string, domainId: string) => ({
  id,
  from: "A를 해 봤다면",
  to: `사례 ${id}`,
  body: "",
  steps: ["한다"],
  domainId,
  fromItemIds: ["a"],
  evidenceIds: [],
});

const analysis: Analysis = {
  company: { slug: "oliveyoung", name: "CJ올리브영" },
  job: { slug: "backend", name: "서버·백엔드" },
  generatedAt: "2026-10-01T00:00:00Z",
  window: { from: "", to: "" },
  domains: [],
  suggestions: {
    new: [newOf("n1", "d1"), newOf("n2", "d2"), newOf("n3", "d1")],
    deepen: [deepenOf("c1", "d1"), deepenOf("c2", "d2")],
  },
  evidence: [
    { id: "ev-blog", title: "블로그 글", publishedAt: "2026-07-01", source: "blog", url: "https://b" },
    { id: "ev-job", title: "공고", publishedAt: "", source: "job", url: "https://j" },
  ],
};

describe("주소", () => {
  it("종류별로 다른 경로를 만든다", () => {
    expect(routes.companyProblem("oliveyoung", "backend", "n1")).toBe(
      "/companies/oliveyoung/backend/problems/n1",
    );
    expect(routes.companyCase("oliveyoung", "backend", "c1")).toBe(
      "/companies/oliveyoung/backend/cases/c1",
    );
    expect(routes.suggestionDetail("new", "oliveyoung", "backend", "n1")).toBe(
      routes.companyProblem("oliveyoung", "backend", "n1"),
    );
    expect(routes.suggestionDetail("deepen", "oliveyoung", "backend", "c1")).toBe(
      routes.companyCase("oliveyoung", "backend", "c1"),
    );
  });
});

describe("제안 찾기", () => {
  it("종류가 맞는 id 만 찾는다 — 사례 id 로 문제를 찾으면 없다", () => {
    expect(findNew(analysis, "n1")?.title).toBe("문제 n1");
    expect(findNew(analysis, "c1")).toBeNull();
    expect(findDeepen(analysis, "c1")?.to).toBe("사례 c1");
    expect(findDeepen(analysis, "n1")).toBeNull();
  });

  it("재생성으로 사라진 id 는 없다", () => {
    expect(findNew(analysis, "sg-gone")).toBeNull();
  });
});

describe("같은 영역 다음 제안", () => {
  it("같은 종류·같은 영역에서 게시본 순서상 다음 것", () => {
    expect(nextInDomain(analysis, "new", "n1")).toBe("n3");
  });

  it("마지막이면 처음으로 돌지 않는다", () => {
    expect(nextInDomain(analysis, "new", "n3")).toBeNull();
  });

  it("영역에 자기 하나뿐이면 없다", () => {
    expect(nextInDomain(analysis, "new", "n2")).toBeNull();
    expect(nextInDomain(analysis, "deepen", "c1")).toBeNull();
  });

  it("다른 종류의 id 는 없다", () => {
    expect(nextInDomain(analysis, "new", "c1")).toBeNull();
  });

  it("사례의 출발점이 없을 때 권할 같은 영역 문제", () => {
    expect(firstNewInDomain(analysis, "d1")?.id).toBe("n1");
    expect(firstNewInDomain(analysis, "d9")).toBeNull();
  });
});

describe("근거 글", () => {
  it("블로그만, 목록에 있는 것만 적힌 순서대로", () => {
    expect(
      blogEvidence(analysis, ["ev-missing", "ev-job", "ev-blog"]).map((e) => e.id),
    ).toEqual(["ev-blog"]);
  });
});

describe("정적 경로", () => {
  it("종류별로 모든 제안을 한 번씩 낸다", () => {
    const combos = [
      { company: "oliveyoung", job: "backend" },
      { company: "gone", job: "backend" },
    ];
    const load = (company: string) => (company === "oliveyoung" ? analysis : null);
    expect(detailParams(combos, load, "new")).toEqual([
      { company: "oliveyoung", role: "backend", id: "n1" },
      { company: "oliveyoung", role: "backend", id: "n2" },
      { company: "oliveyoung", role: "backend", id: "n3" },
    ]);
    expect(detailParams(combos, load, "deepen").map((p) => p.id)).toEqual(["c1", "c2"]);
  });
});

describe("/me 에서 들어오고 돌아가기", () => {
  it("담은 것이 있으면 picked 와 v 를 같이 싣는다", () => {
    expect(fromMeQuery("n1,c1", "20261001")).toBe(
      "?from=me&picked=n1%2Cc1&v=20261001",
    );
  });

  it("담은 것이 없으면 빈 picked·v 를 싣지 않는다", () => {
    expect(fromMeQuery("", "20261001")).toBe("?from=me");
  });

  it("검색 값은 문자열 하나만 받는다", () => {
    expect(
      readDetailQuery({ from: "me", picked: ["a", "b"], v: "1", other: "x" }),
    ).toEqual({ from: "me", picked: undefined, v: "1" });
  });

  it("/me 에서 왔으면 담은 것을 들고 /me 로 돌아간다", () => {
    expect(
      detailBack("oliveyoung", "backend", { from: "me", picked: "n1", v: "20261001" }),
    ).toEqual({
      href: "/companies/oliveyoung/backend/me?picked=n1&v=20261001",
      label: "내 경험 기준으로",
    });
  });

  it("/me 에서 담은 것 없이 왔으면 쿼리 없이 /me 로", () => {
    expect(detailBack("oliveyoung", "backend", { from: "me" }).href).toBe(
      "/companies/oliveyoung/backend/me",
    );
  });

  it("그 밖에는 결과 화면으로", () => {
    expect(detailBack("oliveyoung", "backend", {})).toEqual({
      href: "/companies/oliveyoung/backend",
      label: "전체 제안으로",
    });
  });

  it("다음 제안으로 옮겨 가도 /me 로 돌아갈 값을 이어 싣는다", () => {
    expect(carryQuery({ from: "me", picked: "n1", v: "1" })).toBe(
      "?from=me&picked=n1&v=1",
    );
    expect(carryQuery({ from: "match" })).toBe("");
    expect(carryQuery({})).toBe("");
  });
});

describe("404 에서 돌아갈 결과 화면", () => {
  it("상세 주소에서 조합 결과 주소를 꺼낸다", () => {
    expect(resultPathOf("/companies/oliveyoung/backend/problems/sg-x")).toBe(
      "/companies/oliveyoung/backend",
    );
    expect(resultPathOf("/companies/oliveyoung/backend/cases/sg-x/")).toBe(
      "/companies/oliveyoung/backend",
    );
  });

  it("상세 주소가 아니면 없다", () => {
    expect(resultPathOf("/companies/oliveyoung/backend")).toBeNull();
    expect(resultPathOf("/nope")).toBeNull();
  });
});
