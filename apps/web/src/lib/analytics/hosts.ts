/**
 * PostHog 로 가는 주소들. `next.config.ts` 의 우회 경로와 브라우저 설정
 * (`config.ts`)이 같이 읽습니다. 둘이 다른 지역을 가리키면 이벤트가 401 로
 * 버려지기 때문에 한곳에 둡니다.
 *
 * 이 파일은 `next.config.ts` 에서도 불러서, 다른 모듈을 import 하지 않습니다.
 */

/**
 * 브라우저는 PostHog 주소가 아니라 우리 사이트의 이 경로로 보냅니다.
 * 광고 차단기는 대개 `*.posthog.com` 주소를 막아서, 우리 주소를 거치면 기록이
 * 빠지지 않습니다(#353 정할 것 3).
 *
 * 이름에 `analytics`, `tracking`, `posthog` 같은 말을 쓰면 차단기가 경로까지
 * 막아서, 뜻이 드러나지 않는 이름을 씁니다.
 */
export const POSTHOG_RELAY_PATH = "/relay";

const REGIONS = {
  us: {
    ingest: "https://us.i.posthog.com",
    assets: "https://us-assets.i.posthog.com",
    ui: "https://us.posthog.com",
  },
  eu: {
    ingest: "https://eu.i.posthog.com",
    assets: "https://eu-assets.i.posthog.com",
    ui: "https://eu.posthog.com",
  },
} as const;

export type PostHogRegion = (typeof REGIONS)[keyof typeof REGIONS];

/**
 * 계정을 만든 지역. `NEXT_PUBLIC_POSTHOG_HOST` 가 유럽 주소일 때만 유럽이고,
 * 비어 있거나 다른 값이면 미국입니다.
 */
export function posthogRegion(host: string | undefined): PostHogRegion {
  return host?.trim().replace(/\/+$/, "") === REGIONS.eu.ingest
    ? REGIONS.eu
    : REGIONS.us;
}

/**
 * 우회 경로. 꾸러미 파일(`static`, `array`)은 PostHog 의 파일 서버로, 나머지
 * (이벤트 보내기)는 받는 서버로 넘깁니다. Next.js 는 위에서부터 맞춰 보므로
 * 파일 쪽 두 줄이 먼저 와야 합니다.
 *
 * 지금은 바깥 스크립트를 받지 않아서(`disable_external_dependency_loading`)
 * 파일 쪽 두 줄은 쓰이지 않지만, PostHog 안내대로 같이 둡니다.
 */
export function posthogRewrites(host: string | undefined) {
  const region = posthogRegion(host);
  return [
    {
      source: `${POSTHOG_RELAY_PATH}/static/:path*`,
      destination: `${region.assets}/static/:path*`,
    },
    {
      source: `${POSTHOG_RELAY_PATH}/array/:path*`,
      destination: `${region.assets}/array/:path*`,
    },
    {
      source: `${POSTHOG_RELAY_PATH}/:path*`,
      destination: `${region.ingest}/:path*`,
    },
  ];
}
