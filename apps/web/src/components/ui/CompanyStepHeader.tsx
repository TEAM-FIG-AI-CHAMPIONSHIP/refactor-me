import { AppHeader } from "./AppHeader";
import { StepCounter } from "./StepCounter";

/**
 * 회사 선택 흐름(`/companies`)의 상단 바. 회사·직무 · 결과 · 경험 세 화면이
 * 같은 것을 씁니다(#307).
 *
 * 역매칭의 `StepHeader` 와 모양(`StepCounter`)은 같지만 단계 자체는
 * 다릅니다 — 회사 쪽에는 GitHub 단계가 없습니다(ADR-002):
 *
 *   역매칭    직무 고르기 → GitHub 저장소 → 경험 → 맞는 회사
 *   회사 선택  회사·직무 → 결과 → 경험 → 개인화
 *
 * `/me`(개인화 결과)는 네 번째 단계가 아니라 세 단계를 모두 지나온 도착점
 * 이라 `StepHeader` 의 결과 화면과 같이 "done" 을 넘깁니다. 그때는 어느
 * 단계도 현재로 표시하지 않습니다.
 *
 * 1단계 이름은 고정입니다 — 역매칭의 `useMatchExit` 처럼 들어온 경로에 따라
 * 달라지는 값이 아직 없습니다. 회사 선택은 항상 `/companies` 에서 시작합니다.
 */
const LATER_STEPS = ["결과", "경험"] as const;

export type CompanyStepNumber = 1 | 2 | 3;
export type CompanyStepState = CompanyStepNumber | "done";

export function CompanyStepHeader({ current }: { current: CompanyStepState }) {
  const active = current === "done" ? LATER_STEPS.length + 2 : current;
  const steps = ["회사·직무", ...LATER_STEPS];

  return <AppHeader right={<StepCounter steps={steps} active={active} />} />;
}
