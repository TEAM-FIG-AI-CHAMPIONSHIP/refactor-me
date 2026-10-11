"use client";

import { useState, useSyncExternalStore } from "react";
import type { Analysis, Evidence } from "@/types/data";
import { Button } from "@/components/ui/Button";
import { TerminalWindow } from "@/components/ui/TerminalWindow";
import { clearPicks, usePicks } from "@/lib/suggestion-picks";
import {
  exportFileName,
  selectExport,
  toResultMarkdown,
} from "@/lib/result-markdown";
import { SUGGESTION_GROUPS } from "@/lib/suggestion-groups";
import { useExperience } from "@/lib/experience-store";
import { groundedFirst, groundedSuggestionIds } from "@/lib/personalize";
import { routes } from "@/lib/routes";
import type { Scope } from "@/lib/picks-scope";

/**
 * 결과물을 밖으로 내보냅니다 (#300).
 *
 * 이 서비스에는 로그인이 없습니다. 그래서 진행을 우리가 보관하는 대신,
 * 결과를 마크다운으로 넘겨 각자 쓰는 도구(README, 노션, 이슈)로 가져가게
 * 합니다. 한 번의 방문으로 가치가 끝나야 로그인 없는 서비스가 약속을 지킬 수
 * 있습니다. 카드마다 있던 `GitHub 이슈로 만들기`(#299)도 이것으로 대신합니다 —
 * 카드를 하나씩 넘기는 대신 여러 장을 한 번에 원하는 곳으로 가져갑니다.
 *
 * 무엇을 내보낼지는 `selectExport` 가 정합니다 — 골랐으면 고른 것만, 아무것도
 * 안 골랐으면 페이지 전체. 고르지 않은 화면은 예전처럼 안내 문구만 두고,
 * `전체 복사하기` · `전체 md 내려받기` 로 페이지 전체를 가져가게 합니다.
 *
 * 복사와 파일 내려받기를 함께 둡니다. 붙여 넣을 곳이 대부분 웹 편집기라 복사가
 * 앞이고, 저장소에 파일로 두려는 사람에게는 내려받기가 한 단계 짧습니다.
 * 고른 것이 있을 때는 미리보기 글을 보여 줍니다 — 클립보드를 막아 둔 환경에서도
 * 직접 골라 복사하거나 파일로 받을 수 있습니다.
 *
 * 지금 보고 있는 조합(`scope`)의 바구니만 봅니다. 제목은 이 회사×직무인데
 * 내용에 다른 회사 할 일이 섞이면 붙여 넣은 사람이 그것을 걸러야 합니다.
 */
