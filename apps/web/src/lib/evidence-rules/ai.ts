import type { EvidenceRule } from "./types";

/**
 * "언어 모델로 해본 것" 묶음의 읽는 규칙 (#372, #378).
 *
 * 적는 법은 `index.ts` 의 주석을 봅니다. 잘못 읽은 예는 #340 C 점검(refactor-me
 * 데이터·AI)에서 가져왔고, `notEnough` 는 #383, #385 와 같은 기준으로 "틀림" 만
 * 옮겼습니다.
 *
 * 이 묶음은 데이터·AI 와 서버·백엔드 두 직무의 분석에 함께 실립니다
 * (`data/experience.json` 의 `appliesTo`). 그래서 이 규칙은 서버·백엔드 결과도 바꿉니다.
 */
export const AI_RULES: readonly EvidenceRule[] = [
  {
    experienceId: "llm-in-service",
    mustShow:
      "서비스 기능이 언어 모델을 부르고, 그 응답을 기능의 결과로 쓰며, 시간 초과나 오류 같은 실패를 처리하는 코드",
    notEnough: [],
  },
  {
    experienceId: "context-assembly",
    mustShow:
      "사용자 입력, 대화 기록, 외부 정보를 골라 조합해 모델에 넣을 프롬프트나 메시지를 만드는 코드",
    notEnough: [],
  },
  {
    experienceId: "retrieval-grounding",
    mustShow:
      "문서를 검색(임베딩, 키워드)해 고른 내용을 모델 입력에 근거로 붙이는 코드",
    notEnough: [],
  },
  {
    /* refactor-me `build_areas_per_company.py`: `messages.parse` 와 Pydantic 으로
       출력 형식을 고정한 코드를 도구 호출로 읽었습니다. */
    experienceId: "tool-calling",
    mustShow:
      "모델이 부를 함수나 API 의 입력 규격을 정의하고, 모델이 요청하면 그것을 실행해 결과를 다시 모델에 돌려주는 코드",
    notEnough: [
      "도구 없이 응답 형식만 스키마(Pydantic, JSON 스키마)로 고정하는 구조화 출력(`messages.parse` 의 `output_format` 등)",
    ],
  },
  {
    experienceId: "agent-loop",
    mustShow:
      "모델이 판단하고, 도구를 쓰고, 결과를 확인하는 과정을 여러 번 반복하는 실행 흐름",
    notEnough: [],
  },
  {
    experienceId: "output-guard",
    mustShow:
      "모델 출력의 형식, 근거, 금지 조건을 검사하고 실패하면 거르거나 다시 요청하는 코드",
    notEnough: [],
  },
];
