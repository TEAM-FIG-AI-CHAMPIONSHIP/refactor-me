import type { EvidenceRule } from "./types";

/**
 * "모바일 영역에서 해본 것" 묶음의 읽는 규칙 (#372).
 *
 * 적는 법은 `index.ts` 의 주석을 봅니다. 잘못 읽은 예는 #340 B 모바일 첫 점검
 * (Flutter trouble-painter, Expo Took-APP, Android 17th-team6, iOS 18th-team5)에서
 * 가져왔습니다.
 *
 * `notEnough` 에는 점검에서 "틀림" 으로 본 것 가운데, 받은 파일만 보고도 이 경험이
 * 아니라고 가를 수 있는 것만 옮겼습니다(#383 과 같은 기준).
 *
 *  - `pubspec.yaml` 의존성 줄과 `app.config.js` 플러그인 선언은 적지 않았습니다.
 *    Flutter 점검에서 의존성 줄만 인용한 후보 3개(QR 스캔, 권한, 푸시)는 기능이
 *    코드에 실제로 있었고, 근거 파일이 8칸에 안 들어온 경우였습니다.
 *  - 지도 SDK 의 시점 이동이나 지도 스냅샷을 "카메라" 로 쓴 것(Android)은 후보 자체가
 *    맞았고 문장만 틀려 적지 않았습니다.
 */
export const MOBILE_RULES: readonly EvidenceRule[] = [
  {
    experienceId: "mvvm-structure",
    mustShow:
      "화면과 상태 · 로직을 다른 계층으로 나눈 코드(ViewModel 이나 Reducer 가 상태와 동작을 들고 화면은 그 상태를 그리기만 하는 구조. 예: Android ViewModel · MVI, iOS TCA Feature, Flutter ViewModel · Bloc · Provider · Riverpod)",
    notEnough: [],
  },
  {
    experienceId: "device-capability",
    mustShow:
      "카메라 · 위치 · 마이크 · 센서 같은 기기 API 를 직접 부르고 그 결과를 앱 흐름에 쓰는 코드",
    notEnough: [],
  },
  {
    experienceId: "runtime-permission",
    mustShow:
      "권한 상태를 확인해 요청하고, 거절됐을 때 안내 · 재요청 · 설정 화면 이동까지 다루는 코드",
    notEnough: [],
  },
  {
    experienceId: "push-notification",
    mustShow:
      "푸시 토큰을 받아 서버에 등록하고, 알림 수신과 탭을 앱 상태(포그라운드 · 백그라운드 · 종료)에 따라 처리하는 코드(FirebaseMessagingService, UNUserNotificationCenter 델리게이트, Flutter 의 FirebaseMessaging.onMessage, expo-notifications 리스너)",
    notEnough: [],
  },
  {
    /* 메모리 배열: iOS `PagingTableView.swift`. 설정값 저장: Flutter `local_shared_prefs_config_source.dart`. */
    experienceId: "local-offline-data",
    mustShow:
      "기기 안에 데이터를 저장하고, 네트워크가 없거나 실패할 때 그 데이터로 동작하거나 나중에 서버와 맞추는 코드(로컬 DB 와 DAO, 오프라인 큐, 서버와 맞췄는지 적어 두는 칸)",
    notEnough: [
      "화면이 메모리에 들고 있는 목록 배열과 스크롤 위치",
      "앱 설정이나 플래그를 저장하는 key-value 저장",
    ],
  },
  {
    experienceId: "app-store-release",
    mustShow:
      "릴리스 서명과 빌드 설정, 스토어 업로드나 심사 제출을 정한 코드(release signingConfig, fastlane 의 upload_to_app_store · upload_to_play_store, EAS submit 설정)",
    notEnough: [],
  },
];
