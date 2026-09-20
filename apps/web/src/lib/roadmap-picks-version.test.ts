import { describe, expect, it } from "vitest";
import { readPicked } from "./roadmap-picks";

/**
 * 제안 id 는 데이터 재생성을 넘지 못합니다. 실제 전량 재생성 커밋(`28b3fa2`)
 * 앞뒤를 71조합으로 대조하면, 살아남은 id 122개가 **하나도 빠짐없이 다른
 * 카드**를 가리킵니다. 그래서 판이 다른 주소는 읽지 않습니다 — 틀린 복원보다
 * 빈 복원이 낫습니다.
 */
const NOW = "20260918182201"; // YYYYMMDDHHMMSS — 초까지

describe("담은 주소는 같은 판에서 나온 것만 읽는다", () => {
  it("판이 같으면 그대로 읽는다", () => {
    const { picked, stale } = readPicked("sg-a,sg-b", NOW, NOW);
    expect([...picked]).toEqual(["sg-a", "sg-b"]);
    expect(stale).toBe(false);
  });

  it("판이 다르면 하나도 읽지 않는다", () => {
    const { picked, stale } = readPicked("sg-a,sg-b", "20251201090000", NOW);
    expect(picked.size).toBe(0);
    expect(stale).toBe(true);
  });

  /* 이 가드가 생기기 전에 북마크한 주소입니다. 그때 담긴 id 도 지금 판을
     가리킨다는 보장이 없습니다. */
  it("판이 안 적힌 주소도 읽지 않는다", () => {
    const { picked, stale } = readPicked("sg-a", null, NOW);
    expect(picked.size).toBe(0);
    expect(stale).toBe(true);
  });

  /* 담은 것이 없으면 알릴 일도 없습니다. 처음 들어온 사람에게 "다시 골라
     주세요" 가 뜨면 안 됩니다. */
  it("담은 것이 없으면 판을 따지지 않는다", () => {
    expect(readPicked("", null, NOW).stale).toBe(false);
    expect(readPicked("", "20251201090000", NOW).stale).toBe(false);
  });

  it("빈 조각을 걸러 낸다", () => {
    expect([...readPicked("sg-a,,sg-b,", NOW, NOW).picked]).toEqual([
      "sg-a",
      "sg-b",
    ]);
  });
});
