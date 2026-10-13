"use client";

import { useMatchExit } from "@/lib/match-flow-store";
import { AppHeader } from "./AppHeader";
import { StepCounter } from "./StepCounter";

/**
 * 경험 기반 탐색의 상단 바.
 *
 *   [1] 직무 선택 / [2] 경험 입력 / [3] 결과
 *
 * 저장소 화면과 경험 화면은 둘 다 `[2] 경험 입력` 입니다 — 저장소 분석도 코드를
 * 읽어 해 본 경험을 찾는 일이라 경험을 넣는 단계의 일부이고, 저장소는 선택
 * 이기도 합니다. 어느 화면인지는 화면 제목이 따로 말합니다. 역매칭 결과와 그
 * 회사 카드로 들어간 회사 화면(`/match/…/result/{회사}`)은 둘 다 `[3] 결과` 입니다.
 *
 * 전에는 `[1] 직무 고르기 / [2] GitHub / [3] 경험` 이었고 결과 화면은 번호
 * 없이 "다 지나온 도착점" 으로 그렸습니다. 결과가 단계에 없으니 흐름이 어디서
 * 끝나는지 보이지 않아, 결과를 셋째 단계로 세었습니다.
 *
 * 1단계 이름은 흐름에 따라 다릅니다(`useMatchExit`). 회사 화면에서 경험을
 * 넣으러 들어왔으면 `회사 화면` 이고, 그곳이 곧 돌아갈 곳입니다.
 *
 * 카운터 자체의 모양(`[N] 이름`, 구분자, 현재 단계 강조)은 `StepCounter` 가
 * 맡습니다 — 회사 선택 흐름의 `CompanyStepHeader`(#307)와 모양을 공유합니다.
 */
const LATER_STEPS = ["경험 입력", "결과"] as const;

export type StepNumber = 1 | 2 | 3;

export function StepHeader({
  current,
  role,
}: {
  current: StepNumber;
  role: string;
}) {
  const exit = useMatchExit(role);
  const steps = [exit.label, ...LATER_STEPS];

  return <AppHeader right={<StepCounter steps={steps} active={current} />} />;
}
