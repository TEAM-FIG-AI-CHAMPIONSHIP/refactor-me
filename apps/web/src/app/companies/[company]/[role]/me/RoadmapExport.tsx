"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { TerminalWindow } from "@/components/ui/TerminalWindow";
import {
  toRoadmapMarkdown,
  type RoadmapSection,
} from "@/lib/roadmap-markdown";

/**
 * 담은 제안을 **화면과 같은 순서의 로드맵**으로 내보냅니다.
 *
 * 원본 결과 화면의 내보내기는 담은 순서대로 늘어놓은 평평한 체크리스트입니다.
 * 여기는 화면의 두 묶음과 같은 순서로 나누고, 바로 시작할 수 있는 카드에는
 * 화면과 같은 말을 붙입니다. 원본이 만들 수 없는 것이고, 그래서 `/me` 를
 * 한 번 더 들를 이유가 됩니다.
 *
 * 무엇을 위한 글인지 먼저 적습니다. 전에는 원본 화면이 "붙여 넣으면
 * 체크리스트가 됩니다" 를 가장 작은 글씨로 달아 두어서, 복사하고 나서도
 * 그래서 어디에 쓰라는 것인지 보이지 않았습니다.
 */
export type PickedItem<G extends string> = {
  id: string;
  title: string;
  from?: string;
  steps: string[];
  group: G;
  /**
   * 화면 카드의 `지금 바로 시작할 수 있어요` 와 같은 말. 없는 카드는 뺍니다.
   */
  ready?: string;
  /** 이 프로젝트를 하면 얻을 경험. 묶음 제목이 아니라 항목 아래에 적습니다. */
  gained?: string;
};

export function RoadmapExport<G extends string>({
  heading,
  groupTitles,
  groupOrder,
  picked,
  onClear,
}: {
  heading: string;
  /** 화면에 쓰인 묶음 머리말 그대로. 글과 화면의 말이 갈리면 안 됩니다. */
  groupTitles: Record<G, string>;
  groupOrder: readonly G[];
  picked: PickedItem<G>[];
  onClear: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const [linked, setLinked] = useState(false);

  const sections: RoadmapSection[] = groupOrder.map((group) => {
    const items = picked.filter((item) => item.group === group);
    return {
      title: groupTitles[group],
      items: items.map(({ title, from, steps, ready, gained }) => ({
        title,
        from,
        steps,
        ready,
        gained,
      })),
    };
  });

  const markdown = toRoadmapMarkdown(heading, sections);

  async function copy() {
    try {
      await navigator.clipboard.writeText(markdown);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      /* 클립보드를 막아 둔 환경에서는 아래 글을 직접 선택해 복사합니다. */
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setLinked(true);
      window.setTimeout(() => setLinked(false), 1600);
    } catch {
      /* 주소창의 주소가 곧 같은 값입니다. */
    }
  }

  return (
    <TerminalWindow
      title="refactor.me — roadmap"
      bodyClassName="flex flex-col gap-3 p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-body-sm text-ink">
          <span className="text-accent">$ </span>refactor roadmap --md
        </p>
        {picked.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="ghost" onClick={onClear} className="px-3 py-2">
              비우기
            </Button>
            {/* 주소가 곧 저장소입니다. 로그인이 없어 브라우저를 옮기면
                사라지던 것이, 링크를 들고 가면 그대로 남습니다. */}
            <Button variant="ghost" onClick={copyLink} className="px-3 py-2">
              {linked ? "링크 복사했어요" : "링크 복사"}
            </Button>
            <Button variant="primary" onClick={copy} className="px-4 py-2">
              {copied ? "복사했어요" : "복사하기"}
            </Button>
          </div>
        )}
      </div>

      {picked.length === 0 ? (
        /* 무엇이 되는지 먼저 말합니다. 고르기 전에 결과물을 알아야 고를지
           말지를 정할 수 있습니다. */
        <p className="text-body-sm break-keep text-ink-soft">
          담은 것을 <span className="text-ink">지금 바로 만들 수 있는 것부터
          </span> 순서대로 정리해 드려요. README나 이슈에 붙여 두고 하나씩
          지워 나가세요.
        </p>
      ) : (
        <>
          <p className="text-body-sm break-keep text-ink-soft">
            <span className="text-ink">{picked.length}개</span>를 내 경험
            순서로 정리했어요. README나 이슈에 그대로 붙여 넣으세요.
          </p>
          <pre className="max-h-64 overflow-auto rounded-card border border-line bg-sunken p-3.5 text-caption whitespace-pre-wrap text-ink-soft">
            {markdown}
          </pre>
        </>
      )}
    </TerminalWindow>
  );
}
