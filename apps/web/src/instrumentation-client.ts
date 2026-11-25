import * as Sentry from "@sentry/nextjs";
import { errorTrackingEnabled, SENTRY_OPTIONS } from "@/lib/error-tracking/config";

/** 브라우저에서 난 오류를 Sentry 로 보냅니다. */
if (errorTrackingEnabled()) {
  Sentry.init(SENTRY_OPTIONS);
}

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
