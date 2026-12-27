import type { EvidenceRule } from "./types";

/**
 * "직무와 상관없이 해본 것" 묶음의 읽는 규칙 (#372).
 *
 * 적는 법은 `index.ts` 의 주석을 봅니다. 잘못 읽은 예는 #339 다은님 검토, #340 예령님
 * 웹 프론트엔드와 모바일 점검, #340 다은님 서버·백엔드 점검, 네 명의 refactor-me 확인
 * (#340, #372)에서 가져왔습니다.
 *
 * `notEnough` 에는 점검에서 "틀림" 으로 본 것 가운데, 받은 파일만 보고도 이 경험이
 * 아니라고 가를 수 있는 것만 옮겼습니다.
 *
 *  - "애매" 로 본 것(로그인 여부만 확인, 환경변수 한 줄, 패키지 목록 파일 하나)은 적지
 *    않았습니다. `mustShow` 가 안 보이니 모델이 `needs_confirmation` 으로 낮춰 고르고,
 *    사용자가 확인 질문에 답합니다.
 *  - 손으로 돌리는 스크립트(스케줄 작업), 인증 마무리 호출 한 줄(외부 인증 연동), 부르는
 *    곳을 못 찾은 함수(인증과 권한 분리)는 틀림이었지만 적지 않았습니다. 주기를 정한
 *    워크플로나 나머지 코드가 8칸에 안 들어왔을 수도 있어서, 받은 파일만으로는 틀렸다고
 *    가를 수 없습니다.
 *  - 배포 자동화는 v14 부터 손으로 돌리는 명령도 적습니다. 처음에는 위와 같은 이유로 적지
 *    않았는데, 그 뒤 배포 설정 하나를 8칸 밖에서 따로 보내게 됐습니다(#401). 워크플로가
 *    있으면 이름에 `deploy` · `cd` · `release` 가 든 것을 먼저 보냅니다.
 */
