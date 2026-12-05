import type { EvidenceRule } from "./types";

/**
 * "서버·백엔드 영역에서 해본 것" 묶음의 읽는 규칙 (#372).
 *
 * 적는 법은 `index.ts` 의 주석을 봅니다. 잘못 읽은 예는 #339 검토(job-trend-mcp,
 * SmartAir)와 #340 A 서버·백엔드 첫 점검(job-trend-mcp, SmartAir-BE, refactor-me)에서
 * 가져왔습니다.
 *
 * `notEnough` 에는 점검에서 틀리게 읽은 것 가운데, 받은 파일만 보고도 이 경험이
 * 아니라고 가를 수 있는 것만 옮겼습니다(#383 과 같은 기준).
 *
 *  - 도메인 계층 분리는 적지 않았습니다. 공통 모듈을 import 한 줄(job-trend-mcp)과 모듈
 *    docstring 의 단계 나열(refactor-me)이 근거였는데 둘 다 "애매" 였습니다. 나눠 둔
 *    모듈이 8칸에 안 들어온 경우라, `mustShow` 가 안 보이니 "직접 판단해 주세요" 로
 *    내려갑니다.
 *  - API 계약 설계의 Swagger 설명용 인터페이스(SmartAir `*ControllerDocs.java`)도
 *    "애매" 라 적지 않았습니다. 요청 · 응답 형식과 상태 코드가 적혀 있기는 합니다.
 *  - 점검에서 한 번도 나오지 않은 항목(DB 스키마 마이그레이션, 동시성 제어, 실패 작업
 *    복구, 트랜잭션과 롤백, 실시간 통신)은 경험 설명의 조건만 옮겼습니다.
 */
export const BACKEND_RULES: readonly EvidenceRule[] = [
  {
    experienceId: "http-contract",
    mustShow:
      "HTTP 엔드포인트마다 요청 · 응답 형식과 상태 코드를 정한 코드(경로와 메서드를 단 컨트롤러나 라우트 핸들러, 요청 · 응답 DTO 나 스키마, 실패에 따라 나눈 상태 코드)",
    notEnough: [],
  },
  {
    experienceId: "domain-layer",
    mustShow:
      "도메인 규칙을 요청 처리(컨트롤러, 라우터)와 저장(리포지토리, 쿼리) 밖에 따로 둔 코드(규칙을 담은 서비스나 도메인 객체, 그리고 그것을 부르기만 하는 바깥 계층)",
    notEnough: [],
  },
  {
    /* 중복 제거 · 필터: refactor-me `analysis_converter.py`(A 점검). */
    experienceId: "data-model",
    mustShow:
      "엔티티나 테이블 사이의 관계와 제약을 정의한 코드(외래 키나 연관 매핑, 유니크 · NOT NULL 제약, 인덱스가 있는 엔티티 클래스 · ORM 모델 · CREATE TABLE 문)",
    notEnough: ["목록에서 중복을 없애거나 조건으로 거르는 처리 로직"],
  },
  {
    experienceId: "schema-change",
    mustShow:
      "이미 있는 테이블을 데이터를 지키며 바꾸는 마이그레이션(컬럼 추가 · 변경 · 데이터 옮기기가 있는 버전별 마이그레이션 파일, 마이그레이션 도구 설정과 실행 코드)",
    notEnough: [],
  },
  {
    experienceId: "concurrency-guard",
    mustShow:
      "같은 자원을 동시에 바꾸는 요청의 중복 처리나 경합을 막는 코드(비관적 · 낙관적 락, 버전 컬럼, 분산 락, 유니크 제약이나 멱등 키로 중복 막기, 원자적 갱신)",
    notEnough: [],
  },
  {
    /* 동기 알림 호출: SmartAir 의 FCM 전송(#339 검토). */
    experienceId: "async-queue",
    mustShow:
      "작업을 메시지 큐나 작업 큐에 넣는 쪽과 꺼내 처리하는 쪽을 나눈 코드(큐에 넣는 호출과 컨슈머 · 워커, 메시지 브로커 설정, 작업 테이블을 읽어 처리하는 워커)",
    notEnough: [
      "요청을 처리하는 흐름 안에서 알림 · 메일 같은 외부 호출을 바로 부르고 기다리는 것",
    ],
  },
  {
    experienceId: "state-flow",
    mustShow:
      "상태 값과 허용되는 전이를 정한 코드(상태 enum 과 전이 표, 지금 상태를 확인하고 다음 상태로 바꾸는 메서드, 허용되지 않은 전이를 막는 검사)",
    notEnough: [],
  },
  {
    experienceId: "job-recovery",
    mustShow:
      "실패한 비동기 · 배치 작업을 다시 하거나 이어서 하는 코드(재시도 횟수와 간격, 실패 작업을 모아 두는 큐나 테이블, 멈춘 작업을 찾아 다시 넣는 처리, 중단한 곳부터 잇는 체크포인트)",
    notEnough: [],
  },
  {
    experienceId: "transaction-boundary",
    mustShow:
      "여러 데이터 변경을 한 트랜잭션으로 묶고 실패하면 되돌리는 코드(`@Transactional` 이나 트랜잭션 블록으로 묶은 여러 쓰기, 롤백 조건, 전파 · 격리 수준 설정)",
    notEnough: [],
  },
  {
    experienceId: "realtime-channel",
    mustShow:
      "서버와 클라이언트가 연결을 열어 두고 실시간으로 주고받는 코드(WebSocket · SSE 핸들러, 연결과 구독 관리, 메시지 브로커(MQTT, STOMP) 구독과 발행)",
    notEnough: [],
  },
];
