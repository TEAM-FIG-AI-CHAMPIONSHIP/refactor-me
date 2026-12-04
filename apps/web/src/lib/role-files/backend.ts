import type { RoleFileRule } from "./types";

/**
 * 서버·백엔드 직무의 경험이 주로 담기는 파일 (#340).
 *
 * 적는 법은 `index.ts` 의 주석을 봅니다. 점검에서 "이 파일이 갔어야 했다" 고 본
 * 것을 근거로 채웠습니다(#340 A 첫 점검: job-trend-mcp, SmartAir-BE, refactor-me).
 * 8칸이 큰 서비스 · 크롤러 파일로 차고, 메시지 수신 · 예약 작업 · 접근 설정처럼
 * 작지만 그 경험이 담긴 파일은 하나도 들어가지 않았습니다.
 *
 * 직무 칸은 한 칸이고, 목록에 맞는 파일 가운데 점수가 가장 높은 것 하나가 들어갑니다.
 * 그래서 낱말을 넓게 적으면 큰 파일이 칸을 가져가 작은 파일이 다시 밀립니다. 아래는
 * 서버·백엔드 표본 12개에서 하나씩 넣어 재 보고 뺀 것입니다(고치기 전 70.1%).
 *
 * 넣지 않은 낱말
 *  - 폴더 `controller` · `controllers` · `routes` · `routers`: 68.5% 로 내려갔습니다.
 *    컨트롤러와 라우터는 크기가 커서 이미 8칸에 들어옵니다. 폴더 이름으로 맞추면
 *    `controller/` 아래 테스트(`MemberControllerTest.java`)가 칸을 가져가 정답이던
 *    서비스 테스트를 밀어냈습니다(sokdak 2/5 → 1/5).
 *  - 파일명 끝 `Controller` · `Router`: 이것만 넣으면 71.8% 로 오르지만(sokdak 3/5),
 *    아래 목록과 같이 넣으면 큰 컨트롤러가 워커 · 스케줄러 · 접근 설정을 이겨 73.2% 가
 *    71.8% 로 내려갑니다.
 *  - 폴더 `migrations` · `migration`: 재현율은 그대로인데, 같이 넣으면 초기 스키마
 *    SQL 이 대기열 파일을 이깁니다(rpchat-backend 5/10 → 4/10). 직무 칸을 두 칸으로
 *    늘려도 봤지만 웹 프론트엔드가 73.9% 에서 70.7% 로 내려가 한 칸으로 둡니다.
 *  - 파일명 `exceptionhandler` · `errorhandler`: 재현율은 그대로인데, 같이 넣으면
 *    전역 예외 처리기가 접근 설정을 이깁니다(dpm-team6-server 4/8 → 3/8).
 *  - 폴더 `jobs`: 채용 서비스에서는 공고를 다루는 폴더 이름이기도 합니다.
 */
export const BACKEND_FILES: readonly RoleFileRule[] = [
  {
    experience: "비동기 작업 분리",
    folders: ["workers", "consumers", "listeners", "queue"],
    fileNames: [],
    fileNameEndings: ["Worker", "Consumer", "Listener", "queue"],
  },
  {
    experience: "스케줄 작업",
    folders: ["scheduler", "schedulers", "cron"],
    fileNames: [],
    fileNameEndings: ["Scheduler", "cron"],
  },
  {
    experience: "인증과 권한 분리",
    folders: [],
    fileNames: ["securityconfig"],
  },
  {
    experience: "실시간 통신",
    folders: ["mqtt", "websocket"],
    fileNames: ["mqtt", "websocket"],
  },
];
