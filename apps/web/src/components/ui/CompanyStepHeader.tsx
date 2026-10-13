import { AppHeader } from "./AppHeader";
import { StepCounter } from "./StepCounter";

/**
 * 회사 선택 흐름(`/companies`)의 상단 바. 관심 회사 선택 · 제안 두 화면이
 * 같은 것을 씁니다(#307).
 *
 * 역매칭의 `StepHeader` 와 모양(`StepCounter`)은 같지만 단계 자체는
 * 다릅니다 — 회사 쪽에는 GitHub 단계가 없습니다(ADR-002):
 *
 *   역매칭    직무 선택 → 경험 입력(GitHub 저장소 · 경험) → 결과
 *   회사 선택  관심 회사 선택 → 제안 → 경험 → 개인화
 *
 * 전에는 이 뒤에 경험 입력(`/experience`)과 개인화(`/me`)가 이어졌는데,
 * 회사 결과에서 경험 입력으로 가는 길이 #295 에서 빠져 입력 화면을 지웠습니다.
 * `/me` 는 이제 역매칭 결과의 회사 카드로만 들어와서 역매칭의 `StepHeader` 를
 * 쓰고, 주소도 역매칭 결과 아래(`/match/{직무}/result/{회사}`)로
 * 옮겼습니다(ADR-002 갱신).
 *
 * "제안" 이라는 이름은 이 화면이 실제로 보여 주는 두 묶음("직접 풀어 볼
 * 문제" · "따라 해 볼 사례")에서 가져왔습니다. "결과"로는 영역 칩·제안
 * 카드·내보내기까지 섞여 무엇을 보게 될지 짐작이 안 됐습니다. 바꾸고 싶으면
 * 아래 `LATER_STEPS` 한 줄만 고치면 됩니다.
 *
 * 1단계 이름은 고정입니다 — 역매칭의 `useMatchExit` 처럼 들어온 경로에 따라
 * 달라지는 값이 아직 없습니다. 회사 선택은 항상 `/companies` 에서 시작합니다.
 */
const LATER_STEPS = ["제안"] as const;

export type CompanyStepNumber = 1 | 2;
export type CompanyStepState = CompanyStepNumber | "done";

export function CompanyStepHeader({ current }: { current: CompanyStepState }) {
  const active = current === "done" ? LATER_STEPS.length + 2 : current;
  const steps = ["관심 회사 선택", ...LATER_STEPS];

  return <AppHeader right={<StepCounter steps={steps} active={active} />} />;
}
