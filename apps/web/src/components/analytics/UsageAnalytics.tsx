"use client";

import { useEffect } from "react";
import { initUsageAnalytics } from "@/lib/analytics/track";

/**
 * 사용 기록을 켜는 자리. 루트 레이아웃에 한 번 둡니다.
 *
 * `instrumentation-client.ts` 를 쓰지 않는 이유: 그 파일은 화면을 그리기 전에
 * 돌아 꾸러미를 첫 화면에 싣게 되고, 오류 수집(#350)이 같은 파일을 씁니다.
 * 사용 기록은 화면이 뜬 뒤에 켜져도 됩니다.
 */
export function UsageAnalytics() {
  useEffect(() => {
    initUsageAnalytics();
  }, []);
  return null;
}
