import type { EvidenceRule } from "./types";

/**
 * "데이터·AI 영역에서 해본 것" 묶음의 읽는 규칙 (#372, #378).
 *
 * 적는 법은 `index.ts` 의 주석을 봅니다. 잘못 읽은 예는 #340 C 점검에서 가져왔습니다.
 *
 *  - refactor-me 데이터·AI 첫 점검(`1c94123`)과 아이디 확인(`8626712`)
 *  - #339 검토의 job-trend-mcp 데이터·AI
 *
 * `notEnough` 에는 점검에서 "틀림" 으로 본 것 가운데, 받은 파일만 보고도 이 경험이
 * 아니라고 가를 수 있는 것만 옮겼습니다(#383, #385 와 같은 기준).
 *
 *  - 모듈 docstring 의 단계 나열(데이터 파이프라인 구성), 화면 표시용 필드 매핑과
 *    LLM 입력용 공백 정리(데이터 변환·피처 구성)는 "애매" 라 적지 않았습니다.
 *  - 검증 함수를 부르기만 하는 파일(데이터 품질 검증)도 적지 않았습니다. 검사 조건이
 *    든 파일(`analysis_validation.py`)이 8칸에 안 뽑혔을 뿐 경험은 맞았고, 아이디로
 *    다시 넣었을 때는 그 파일이 뽑혀 맞게 나왔습니다.
 */
export const DATA_AI_RULES: readonly EvidenceRule[] = [
  {
    experienceId: "ingest-load",
    mustShow:
      "외부 소스(API, 웹 페이지, 파일)에서 데이터를 받아 저장하는 코드가 다시 돌려도 같은 방식으로 돌게 짜인 흔적(설정 파일로 받는 소스 목록, 중복을 막는 id)",
    notEnough: [],
  },
  {
    experienceId: "pipeline-flow",
    mustShow:
      "수집, 변환, 적재 같은 단계를 나눠 두고 순서와 의존관계에 맞게 실행하는 코드(실행 스크립트, 워크플로 정의, 단계 간 입출력 연결)",
    notEnough: [],
  },
  {
    experienceId: "analytics-model",
    mustShow:
      "집계와 분석을 위해 설계한 테이블·스키마 정의(DDL, ORM 테이블 클래스, 스키마 파일)",
    notEnough: [],
  },
  {
    experienceId: "incremental-load",
    mustShow:
      "이미 처리한 것(id, 시각, 체크포인트)을 기록해 두고, 다음 실행에서 그 뒤에 새로 생기거나 바뀐 것만 골라 처리하는 코드",
    notEnough: [],
  },
  {
    experienceId: "data-validation",
    mustShow:
      "누락, 범위, 중복, 스키마 오류를 검사하는 조건과, 실패를 자동으로 걸러 내거나 알리는 코드",
    notEnough: [],
  },
  {
    /* id 집계와 직무 필터: refactor-me `pipeline/tests/test_aggregate.py`.
       급여 문자열 파싱: job-trend-mcp. 지표 코드에도 집계와 필터가 들어가므로
       "그것만 하는" 경우로 좁혔습니다. */
    experienceId: "metric-definition",
    mustShow:
      "무엇을 알고 싶은지에 맞춰 지표를 정의하고(분자, 분모, 기간, 단위) 같은 기준으로 집계하는 코드",
    notEnough: [
      "id 를 세거나 값을 분류로 거르기만 하는 집계",
      "원문 값을 파싱해 숫자로 바꾸기만 하는 코드",
    ],
  },
  {
    experienceId: "feature-transform",
    mustShow:
      "원본 데이터를 분석이나 학습 입력에 맞게 바꾸고 새 특징(파생 변수, 인코딩, 정규화, 임베딩, 윈도우)을 만드는 코드",
    notEnough: [],
  },
  {
    /* refactor-me `build_areas_per_company.py`: `AgglomerativeClustering` 의 거리
       임계값을 돌려 Area 가 3~5개 나오는 값을 고른 것을 학습·평가로 읽었습니다. */
    experienceId: "train-compare",
    mustShow:
      "모델을 학습시키는 코드와 평가 지표를 계산해 기준 모델이나 다른 설정과 비교한 흔적",
    notEnough: ["군집 개수를 목표에 맞추려고 임계값만 바꿔 보는 것"],
  },
  {
    /* TrafficLens 는 공개 구현과 100% 같은 파일을 직접 설계로 읽었습니다. 가져온 코드도
       사용자가 이해하고 썼다고 보고 이 경험으로 인정하므로 `notEnough` 에 적지 않습니다.
       후보 문장이 "직접 설계" 처럼 출처를 단정하지 않게 하는 것은 프롬프트가 맡습니다
       (#340 C 의견, #403). */
    experienceId: "model-architecture",
    mustShow:
      "모델의 계층, 모듈, 연결 구조를 정의하거나 바꾼 코드(`nn.Module` 같은 모델 클래스, 레이어 구성)",
    notEnough: [],
  },
  {
    experienceId: "predict-serve",
    mustShow:
      "학습한 모델을 불러와 입력을 전처리하고 예측 결과를 내놓는 코드(추론 함수, 예측 API, 배치 추론 스크립트)",
    notEnough: [],
  },
  {
    experienceId: "experiment-compare",
    mustShow:
      "실험 조건, 파라미터, 데이터, 결과를 기록해 같은 실험을 다시 돌리거나 비교하는 코드(실험 추적 도구, 결과 기록 파일, 조건 · 결과 기록과 함께 둔 시드 고정)",
    notEnough: [],
  },
];
