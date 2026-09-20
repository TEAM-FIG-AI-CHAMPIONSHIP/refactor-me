import { beforeEach, describe, expect, it } from "vitest";
import { scopeOf } from "./picks-scope";
import {
  clearPicks,
  countPicked,
  isPicked,
  picksFor,
  togglePick,
  toMarkdown,
} from "./suggestion-picks";

/**
 * 제안 id 는 조합 안에서만 유일합니다. 한국어 제목은 ASCII 슬러그로 남는
 * 글자가 없어 파이프라인이 `sg-suggestion` 으로 폴백하고, 그 결과 게시본
 * 79조합에서 같은 id 가 70개 조합에 걸쳐 나타납니다(#185). 아래 두 조합은
 * 그 상황을 그대로 옮긴 것입니다 — id 는 같고 내용은 남남입니다.
 */
const OLIVE = scopeOf("oliveyoung", "backend");
const NEXTREE = scopeOf("nextree", "frontend");
const ID = "sg-suggestion";

const clearAll = () => {
  clearPicks(OLIVE);
  clearPicks(NEXTREE);
};

beforeEach(clearAll);

describe("담기 바구니는 회사×직무로 나뉜다", () => {
  it("키는 회사와 직무를 모두 지난다", () => {
    expect(scopeOf("oliveyoung", "backend")).toBe("oliveyoung/backend");
    /* 회사만 같아도, 직무만 같아도 다른 바구니입니다. */
    expect(scopeOf("oliveyoung", "frontend")).not.toBe(OLIVE);
    expect(scopeOf("nextree", "backend")).not.toBe(OLIVE);
  });

  it("같은 id 를 두 조합에서 담아도 제목이 덮어써지지 않는다", () => {
    togglePick(
      OLIVE,
      ID,
      "주문 배정 엔진 만들기",
      "전략 클래스로 쪼개기",
      true,
    );
    togglePick(NEXTREE, ID, "가입 폼 엔진 만들기", "단계 분기 설계하기", true);

    expect(picksFor(OLIVE)[ID]?.title).toBe("주문 배정 엔진 만들기");
    expect(picksFor(NEXTREE)[ID]?.title).toBe("가입 폼 엔진 만들기");
  });

  it("내보내기에 다른 조합의 할 일이 섞이지 않는다", () => {
    togglePick(
      OLIVE,
      ID,
      "주문 배정 엔진 만들기",
      "전략 클래스로 쪼개기",
      true,
    );
    togglePick(NEXTREE, ID, "가입 폼 엔진 만들기", "단계 분기 설계하기", true);

    const md = toMarkdown(picksFor(NEXTREE), "넥스트리 · 프론트엔드");
    expect(md).toContain("단계 분기 설계하기");
    expect(md).not.toContain("전략 클래스로 쪼개기");
    expect(md).not.toContain("주문 배정 엔진 만들기");
  });

  it("다른 조합에 갔다 돌아와도 먼저 담은 것이 남아 있다", () => {
    togglePick(
      OLIVE,
      ID,
      "주문 배정 엔진 만들기",
      "전략 클래스로 쪼개기",
      true,
    );
    togglePick(NEXTREE, ID, "가입 폼 엔진 만들기", "단계 분기 설계하기", true);

    expect(isPicked(picksFor(OLIVE), ID, "전략 클래스로 쪼개기")).toBe(true);
  });

  it("같은 id·같은 문구를 담아도 조합이 다르면 체크가 옮지 않는다", () => {
    togglePick(OLIVE, ID, "주문 배정 엔진 만들기", "테스트 먼저 쓰기", true);

    expect(isPicked(picksFor(NEXTREE), ID, "테스트 먼저 쓰기")).toBe(false);
  });

  it("개수는 지금 조합만 센다", () => {
    togglePick(
      OLIVE,
      ID,
      "주문 배정 엔진 만들기",
      "전략 클래스로 쪼개기",
      true,
    );
    togglePick(OLIVE, ID, "주문 배정 엔진 만들기", "재고 반영 확인하기", true);
    togglePick(NEXTREE, ID, "가입 폼 엔진 만들기", "단계 분기 설계하기", true);

    expect(countPicked(picksFor(OLIVE))).toBe(2);
    expect(countPicked(picksFor(NEXTREE))).toBe(1);
  });

  it("비우기는 지금 조합만 비운다", () => {
    togglePick(
      OLIVE,
      ID,
      "주문 배정 엔진 만들기",
      "전략 클래스로 쪼개기",
      true,
    );
    togglePick(NEXTREE, ID, "가입 폼 엔진 만들기", "단계 분기 설계하기", true);

    clearPicks(NEXTREE);

    expect(countPicked(picksFor(NEXTREE))).toBe(0);
    expect(countPicked(picksFor(OLIVE))).toBe(1);
  });
});

describe("조합 안에서의 담기 규칙은 그대로다", () => {
  it("담은 순서대로 내보낸다", () => {
    togglePick(OLIVE, "sg-a", "먼저 담은 것", "첫 줄", true);
    togglePick(OLIVE, "sg-b", "나중 담은 것", "둘째 줄", true);

    expect(toMarkdown(picksFor(OLIVE), "제목")).toBe(
      [
        "## 제목",
        "",
        "### 먼저 담은 것",
        "- [ ] 첫 줄",
        "",
        "### 나중 담은 것",
        "- [ ] 둘째 줄",
      ].join("\n"),
    );
  });

  it("같은 줄을 두 번 담아도 한 번만 담긴다", () => {
    togglePick(OLIVE, ID, "제목", "첫 줄", true);
    togglePick(OLIVE, ID, "제목", "첫 줄", true);

    expect(countPicked(picksFor(OLIVE))).toBe(1);
  });

  it("마지막 줄을 빼면 제안이 목록에서 빠진다", () => {
    togglePick(OLIVE, ID, "제목", "첫 줄", true);
    togglePick(OLIVE, ID, "제목", "첫 줄", false);

    expect(picksFor(OLIVE)[ID]).toBeUndefined();
  });

  /* getSnapshot 은 값이 같으면 같은 참조를 줘야 합니다 — 매번 새 객체를 만들면
     useSyncExternalStore 가 무한 렌더에 빠집니다. */
  it("담은 것이 없는 조합은 늘 같은 빈 객체를 돌려준다", () => {
    expect(picksFor(OLIVE)).toBe(picksFor(NEXTREE));

    togglePick(OLIVE, ID, "제목", "첫 줄", true);
    togglePick(OLIVE, ID, "제목", "첫 줄", false);

    expect(picksFor(OLIVE)).toBe(picksFor(NEXTREE));
  });
});