export const FOUNDATION_RULES: readonly EvidenceRule[] = [
  {
    experienceId: "write-tests",
    mustShow:
      "테스트 프레임워크로 동작을 확인하는 테스트 코드(단언문이 있는 `*.test.*`, `test_*.py`, `*Test.kt` 같은 파일)",
    notEnough: [],
  },
  {
    /* 봇 차단 우회: job-trend-mcp(#339). 예외만 던지는 함수: Flutter 서버 교환(B 모바일). */
    experienceId: "external-idp-auth",
    mustShow:
      "외부 인증 제공자(Google, Kakao, Apple, GitHub 등)로 로그인을 요청하고, 돌아온 코드나 토큰을 받아 이 서비스의 로그인으로 잇는 코드",
    notEnough: [
      "봇 차단을 피하려고 요청 헤더나 쿠키를 꾸미는 클라이언트",
      "본문 없이 예외만 던지는 인증 함수(`UnimplementedError`, `TODO`)",
    ],
  },
  {
    /* 업무 조건: 17th-team6-android 의 `isCertifiable()`(`selectedDate == today` 로 "러닝
       인증" 을 여는 것, #340 B 다시 점검). 사람의 역할이나 권한이 아니라 날짜를 봅니다. */
    experienceId: "auth-access",
    mustShow:
      "로그인한 사람의 역할이나 권한에 따라 접근을 나누는 코드(역할 검사, 권한별 라우트 가드나 미들웨어, 자원 주인 확인)",
    notEnough: ["날짜나 개수 같은 업무 조건으로 기능을 열고 닫는 코드"],
  },
  {
    /* 처리 상태 값: job-trend-mcp 의 `parse_status`(다은 점검). 검증기 하나의 예외:
       refactor-me 의 `analysis_validation.py`(지우 확인). 여러 검증 결과를 결과 타입 하나에
       모은 `analysis_converter.py`(다은 확인)는 애매라서 `notEnough` 에 넣지 않고,
       `mustShow` 에 "여러 모듈이 함께 쓰는" 을 붙여 확인 필요로 낮아지게 했습니다. */
    experienceId: "error-contract",
    mustShow:
      "여러 모듈이나 화면이 함께 쓰는 실패 처리 규약(여러 곳이 던지는 공통 오류 타입이나 오류 코드 목록, 전역 예외 처리기, 여러 호출이 같은 모양으로 실패 이유를 돌려주는 결과 타입)",
    notEnough: [
      "작업이 어디까지 처리됐는지 나타내는 상태 값(`PENDING`, `FAILED` 같은 처리 상태)",
      "검증 함수 하나가 자기 검사에서 나온 오류 문구를 모아 예외 하나로 던지는 것",
    ],
  },
  {
    /* 자체 백엔드: WooriZip-FE 의 TTS 호출(B 웹), Expo 앱의 자기 API 서버(B 모바일).
       두 경우 모두 자기 서버 주소 변수나 서비스와 같은 도메인으로 불렀습니다. 바깥 API 도
       주소 변수를 쓰므로 "자기 서버" 를 같이 적습니다(#383 리뷰). 규칙이 실린 뒤에도
       refactor-me 의 `browser.ts` 가 자기 서버의 `/api/repository-analysis` 를 상대 경로로
       부른 것을 외부 API 통합으로 읽어서(D 확인), 상대 경로를 따로 적습니다. */
    experienceId: "third-party-api",
    mustShow:
      "다른 회사나 기관이 운영하는 API 나 SDK(결제, 지도, 소셜, 공공 데이터, GitHub 등)를 부르고, 응답을 이 서비스에 맞게 바꾸거나 실패를 다루는 코드",
    notEnough: [
      "같은 서비스의 자체 백엔드를 부르는 요청(서비스와 같은 도메인, 자기 서버 주소를 담은 변수(`API_BASE_URL` 등), `/api/...` 같은 상대 경로로 부르는 것)",
    ],
  },
  {
    /* 한 모듈 안의 단계 나눔: refactor-me(B 웹). */
    experienceId: "layer-boundary",
    mustShow:
      "핵심 로직이 구현체 대신 인터페이스나 추상 타입에 기대고, 구현체를 바깥에서 넣어 주는 코드(저장소 인터페이스, 포트와 어댑터, 의존성 주입)",
    notEnough: ["한 파일이나 모듈 안에서 처리 단계를 함수로 나눈 것"],
  },
  {
    /* 코드 상수: job-trend-mcp(#339), refactor-me 의 `github-repository.ts`(D 확인).
       학습 옵션 인수: TrafficLens(#339). SDK 등록: Android 플러그인 선언과 iOS 분석
       클라이언트 등록(B 모바일). 키를 환경변수에서 읽어 SDK 에 넘기는 refactor-me 의
       `client.ts` 는 애매(B 확인)라서, 환경과 상관없는 등록만 적습니다(#383 리뷰).
       "코드 안에 둔 상수" 가 실린 뒤에도 refactor-me 의 `run_incremental.py`(다은 점검),
       `collect.py`(지우 확인), 실험 스크립트(다은 확인)에서 모듈 맨 위의 경로와 시간 제한
       상수를 세 번 더 골라서, 어떤 상수인지 예를 붙였습니다. */
    experienceId: "environment-config",
    mustShow:
      "개발, 테스트, 운영 환경마다 설정이나 비밀값을 다르게 넣는 구조(환경별 설정 파일이나 프로필, 실행 환경에 따라 값을 고르는 코드)",
    notEnough: [
      "코드 안에 둔 상수(모듈 맨 위에 적은 경로, 시간 제한, 개수 같은 값)",
      "명령어 인수나 학습 옵션(하이퍼파라미터)",
      "환경과 상관없이 외부 SDK 를 붙이는 초기화나 클라이언트 등록 코드",
    ],
  },
  {
    /* 데이터 수집 스크립트: refactor-me 의 `run_incremental.py`(D 확인).
       손으로 돌리는 명령: trouble-painter 의 `make deploy`, Took-APP 의 `package.json`
       `eas build`(#340 B 다시 점검). 배포 단계 없는 워크플로: job-trend-mcp 의 `ci.yml`
       (pytest 와 커버리지만, #340 A · C 다시 점검).
       두 줄 모두 배포 설정을 따로 보내게 된 뒤(#401)라 적을 수 있습니다. 표본 44개에서
       워크플로가 있는 22곳은 모두 하나 이상을 보냈습니다. 다만 이름에 배포 낱말이 없는
       배포 워크플로는 `ci.yml` 에 밀립니다(cgv-watcher 의 `pages.yml`, ChongChong 의
       `api-docs-pages.yml`, 둘 다 GitHub Pages 배포). 이 두 곳에서는 배포 자동화가 확인
       필요로도 나오지 않게 됩니다. */
    experienceId: "deploy-pipeline",
    mustShow:
      "푸시나 머지에 걸려 빌드, 테스트, 배포를 자동으로 돌리는 CI/CD 설정(배포 단계가 있는 GitHub Actions 워크플로, GitLab CI, Jenkinsfile 등)",
    notEnough: [
      "데이터를 모으거나 가공하는 파이프라인 스크립트",
      "손으로 실행하는 빌드나 배포 명령(`Makefile` 타깃, npm 이나 `eas` 스크립트)",
      "테스트나 린트만 돌리고 배포 단계가 없는 워크플로",
    ],
  },
  {
    experienceId: "container-env",
    mustShow:
      "다른 사람이 같은 실행 환경을 다시 만들 수 있게 하는 정의(`Dockerfile`, `docker-compose.yml`, devcontainer 설정 등)",
    notEnough: [],
  },
  {
    experienceId: "scheduled-job",
    mustShow:
      "실행 주기나 시각을 정한 코드(크론 식, `@Scheduled` 같은 스케줄러 등록, `schedule:` 이 있는 워크플로, 작업 큐의 반복 작업)",
    notEnough: [],
  },
  {
    experienceId: "rule-engine",
    mustShow:
      "여러 조건과 우선순위를 따져 결과를 정하는 도메인 규칙 코드(규칙 표, 조건마다 나눈 전략 객체, 우선순위대로 평가하는 로직)",
    notEnough: [],
  },
  {
    /* 채점 스크립트: refactor-me 의 `score.py`(B 확인, #383 리뷰). 파일 첫 줄 설명만
       봐도 품질 검사가 아니라 실험 채점이라는 것을 가를 수 있습니다. */
    experienceId: "quality-automation",
    mustShow:
      "린트, 포맷, 정적 분석을 자동으로 돌리는 설정(CI 의 검사 단계, husky 나 pre-commit 같은 커밋 전 훅, 빌드 단계에 건 검사)",
    notEnough: ["결과물을 채점하거나 지표를 계산하는 실험 스크립트"],
  },
];
