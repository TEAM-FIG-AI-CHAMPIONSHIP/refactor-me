import type { RoleFileRule } from "./types";

/**
 * 모바일 직무의 경험이 주로 담기는 파일 (#340).
 *
 * 적는 법은 `index.ts` 의 주석을 봅니다. 점검에서 "이 파일이 갔어야 했다" 고 본
 * 것을 근거로 채웠습니다(#340 B 첫 점검: Flutter trouble-painter, Expo Took-APP,
 * Android 17th-team6, iOS 18th-team5). 네 저장소 모두 푸시 · 권한 · 기기 저장소를
 * 구현한 파일이 8칸에 들지 못해, 코드에 있는 경험이 후보로 나오지 않았습니다.
 *
 * 넣지 않은 낱말
 *  - 파일명 `appdelegate`: Flutter 가 만들어 둔 `ios/Runner/AppDelegate.swift` 가 걸려
 *    `lib/main.dart` 를 밀어냈습니다.
 *  - 파일명 `sync`: `...Async` 로 끝나는 모든 파일에 걸립니다.
 *  - `notification`: 넣어 보니 알림 화면(`notification_screen.dart`)이 걸려 정답 화면을
 *    밀어냈고, 모바일 표본 재현율이 68.3% 에서 66.8% 로 내려갔습니다. 푸시는 `fcm` ·
 *    `push` · `messaging` 으로 봅니다.
 */
export const MOBILE_FILES: readonly RoleFileRule[] = [
  {
    experience: "런타임 권한 흐름",
    folders: ["permission", "permissions"],
    fileNames: ["permission"],
  },
  {
    experience: "푸시 알림 처리",
    folders: ["fcm", "push"],
    fileNames: ["fcm", "push", "messaging"],
  },
  {
    experience: "로컬 데이터 · 오프라인 처리",
    folders: ["database", "dao", "local"],
    fileNames: ["database", "dao", "repositoryimpl", "repository_impl"],
  },
  {
    experience: "서버 통신 · 의존성 구성",
    folders: ["network", "remote", "di", "apis"],
    fileNames: ["api_client", "apiclient", "interceptor"],
  },
];
