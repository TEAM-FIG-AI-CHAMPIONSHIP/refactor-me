import type { CaptureResult, PostHogConfig } from "posthog-js";
import { POSTHOG_RELAY_PATH, posthogRegion } from "./hosts";
import { pageContext } from "./page-context";

/**
 * 사용 기록(PostHog) 설정. 도구를 고른 근거는 #349, 무엇을 쌓는지는 #339 4번.
 *
 * 키가 없으면 꺼집니다. 키를 안 넣은 팀원의 로컬 · 시험에서는 아무것도 보내지
 * 않고, PostHog 꾸러미도 내려받지 않습니다(`track.ts`).
 *
 * 키는 브라우저로 내려가는 값이라 숨길 수 없고, 숨길 필요도 없습니다. 이 키로는
 * 이벤트를 **보내기만** 할 수 있습니다. 다만 `NEXT_PUBLIC_` 값은 빌드할 때 코드에
 * 박히고 우리 빌드는 GitHub Actions 에서 돕니다. Vercel 에 Secret 으로 넣으면
 * `vercel pull` 이 값 대신 `"[SENSITIVE]"` 를 내려받아, 오류 없이 엉뚱한 키로
 * 보내게 됩니다. 일반 값으로 넣습니다.
 */
export const POSTHOG_KEY = (process.env.NEXT_PUBLIC_POSTHOG_KEY ?? "").trim();

/** 계정을 만든 지역(미국 · 유럽)에 따라 다릅니다. 기본은 미국입니다. */
const POSTHOG_REGION = posthogRegion(process.env.NEXT_PUBLIC_POSTHOG_HOST);

/**
 * 어디서 쌓인 기록인지 가르는 이름. 미리보기에서 눌러 본 것과 실제 사용자의
 * 기록이 섞이면 지표가 틀립니다. 오류 수집(Sentry)과 같은 규칙입니다.
 *
 * 배포 빌드는 GitHub Actions 에서 돌아 `NEXT_PUBLIC_VERCEL_ENV` 가 비어 있습니다.
 * 그래서 `vercel-deploy.yml` 의 Build 단계가 `NEXT_PUBLIC_POSTHOG_ENVIRONMENT` 에
 * `production` · `preview` 를 넣습니다(#353 리뷰).
 */
export const ANALYTICS_ENVIRONMENT =
  process.env.NEXT_PUBLIC_POSTHOG_ENVIRONMENT ??
  process.env.NEXT_PUBLIC_VERCEL_ENV ??
  "local";

export function usageAnalyticsEnabled(): boolean {
  return POSTHOG_KEY !== "";
}

/**
 * 보내기 직전에 화면 · 회사 · 직무와 실행 환경을 붙입니다.
 *
 * 주소는 PostHog 가 미리 채워 둔 `$pathname` 을 읽습니다. 화면을 옮기는 중에
 * 나간 이벤트도 보낸 순간의 주소로 맞게 붙습니다.
 */
export function withPageContext(
  event: CaptureResult | null,
): CaptureResult | null {
  if (!event) return event;
  const pathname = event.properties?.$pathname;
  return {
    ...event,
    properties: {
      ...event.properties,
      ...(typeof pathname === "string" ? pageContext(pathname) : {}),
      environment: ANALYTICS_ENVIRONMENT,
    },
  };
}

/**
 * 정한 이벤트와 페이지 방문만 보냅니다.
 *
 * PostHog 는 켜 두지 않아도 프로젝트 원격 설정에 따라 세션 녹화 · 히트맵 · 성능
 * 지표 · 설문을 켭니다(#349 비교 실험에서 확인). 그래서 하나씩 끄고, 원격 설정
 * 자체도 받지 않습니다(`advanced_disable_flags`). 바깥 스크립트도 받지 않습니다.
 *
 * 화면 자동 수집(`autocapture`)을 끄는 것이 가장 중요합니다. 켜 두면 누를 때마다
 * 누른 요소의 글자가 딸려 가는데, 경험 입력 화면에서는 그것이 입력 내용입니다.
 */
export const POSTHOG_OPTIONS: Partial<PostHogConfig> = {
  /* PostHog 주소로 바로 보내지 않고 우리 사이트를 거칩니다(`hosts.ts`).
     `ui_host` 는 PostHog 화면으로 가는 링크에만 씁니다. */
  api_host: POSTHOG_RELAY_PATH,
  ui_host: POSTHOG_REGION.ui,

  /* Next.js 는 새로고침 없이 화면을 바꿉니다. `true` 면 처음 연 화면 하나만
     세고, `history_change` 여야 주소가 바뀔 때마다 셉니다. */
  capture_pageview: "history_change",
  capture_pageleave: false,

  autocapture: false,
  rageclick: false,
  capture_dead_clicks: false,
  capture_heatmaps: false,
  capture_performance: false,
  capture_exceptions: false,
  disable_session_recording: true,
  disable_surveys: true,
  disable_product_tours: true,
  disable_conversations: true,
  disable_web_experiments: true,
  disable_external_dependency_loading: true,
  advanced_disable_flags: true,

  /* 재방문을 세려면 같은 브라우저인 것을 알아야 해서, 익명 id 하나를 이
     브라우저의 저장소에 남깁니다. 쿠키는 쓰지 않습니다. 로그인을 하지 않으니
     사람 프로필도 만들지 않습니다. */
  persistence: "localStorage",
  person_profiles: "identified_only",

  before_send: withPageContext,
};
