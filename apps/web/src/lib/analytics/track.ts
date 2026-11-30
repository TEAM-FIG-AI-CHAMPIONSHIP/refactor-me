import type { PostHog } from "posthog-js";
import {
  POSTHOG_KEY,
  POSTHOG_OPTIONS,
  usageAnalyticsEnabled,
} from "./config";
import type { UsageEventName, UsageEvents } from "./events";

/**
 * 사용 기록을 켜고 보냅니다 (#339 4번).
 *
 * PostHog 꾸러미는 압축해서 120KB 남짓이라 첫 화면에 싣지 않습니다. 화면이 뜬
 * 뒤 `initUsageAnalytics()` 가 따로 받아 옵니다. 키가 없으면 받지도 않습니다.
 * 받아 오기 전에 일어난 행동은 기록되지 않습니다 — 화면이 뜨자마자 누르는 일은
 * 드물어서 이쪽을 골랐습니다.
 */
let client: PostHog | null = null;
let loading = false;

export function initUsageAnalytics(): void {
  if (typeof window === "undefined" || !usageAnalyticsEnabled()) return;
  if (client || loading) return;
  loading = true;
  import("posthog-js")
    .then(({ default: posthog }) => {
      if (!posthog.__loaded) posthog.init(POSTHOG_KEY, POSTHOG_OPTIONS);
      client = posthog;
    })
    .catch(() => {
      /* 광고 차단기가 막았거나 네트워크가 끊겼습니다. 기록이 빠질 뿐 화면은
         그대로 돌아야 합니다. */
    })
    .finally(() => {
      loading = false;
    });
}

/**
 * 이벤트 하나를 보냅니다. 켜지지 않았으면 아무것도 하지 않습니다.
 *
 * 누르는 처리기 안에서 부르므로 절대 던지지 않습니다. 기록이 실패해서 담기나
 * 내려받기가 안 되면 안 됩니다.
 */
export function track<E extends UsageEventName>(
  event: E,
  properties: UsageEvents[E],
): void {
  if (!client) return;
  try {
    client.capture(event, properties);
  } catch {
    /* 위와 같은 이유로 삼킵니다. */
  }
}
