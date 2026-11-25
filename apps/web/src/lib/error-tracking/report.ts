import * as Sentry from "@sentry/nextjs";
import { errorTrackingEnabled } from "./config";

/**
 * 오류 화면(error.tsx · global-error.tsx)이 잡은 오류를 보냅니다.
 *
 * 화면이 잡은 오류는 React 가 이미 처리한 것이라 브라우저의 전역 오류
 * 처리기로 가지 않습니다. 직접 보내야 수집됩니다.
 */
export function reportClientError(error: unknown): void {
  if (errorTrackingEnabled()) Sentry.captureException(error);
}

/**
 * 잡아서 실패 응답으로 돌려준 서버 오류를 보냅니다.
 *
 * Next 입장에서는 정상 응답이라 `onRequestError` 로 오지 않습니다. 저장소
 * 분석 실패가 이 모양입니다. `reason` 을 태그로 달아 이유별로 셀 수 있게
 * 합니다.
 */
export async function reportHandledServerError(
  error: unknown,
  reason: string,
): Promise<void> {
  if (!errorTrackingEnabled()) return;
  Sentry.captureException(error, { tags: { reason } });
  await Sentry.flush(2_000);
}
