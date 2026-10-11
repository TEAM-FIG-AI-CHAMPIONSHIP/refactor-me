"use client";

import { useState, useSyncExternalStore } from "react";
import type { Analysis, Evidence } from "@/types/data";
import { Button } from "@/components/ui/Button";
import { TerminalWindow } from "@/components/ui/TerminalWindow";
import {
  CheckIcon,
  CopyIcon,
} from "@/components/ui/icons";
import { usePicks } from "@/lib/suggestion-picks";
import {
  exportFileName,
  selectExport,
  toResultMarkdown,
} from "@/lib/result-markdown";
import { SUGGESTION_GROUPS } from "@/lib/suggestion-groups";
import { useExperience } from "@/lib/experience-store";
import { groundedFirst, groundedSuggestionIds } from "@/lib/personalize";
import { routes } from "@/lib/routes";
import { cn } from "@/lib/cn";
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
 * 담은 프로젝트만 내보냅니다(`selectExport`). 담기 전에는 말풍선 안에 안내만
 * 둡니다.
 *
 * 복사와 파일 내려받기를 함께 둡니다. 붙여 넣을 곳이 대부분 웹 편집기라 복사가
 * 앞이고, 저장소에 파일로 두려는 사람에게는 내려받기가 한 단계 짧습니다.
 * 미리보기 글도 보여 줍니다 — 클립보드를 막아 둔 환경에서도 직접 골라 복사하거나
 * 파일로 받을 수 있습니다.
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

  const fileName = exportFileName(company, role);

  function download() {
    const url = URL.createObjectURL(
      new Blob([markdown], { type: "text/markdown;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(url);
  }

  const picked = selection.count > 0;
  /* 담는 단위는 카드(프로젝트) 하나라(#298), 사람에게는 줄 수가 아니라
     프로젝트 수로 말합니다. */
  const projects = selection.groups.reduce(
    (sum, group) => sum + group.items.length,
    0,
  );

  const copyLabel = copied ? "복사했어요" : "복사하기";

  return (
    <TerminalWindow
      title="refactor.me — export"
      bodyClassName="flex flex-col gap-3 bg-paper p-4 sm:p-6"
    >
      {/* 창 몸통은 위의 제안 창(`SuggestionWindow`)과 바탕색 · 안쪽 여백이
          같습니다. 말풍선 본문은 흰 면(`surface`)이라, 제안 창의 흰 카드처럼
          바탕 위에 떠 보입니다 — GitHub 댓글도 회색 바탕 위 흰 본문입니다.
          말풍선 안 오른쪽 여백(`pr-6`)은 왼쪽보다 넓게 둡니다 — 긴 할 일
          줄이 테두리에 붙어 꺾이면 답답하게 읽힙니다. */}
      {/* 무엇이 되는지 먼저, 읽히는 크기로 말하고 같은 줄 오른쪽에 내보내기
          단추를 둡니다 — GitHub 이슈 화면의 `New issue` 와 그 옆 복사 단추처럼,
          작은 primary 하나와 테두리 없는 복사 아이콘 하나를 붙여 세웁니다.

          복사는 아이콘만 둡니다. 복사 아이콘은 코드 블록마다 붙어 있어 글자
          없이도 읽히고, 무엇을 복사하는지는 `aria-label` · `title` 이
          말해 줍니다.

          고르지 않았을 때는 이 줄을 통째로 뺍니다. 안내는 아래 말풍선 안에
          있고, 내보낼 것이 없으니 단추도 없습니다. */}
      {picked && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="min-w-0 flex-1 basis-64 text-body-sm break-keep text-ink-soft">
            담은 프로젝트 <span className="text-ink">{projects}개</span>를
            정리했어요. README·이슈·노션에 그대로 붙여 넣으세요.
          </p>
          <div className="ml-auto flex items-center gap-2">
            <Button variant="primary" shape="compact" onClick={download}>
              md 내려받기
            </Button>
            {/* GitHub 의 복사 단추처럼 테두리 없는 맨 아이콘입니다. 형태가
                없으니 hover 는 강조색이 아니라 먹색으로 진해집니다
                (design-system "hover 색은 형태가 있느냐로"). */}
            <button
              type="button"
              onClick={copy}
              aria-label={copyLabel}
              title={copyLabel}
              className={cn(
                "flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-md transition-colors hover:bg-sunken",
                copied ? "text-accent" : "text-ink-muted hover:text-ink",
              )}
            >
              {copied ? <CheckIcon size={18} /> : <CopyIcon size={18} />}
            </button>
          </div>
        </div>
      )}

      {/* 미리보기는 GitHub 댓글 말풍선 모양을 빌립니다 — 왼쪽에 서비스
          아이콘, 머리줄에 "누가 무엇을" 을 적고, 꼬리가 아이콘을 가리킵니다.
          붙여 넣을 곳이 대개 GitHub 이슈라, 붙여 넣은 뒤 댓글로 보일 모양이
          미리 보입니다. 머리줄은 내가 쓴 댓글처럼 강조 바탕 한 톤입니다.

          아이콘은 GitHub 프로필 사진처럼 동그랗게 둡니다. "둥근 것은 창
          하나뿐" 규칙의 예외입니다 — 댓글 모양을 빌린 자리라, 네모로 두면
          누가 쓴 댓글인지를 나타내는 자리로 읽히지 않습니다.

          말풍선은 고르기 전에도 둡니다. 본문에는 GitHub 의 "Nothing to
          preview" 처럼 흐린 안내를 적습니다 — 담으면 여기에 쌓인다는 것이
          담기 전부터 보여야 담을지 말지를 정할 수 있고, 처음 담을 때 상자가
          통째로 나타나 아래 내용이 밀리지 않습니다.

          단추가 말풍선 밖에 있어 스크롤 막대와 겹치지 않습니다. 좁은
          화면에서는 GitHub 처럼 아이콘과 꼬리를 빼고 말풍선만 둡니다. */}
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="hidden size-12 shrink-0 items-center justify-center overflow-hidden rounded-full border border-line bg-surface p-1.5 sm:flex"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo/refactor-me-icon-light.svg"
            alt=""
            className="theme-light-only size-full"
          />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo/refactor-me-icon-dark.svg"
            alt=""
            className="theme-dark-only size-full"
          />
        </span>
        <div className="relative min-w-0 flex-1 rounded-card border border-accent-line bg-surface">
          {/* 꼬리. 테두리 두 변만 그린 네모를 45도 돌려 머리줄 바탕과
              이어 붙입니다. */}
          <span
            aria-hidden="true"
            className="absolute top-3 -left-[7px] hidden size-3 rotate-45 border-b border-l border-accent-line bg-accent-tint sm:block"
          />
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-t-card border-b border-accent-line bg-accent-tint py-2 pr-6 pl-3.5 text-caption">
            <span className="font-semibold text-ink">refactor.me</span>
            <span className="text-ink-muted">
              {picked ? "가 정리했어요" : "가 정리해 드려요"}
            </span>
            {/* 좁은 화면에서는 줄이 둘로 갈라져 머리줄이 무거워집니다.
                파일 이름은 내려받으면 그대로 보이므로 그때는 뺍니다. */}
            {picked && (
              <span className="ml-auto hidden min-w-0 truncate text-ink-muted sm:inline">
                {fileName}
              </span>
            )}
          </div>
          {picked ? (
            /* 고정폭 그대로 둡니다. 붙여 넣을 곳에서 보일 모양과 같아야 합니다. */
            <pre className="max-h-96 overflow-auto py-3.5 pr-6 pl-3.5 text-caption whitespace-pre-wrap text-ink-soft">
              {markdown}
            </pre>
          ) : (
            <p className="py-6 pr-6 pl-3.5 text-body-sm break-keep text-ink-muted">
              카드의 별을 눌러 담으면 여기에{" "}
              <span className="text-ink-soft">
                README·이슈에 그대로 붙일 체크리스트
              </span>
              가 쌓여요.
            </p>
          )}
        </div>
      </div>

      {/* 복사 단추는 아이콘만 바뀌므로 화면 낭독기에도 알립니다. */}
      <span className="sr-only" aria-live="polite">
        {copied ? "복사했어요" : ""}
      </span>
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
