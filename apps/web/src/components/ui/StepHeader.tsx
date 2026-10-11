"use client";

import { useMatchExit } from "@/lib/match-flow-store";
import { AppHeader } from "./AppHeader";
import { StepCounter } from "./StepCounter";

/**
 * 경험 기반 탐색의 상단 바. 직무 · GitHub · 경험 세 화면이 같은 것을 씁니다.
 *
 * 1단계는 흐름에 따라 다릅니다. 회사 결과에서 시작했으면 고른 적 없는 직무
 * 선택이 아니라 그 회사·직무가 1단계이고, 그곳이 곧 돌아갈 곳입니다.
 *
 * 결과 화면은 네 번째 단계가 아니라 세 단계를 모두 지나온 도착점이라 "done" 을
 * 넘깁니다. 그때는 어느 단계도 현재로 표시하지 않습니다.
 *
 * 카운터 자체의 모양(`[N] 이름`, 구분자, 현재 단계 강조)은 `StepCounter` 가
 * 맡습니다 — 회사 선택 흐름의 `CompanyStepHeader`(#307)와 모양을 공유합니다.
 */
const LATER_STEPS = ["GitHub", "경험"] as const;

export type StepNumber = 1 | 2 | 3;
export type StepState = StepNumber | "done";

export function StepHeader({
  current,
  role,
}: {
  current: StepState;
  role: string;
}) {
  const exit = useMatchExit(role);
  const active = current === "done" ? LATER_STEPS.length + 2 : current;
  const steps = [exit.label, ...LATER_STEPS];

  return <AppHeader right={<StepCounter steps={steps} active={active} />} />;
}
