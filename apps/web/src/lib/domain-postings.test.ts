import { describe, expect, it } from "vitest";
import { domainPostingsView } from "@/lib/domain-postings";
import type { Analysis, Evidence } from "@/types/data";

const CAREERS = "https://careers.acme.example/jobs";

function job(id: string, title: string, collectedAt = "2026-09-11"): Evidence {
  return {
    id,
    title,
    publishedAt: "",
    source: "job",
    url: CAREERS,
    collectedAt,
  };
}

function blog(id: string): Evidence {
  return {
    id,
    title: "글",
    publishedAt: "2026-01-01",
    source: "blog",
    url: `https://blog.example/${id}`,
  };
}

function domain(id: string, evidenceIds: string[]): Analysis["domains"][number] {
  return { id, label: `영역 ${id}`, counts: { blog: 1 }, evidenceIds };
}

function index(...items: Evidence[]): Record<string, Evidence> {
  return Object.fromEntries(items.map((item) => [item.id, item]));
}

describe("domainPostingsView", () => {
  it("공고가 없으면 null — 공고 없는 회사 화면은 이전과 같아야 한다", () => {
    const view = domainPostingsView([domain("dom-1", ["b1"])], index(blog("b1")));
    expect(view).toBeNull();
  });

  it("영역이 아예 없어도 null", () => {
    expect(domainPostingsView([], {})).toBeNull();
  });

  it("블로그 근거는 목록에서 걸러 낸다", () => {
    const view = domainPostingsView(
      [domain("dom-1", ["b1", "j1"])],
      index(blog("b1"), job("j1", "백엔드 엔지니어")),
    );
    expect(view?.groups[0].postings.map((p) => p.id)).toEqual(["j1"]);
  });

  it("공고가 하나도 없는 영역은 그룹에서 빠진다", () => {
    const view = domainPostingsView(
      [domain("dom-1", ["b1"]), domain("dom-2", ["j1"])],
      index(blog("b1"), job("j1", "백엔드 엔지니어")),
    );
    expect(view?.groups.map((g) => g.id)).toEqual(["dom-2"]);
  });

  it("총 건수는 서로 다른 공고만 센다", () => {
    const view = domainPostingsView(
      [domain("dom-1", ["j1", "j2"]), domain("dom-2", ["j3"])],
      index(job("j1", "A"), job("j2", "B"), job("j3", "C")),
    );
    expect(view?.total).toBe(3);
  });

  it("같은 공고가 두 영역에 걸려도 총 건수는 한 번만 센다", () => {
    // LG AI연구원은 두 영역이 같은 34건을 공유한다. 더하면 71건으로 부푼다.
    const view = domainPostingsView(
      [domain("dom-1", ["j1"]), domain("dom-2", ["j1"])],
      index(job("j1", "A")),
    );
    expect(view?.groups).toHaveLength(2);
    expect(view?.total).toBe(1);
  });

  it("한 영역 안에서 같은 제목은 한 번만 보여 준다", () => {
    // 공고 id 는 다른데 제목이 같은 경우. 읽는 사람에게 둘은 구별되지 않는다.
    const view = domainPostingsView(
      [domain("dom-1", ["j1", "j2"])],
      index(job("j1", "같은 자리"), job("j2", "같은 자리")),
    );
    expect(view?.groups[0].postings).toHaveLength(1);
    expect(view?.groups[0].hidden).toBe(0);
    expect(view?.total).toBe(1);
  });

  it("영역당 5건까지만 펼치고 나머지는 수로 접는다", () => {
    const items = Array.from({ length: 8 }, (_, i) => job(`j${i}`, `공고 ${i}`));
    const view = domainPostingsView(
      [domain("dom-1", items.map((i) => i.id))],
      index(...items),
    );
    expect(view?.groups[0].postings).toHaveLength(5);
    expect(view?.groups[0].hidden).toBe(3);
    expect(view?.total).toBe(8);
  });

  it("딱 5건이면 접지 않는다", () => {
    const items = Array.from({ length: 5 }, (_, i) => job(`j${i}`, `공고 ${i}`));
    const view = domainPostingsView(
      [domain("dom-1", items.map((i) => i.id))],
      index(...items),
    );
    expect(view?.groups[0].postings).toHaveLength(5);
    expect(view?.groups[0].hidden).toBe(0);
  });

  it("접힌 수는 중복 제거 뒤 기준이다", () => {
    const items = [
      job("j1", "A"), job("j2", "A"), job("j3", "B"), job("j4", "C"),
      job("j5", "D"), job("j6", "E"), job("j7", "F"),
    ];
    const view = domainPostingsView(
      [domain("dom-1", items.map((i) => i.id))],
      index(...items),
    );
    // 고유 제목 6개 → 5개 표시 + 1건 접힘
    expect(view?.groups[0].postings).toHaveLength(5);
    expect(view?.groups[0].hidden).toBe(1);
  });

  it("링크는 내보내지 않는다 — 채용 페이지 링크는 CareersLink 가 그린다", () => {
    // 공고 근거의 url 은 전부 같은 채용 페이지인데, 화면이 쓰는 주소는 사람이
    // 확인한 index.json 의 careersUrl 이다(#216). 여기서 또 내보내면 같은
    // 문구의 링크가 두 줄 생기고 출처가 둘로 갈린다.
    const view = domainPostingsView(
      [domain("dom-1", ["j1", "j2"])],
      index(job("j1", "A"), job("j2", "B")),
    );
    // 공고 항목 자체는 `url` 을 들고 있다(Evidence 의 필수 필드). 화면이
    // 그걸 링크로 쓰지 않는 것은 DomainPostings 가 지키고, 여기서는 뷰가
    // "이 주소로 링크를 걸라" 는 값을 따로 내놓지 않는 것만 못 박는다.
    expect(view && "careersUrl" in view).toBe(false);
    expect(Object.keys(view ?? {})).toEqual(["groups", "total", "collectedAt"]);
  });

  it("수집 날짜를 같이 내보낸다", () => {
    const view = domainPostingsView([domain("dom-1", ["j1"])], index(job("j1", "A")));
    expect(view?.collectedAt).toBe("2026-09-11");
  });

  it("수집 날짜가 없으면 빈 문자열 — 화면이 '기준' 을 안 적는다", () => {
    const item = job("j1", "A");
    delete item.collectedAt;
    const view = domainPostingsView([domain("dom-1", ["j1"])], index(item));
    expect(view?.collectedAt).toBe("");
  });

  it("근거 목록에 없는 id 는 건너뛴다", () => {
    const view = domainPostingsView(
      [domain("dom-1", ["사라진id", "j1"])],
      index(job("j1", "A")),
    );
    expect(view?.groups[0].postings.map((p) => p.id)).toEqual(["j1"]);
  });

  it("영역 순서와 영역 안 공고 순서를 그대로 지킨다", () => {
    const view = domainPostingsView(
      [domain("dom-2", ["j2", "j1"]), domain("dom-1", ["j3"])],
      index(job("j1", "A"), job("j2", "B"), job("j3", "C")),
    );
    expect(view?.groups.map((g) => g.id)).toEqual(["dom-2", "dom-1"]);
    expect(view?.groups[0].postings.map((p) => p.id)).toEqual(["j2", "j1"]);
  });
});
