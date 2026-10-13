"use client";

import { useState } from "react";
import type { Counted } from "@/lib/me-diff";
import { clearExperience } from "@/lib/experience-store";
import { TerminalWindow } from "@/components/ui/TerminalWindow";
import { Button, ButtonLink } from "@/components/ui/Button";
import { PencilIcon, TrashIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";

/** 무리마다 처음에 펼쳐 둘 줄 수. 경험을 많이 골라도 창 높이가 거의 같습니다. */
const SHOWN = { used: 4, wanted: 3 } as const;
/** 안 나오는 내 경험은 한 줄에 이만큼만 이름을 적습니다. */
const UNUSED_NAMES = 3;

/**
 * 내 경험과 이 회사 프로젝트에 필요한 경험을 맞댄 diff — `/me` 의 맨 위.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 경험 하나가 diff 한 줄이고, 무리마다 `@@` 머리줄이 그 무리가 무엇인지 말로
 * 적습니다. 줄 오른쪽은 **그 경험이 이 회사의 어떤 일과 맞닿는지** — 그
 * 경험이 들어간 프로젝트의 영역(제목 아래 영역 칩과 같은 이름)입니다.
 *
 *   @@ 이 회사 프로젝트에 쓰이는 내 경험 6개 @@
 *      API 계약 설계      → 사내 API 연동 자동화 MCP 서버 외 1 · 프로젝트 2
 *   @@ 아직 안 해 봤는데 이 회사 프로젝트에 필요한 경험 13개 @@
 *   +  성능 병목 개선     → 대규모 서버·배치 인프라 운영 체계화 · 프로젝트 3
 *   −  인증과 권한 분리   이 회사 프로젝트엔 안 나와요
 *
 * 무게는 순서로 둡니다. "내 경험이 이 회사의 무엇과 맞닿나" 가 가장 중요해서
 * 맨 위, 다음에 뭘 하면 되나(+)가 그다음, 안 나오는 내 경험(−)은 맨 아래 한
 * 줄입니다.
 *
 * 무리마다 처음 몇 줄만 펼치고(`SHOWN`) 나머지는 GitHub 의 접힌 줄처럼 한
 * 줄로 접습니다. 경험을 많이 골라도 창이 길어지지 않습니다.
 * ─────────────────────────────────────────────────────────────────────────
 *
 * 카드 안의 "이 프로젝트에 필요한 경험" 도 같은 줄(`DiffLine`)을 씁니다.
 *
 * 초록 · 빨강은 새 토큰을 만들지 않고 디자인 시스템의 `stage-fit` · `warn` 을
 * 씁니다.
 */
export function ExperienceDiff({
  chosenCount,
  used,
  unused,
  wanted,
  label,
  domainLabel,
  editHref,
  onEdit,
}: {
  chosenCount: number;
  used: Counted[];
  unused: string[];
  wanted: Counted[];
  label: (id: string) => string;
  domainLabel: (id: string) => string;
  editHref: string;
  onEdit: () => void;
}) {
  const match = ({ domainIds, count }: Counted) => {
    const [first, ...rest] = domainIds;
    return (
      <>
        {first && (
          <>
            <span aria-hidden="true">→ </span>
            {domainLabel(first)}
            {rest.length > 0 && ` 외 ${rest.length}`}
            {" · "}
          </>
        )}
        프로젝트 <span className="font-mono tabular-nums">{count}</span>
      </>
    );
  };
  const unusedNames = unused.slice(0, UNUSED_NAMES).map(label).join(" · ");

  return (
    <TerminalWindow
      title="refactor diff --me"
      bodyClassName="bg-surface p-0! font-sans"
    >
      <div className="flex items-center justify-between gap-3 border-b border-line bg-sunken py-2 pr-3 pl-4">
        <p className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-body-sm">
          <span className="font-semibold">
            내 경험{" "}
            <span className="font-mono tabular-nums">{chosenCount}</span>개{" "}
            <span aria-hidden="true">→</span> 이 회사 프로젝트에 필요한 경험
          </span>
          <span className="font-mono text-caption tabular-nums">
            <span className="text-stage-fit">+{wanted.length}</span>{" "}
            <span className="text-warn">−{unused.length}</span>
          </span>
        </p>
        <ExperienceActions editHref={editHref} onEdit={onEdit} />
      </div>

      <ul className="pb-1">
        {used.length > 0 ? (
          <Hunk
            title={`이 회사 프로젝트에 쓰이는 내 경험 ${used.length}개`}
            rows={used}
            shown={SHOWN.used}
            render={(entry) => (
              <MatchLine key={entry.itemId} match={match(entry)}>
                {label(entry.itemId)}
              </MatchLine>
            )}
          />
        ) : (
          <HunkHead>
            고른 경험 중 이 회사 프로젝트에 쓰이는 건 아직 없어요
          </HunkHead>
        )}
        {wanted.length > 0 && (
          <Hunk
            title={`아직 안 해 봤는데 이 회사 프로젝트에 필요한 경험 ${wanted.length}개`}
            rows={wanted}
            shown={SHOWN.wanted}
            render={(entry) => (
              <MatchLine key={entry.itemId} sign="+" match={match(entry)}>
                {label(entry.itemId)}
              </MatchLine>
            )}
          />
        )}
        {unused.length > 0 && (
          <MatchLine sign="−" match="이 회사 프로젝트엔 안 나와요">
            {unusedNames}
            {unused.length > UNUSED_NAMES &&
              ` 외 ${unused.length - UNUSED_NAMES}개`}
          </MatchLine>
        )}
      </ul>
    </TerminalWindow>
  );
}

/** 한 무리 — `@@` 머리줄, 처음 몇 줄, 나머지를 접은 한 줄. */
function Hunk({
  title,
  rows,
  shown,
  render,
}: {
  title: string;
  rows: Counted[];
  shown: number;
  render: (entry: Counted) => React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const folded = rows.length - shown;
  return (
    <>
      <HunkHead>{title}</HunkHead>
      {(open ? rows : rows.slice(0, shown)).map(render)}
      {folded > 0 && (
        <li>
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className="flex min-h-8 w-full cursor-pointer items-center gap-2 px-4 text-left text-caption text-accent hover:bg-accent-tint"
          >
            <span aria-hidden="true" className="w-4 font-mono">
              {open ? "⌃" : "⋯"}
            </span>
            {open ? "접기" : `${folded}개 더 보기`}
          </button>
        </li>
      )}
    </>
  );
}

/** 무리 머리줄. 기호만 고정폭입니다 — 고정폭 한글은 자간이 벌어집니다. */
function HunkHead({ children }: { children: React.ReactNode }) {
  return (
    <li className="mt-1 border-y border-line bg-accent-tint px-4 py-1 text-caption text-ink-soft first:mt-0 first:border-t-0">
      <span className="font-mono text-ink-muted">@@</span> {children}{" "}
      <span className="font-mono text-ink-muted">@@</span>
    </li>
  );
}

/**
 * 맨 위 diff 의 경험 한 줄. 왼쪽이 내 쪽 이름, 오른쪽이 이 회사 쪽 — 그
 * 경험이 맞닿는 영역. 좁은 화면에서는 오른쪽이 이름 아래로 내려갑니다.
 */
function MatchLine({
  sign,
  match,
  children,
}: {
  sign?: "+" | "−";
  match: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <li
      className={cn(
        "grid grid-cols-[1.75rem_minmax(0,1fr)] text-body-sm",
        sign === "+" && "bg-stage-fit-tint",
        sign === "−" && "bg-warn-tint",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "py-1.5 text-center font-mono",
          sign === "+" && "text-stage-fit",
          sign === "−" && "text-warn",
        )}
      >
        {sign}
      </span>
      <span className="flex flex-col gap-x-4 py-1.5 pr-4 sm:flex-row sm:items-baseline">
        <span
          className={cn(
            "shrink-0 sm:w-52",
            sign === "−" ? "text-ink-soft" : "text-ink",
          )}
        >
          {children}
        </span>
        <span className="min-w-0 text-caption text-ink-muted">{match}</span>
      </span>
    </li>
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
