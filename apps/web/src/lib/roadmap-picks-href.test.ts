import { describe, expect, it } from "vitest";
import { pickedHref, readPicked } from "./roadmap-picks";

/**
 * 로드맵 글 머리 출처 줄에 다는 주소(#325 리뷰). 붙여 넣은 글에서 이 주소를
 * 열면 담은 상태 그대로 돌아와야 합니다 — 읽는 쪽(`readPicked`)으로 되읽어
 * 봅니다.
 */
const NOW = "20260920084523";
const ME = "/match/backend/result/toss";

function reopen(href: string, version: string) {
  const url = new URL(href, "https://refactor.me");
  return {
    pathname: url.pathname,
    ...readPicked(
      url.searchParams.get("picked") ?? "",
      url.searchParams.get("v"),
      version,
    ),
  };
}

describe("담은 것을 실은 주소", () => {
  it("열면 같은 화면에서 담은 것이 그대로 읽힌다", () => {
    const opened = reopen(pickedHref(ME, ["sg-a", "sg-b"], NOW), NOW);
    expect(opened.pathname).toBe(ME);
    expect([...opened.picked]).toEqual(["sg-a", "sg-b"]);
    expect(opened.stale).toBe(false);
  });

  /* 판을 같이 싣지 않으면 재생성 뒤에 열었을 때 왜 비었는지 말할 수 없습니다. */
  it("판을 같이 실어, 재생성 뒤에 열면 다시 고르라고 알린다", () => {
    const opened = reopen(pickedHref(ME, ["sg-a"], NOW), "20261001000000");
    expect(opened.picked.size).toBe(0);
    expect(opened.stale).toBe(true);
  });

  it("담은 것이 없으면 화면 주소만 돌려준다", () => {
    expect(pickedHref(ME, [], NOW)).toBe(ME);
  });
});
