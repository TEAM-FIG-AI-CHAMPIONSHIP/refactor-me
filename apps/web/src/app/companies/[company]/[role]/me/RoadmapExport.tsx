"use client";

import { useState } from "react";
import type { Stage } from "@/lib/personalize";
import { Button } from "@/components/ui/Button";
import { TerminalWindow } from "@/components/ui/TerminalWindow";
import {
  toRoadmapMarkdown,
  type RoadmapSection,
} from "@/lib/roadmap-markdown";

/**
 * 담은 제안을 **내 순서가 담긴 로드맵**으로 내보냅니다.
 *
 * 원본 결과 화면의 내보내기는 담은 순서대로 늘어놓은 평평한 체크리스트입니다.
 * 여기는 같은 제안을 세 칸으로 나눠 두고 있으니 그 구분을 글에 싣습니다 —
 * 원본이 만들 수 없는 것이고, 그래서 `/me` 를 한 번 더 들를 이유가 됩니다.
 *
 * 무엇을 위한 글인지 먼저 적습니다. 전에는 원본 화면이 "붙여 넣으면
 * 체크리스트가 됩니다" 를 가장 작은 글씨로 달아 두어서, 복사하고 나서도
 * 그래서 어디에 쓰라는 것인지 보이지 않았습니다.
 */
export type PickedItem = {
  id: string;
  title: string;
  from?: string;
  steps: string[];
  stage: Stage;
  /** `step` 이면 더해야 할 경험 이름. 절 제목에 덧붙습니다. */
  note?: string;
};

export function RoadmapExport({
  heading,
  stageTitles,
  stageOrder,
  picked,
  onClear,
}: {
  heading: string;
  /** 화면에 쓰인 칸 제목 그대로. 글과 화면의 말이 갈리면 안 됩니다. */
  stageTitles: Record<Stage, string>;
  stageOrder: Stage[];
  picked: PickedItem[];
  onClear: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const [linked, setLinked] = useState(false);

  const sections: RoadmapSection[] = stageOrder.map((stage) => {
    const items = picked.filter((item) => item.stage === stage);
    /* 같은 칸 안에서 "한 걸음" 이 여럿이면 제목에 하나만 적을 수 없습니다.
       전부 같을 때만 덧붙입니다. */
    const notes = new Set(items.map((item) => item.note).filter(Boolean));
    return {
      title: stageTitles[stage],
      note: notes.size === 1 ? [...notes][0] : undefined,
      items: items.map(({ title, from, steps }) => ({ title, from, steps })),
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
          담은 제안이 <span className="text-ink">지금 바로 시작할 수 있는 것
          부터</span> 순서대로 정리돼요. README 나 이슈에 그대로 붙이면 몇 주치
          할 일 목록이 됩니다.
        </p>
      ) : (
        <>
          <p className="text-body-sm break-keep text-ink-soft">
            제안 <span className="text-ink">{picked.length}개</span>를 내
            경험 순서로 정리했어요. README 나 이슈에 그대로 붙여 넣으세요.
          </p>
          <pre className="max-h-64 overflow-auto rounded-card border border-line bg-sunken p-3.5 text-caption whitespace-pre-wrap text-ink-soft">
            {markdown}
          </pre>
        </>
      )}
    </TerminalWindow>
  );
}
