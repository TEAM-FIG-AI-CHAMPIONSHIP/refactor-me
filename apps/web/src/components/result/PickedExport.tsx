"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { TerminalWindow } from "@/components/ui/TerminalWindow";
import {
  clearPicks,
  countPicked,
  toMarkdown,
  usePicks,
} from "@/lib/suggestion-picks";
import type { Scope } from "@/lib/picks-scope";

/**
 * 고른 제안을 밖으로 내보냅니다.
 *
 * 이 서비스에는 로그인이 없습니다. 그래서 진행을 우리가 보관하는 대신,
 * 고른 것을 마크다운 체크리스트로 넘겨 각자 쓰는 도구(README, 노션, 이슈)로
 * 가져가게 합니다. 한 번의 방문으로 가치가 끝나야 로그인 없는 서비스가
 * 약속을 지킬 수 있습니다.
 *
 * 파일로 내려받지 않고 글로 보여줍니다. 붙여 넣을 곳이 대부분 웹 편집기라
 * 파일을 거치면 단계만 하나 늘어납니다.
 *
 * 지금 보고 있는 조합(`scope`)의 바구니만 내보냅니다. 제목은 이 회사×직무인데
 * 내용에 다른 회사 할 일이 섞이면 붙여 넣은 사람이 그것을 걸러야 합니다.
 */
export function PickedExport({
  scope,
  heading,
}: {
  scope: Scope;
  heading: string;
}) {
  const picks = usePicks(scope);
  const [copied, setCopied] = useState(false);
  const total = countPicked(picks);

  async function copy() {
    try {
      await navigator.clipboard.writeText(toMarkdown(picks, heading));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      /* 클립보드를 막아 둔 환경에서는 아래 글을 직접 선택해 복사합니다. */
    }
  }

  return (
    <TerminalWindow
      title="refactor.me — export"
      bodyClassName="flex flex-col gap-3 p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-body-sm text-ink">
          <span className="text-accent">$ </span>refactor export --md
        </p>
        {total > 0 && (
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              onClick={() => clearPicks(scope)}
              className="px-3 py-2"
            >
              비우기
            </Button>
            <Button variant="primary" onClick={copy} className="px-4 py-2">
              {copied ? "복사했어요" : "복사하기"}
            </Button>
          </div>
        )}
      </div>

      {/* 무엇이 되는지 먼저, 읽히는 크기로 말합니다. 전에는 "붙여 넣으면
          체크리스트가 됩니다" 가 화면에서 가장 작은 글씨여서, 복사하고 나서도
          어디에 쓰라는 것인지 보이지 않았습니다. 고르기 전에 결과물을 알아야
          고를지 말지를 정할 수 있습니다. */}
      {total === 0 ? (
        <p className="text-body-sm break-keep text-ink-soft">
          해볼 것을 체크하면{" "}
          <span className="text-ink">README·이슈에 그대로 붙일 체크리스트</span>
          가 돼요. 카드마다 있는{" "}
          <span className="text-ink">GitHub 이슈로 만들기</span> 로 하나씩 바로
          넘길 수도 있어요.
        </p>
      ) : (
        <>
          <p className="text-body-sm break-keep text-ink-soft">
            <span className="text-ink">{total}개</span> 담겼어요. 아래 글을
            README나 이슈에 그대로 붙여 넣으세요.
          </p>
          {/* 고정폭 그대로 둡니다. 붙여 넣을 곳에서 보일 모양과 같아야 합니다. */}
          <pre className="max-h-64 overflow-auto rounded-card border border-line bg-sunken p-3.5 text-caption whitespace-pre-wrap text-ink-soft">
            {toMarkdown(picks, heading)}
          </pre>
        </>
      )}
    </TerminalWindow>
  );
}
