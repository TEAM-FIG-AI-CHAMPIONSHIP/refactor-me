"use client";

import type { AlreadyDone } from "@/lib/personalize";
import { clearExperience } from "@/lib/experience-store";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";

/**
 * 사용자가 고른 경험을 되읽어 주고, 고치거나 지울 수 있게 하는 절.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 두 화면이 같은 것을 서로 다르게 그리고 있었습니다.
 *
 *   역매칭 결과 `이미 한 것` (h2) + 입력 고치기 / 입력 지우기 · 밑줄 그은 절
 *   회사 결과   `$ 내 경험 4개`   + 고치기 / 지우기          · 파인 칸
 *
 * 같은 값을 보여 주고 같은 일을 하는데 이름도, 버튼 글자도, 생김새도
 * 달랐습니다. 화면을 오가는 사람은 이 둘이 같은 것인지 한 번 더 확인해야
 * 했습니다.
 *
 * **역매칭 결과 화면의 모양을 기준으로 맞췄습니다.** 파인 칸은 이 값을
 * 곁다리처럼 보이게 하는데, 실제로는 아래에 무엇이 보일지를 정하는 조건이라
 * 그만한 자리를 줘야 합니다. 밑줄 그은 절은 아래 내용과 같은 층에 서면서도
 * 카드가 아니라 선 하나라 제안·회사 카드와 무게를 다투지 않습니다.
 *
 * 이름은 `내 경험` 입니다. "이미 한 것" 보다 무엇을 가리키는지 분명하고,
 * 회사 결과 화면이 이미 쓰던 말입니다.
 * ─────────────────────────────────────────────────────────────────────────
 *
 * 고치기와 지우기를 둘 다 `ButtonLink`/`Button` 으로 둡니다. 전에는 한쪽이
 * 맨 링크라 누를 수 있는 넓이가 서로 달랐습니다.
 */
export function ExperienceSummary({
  done,
  editHref,
  onEdit,
  caption,
}: {
  done: AlreadyDone[];
  editHref: string;
  /** 고치러 가기 전에 돌아올 곳을 기억해 둘 때 씁니다. */
  onEdit?: () => void;
  /** 이 화면에서 이 값이 무엇에 쓰이는지 한 줄. 없으면 생략합니다. */
  caption?: string;
}) {
  return (
    <section className="flex flex-col gap-3.5">
      <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-line-strong pb-2.5">
        <div className="flex flex-wrap items-baseline gap-3">
          <h2 className="text-h2 font-semibold">내 경험</h2>
          {caption && (
            <span className="text-body-sm text-ink-soft">{caption}</span>
          )}
        </div>

        <div className="-mr-3 flex shrink-0 items-center">
          <ButtonLink
            variant="ghost"
            href={editHref}
            onClick={onEdit}
            className="px-3 py-2 text-caption"
          >
            고치기
          </ButtonLink>
          <Button
            variant="ghost"
            onClick={clearExperience}
            className="px-3 py-2 text-caption"
          >
            지우기
          </Button>
        </div>
      </div>

      <ul className="flex flex-wrap gap-2">
        {done.map((item) => (
          <li key={`${item.origin}-${item.label}`}>
            {/* 사용자가 고른 것이라 강조색입니다 — 디자인 시스템이 강조색을
                "지금 켜져 있는 것" 에 쓰기로 한 바로 그 경우입니다. */}
            <Chip tone="selected" className="font-normal">
              {item.label}
            </Chip>
          </li>
        ))}
      </ul>
    </section>
  );
}
