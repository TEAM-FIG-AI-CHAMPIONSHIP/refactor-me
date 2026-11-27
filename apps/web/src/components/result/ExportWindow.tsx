"use client";

import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { TerminalWindow } from "@/components/ui/TerminalWindow";
import { CheckIcon, CopyIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";

/**
 * 내보내기 창의 모양(#300). 무엇을 어떤 글로 내보낼지는 부르는 쪽이 정합니다.
 *
 * 쓰는 곳은 회사 결과 화면의 `PickedExport` 하나입니다. 전에는 `/me` 의 로드맵
 * 내보내기도 이 창을 썼는데, #329 에서 그 화면의 담기와 함께 뺐습니다.
 *
 * 복사와 파일 내려받기를 함께 둡니다. 붙여 넣을 곳이 대부분 웹 편집기라 복사가
 * 앞이고, 저장소에 파일로 두려는 사람에게는 내려받기가 한 단계 짧습니다.
 * 미리보기 글도 보여 줍니다 — 클립보드를 막아 둔 환경에서도 직접 골라 복사하거나
 * 파일로 받을 수 있습니다.
 */
export function ExportWindow({
  title,
  markdown,
  fileName,
  picked,
  summary,
  emptyHint,
  onExport,
}: {
  /** 창 제목. */
  title: string;
  markdown: string;
  fileName: string;
  /** 담은 것이 있는지. 없으면 단추 줄을 빼고 말풍선에 안내만 둡니다. */
  picked: boolean;
  /** 담은 것이 있을 때 단추 줄 왼쪽에 놓이는 한 줄. */
  summary: ReactNode;
  /** 담기 전 말풍선 본문. */
  emptyHint: ReactNode;
  /** 복사하거나 내려받은 뒤에 부릅니다. 사용 기록을 남기는 자리입니다. */
  onExport?: (method: "copy" | "download") => void;
}) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(markdown);
      setCopied(true);
      onExport?.("copy");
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
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(url);
    onExport?.("download");
  }

  const copyLabel = copied ? "복사했어요" : "복사하기";

  return (
    <TerminalWindow
      title={title}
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
            {summary}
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
              {emptyHint}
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
