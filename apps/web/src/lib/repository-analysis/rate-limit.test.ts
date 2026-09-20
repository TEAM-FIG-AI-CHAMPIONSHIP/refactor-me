import { describe, it, expect, beforeEach } from "vitest";
import {
  clientKey,
  takeSlot,
  clearRateLimit,
  RATE_LIMIT_FOR_TEST,
} from "./rate-limit";

const { MAX_REQUESTS_PER_WINDOW, WINDOW_MS } = RATE_LIMIT_FOR_TEST;

beforeEach(clearRateLimit);

/** 시각을 직접 넘겨 셉니다 — 진짜 시계를 기다리면 테스트가 한 시간 걸립니다. */
const NOW = 1_700_000_000_000;

describe("takeSlot", () => {
  it(`창 안에서 ${MAX_REQUESTS_PER_WINDOW}회까지 통과시킨다`, () => {
    for (let i = 0; i < MAX_REQUESTS_PER_WINDOW; i += 1) {
      expect(takeSlot("1.1.1.1", NOW + i).allowed).toBe(true);
    }
  });

  it("넘기면 거절하고, 언제 풀리는지 같이 말한다", () => {
    for (let i = 0; i < MAX_REQUESTS_PER_WINDOW; i += 1) takeSlot("1.1.1.1", NOW);

    const verdict = takeSlot("1.1.1.1", NOW);
    expect(verdict.allowed).toBe(false);
    /* `Retry-After` 로 나갈 값입니다. 거절만 하고 언제 풀리는지 안 말하면
       부르는 쪽이 더 자주 두드립니다. */
    if (!verdict.allowed) {
      expect(verdict.retryAfterSeconds).toBe(WINDOW_MS / 1000);
    }
  });

  /**
   * **이 테스트가 이 파일에서 제일 중요합니다.**
   *
   * 거절까지 세면 한 번 걸린 사람이 계속 누르는 동안 창이 계속 갱신돼
   * 영영 안 풀립니다. 방지턱이 아니라 덫이 됩니다.
   */
  it("거절은 세지 않는다 — 계속 두드려도 풀리는 시각이 밀리지 않는다", () => {
    for (let i = 0; i < MAX_REQUESTS_PER_WINDOW; i += 1) takeSlot("1.1.1.1", NOW);

    /* 창이 끝나기 직전까지 쉬지 않고 두드립니다. */
    for (let at = NOW; at < NOW + WINDOW_MS; at += 60_000) {
      expect(takeSlot("1.1.1.1", at).allowed).toBe(false);
    }

    /* 첫 기록이 창 밖으로 나가는 순간 한 자리가 나야 합니다. */
    expect(takeSlot("1.1.1.1", NOW + WINDOW_MS).allowed).toBe(true);
  });

  it("창이 지난 기록은 버린다", () => {
    for (let i = 0; i < MAX_REQUESTS_PER_WINDOW; i += 1) takeSlot("1.1.1.1", NOW);
    expect(takeSlot("1.1.1.1", NOW + WINDOW_MS).allowed).toBe(true);
  });

  it("클라이언트가 다르면 따로 센다", () => {
    for (let i = 0; i < MAX_REQUESTS_PER_WINDOW; i += 1) takeSlot("1.1.1.1", NOW);

    expect(takeSlot("1.1.1.1", NOW).allowed).toBe(false);
    expect(takeSlot("2.2.2.2", NOW).allowed).toBe(true);
  });
});

describe("clientKey", () => {
  /**
   * 클라이언트가 보낸 헤더만 믿으면 헤더 한 줄로 한도를 피합니다 — 그러면
   * 방지턱 노릇도 못 합니다. 플랫폼이 채우는 것이 있으면 그것이 이깁니다.
   */
  it("위조할 수 있는 x-forwarded-for 보다 플랫폼 헤더가 먼저다", () => {
    const headers = new Headers({
      "x-forwarded-for": "9.9.9.9",
      "x-vercel-forwarded-for": "1.1.1.1",
    });
    expect(clientKey(headers)).toBe("1.1.1.1");
  });

  it("프록시가 여럿이면 맨 앞(원래 클라이언트)을 쓴다", () => {
    const headers = new Headers({
      "x-vercel-forwarded-for": "1.1.1.1, 10.0.0.1, 10.0.0.2",
    });
    expect(clientKey(headers)).toBe("1.1.1.1");
  });

  /* `next dev` 에는 앞의 헤더가 없습니다. 혼자 쓰는 서버라 한 바구니로 둡니다. */
  it("아무 헤더도 없으면 한 바구니를 같이 쓴다", () => {
    expect(clientKey(new Headers())).toBe("unknown");
  });

  it("헤더가 비어 있어도 빈 키를 만들지 않는다", () => {
    expect(clientKey(new Headers({ "x-forwarded-for": "   " }))).toBe("unknown");
    expect(clientKey(new Headers({ "x-real-ip": "" }))).toBe("unknown");
  });
});
