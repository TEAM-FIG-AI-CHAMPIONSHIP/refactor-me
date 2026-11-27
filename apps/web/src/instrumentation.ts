import type { Instrumentation } from "next";
import { errorTrackingEnabled, SENTRY_OPTIONS } from "@/lib/error-tracking/config";

/** 서버에서 난 오류를 Sentry 로 보냅니다. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || !errorTrackingEnabled()) return;

  const Sentry = await import("@sentry/nextjs");
  Sentry.init({
    ...SENTRY_OPTIONS,
    /* 서버에서 나가는 전송은 브라우저에서 안 보여서, 실험할 때만 로그로 봅니다. */
    debug: process.env.ERROR_LAB_DEBUG === "1",
  });
}

/**
 * Next 서버가 잡은 오류(서버 컴포넌트 렌더링 · API 경로)가 여기로 옵니다.
 *
 * 보내기가 끝날 때까지 기다립니다. 서버리스 함수는 응답을 보내면 멈춰서,
 * 기다리지 않으면 그 오류가 사라집니다.
 */
export const onRequestError: Instrumentation.onRequestError = async (
  error,
  request,
  context,
) => {
  if (process.env.NEXT_RUNTIME !== "nodejs" || !errorTrackingEnabled()) return;

  const Sentry = await import("@sentry/nextjs");
  Sentry.captureRequestError(error, request, context);
  await Sentry.flush(2_000);
};
