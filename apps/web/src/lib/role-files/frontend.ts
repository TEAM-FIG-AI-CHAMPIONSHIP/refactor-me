import type { RoleFileRule } from "./types";

/**
 * 웹 프론트엔드 직무의 경험이 주로 담기는 파일 (#340).
 *
 * 적는 법은 `index.ts` 의 주석을 봅니다. 점검에서 "이 파일이 갔어야 했다" 고 본
 * 것을 근거로 채웠습니다(#340 B 첫 점검: meetlink-fe, WooriZip-FE, refactor-me).
 * 세 저장소 모두 8칸이 큰 화면 컴포넌트로 차고, 통신 계층과 상태 저장소 파일이
 * 하나도 들어가지 않았습니다.
 *
 * 파일명은 낱말이 들어 있기만 하면 맞으므로 짧은 낱말은 길게 좁혀 씁니다(#382 리뷰).
 *
 * 넣지 않은 낱말
 *  - 파일명 `store` · `atom`: `StorePage.tsx`, `restoreSession.ts`, `AtomicLayout.tsx` 에
 *    걸립니다. `usestore` · `-store` · `_store` 로 좁혔고, `store` 는 파일명이 그 낱말로
 *    끝날 때만 맞는 `fileNameEndings` 에 적었습니다(#384). `useCartStore.ts` ·
 *    `cartStore.ts` 가 `stores/` 폴더 밖에 있어도 걸립니다. `BookStore.tsx` 처럼 가게
 *    화면에 `Store` 로 끝나는 이름을 붙인 파일은 여전히 걸립니다.
 *  - 폴더 `store` · `atoms`: 라우트 폴더(`pages/store/`)와 Atomic Design 부품
 *    (`components/atoms/Button.tsx`)에 걸립니다. 폴더는 `stores` 만 봅니다.
 *  - 파일명 `query` · `mutation` · `usequery` · `usemutation`: `useMediaQuery.ts`,
 *    `useQueryParams.ts`, `useMutationObserver.ts` 에 걸립니다.
 *  - 파일명 `api`: 폴더 `api` 대신 넣어 보니 재현율은 같았지만, meetlink-fe 에서 타입 정의
 *    `src/types/apiTypes.ts` 가 API 모듈 `features/api/participantApi.ts` 보다 커서 칸을
 *    가져갔습니다. 폴더 `api` 를 그대로 둡니다. Next.js 의 `pages/api/*` 서버 핸들러도
 *    바로 위 폴더가 `api` 라 걸릴 수 있습니다.
 *  - 파일명 `context`: 에이전트 도구 스크립트(`.specify/.../update-agent-context.sh`)와
 *    React 가 아닌 엔진 코드(`normalized-context.ts`)가 걸렸습니다. 폴더 이름으로만 봅니다.
 *  - 파일명 `client`: Next.js 의 `CreatePageClient.tsx` 같은 얇은 화면 껍데기가 걸립니다.
 *  - `hooks` 폴더: 표본 재현율이 그대로라 넣지 않았습니다.
 *  - `page` · `layout` · `view` · `ui` · `component`: 선별 v6 에서 얇은 껍데기 파일에
 *    붙는 이름으로 확인된 낱말입니다(`docs/repository-evidence.md`).
 */
export const FRONTEND_FILES: readonly RoleFileRule[] = [
  {
    experience: "서버 통신 계층",
    folders: ["api", "apis", "http"],
    fileNames: ["axios", "http", "fetcher"],
  },
  {
    experience: "공유 상태 설계",
    folders: ["stores", "context", "contexts"],
    fileNames: ["usestore", "-store", "_store"],
    fileNameEndings: ["store"],
  },
  {
    experience: "서버 상태 캐시 · 동기화",
    folders: ["queries", "mutations"],
    fileNames: ["queries", "querykeys", "queryclient"],
  },
];
