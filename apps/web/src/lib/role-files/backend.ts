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
 *  - 폴더 `controller` · `controllers` · `routes` · `routers`: 아래 끝 낱말과 함께
 *    넣었을 때 68.5% 로 내려갔습니다. 폴더 이름으로 맞추면
 *    `controller/` 아래 테스트(`MemberControllerTest.java`)가 칸을 가져가 정답이던
 *    서비스 테스트를 밀어냈습니다(sokdak 2/5 → 1/5).
 *  - 파일명 끝 `Controller` · `Router`: 이것만 넣으면 71.8% 로 오르지만(sokdak 3/5),
 *    아래 목록과 같이 넣으면 큰 컨트롤러가 워커 · 스케줄러 · 접근 설정을 이겨 73.2% 가
 *    71.8% 로 내려갑니다. 그래서 이 목록이 아니라 칸을 따로 쓰는
 *    `BACKEND_HTTP_FILES` 에 적었습니다.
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

/**
 * 서버·백엔드의 둘째 직무 칸: HTTP 엔드포인트를 정의한 파일 (#340).
 *
 * 엔드포인트 파일은 서비스 · 수집 코드보다 작아서 크기 점수로는 8칸에 들지 못합니다.
 * job-trend-mcp 는 8칸 중 6칸이 15~30KB 짜리 크롤러였고 REST API(`src/api/app.py`,
 * 3.8KB)는 50위였습니다. 큰 파일을 깎아도(한 폴더 쏠림) 그 자리에는 다음으로 큰 파일이
 * 들어올 뿐이라, 이름으로 자리를 줍니다.
 *
 * `BACKEND_FILES` 와 **칸을 따로** 씁니다. 한 목록에 합치면 컨트롤러가 워커 ·
 * 스케줄러 · 접근 설정보다 커서 칸을 가져가고, 서버·백엔드 표본 12개의 재현율이
 * 73.2% 에서 71.8% 로 내려갑니다. 칸을 나누면 76.1% 입니다(낭비율 13.5% 그대로).
 *
 * 재 보고 넣지 않은 낱말
 *  - 폴더 `routes` · `routers`: 재현율은 같고(76.1%) 낭비율이 13.5% 에서 14.6% 로
 *    오릅니다. Express 표본에서 정답지에 없는 라우터가 한 칸을 가져갑니다.
 *  - 파일명 끝 `app` · `server` · `main`: 표본 결과는 그대로이고, job-trend-mcp 에서
 *    `mcp_server/server.py` 가 `api/app.py` 를 이깁니다.
 */
export const BACKEND_HTTP_FILES: readonly RoleFileRule[] = [
  {
    experience: "HTTP 엔드포인트",
    folders: ["api"],
    fileNames: [],
    fileNameEndings: ["Controller", "Router"],
  },
];
