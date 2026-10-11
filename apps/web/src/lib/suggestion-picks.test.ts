import { beforeEach, describe, expect, it } from "vitest";
import { scopeOf } from "./picks-scope";
import {
  clearPicks,
  countPicked,
  countPickedIn,
  isPicked,
  pickCard,
  picksFor,
  togglePick,
} from "./suggestion-picks";
import { selectExport, toResultMarkdown } from "./result-markdown";

/**
 * 아래 두 조합은 **같은 id 를 서로 다른 내용으로** 들고 있습니다.
 *
 * `#185` 를 열게 한 실제 상황이었습니다 — 한국어 제목이 슬러그로 남지 않아
 * 게시본 624개 중 208개가 `sg-suggestion*` 로 몰렸습니다. `#192` 가 id 를
 * 내용 해시로 바꿔 그 겹침 자체는 없앴지만, 이 테스트는 그대로 둡니다.
 *
 * 바구니는 **넘겨받은 것만 보고** 내보냅니다. id 가 어떻게 만들어지는지는
 * 모르고, 알 필요도 없어야 합니다. 여기서 id 를 겹쳐 두는 것은 데이터를
 * 흉내 내려는 것이 아니라 **바구니가 id 에 기대지 않는다**는 계약을 못박는
 * 것입니다. 다음에 id 규칙이 또 바뀌어도 이 절은 그대로 성립해야 합니다.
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

    /* 넥스트리 화면의 카드입니다. 같은 id 를 들고 있어도 올리브영에서 담은
       줄은 이 카드에 없으니 내보내지 않습니다. */
    const nextreeCards = [
      {
        title: "무리",
        cards: [
          {
            id: ID,
            title: "가입 폼 엔진 만들기",
            steps: ["단계 분기 설계하기", "전략 클래스로 쪼개기"],
            evidenceIds: [],
          },
        ],
      },
    ];
    const result = selectExport({
      groups: nextreeCards,
      picks: picksFor(NEXTREE),
      evidence: {},
    });
    expect(result.groups[0].items[0].steps).toEqual(["단계 분기 설계하기"]);
  });

  it("다른 조합에서만 담았으면 이 조합은 아직 고르지 않은 것이다", () => {
    togglePick(
      OLIVE,
      ID,
      "주문 배정 엔진 만들기",
      "전략 클래스로 쪼개기",
      true,
    );

    const result = selectExport({
      groups: [
        {
          title: "무리",
          cards: [
            {
              id: ID,
              title: "가입 폼 엔진 만들기",
              steps: ["전략 클래스로 쪼개기"],
              evidenceIds: [],
            },
          ],
        },
      ],
      picks: picksFor(NEXTREE),
      evidence: {},
    });
    expect(result.count).toBe(0);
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

describe("카드 하나에서 고른 수", () => {
  const STEPS = ["첫 줄", "둘째 줄", "셋째 줄"];

  it("그 카드에서 고른 줄만 센다", () => {
    togglePick(OLIVE, ID, "제목", "첫 줄", true);
    togglePick(OLIVE, ID, "제목", "셋째 줄", true);
    togglePick(OLIVE, "sg-other", "다른 제목", "다른 줄", true);

    expect(countPickedIn(picksFor(OLIVE), ID, STEPS)).toBe(2);
  });

  it("아무것도 안 골랐으면 0 이다", () => {
    expect(countPickedIn(picksFor(OLIVE), ID, STEPS)).toBe(0);
  });

  /* 데이터가 바뀌어 예전 줄이 바구니에 남아 있어도 "4/3" 이 되면 안 됩니다. */
  it("카드에 없는 줄은 세지 않는다", () => {
    togglePick(OLIVE, ID, "제목", "첫 줄", true);
    togglePick(OLIVE, ID, "제목", "예전에 있던 줄", true);

    expect(countPickedIn(picksFor(OLIVE), ID, STEPS)).toBe(1);
  });

  it("다른 조합에서 같은 id 로 담은 것은 섞이지 않는다", () => {
    togglePick(NEXTREE, ID, "제목", "첫 줄", true);
    togglePick(NEXTREE, ID, "제목", "둘째 줄", true);

    expect(countPickedIn(picksFor(OLIVE), ID, STEPS)).toBe(0);
    expect(countPickedIn(picksFor(NEXTREE), ID, STEPS)).toBe(2);
  });
});

describe("카드 하나를 통째로 담기", () => {
  it("담으면 할 일 전부가 내보내기에 들어간다", () => {
    pickCard(OLIVE, "a", "주문 API", ["하나", "둘", "셋"], true);
    const { groups } = selectExport({
      groups: [
        {
          title: "새 프로젝트 아이디어",
          cards: [
            { id: "a", title: "주문 API", steps: ["하나", "둘", "셋"], evidenceIds: [] },
          ],
        },
      ],
      picks: picksFor(OLIVE),
      evidence: {},
    });
    expect(toResultMarkdown({ heading: "올리브영", groups })).toBe(
      "## 올리브영\n\n### 새 프로젝트 아이디어\n\n#### 주문 API\n- [ ] 하나\n- [ ] 둘\n- [ ] 셋",
    );
    expect(countPickedIn(picksFor(OLIVE), "a", ["하나", "둘", "셋"])).toBe(3);
  });

  it("빼면 제안이 빠지고, 빈 조합은 키까지 지운다", () => {
    pickCard(OLIVE, "a", "주문 API", ["하나"], true);
    pickCard(OLIVE, "a", "주문 API", ["하나"], false);
    expect(picksFor(OLIVE)).toEqual({});
  });

  it("다른 카드와 다른 조합의 바구니는 그대로 둔다", () => {
    pickCard(OLIVE, "a", "주문 API", ["하나"], true);
    pickCard(OLIVE, "b", "결제", ["둘"], true);
    pickCard(NEXTREE, "a", "화면", ["셋"], true);
    pickCard(OLIVE, "a", "주문 API", ["하나"], false);
    expect(Object.keys(picksFor(OLIVE))).toEqual(["b"]);
    expect(Object.keys(picksFor(NEXTREE))).toEqual(["a"]);
  });
});
