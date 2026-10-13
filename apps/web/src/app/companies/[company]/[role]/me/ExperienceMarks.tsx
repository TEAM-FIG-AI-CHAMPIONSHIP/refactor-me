"use client";

import { Chip } from "@/components/ui/Chip";
import { HoverHint } from "@/components/ui/HoverHint";

/**
 * `/me` 카드의 경험 표시 — 해 본 경험, 얻을 경험, 바로 시작.
 *
 * 글로 설명하지 않고 모양으로 전합니다. 전에는 ✓ · + 칩에 범례 한 줄을
 * 따로 두고, 바로 시작하는 카드는 제목 위에 강조 문구를 달았습니다. 기호는
 * 범례를 찾아 읽어야 뜻을 알았고, 한 카드에 모양이 너무 여러 가지라 읽을
 * 것이 많았습니다.
 *
 *   해 본 경험   진한 칩(`bg-ink`). 이미 내 것이라 가장 또렷합니다
 *   얻을 경험    보통 칩, 글자만 한 단계 흐리게. 아직 내 것이 아닙니다
 *   바로 시작    별(담기) 바로 왼쪽의 ⚡ 배지
 *
 * 뜻은 올리면 뜹니다(`HoverHint`). 범례가 없어도 궁금하면 올려 볼 수
 * 있습니다. 화면 읽기 프로그램에는 칩마다 뜻을 앞에 붙여 읽힙니다.
 */
const READY = "지금 바로 시작할 수 있어요";
const DONE_HINT = "해 본 경험";
const GAIN_HINT = "이 프로젝트로 얻을 수 있는 경험";

export function ExperienceMarks({
  ready,
  done,
  gained,
}: {
  ready: boolean;
  /** 해 본 경험 이름. */
  done: string[];
  /** 얻을 경험 이름. */
  gained: string[];
}) {
  return (
    <>
      {ready && (
        /* 별(담기) 바로 왼쪽. 카드(`article`)가 `relative` 라 거기에 붙습니다. */
        <span className="absolute top-5 right-13 sm:top-6 sm:right-14">
          <HoverHint description={READY} align="end">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-accent-tint text-accent">
              <BoltGlyph />
              <span className="sr-only">{READY}</span>
            </span>
          </HoverHint>
        </span>
      )}
      {done.length + gained.length > 0 && (
        <ul className="flex flex-wrap gap-1.5 pt-1">
          {done.map((name) => (
            <li key={`done-${name}`}>
              <HoverHint description={DONE_HINT}>
                <Chip className="bg-ink font-normal text-paper">
                  <span className="sr-only">{DONE_HINT}:</span>
                  {name}
                </Chip>
              </HoverHint>
            </li>
          ))}
          {gained.map((name) => (
            <li key={`gain-${name}`}>
              <HoverHint description={GAIN_HINT}>
                <Chip className="font-normal text-ink-soft">
                  <span className="sr-only">{GAIN_HINT}:</span>
                  {name}
                </Chip>
              </HoverHint>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function BoltGlyph() {
  return (
    <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12">
      <path d="M7 1L2.5 7H6l-1 4 4.5-6H6z" fill="currentColor" />
    </svg>
  );
}
