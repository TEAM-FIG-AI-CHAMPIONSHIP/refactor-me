"use client";

import { useState } from "react";
import type { Counted } from "@/lib/me-diff";
import { clearExperience } from "@/lib/experience-store";
import { TerminalWindow } from "@/components/ui/TerminalWindow";
import { Button, ButtonLink } from "@/components/ui/Button";
import { PencilIcon, TrashIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";

/** 무리마다 처음에 펼쳐 둘 줄 수. 경험을 많이 골라도 창 높이가 거의 같습니다. */
const SHOWN = { used: 3, wanted: 3, unused: 1 } as const;

/** 줄의 세 칸. 머리줄과 경험 줄이 같은 칸을 씁니다. */
const COLUMNS =
  "grid grid-cols-[1.75rem_minmax(0,1fr)] sm:grid-cols-[1.75rem_minmax(0,1fr)_minmax(0,1.6fr)_5.5rem]";

/**
 * 내 경험과 이 회사 프로젝트에 필요한 경험을 맞댄 diff — `/me` 의 맨 위.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 경험 하나가 diff 한 줄이고, 줄은 세 칸입니다 — **경험 · 이 회사에서 쓰이는
 * 영역 · 프로젝트 수.** 칸 이름은 맨 위 머리줄에 한 번만 적습니다. 영역은 그
 * 경험이 들어간 프로젝트의 영역이고, 제목 아래 영역 칩과 같은 이름입니다.
 *
 *   @@ 이 회사 프로젝트에 쓰이는 내 경험 6개 @@
 *      API 계약 설계     레거시 결제 시스템 재설계와 원장 현대화 외 1곳    2개
 *   @@ 아직 안 해 봤는데 이 회사 프로젝트에 필요한 경험 13개 @@
 *   +  성능 병목 개선    대규모 서버·배치 인프라 운영 체계화 외 1곳        3개
 *   @@ 이 회사 프로젝트엔 안 나오는 내 경험 4개 @@
 *   −  도메인 계층 분리
 *
 * 전에는 영역과 수를 `→ 영역 · 프로젝트 2` 로 이름 옆에 작게 붙였는데, 넓은
 * 화면에서 모든 글이 왼쪽에 몰리고 작은 글씨가 읽히지 않았습니다. 칸으로
 * 나눠 넓이를 쓰고 글자 크기를 이름과 맞춥니다.
 *
 * 무게는 순서로 둡니다. "내 경험이 이 회사의 무엇과 맞닿나" 가 가장 중요해서
 * 맨 위, 다음에 뭘 하면 되나(+)가 그다음, 안 나오는 내 경험(−)이 맨 아래입니다.
 * 무리마다 처음 몇 줄만 펼치고(`SHOWN`) 나머지는 GitHub 의 접힌 줄처럼 한 줄로
 * 접어, 경험을 많이 골라도 창이 길어지지 않습니다.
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
  const countedRow = (entry: Counted, sign?: "+") => {
    const [first, ...rest] = entry.domainIds;
    return (
      <MatchLine
        key={entry.itemId}
        sign={sign}
        area={
          first && (
            <>
              {domainLabel(first)}
              {rest.length > 0 && (
                <span className="text-ink-muted"> 외 {rest.length}곳</span>
              )}
            </>
          )
        }
        count={entry.count}
      >
        {label(entry.itemId)}
      </MatchLine>
    );
  };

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

      {/* 칸 이름. 넓은 화면에서만 칸이 나란히 서서 그때만 둡니다. */}
      <div
        aria-hidden="true"
        className={cn(
          COLUMNS,
          "hidden border-b border-line py-1.5 text-caption text-ink-muted sm:grid",
        )}
      >
        <span />
        <span>경험</span>
        <span>이 회사에서 쓰이는 영역</span>
        <span className="pr-4 text-right">프로젝트</span>
      </div>

      <ul className="pb-1">
        {used.length > 0 ? (
          <Hunk
            title={`이 회사 프로젝트에 쓰이는 내 경험 ${used.length}개`}
            rows={used}
            shown={SHOWN.used}
            render={(entry) => countedRow(entry)}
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
            render={(entry) => countedRow(entry, "+")}
          />
        )}
        {unused.length > 0 && (
          <Hunk
            title={`이 회사 프로젝트엔 안 나오는 내 경험 ${unused.length}개`}
            rows={unused}
            shown={SHOWN.unused}
            render={(itemId) => (
              <MatchLine key={itemId} sign="−">
                {label(itemId)}
              </MatchLine>
            )}
          />
        )}
      </ul>
    </TerminalWindow>
  );
}

/** 한 무리 — `@@` 머리줄, 처음 몇 줄, 나머지를 접은 한 줄. */
function Hunk<T>({
  title,
  rows,
  shown,
  render,
}: {
  title: string;
  rows: T[];
  shown: number;
  render: (row: T) => React.ReactNode;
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
            className="grid min-h-8 w-full cursor-pointer grid-cols-[1.75rem_minmax(0,1fr)] items-center text-left text-caption text-accent hover:bg-accent-tint"
          >
            <span aria-hidden="true" className="text-center font-mono">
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
    <li className="border-y border-line bg-accent-tint px-4 py-1 text-caption text-ink-soft first:border-t-0">
      <span className="font-mono text-ink-muted">@@</span> {children}{" "}
      <span className="font-mono text-ink-muted">@@</span>
    </li>
  );
}

/**
 * 맨 위 diff 의 경험 한 줄 — 경험 · 이 회사에서 쓰이는 영역 · 프로젝트 수.
 * 좁은 화면에서는 영역과 수가 경험 이름 아래 한 줄로 내려갑니다.
 */
function MatchLine({
  sign,
  area,
  count,
  children,
}: {
  sign?: "+" | "−";
  area?: React.ReactNode;
  count?: number;
  children: React.ReactNode;
}) {
  return (
    <li
      className={cn(
        COLUMNS,
        "items-baseline text-body-sm",
        sign === "+" && "bg-stage-fit-tint",
        sign === "−" && "bg-warn-tint",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "py-2 text-center font-mono",
          sign === "+" && "text-stage-fit",
          sign === "−" && "text-warn",
        )}
      >
        {sign}
      </span>
      <span
        className={cn(
          "py-2 pr-4 font-medium",
          sign === "−" ? "text-ink-soft" : "text-ink",
        )}
      >
        {children}
      </span>
      {/* 좁은 화면: 이름 아래에 영역 · 수를 한 문장처럼 잇습니다. 따로 세우면
          긴 영역 이름이 두 줄로 쪼개지며 수와 어긋났습니다. */}
      <span className="col-start-2 -mt-1.5 pr-4 pb-2 text-ink-soft sm:col-start-auto sm:mt-0 sm:py-2">
        {area}
        {count !== undefined && (
          <span className="text-ink-muted sm:hidden">
            {area ? " · " : ""}프로젝트 {count}개
          </span>
        )}
      </span>
      <span className="hidden py-2 pr-4 text-right text-ink-soft sm:block">
        {count !== undefined && (
          <>
            <span className="font-mono tabular-nums">{count}</span>개
          </>
        )}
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
