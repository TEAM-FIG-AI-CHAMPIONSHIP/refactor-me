"use client";

import { useId, useState } from "react";
import { cn } from "@/lib/cn";
import { InfoIcon } from "@/components/ui/icons";

/**
 * 제목 옆에 붙어 설명을 여는 아이콘. 글로 적으면 늘 보여야 할 만큼 중요하지
 * 않지만 지워서는 안 되는 말(이 칩이 무엇인지)을 여기 둔다.
 *
 * 마우스는 올리면 열리고(hover), 키보드는 포커스가 오면 열리고, 손가락은
 * 누르면 포커스가 와서 열리고 다른 곳을 누르면 포커스가 빠지며 닫힌다 — 셋을
 * 하나의 `open` 상태로 묶지 않고 `hovered`/`focused` 를 따로 둔다. 묶으면
 * 클릭 → 포커스 유지 상태에서 마우스가 빠질 때 `onMouseLeave` 가 포커스로
 * 열린 것까지 같이 닫아 버린다.
 */
export function InfoHint({
  description,
  className,
}: {
  description: string;
  className?: string;
}) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const open = hovered || focused;
  const tooltipId = useId();

  return (
    <span className={cn("relative inline-flex", className)}>
      <button
        type="button"
        className="inline-flex text-ink-soft hover:text-ink focus-visible:text-ink"
        aria-describedby={tooltipId}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            setHovered(false);
            setFocused(false);
          }
        }}
      >
        <InfoIcon size={16} />
        <span className="sr-only">무엇인지 설명 보기</span>
      </button>
      <span
        id={tooltipId}
        role="tooltip"
        className={cn(
          "pointer-events-none absolute top-full left-0 z-10 mt-2 w-60 rounded-card border border-line-strong bg-surface px-3 py-2 text-caption text-ink-soft transition-opacity",
          open ? "opacity-100" : "opacity-0",
        )}
      >
        {description}
      </span>
    </span>
  );
}
