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

/** `publishedAt`(공고가 올라온 날)을 지정한 공고. 순서 테스트용. */
function dated(id: string, title: string, publishedAt: string): Evidence {
  return { ...job(id, title), publishedAt };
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

  it("한 영역 안에서 같은 제목은 한 번만 보여 주되, 세는 데서는 빼지 않는다", () => {
    // 공고 id 는 다른데 제목이 같은 경우. 읽는 사람에게 둘은 구별되지 않아
    // 한 줄만 그리지만, 공고가 없어진 것은 아니라 칩 숫자에는 둘 다 들어 있다.
    const view = domainPostingsView(
      [domain("dom-1", ["j1", "j2"])],
      index(job("j1", "같은 자리"), job("j2", "같은 자리")),
    );
    expect(view?.groups[0].postings).toHaveLength(1);
    expect(view?.groups[0].hidden).toBe(1);
    expect(view?.total).toBe(2);
  });

  it("보여 준 수 + 접힌 수 = 칩의 공고 건수", () => {
    // LG AI연구원이 칩 34건인데 목록은 `5개 + 외 27건` 으로 32였다. 제목이
    // 같은 공고 2쌍을 숨기면서 세는 데서도 뺐기 때문이다 (#233 리뷰).
    const items = [
      ...Array.from({ length: 32 }, (_, i) => job(`j${i}`, `공고 ${i}`)),
      job("dup1", "공고 0"),
      job("dup2", "공고 1"),
    ];
    const view = domainPostingsView(
      [domain("dom-1", items.map((i) => i.id))],
      index(...items),
    );
    const group = view!.groups[0];
    expect(group.postings.length + group.hidden).toBe(34);
    expect(view?.total).toBe(34);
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

  it("접힌 수는 숨긴 제목까지 센다", () => {
    const items = [
      job("j1", "A"), job("j2", "A"), job("j3", "B"), job("j4", "C"),
      job("j5", "D"), job("j6", "E"), job("j7", "F"),
    ];
    const view = domainPostingsView(
      [domain("dom-1", items.map((i) => i.id))],
      index(...items),
    );
    // 공고 7건 중 5줄 표시 → 나머지 2건(겹친 제목 1건 포함)이 접힌다.
    expect(view?.groups[0].postings).toHaveLength(5);
    expect(view?.groups[0].hidden).toBe(2);
    expect(view?.total).toBe(7);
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

  it("영역 순서는 그대로 지킨다", () => {
    const view = domainPostingsView(
      [domain("dom-2", ["j2", "j1"]), domain("dom-1", ["j3"])],
      index(job("j1", "A"), job("j2", "B"), job("j3", "C")),
    );
    expect(view?.groups.map((g) => g.id)).toEqual(["dom-2", "dom-1"]);
  });

  it("영역 안에서는 최근 공고부터 보여 준다", () => {
    const view = domainPostingsView(
      [domain("dom-1", ["old", "new", "mid"])],
      index(
        dated("old", "A", "2026-01-01"),
        dated("new", "B", "2026-09-01"),
        dated("mid", "C", "2026-05-01"),
      ),
    );
    expect(view?.groups[0].postings.map((p) => p.id)).toEqual(["new", "mid", "old"]);
  });

  it("날짜를 모르는 공고는 뒤로 보낸다", () => {
    // publishedAt 은 "모르면 빈 문자열" 이라, 그냥 문자열로 비교하면 모르는
    // 것이 맨 앞에 온다.
    const view = domainPostingsView(
      [domain("dom-1", ["unknown", "dated"])],
      index(dated("unknown", "A", ""), dated("dated", "B", "2026-01-01")),
    );
    expect(view?.groups[0].postings.map((p) => p.id)).toEqual(["dated", "unknown"]);
  });

  it("날짜가 같으면 원래 순서를 지킨다", () => {
    const view = domainPostingsView(
      [domain("dom-1", ["j2", "j1"])],
      index(dated("j1", "A", "2026-01-01"), dated("j2", "B", "2026-01-01")),
    );
    expect(view?.groups[0].postings.map((p) => p.id)).toEqual(["j2", "j1"]);
  });

  it("날짜가 하나도 없으면 근거 순서 그대로다", () => {
    // 14곳 중 4곳이 공고 날짜가 통째로 없다. 그 회사들은 전과 같아야 한다.
    const view = domainPostingsView(
      [domain("dom-1", ["j2", "j1", "j3"])],
      index(dated("j1", "A", ""), dated("j2", "B", ""), dated("j3", "C", "")),
    );
    expect(view?.groups[0].postings.map((p) => p.id)).toEqual(["j2", "j1", "j3"]);
  });
});
