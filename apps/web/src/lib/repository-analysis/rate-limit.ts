/**
 * `/api/repository-analysis` 한 곳에 거는 호출 횟수 제한입니다(#172).
 *
 * 프로덕션에 `ANTHROPIC_API_KEY` 가 들어가는 순간 이 경로는 **인증도 횟수
 * 제한도 없이 유료 API 를 태우는 공개 주소**가 됩니다. 캐시 키가 저장소 URL 을
 * 포함하므로 URL 만 바꾸면 매번 새 호출이고, 심사 기간(9/21~10/05) 내내
 * 열려 있습니다.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * **이것은 방지턱이지 상한이 아닙니다.**
 *
 * 세는 곳이 프로세스 메모리라 인스턴스마다 따로입니다 — `cache.ts` 와 같은
 * 구조이고, 인스턴스가 늘면 한도도 같이 배로 늡니다. 진짜 상한은 콘솔 쪽
 * 선불 잔액(자동 충전 꺼짐)이고 그건 이미 걸려 있습니다.
 *
 * 그래서 이 파일이 지키는 것은 지갑이 아니라 **잔액이 마르는 속도**입니다.
 * 선불이라 위험의 방향이 바뀝니다 — 청구서는 안 늘지만, 잔액이 마르면
 * 심사위원이 못 씁니다. 속도를 늦추는 장치가 지금 이것뿐입니다.
 * ─────────────────────────────────────────────────────────────────────────
 */

/**
 * IP 하나가 한 창(窓) 안에 쓸 수 있는 요청 수.
 *
 * 화면이 저장소를 3개까지 받고 나란히 던지므로(`RepositoryForm` 의
 * `MAX_REPOSITORIES`) **한 번 누르면 최대 3** 입니다. 15 면 5클릭입니다.
 *
 * #172 에서 10 과 12~15 가 나왔고 넉넉한 쪽을 골랐습니다 — 캐시가 인스턴스별이라
 * 같은 저장소도 다른 인스턴스로 가면 다시 세고, 하나 실패해서 다시 누르면 3이
 * 한꺼번에 더 붙습니다. 정상 사용자가 닿지 않아야 방지턱이고, 닿기 시작하면
 * 그냥 고장입니다.
 */
const MAX_REQUESTS_PER_WINDOW = 15;

/** 창의 길이. 한 시간입니다. */
const WINDOW_MS = 60 * 60 * 1000;

/** 상한이 없으면 오래 뜬 서버에서 메모리가 계속 늡니다 — `cache.ts` 와 같은 이유. */
const MAX_TRACKED_CLIENTS = 500;

/** 클라이언트별 최근 요청 시각. 오래 안 쓴 것이 앞에 옵니다. */
const hits = new Map<string, number[]>();

function firstEntry(value: string): string {
  return value.split(",")[0]?.trim() || "unknown";
}

/**
 * 누구를 셀지 정합니다. **클라이언트가 보낸 값은 믿지 않습니다.**
 *
 * `x-forwarded-for` 는 누구나 넣어 보낼 수 있는 헤더입니다. 그것부터 읽으면
 * 헤더 한 줄로 한도를 피하고, 그러면 방지턱 노릇도 못 합니다. 그래서 플랫폼이
 * 직접 채우는 `x-vercel-forwarded-for` 를 먼저 봅니다 — 배포판에서는 이 헤더가
 * 항상 있습니다.
 *
 * 뒤의 둘은 **로컬 개발용 대비책**입니다. `next dev` 에는 앞의 헤더가 없어서,
 * 없으면 `unknown` 한 바구니를 같이 씁니다. 혼자 쓰는 서버라 그래도 됩니다.
 *
 * ⚠️ **배포처를 Vercel 밖으로 옮기면 이 함수를 다시 봐야 합니다.** 그때는
 * `x-vercel-forwarded-for` 가 없어서 아래 둘로 내려가는데, 그 둘은 누구나
 * 넣어 보낼 수 있습니다 — 한도를 헤더 한 줄로 피할 수 있고, 가짜 키를
 * `MAX_TRACKED_CLIENTS` 만큼 만들어 정상 클라이언트의 기록을 밀어낼 수도
 * 있습니다. 새 플랫폼이 채워 주는 헤더로 첫 줄을 바꿔야 합니다.
 */
export function clientKey(headers: Headers): string {
  const platform = headers.get("x-vercel-forwarded-for");
  if (platform) return firstEntry(platform);

  const real = headers.get("x-real-ip");
  if (real) return real.trim() || "unknown";

  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) return firstEntry(forwarded);

  return "unknown";
}

export type RateLimitVerdict =
  | { allowed: true }
  | { allowed: false; retryAfterSeconds: number };

/**
 * 자리를 한 칸 씁니다. 남아 있으면 `allowed: true`, 아니면 언제 풀리는지까지.
 *
 * **거절은 세지 않습니다.** 거절된 요청은 밖으로 아무것도 안 내보내서 비용이
 * 0 이고, 그걸 세면 한 번 걸린 사람이 계속 누르는 동안 창이 계속 갱신돼
 * **영영 안 풀립니다.** 방지턱이 아니라 덫이 됩니다.
 */
export function takeSlot(key: string, now: number = Date.now()): RateLimitVerdict {
  const recent = (hits.get(key) ?? []).filter((at) => now - at < WINDOW_MS);

  /* 지웠다 다시 넣어, 아래에서 가장 오래 안 쓴 것부터 버립니다. */
  hits.delete(key);

  if (recent.length >= MAX_REQUESTS_PER_WINDOW) {
    hits.set(key, recent);
    /* 가장 오래된 기록이 창 밖으로 나가는 순간 한 자리가 납니다. */
    const oldest = recent[0];
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((WINDOW_MS - (now - oldest)) / 1000)),
    };
  }

  if (hits.size >= MAX_TRACKED_CLIENTS) {
    const oldest = hits.keys().next();
    if (!oldest.done) hits.delete(oldest.value);
  }

  recent.push(now);
  hits.set(key, recent);
  return { allowed: true };
}

/** 테스트에서 씁니다. */
export function clearRateLimit(): void {
  hits.clear();
}

export const RATE_LIMIT_FOR_TEST = {
  MAX_REQUESTS_PER_WINDOW,
  WINDOW_MS,
  MAX_TRACKED_CLIENTS,
} as const;
