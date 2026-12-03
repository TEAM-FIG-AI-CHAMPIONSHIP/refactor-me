import type { RoleFileRule } from "./types";

/**
 * 웹 프론트엔드 직무의 경험이 주로 담기는 파일 (#340).
 *
 * 적는 법은 `index.ts` 의 주석을 봅니다. 점검에서 "이 파일이 갔어야 했다" 고 본
 * 것을 근거로 채웠습니다(#340 B 첫 점검: meetlink-fe, WooriZip-FE, refactor-me).
 * 세 저장소 모두 8칸이 큰 화면 컴포넌트로 차고, 통신 계층과 상태 저장소 파일이
 * 하나도 들어가지 않았습니다.
 *
 * 넣지 않은 낱말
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
    folders: ["store", "stores", "atoms", "context", "contexts"],
    fileNames: ["store", "atom"],
  },
  {
    experience: "서버 상태 캐시 · 동기화",
    folders: ["queries", "mutations"],
    fileNames: ["query", "queries", "mutation"],
  },
];
