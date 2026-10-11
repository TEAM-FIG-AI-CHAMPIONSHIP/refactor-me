import { Fragment } from "react";

/**
 * 단계 표시의 카운터 한 줄. `StepHeader`(역매칭)와 `CompanyStepHeader`(회사
 * 선택)가 함께 씁니다 — 두 흐름의 단계 이름·개수는 다르지만(#307, ADR-002:
 * 회사 쪽엔 GitHub 단계가 없음) 보이는 모양은 같아야 합니다. 렌더링을 한
 * 곳에 두면 둘이 손으로 맞추지 않아도 항상 같은 모양입니다.
 *
 * 막대가 아니라 카운터로 씁니다. 진행 막대는 "얼마나 남았나" 를 말하지만
 * 여기서 필요한 것은 "지금 어디인가" 입니다. 지금 단계에 붙는 `<` 는 셸의
 * 커서 자리를 흉내 낸 것입니다.
 */
export function StepCounter({
  steps,
  active,
}: {
  steps: string[];
  /** 현재 단계 번호. 모든 단계보다 큰 값을 주면 전부 지나온 것으로 그려집니다. */
  active: number;
}) {
  return (
    <ol
      aria-label="진행 단계"
      className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-caption tracking-normal"
    >
      {steps.map((label, index) => {
        const step = index + 1;
        return (
          <Fragment key={label}>
            {index > 0 && (
              <li aria-hidden="true" className="text-line-strong">
                /
              </li>
            )}
            <li
              aria-current={step === active ? "step" : undefined}
              className={
                step === active
                  ? "text-accent"
                  : step < active
                    ? "text-ink-soft"
                    : "text-ink-muted"
              }
            >
              [{step}] {label}
              {step === active && <span aria-hidden="true"> &lt;</span>}
            </li>
          </Fragment>
        );
      })}
    </ol>
  );
}