export function PickedExport({
  scope,
  heading,
  company,
  role,
  suggestions,
  evidence,
  catalogVersion,
}: {
  scope: Scope;
  heading: string;
  company: string;
  role: string;
  suggestions: Analysis["suggestions"];
  evidence: Record<string, Evidence>;
  catalogVersion: number;
}) {
  const picks = usePicks(scope);
  const input = useExperience(catalogVersion);
  const origin = useOrigin();
  const [copied, setCopied] = useState(false);

  /* 심화 무리는 화면(`DeepenSuggestions`)처럼 경험과 맞는 카드부터 둡니다.
     글의 순서가 화면과 같아야 붙여 넣은 뒤에도 맞춰 볼 수 있습니다. */
  const deepen = groundedFirst(
    suggestions.deepen,
    groundedSuggestionIds(
      suggestions.deepen.map((s) => ({ id: s.id, itemIds: s.fromItemIds })),
      input,
    ),
  );

  const selection = selectExport({
    groups: [
      {
        title: SUGGESTION_GROUPS.new.title,
        cards: suggestions.new.map((s) => ({
          id: s.id,
          title: s.title,
          steps: s.steps,
          evidenceIds: s.evidenceIds,
        })),
      },
      {
        title: SUGGESTION_GROUPS.deepen.title,
        cards: deepen.map((s) => ({
          id: s.id,
          title: s.to,
          from: s.from,
          steps: s.steps,
          evidenceIds: s.evidenceIds,
        })),
      },
    ],
    picks,
    evidence,
  });

  const markdown = toResultMarkdown({
    heading,
    /* 서버에서 그릴 때는 주소의 앞부분을 모릅니다. 출처 줄은 브라우저에서
       채웁니다 — 복사 · 내려받기는 어차피 브라우저에서만 일어납니다. */
    sourceUrl: origin ? origin + routes.companyResult(company, role) : undefined,
    groups: selection.groups,
  });

  async function copy() {
    try {
      await navigator.clipboard.writeText(markdown);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      /* 클립보드를 막아 둔 환경에서는 아래 글을 직접 선택해 복사하거나
         파일로 내려받습니다. */
    }
  }

  function download() {
    const url = URL.createObjectURL(
      new Blob([markdown], { type: "text/markdown;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = exportFileName(company, role);
    link.click();
    URL.revokeObjectURL(url);
  }

  const picked = selection.scope === "picked";

  return (
    <TerminalWindow
      title="refactor.me — export"
      bodyClassName="flex flex-col gap-3 p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-body-sm text-ink">
          <span className="text-accent">$ </span>refactor export --md
        </p>
        {selection.count > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {picked && (
              <Button
                variant="ghost"
                onClick={() => clearPicks(scope)}
                className="px-3 py-2"
              >
                비우기
              </Button>
            )}
            {/* 고르지 않았을 때는 이 페이지 전체를 내보냅니다. 버튼 이름에
                "전체" 를 넣어, 미리보기 없이도 무엇을 가져가는지 읽히게
                합니다. */}
            <Button variant="ghost" onClick={download} className="px-3 py-2">
              {picked ? "md 내려받기" : "전체 md 내려받기"}
            </Button>
            <Button variant="primary" onClick={copy} className="px-4 py-2">
              {copied ? "복사했어요" : picked ? "복사하기" : "전체 복사하기"}
            </Button>
          </div>
        )}
      </div>

      {/* 무엇이 되는지 먼저, 읽히는 크기로 말합니다. 고르기 전에 결과물을
          알아야 고를지 말지를 정할 수 있습니다.

          고르지 않았을 때는 미리보기를 펼치지 않습니다. 페이지 전체는 카드에
          이미 보이는 내용이라, 같은 글을 한 번 더 길게 늘어놓으면 화면 끝이
          무겁기만 합니다. 클립보드를 막아 둔 환경에서는 내려받기로 가져갑니다. */}
      {picked ? (
        <>
          <p className="text-body-sm break-keep text-ink-soft">
            고른 <span className="text-ink">{selection.count}개</span>가
            담겼어요. 아래 글을 README·이슈·노션에 그대로 붙여 넣으세요.
          </p>
          {/* 고정폭 그대로 둡니다. 붙여 넣을 곳에서 보일 모양과 같아야 합니다. */}
          <pre className="max-h-64 overflow-auto rounded-card border border-line bg-sunken p-3.5 text-caption whitespace-pre-wrap text-ink-soft">
            {markdown}
          </pre>
        </>
      ) : (
        <p className="text-body-sm break-keep text-ink-soft">
          해볼 것을 체크하면{" "}
          <span className="text-ink">README·이슈에 그대로 붙일 체크리스트</span>
          가 돼요. 고르지 않고{" "}
          <span className="text-ink">이 페이지 전체</span>를 바로 가져갈 수도
          있어요.
        </p>
      )}
    </TerminalWindow>
  );
}

const noSubscribe = () => () => {};

/** 브라우저에서만 아는 주소 앞부분. 서버 렌더에서는 빈 문자열입니다. */
function useOrigin(): string {
  return useSyncExternalStore(
    noSubscribe,
    () => window.location.origin,
    () => "",
  );
}
