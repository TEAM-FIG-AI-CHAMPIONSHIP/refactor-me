"use client";

import { CheckIcon } from "./icons";
import { Chip } from "./Chip";
import { cardStyle } from "./Card";

/**
 * 경험 입력의 다중 선택 카드. 최소 선택 개수를 강제하지 않습니다.
 */
export function CheckboxCard({
  label,
  description,
  checked,
  onChange,
  badge,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  /** GitHub 저장소 키워드로 자동 제안된 항목임을 표시할 때만 넘깁니다. */
  badge?: string;
}) {
  return (
    <label
      className={cardStyle("action", {
        selected: checked,
        className:
          "relative flex h-full min-h-11 cursor-pointer flex-col gap-1.5 p-4 pr-10",
      })}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="sr-only"
      />
      {/* 고른 것에만 체크가 뜹니다.
          안 고른 카드에 빈 네모를 두면 열두 장이 깔릴 때 네모가 먼저
          읽혀서 정작 항목 이름이 뒤로 밀립니다.

          그렇다고 표시를 통째로 없애면 고른 상태가 테두리·바탕 색으로만
          남는데, 디자인 시스템이 "색만으로 구분하지 않습니다" 를 정해
          뒀습니다(3단계 배지가 FIT/STEP/FAR 코드를 함께 쓰는 것과 같은
          이유입니다).

          자리는 `pr-10` 으로 늘 비워 둡니다. 체크가 흐름 안에 있으면 누르는
          순간 글자가 옆으로 밀립니다. */}
      {checked && (
        <span
          aria-hidden="true"
          className="absolute top-3.5 right-3.5 flex size-[18px] items-center justify-center rounded-full bg-accent text-accent-on"
        >
          <CheckIcon size={11} strokeWidth={2.8} />
        </span>
      )}
      <span className="flex flex-wrap items-center gap-1.5">
        {/* 카드에서 가장 진한 글자입니다. 전에는 설명과 한 단계 차이(14 대 13)
            뿐이라 둘이 한 덩어리로 읽혔습니다. */}
        <span className="text-h3 font-semibold text-pretty">{label}</span>
        {badge && (
          <Chip tone="accent" className="px-2 py-0.5 font-mono text-meta">
            {badge}
          </Chip>
        )}
      </span>
      {/* 카드 본문이라 `text-body-sm`(14/1.8) 입니다. `text-caption`(13/1.7)
          은 칩·메타용이라 두 줄짜리 설명에는 줄 간격이 좁습니다.

          `break-keep` 은 한국어를 낱말 경계에서 끊습니다. 없으면
          "성능을 개선 / 해 봤다" 처럼 한 낱말이 두 줄로 갈라집니다 —
          `ReverseStages` 와 `CompanyList` 도 같은 이유로 쓰고 있습니다. */}
      {description && (
        <span className="text-body-sm break-keep text-pretty text-ink-soft">
          {description}
        </span>
      )}
    </label>
  );
}

/** 디자인 시스템 갤러리와 기존 import를 위한 별칭. */
export const CheckOption = CheckboxCard;
