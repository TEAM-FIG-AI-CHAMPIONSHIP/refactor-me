import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";
import { posthogRewrites } from "./src/lib/analytics/hosts";

const nextConfig: NextConfig = {
  /* 사용 기록은 광고 차단기에 막히지 않게 우리 주소(`/relay`)를 거쳐 PostHog
     로 갑니다(#353). 지역은 빌드할 때 `NEXT_PUBLIC_POSTHOG_HOST` 로 정합니다. */
  async rewrites() {
    return posthogRewrites(process.env.NEXT_PUBLIC_POSTHOG_HOST);
  },
  /* PostHog 의 받는 주소는 `/e/` 처럼 `/` 로 끝납니다. 켜 두지 않으면 Next.js
     가 끝의 `/` 를 떼는 이동(308)을 먼저 돌려줘서 보낼 때마다 한 번씩 더
     오갑니다(PostHog Next.js 우회 안내). */
  skipTrailingSlashRedirect: true,
  async redirects() {
    return [
      /* 위 `skipTrailingSlashRedirect` 로 꺼진, 끝의 `/` 를 떼는 이동을
         `/relay` 밖에서는 되살립니다. 없으면 `/companies/` 와 `/companies` 가
         둘 다 같은 화면을 내서 한 화면에 주소가 둘이 됩니다. */
      {
        source: "/:path((?!relay/).+)/",
        destination: "/:path",
        permanent: true,
      },
      /* 회사 갈래의 경험 입력은 없어졌습니다. 회사 결과 화면에서 그리로 가는
         길이 #295 에서 빠졌고, 남은 입구는 `…/me` 하나라 역매칭 흐름의
         GitHub 저장소 화면으로 모읍니다. 예전 링크가 404 가 되지 않게
         넘깁니다. `permanent: false` 인 것은 이 주소를 다시 쓸 수도 있어서
         브라우저에 영구로 남기지 않으려는 것입니다.

         회사 쪽 직무 이름(`:role`)을 역매칭 직무로 그대로 씁니다. 역매칭 직무
         목록(`listRoles()`)이 회사 목록(`index.json`)의 직무에서 만들어져서
         지금은 늘 같습니다. `/match/[role]` 은 `dynamicParams = false` 라 둘이
         갈라지면 여기가 404 로 갑니다(#312 리뷰). */
      {
        source: "/companies/:company/:role/experience",
        destination: "/match/:role/repository",
        permanent: false,
      },
      /* 역매칭 결과의 회사 화면은 원래 `/companies/{회사}/{직무}/me` 였습니다.
         들어오는 길이 역매칭 결과의 회사 카드뿐이라 그 결과 아래로 옮겼고,
         예전에 공유한 링크와 내보낸 문서에 예전 주소가 남아 있어 넘깁니다.
         쿼리는 그대로 따라가지만, 예전 링크의 `?picked=` 를 읽는 화면은 이제
         없습니다(ADR-002). 직무 이름에 대한 가정은 위와 같습니다. */
      {
        source: "/companies/:company/:role/me",
        destination: "/match/:role/result/:company",
        permanent: false,
      },
    ];
  },
};

/**
 * Sentry 로 감싸는 이유는 소스맵입니다. 프로덕션 빌드는 함수 이름을 줄이고
 * 줄을 합쳐서, 소스맵을 Sentry 에 올려 두지 않으면 오류 위치가 원본 코드로
 * 돌아오지 않습니다.
 *
 * 올리는 데 쓰는 토큰은 비밀이라 환경변수로만 받고, 없으면 감싸지 않습니다 —
 * 토큰이 없는 팀원의 빌드가 깨지면 안 됩니다. 그때는 오류는 수집되지만
 * 위치가 줄어든 이름으로 보입니다.
 */
function withErrorTracking(config: NextConfig): NextConfig {
  if (!process.env.SENTRY_AUTH_TOKEN) return config;

  return withSentryConfig(config, {
    org: process.env.SENTRY_ORG,
    project: process.env.SENTRY_PROJECT,
    authToken: process.env.SENTRY_AUTH_TOKEN,
    widenClientFileUpload: true,
    silent: !process.env.CI,
    telemetry: false,
  });
}

export default withErrorTracking(nextConfig);
