"use client";

import { useId } from "react";
import { CheckMark } from "@/components/ui/CheckMark";
import { cn } from "@/lib/cn";
import { isPicked, togglePick, usePicks } from "@/lib/suggestion-picks";
import type { Scope } from "@/lib/picks-scope";

/**
 * 해볼 것 목록.
 *
 * 체크는 담아 두는 것이지 완료 표시가 아닙니다. 그래서 고른 줄에 취소선을
 * 긋지 않습니다 — 취소선은 "끝냈다" 는 뜻이라, 이제 막 하기로 한 일에
 * 그으면 반대로 읽힙니다.
 */
export function StepList({
  scope,
  id,
  title,
  steps,
}: {
  scope: Scope;
  id: string;
  title: string;
  steps: string[];
}) {
  const picks = usePicks(scope);
  const prefix = useId();

  return (
    <ul className="flex flex-col gap-2.5">
      {steps.map((step, index) => {
        const inputId = `${prefix}-${index}`;
        const checked = isPicked(picks, id, step);
        return (
          <li key={step} className="flex items-start gap-2.5">
            <input
              id={inputId}
              type="checkbox"
              checked={checked}
              onChange={(event) =>
                togglePick(scope, id, title, step, event.target.checked)
              }
              className="sr-only"
            />
            {/* 체크 표시는 `CheckMark` 한 곳에서 정합니다. 경험 입력의
                카탈로그 카드·확인 칸과 같은 모양이어야 합니다 — 한 사람이 세
                화면을 지나가는데 고르는 방식이 다르게 보이면 안 됩니다.
                `group` 은 hover 가 눌리는 영역에서만 켜지도록 label 에 답니다. */}
            <label
              htmlFor={inputId}
              /* 글자도 함께 반응합니다. 네모 테두리만 `border-ink-muted →
                 border-accent` 로 바뀌면 1px 선 하나라 움직인 티가 나지
                 않습니다.

                 먹색입니다 — 이 제품의 약속은 옮겨 가는 것(링크·새 탭)만
                 강조색이고, 제자리에서 켜고 끄는 것은 먹색입니다. 체크는
                 옮겨 가지 않습니다. */
              className="group flex cursor-pointer items-start gap-2.5 text-body-sm text-ink-soft transition-colors hover:text-ink"
            >
              <CheckMark checked={checked} placement="inline" />
              <span className={cn(checked && "text-ink")}>{step}</span>
            </label>
          </li>
        );
      })}
    </ul>
  );
}
