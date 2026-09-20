"use client";

import { CheckMark } from "./CheckMark";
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
  /** 위 확인 칸에도 올라온 항목임을 알릴 때만 넘깁니다. 제목 옆에 배지로 붙습니다. */
  badge?: string;
}) {
  return (
    <label
      className={cardStyle("action", {
        selected: checked,
        className:
          "group relative flex h-full min-h-11 cursor-pointer flex-col gap-1.5 p-4 pr-10",
      })}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="sr-only"
      />
      {/* 고른 것과 안 고른 것 모두 같은 자리에 표시가 있습니다. 안 고른
          카드에 아무 표시가 없으면 읽기만 하는 카드와 구별되지 않습니다.
          모양·색은 `CheckMark` 한 곳에서 정합니다 — 확인 칸(`CandidateConfirm`)
          과 이 카드가 한 화면에 같이 있어서 표시가 다르면 다른 종류의 선택으로
          보입니다.

          자리는 `pr-10` 으로 늘 비워 둡니다. 표시가 흐름 안에 있으면 누르는
          순간 글자가 옆으로 밀립니다. */}
      <CheckMark checked={checked} />
      <span className="flex flex-wrap items-center gap-1.5">
        {/* 카드에서 가장 진한 글자입니다. 전에는 설명과 한 단계 차이(14 대 13)
            뿐이라 둘이 한 덩어리로 읽혔습니다. */}
        <span className="text-h3 font-semibold text-pretty">{label}</span>
        {/* 이 항목이 위 "저장소에서 찾은 것" 에도 올라와 있다는 표시입니다. 같은
            항목이 두 곳에 보이는데 표시가 없으면, 위에서 체크한 것이 왜 여기서도
            켜져 있는지 설명이 없습니다. 후보 카드의 배지(`CandidateConfirm`)와
            같은 모양입니다. 파랑은 누를 수 있는 것의 색이라 쓰지 않습니다(#218). */}
        {badge && (
          <Chip className="border border-line-strong font-semibold">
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
