/**
 * 읽는 규칙 (#372).
 *
 * 모델에게는 경험마다 id, 이름, 설명 한 줄만 보냈습니다. 그래서 코드 안 상수를
 * "환경별 설정 분리" 로, 손으로 한 번 돌리는 스크립트를 "스케줄 작업" 으로 읽었습니다
 * (#339 검토). 읽는 규칙은 경험마다 "이 경험이라고 하려면 받은 파일에서 무엇이
 * 보여야 하는가" 를 적어 두고, 분석에 보내는 글에 함께 싣습니다.
 *
 * 적을 때 지킬 것:
 *
 *  - **점검에서 실제로 틀리거나 애매했던 항목부터 씁니다.** 나머지 항목은 경험 설명에
 *    적힌 조건을 옮겨 적고, 점검에서 본 예가 없으면 `notEnough` 는 비워 둡니다.
 *  - **경험 설명의 조건을 코드에서 보이는 흔적으로 옮깁니다.** "스케줄 작업" 의 설명은
 *    "정해진 주기나 시각에 자동 실행되는 작업" 이므로, 실행 주기를 정한 코드(크론 식,
 *    스케줄러 등록)가 보여야 합니다.
 *  - **`notEnough` 에는 잘못 읽은 것만 적습니다.** 모델은 `notEnough` 만 보이면 고르지
 *    않고, `mustShow` 가 안 보여도 관련 코드가 보이면 "직접 판단해 주세요"
 *    (`needs_confirmation`)로 낮춰 고릅니다(#340 C 의견, `prompt.ts`). 근거 파일이 분석할
 *    8개에 안 뽑혀 `mustShow` 가 안 보인 경우까지 `notEnough` 에 적으면 진짜 경험이
 *    사라집니다.
 *    - 예: `package.json`, `pubspec.yaml` 의 의존성 줄이나 `app.config.js` 의 플러그인
 *      선언만 보이는 것은 `notEnough` 에 넣지 않습니다. Flutter 점검에서 의존성 줄만
 *      인용한 후보 3개(QR 스캔, 권한, 푸시)는 기능이 코드에 실제로 있었고, 근거 파일이
 *      8칸에 안 들어온 경우였습니다(#380 리뷰).
 *  - **짧게 씁니다.** 규칙은 분석할 때마다 보내는 글에 붙습니다.
 *  - **규칙을 넣거나 고치면 `PROMPT_VERSION`(`repository-analysis/types.ts`)을 1
 *    올립니다.** 그래야 예전 규칙으로 낸 분석 결과가 캐시와 세션에서 버려집니다.
 *    합치기 직전에 main 의 값보다 1 큰지 다시 확인합니다. 다른 PR 이 먼저 같은 숫자로
 *    올렸으면 같은 줄을 같은 값으로 바꾼 것이라 충돌 없이 합쳐지고, 내 PR 은 올리지
 *    않은 셈이 됩니다.
 *
 * `data/experience.json` 에 칸을 더하지 않고 여기 따로 둡니다. 그 파일을 고치면
 * `version` 을 올려야 하고, 판이 오르면 사용자가 저장해 둔 경험 입력이 버려집니다.
 * 화면에 보이지 않는 규칙을 고칠 때마다 사용자 입력을 버릴 이유가 없습니다.
 *
 * 운영·인프라 묶음은 파일이 없습니다. 모든 항목이 `githubAnalysis: false` 라서 모델에게
 * 보내지 않기 때문입니다.
 */
import { AI_RULES } from "./ai";
import { BACKEND_RULES } from "./backend";
import { DATA_AI_RULES } from "./data-ai";
import { FOUNDATION_RULES } from "./foundation";
import { FRONTEND_RULES } from "./frontend";
import { MOBILE_RULES } from "./mobile";
import type { EvidenceRule } from "./types";

export type { EvidenceRule } from "./types";

/** 묶음 id(`data/experience.json` 의 `groups[].id`)별 읽는 규칙. */
export type EvidenceRulesByGroup = Readonly<
  Record<string, readonly EvidenceRule[]>
>;

export const EVIDENCE_RULES_BY_GROUP: EvidenceRulesByGroup = {
  backend: BACKEND_RULES,
  frontend: FRONTEND_RULES,
  mobile: MOBILE_RULES,
  "data-ai": DATA_AI_RULES,
  ai: AI_RULES,
  foundation: FOUNDATION_RULES,
};
