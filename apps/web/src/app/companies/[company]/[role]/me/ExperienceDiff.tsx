"use client";

import { useState } from "react";
import type { Counted } from "@/lib/me-diff";
import { clearExperience } from "@/lib/experience-store";
import { TerminalWindow } from "@/components/ui/TerminalWindow";
import { Button, ButtonLink } from "@/components/ui/Button";
import { PencilIcon, TrashIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";

/**
 * 내 경험과 이 회사 프로젝트에 필요한 경험을 맞댄 diff — `/me` 의 맨 위.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 경험 하나가 diff 한 줄입니다. 줄의 기호와 바탕이 뜻이고, 줄 끝에 그 뜻을
 * 말로 한 번 더 적습니다. 기호를 몰라도 줄 끝만 읽으면 됩니다.
 *
 *      API 계약 설계         프로젝트 2개에 쓰여요      ← 바뀌지 않은 줄
 *   −  인증과 권한 분리       이 회사 프로젝트엔 안 나와요
 *   +  성능 병목 개선         안 해 봤어요 · 프로젝트 3개에 필요해요
 *
 * 칩을 늘어놓지 않습니다. 줄 안에 칩을 넣었더니 diff 가 아니라 칩 목록으로
 * 읽혔습니다. 크게 쓴 요약 문장도 두지 않습니다 — 첫 화면이 이 창으로 꽉
 * 찼습니다. 대신 한 번만 나오는 안 해 본 경험은 GitHub 의 접힌 줄처럼 한 줄로
 * 접습니다.
 * ─────────────────────────────────────────────────────────────────────────
 *
 * 카드 안의 "이 프로젝트에 필요한 경험" 도 같은 줄(`DiffLine`)을 씁니다. 위에서
 * 본 줄이 카드에서 같은 모양 · 같은 말로 다시 나옵니다.
 *
 * 초록 · 빨강은 새 토큰을 만들지 않고 디자인 시스템의 `stage-fit` · `warn` 을
 * 씁니다.
 */
export function ExperienceDiff({
  chosenCount,
  projectCount,
  used,
  unused,
  wanted,
  label,
  editHref,
  onEdit,
}: {
  chosenCount: number;
  /** 이 회사 프로젝트 수. */
  projectCount: number;
  used: Counted[];
  unused: string[];
  wanted: Counted[];
  label: (id: string) => string;
  editHref: string;
  onEdit: () => void;
}) {
  const [open, setOpen] = useState(false);
  /* 두 번 이상 나오는 안 해 본 경험은 펼쳐 두고, 한 번씩 나오는 것은 접습니다.
     두 번 이상이 하나도 없으면 많이 나오는 순으로 셋을 펼칩니다 — + 줄이 다
     접히면 "다음에 뭘 하면 되나" 가 첫 화면에서 안 보입니다. */
  const repeated = wanted.filter((entry) => entry.count >= 2);
  const base = repeated.length > 0 ? repeated : wanted.slice(0, 3);
  const shown = open ? wanted : base;
  const folded = wanted.length - base.length;

  return (
    <TerminalWindow
      title="refactor diff --me"
      bodyClassName="bg-surface p-0! font-sans"
    >
      <div className="flex items-center justify-between gap-3 border-b border-line bg-sunken py-2 pr-3 pl-4">
        <p className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-body-sm">
          <span className="font-semibold">
            내 경험 <span aria-hidden="true">→</span> 이 회사 프로젝트에 필요한
            경험
          </span>
          <span className="font-mono text-caption tabular-nums">
            <span className="text-stage-fit">+{wanted.length}</span>{" "}
            <span className="text-warn">−{unused.length}</span>
          </span>
        </p>
        <ExperienceActions editHref={editHref} onEdit={onEdit} />
      </div>

      <ul className="py-1">
        <li className="px-4 py-1.5 text-caption text-ink-muted">
          {/* 기호만 고정폭입니다. 고정폭 한글은 자간이 벌어집니다. */}
          <span className="font-mono">@@</span> 고른 경험{" "}
          <span className="font-mono tabular-nums">{chosenCount}</span>개 · 이
          회사 프로젝트{" "}
          <span className="font-mono tabular-nums">{projectCount}</span>개{" "}
          <span className="font-mono">@@</span>
        </li>
        {used.map(({ itemId, count }) => (
          <DiffLine key={itemId} note={`프로젝트 ${count}개에 쓰여요`}>
            {label(itemId)}
          </DiffLine>
        ))}
        {unused.map((itemId) => (
          <DiffLine key={itemId} sign="−" note="이 회사 프로젝트엔 안 나와요">
            {label(itemId)}
          </DiffLine>
        ))}
        {shown.map(({ itemId, count }) => (
          <DiffLine
            key={itemId}
            sign="+"
            note={`안 해 봤어요 · 프로젝트 ${count}개에 필요해요`}
          >
            {label(itemId)}
          </DiffLine>
        ))}
        {folded > 0 && (
          <li>
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setOpen(!open)}
              className="flex min-h-9 w-full cursor-pointer items-center gap-2 bg-accent-tint px-4 text-left text-caption text-accent hover:text-accent-ink"
            >
              <span aria-hidden="true" className="font-mono">
                {open ? "⌃" : "⋯"}
              </span>
              {open
                ? "접기"
                : `프로젝트 하나에만 필요한 안 해 본 경험 ${folded}개 더 보기`}
            </button>
          </li>
        )}
      </ul>
    </TerminalWindow>
  );
}

