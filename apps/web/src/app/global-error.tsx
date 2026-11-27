"use client";

import { useEffect } from "react";
import { reportClientError } from "@/lib/error-tracking/report";

/**
 * 루트 레이아웃까지 무너졌을 때의 화면.
 *
 * 여기까지 온 오류는 React 가 이미 잡았기 때문에 브라우저의 전역 오류
 * 처리기로 가지 않습니다. 그래서 직접 보내야 수집됩니다.
 */
export default function GlobalError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    reportClientError(error);
  }, [error]);

  return (
    <html lang="ko">
      <body>
        <h2>문제가 생겼습니다.</h2>
        <button onClick={() => retry()}>다시 시도</button>
      </body>
    </html>
  );
}
