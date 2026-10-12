"use client";

import { useSyncExternalStore } from "react";

const noSubscribe = () => () => {};

/**
 * 브라우저에서만 아는 주소 앞부분(`https://…`). 서버 렌더에서는 빈 문자열입니다.
 *
 * 내보낸 글의 출처 줄이 씁니다 — 결과 화면(`PickedExport`)과 `/me` 로드맵
 * (`RoadmapExport`). 화면은 빌드 때 구워서 서버는 주소 앞부분을 모르고, 복사 ·
 * 내려받기는 어차피 브라우저에서만 일어납니다.
 */
export function useOrigin(): string {
  return useSyncExternalStore(
    noSubscribe,
    () => window.location.origin,
    () => "",
  );
}