/**
 * diff 한 줄. 기호 칸과 바탕이 뜻이고, 끝의 `note` 가 그 뜻을 말로 적습니다.
 *
 * 맨 위 diff 와 카드 안 "이 프로젝트에 필요한 경험" 이 같이 씁니다.
 */
export function DiffLine({
  sign,
  note,
  compact,
  children,
}: {
  /** 없으면 바뀌지 않은 줄 — 양쪽에 다 있는 경험. */
  sign?: "+" | "−";
  note: string;
  /** 카드 안처럼 좁은 자리. 글자가 한 단계 작습니다. */
  compact?: boolean;
  children: React.ReactNode;
}) {
  return (
    <li
      className={cn(
        "grid grid-cols-[1.75rem_minmax(0,1fr)] items-baseline",
        compact ? "text-caption" : "text-body-sm",
        sign === "+" && "bg-stage-fit-tint",
        sign === "−" && "bg-warn-tint",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "self-stretch text-center font-mono",
          compact ? "py-1" : "py-1.5",
          sign === "+" && "text-stage-fit",
          sign === "−" && "text-warn",
        )}
      >
        {sign}
      </span>
      <span
        className={cn(
          "flex flex-wrap items-baseline justify-between gap-x-4 pr-4",
          compact ? "py-1" : "py-1.5",
        )}
      >
        <span className={sign === "−" ? "text-ink-soft" : "text-ink"}>
          {children}
        </span>
        <span className="text-caption text-ink-muted">{note}</span>
      </span>
    </li>
  );
}

/**
 * 경험 고치기 · 지우기. 전에 `ExperienceSummary` 머리 줄에 있던 두 단추를
 * 그대로 옮깁니다(아이콘만, 마우스를 올리면 이름).
 */
function ExperienceActions({
  editHref,
  onEdit,
}: {
  editHref: string;
  onEdit: () => void;
}) {
  return (
    <div className="flex shrink-0 items-center gap-1">
      <ButtonLink
        variant="ghost"
        shape="iconSmall"
        href={editHref}
        onClick={onEdit}
        aria-label="경험 고치기"
        title="고치기"
      >
        <PencilIcon size={16} />
      </ButtonLink>
      <Button
        variant="ghost"
        shape="iconSmall"
        onClick={() => {
          if (window.confirm("고른 경험과 넣은 저장소를 지울까요?")) {
            clearExperience();
          }
        }}
        aria-label="경험 지우기"
        title="지우기"
      >
        <TrashIcon size={16} />
      </Button>
    </div>
  );
}
