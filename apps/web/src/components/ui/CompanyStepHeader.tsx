import { AppHeader } from "./AppHeader";
import { StepCounter } from "./StepCounter";

/**
 * 회사 선택 흐름(`/companies`)의 상단 바. 관심 회사 선택 · 제안 두 화면이
 * 같은 것을 씁니다(#307).
 *
 * 역매칭의 `StepHeader` 와 모양(`StepCounter`)은 같지만 단계 자체는
 * 다릅니다 — 회사 쪽에는 GitHub 단계가 없습니다(ADR-002):
 *
 *   역매칭    직무 고르기 → GitHub 저장소 → 경험 → 맞는 회사
 *   회사 선택  관심 회사 선택 → 제안 → 경험 → 개인화
 *
 * **경험·개인화는 번호를 매기지 않습니다.** 결과 화면(`제안`) 안에서 하는
 * 부가 동작이라, 역매칭의 "GitHub"·"경험" 같은 독립된 단계로 세면 오히려
 * 두 칸짜리 흐름을 세 칸처럼 보여 줍니다. `/experience`·`/me` 는 `"done"` 을
 * 넘깁니다 — `StepHeader` 의 결과 화면과 같이 어느 단계도 현재로 표시하지
 * 않습니다.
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
