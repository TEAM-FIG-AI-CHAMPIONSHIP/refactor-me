"use client";

import { useId, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * 감싼 요소(칩 등)에 올리면 설명이 뜨는 자리. 글로 적으면 늘 보여야 할 만큼
 * 중요하지 않지만 지워서는 안 되는 말(이 칩이 무엇인지)을 여기 둔다.
 *
 * 전에는 옆에 인포 아이콘(ⓘ)을 따로 두고 그 아이콘에 올려야 열렸다. 아이콘을
 * 찾아 올리는 것보다 궁금한 칩 위에 바로 올리는 쪽이 자연스러워, 감싼 요소
 * 자체를 트리거로 쓴다.
 *
 * 마우스는 올리면 열리고(hover), 키보드는 포커스가 오면 열리고, 손가락은
 * 누르면 포커스가 와서 열리고 다른 곳을 누르면 포커스가 빠지며 닫힌다 — 셋을
 * 하나의 `open` 상태로 묶지 않고 `hovered`/`focused` 를 따로 둔다. 묶으면
 * 클릭 → 포커스 유지 상태에서 마우스가 빠질 때 `onMouseLeave` 가 포커스로
 * 열린 것까지 같이 닫아 버린다.
 */
export function HoverHint({
  description,
  align = "start",
  className,
  children,
}: {
  description: string;
  /** 설명 칸을 트리거의 왼쪽(start)에 맞출지 오른쪽(end)에 맞출지. 화면 오른쪽 끝에 놓인 트리거는 `end`. */
  align?: "start" | "end";
  className?: string;
  children: ReactNode;
}) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const open = hovered || focused;
  const tooltipId = useId();

  return (
    <span className={cn("relative inline-flex", className)}>
      {/* 누를 수 있는 것이 아니라 버튼으로 두지 않습니다. 키보드와 손가락이
          닿도록 포커스만 받습니다(`tabIndex`). */}
      <span
        tabIndex={0}
        className="inline-flex cursor-help rounded-pill"
        aria-describedby={tooltipId}
        /* 카드처럼 눌러서 담는 `label` 안에 놓이면, 설명을 보려고 누른 것이
           담기까지 뒤집습니다. 여기서 누른 것은 설명을 여는 데만 씁니다. */
        onClick={(event) => event.preventDefault()}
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
        {children}
      </span>
      {/* 너비를 고정값 하나로 정하지 않습니다. `clamp(최소, 70vw, 최대)` 가
          화면 가로폭의 70%를 그대로 따라가다가, 그 값이 14rem 보다 작아지면
          14rem(너무 좁아 거의 매 글자가 끊기는 것을 막는 바닥), 22rem 보다
          커지면 22rem(한 문장을 넓은 화면에서까지 다 펴 버리지 않는 천장)
          에서 멈춥니다. */}
      <span
        id={tooltipId}
        role="tooltip"
        className={cn(
          "pointer-events-none absolute top-full z-10 mt-2 w-max max-w-[clamp(14rem,70vw,22rem)] rounded-card border border-line-strong bg-surface px-3 py-2 text-caption text-ink-soft transition-opacity",
          align === "end" ? "right-0" : "left-0",
          open ? "opacity-100" : "opacity-0",
        )}
      >
        {description}
      </span>
    </span>
  );
}
