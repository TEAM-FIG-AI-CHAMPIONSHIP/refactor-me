"use client";

import type { Counted } from "@/lib/me-diff";
import { clearExperience } from "@/lib/experience-store";
import { TerminalWindow } from "@/components/ui/TerminalWindow";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { PencilIcon, TrashIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";

/**
 * 내 경험과 이 회사 프로젝트에 나오는 경험을 맞댄 세 줄 — `/me` 의 맨 위.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 전에는 고른 경험을 칩으로 되읽어 주기만 했습니다. 회사 결과 화면과 모양이
 * 같아서 경험이 들어갔다는 게 칩 몇 개에만 남았고, 그 경험이 이 회사와 어떻게
 * 닿는지는 아래 카드의 ✓ · + 기호를 범례와 맞춰 봐야 알 수 있었습니다.
 *
 * 이제 diff 처럼 줄마다 기호와 왼쪽 칸 색으로 가르고, 줄 머리에 그 뜻을
 * 글로 적습니다.
 *
 *   ✓  이 회사 프로젝트에 쓰이는 내 경험
 *   −  이 회사 프로젝트엔 안 나오는 내 경험        (있을 때만)
 *   +  아직 안 해 봤는데 이 회사 프로젝트에 자주 나오는 경험
 *
 * `+` 칩은 아래 같은 이름의 묶음으로 내려가는 링크이고, 칩의 수와 묶음의 카드
 * 수가 같습니다.
 * ─────────────────────────────────────────────────────────────────────────
 *
 * **색은 이 창에만 씁니다.** 아래 묶음과 카드는 기호(✓ · +)만 빌리고 바탕색을
 * 쓰지 않습니다. 초록 · 빨강은 새 토큰을 만들지 않고 디자인 시스템의
 * `stage-fit` · `warn` 을 씁니다.
 *
 * 크게 쓴 요약 문장이나 모든 경험을 한 줄씩 늘어놓은 표는 두지 않습니다. 첫
 * 화면이 이 창으로 꽉 차서 아래 프로젝트까지 스크롤이 길어졌습니다.
 */
export function ExperienceDiff({
  chosenCount,
  used,
  unused,
  often,
  moreWanted,
  label,
  gainHref,
  editHref,
  onEdit,
}: {
  chosenCount: number;
  used: Counted[];
  unused: string[];
  often: Counted[];
  moreWanted: number;
  label: (id: string) => string;
  /** `+` 칩이 내려갈 묶음 주소(`#…`). */
  gainHref: (itemId: string) => string;
  editHref: string;
  onEdit: () => void;
}) {
  return (
    <TerminalWindow
      title="refactor diff --me"
      bodyClassName="bg-surface p-0! font-sans"
    >
      <DiffRow
        sign="✓"
        title={
          used.length > 0 ? (
            <>
              이 회사 프로젝트에 쓰이는 내 경험{" "}
              <span className="font-normal text-ink-muted">
                · 고른{" "}
                <span className="font-mono tabular-nums">{chosenCount}</span>개
                중 <span className="font-mono tabular-nums">{used.length}</span>
                개
              </span>
            </>
          ) : (
            "고른 경험 중 이 회사 프로젝트에 쓰이는 건 아직 없어요"
          )
        }
        action={<ExperienceActions editHref={editHref} onEdit={onEdit} />}
      >
        {used.length > 0 && (
          <ul className="flex flex-wrap gap-1.5">
            {used.map(({ itemId }) => (
              <li key={itemId}>
                <Chip tone="selected" className="font-normal">
                  {label(itemId)}
                </Chip>
              </li>
            ))}
          </ul>
        )}
      </DiffRow>

      {unused.length > 0 && (
        <DiffRow sign="−" title="이 회사 프로젝트엔 안 나오는 내 경험">
          <ul className="flex flex-wrap gap-1.5">
            {unused.map((itemId) => (
              <li key={itemId}>
                <Chip className="bg-transparent font-normal text-ink-soft ring-1 ring-line-strong ring-inset">
                  {label(itemId)}
                </Chip>
              </li>
            ))}
          </ul>
        </DiffRow>
      )}

      {often.length > 0 && (
        <DiffRow
          sign="+"
          title={
            often.every((entry) => entry.count >= 2)
              ? "아직 안 해 봤는데 이 회사 프로젝트에 자주 나오는 경험"
              : "아직 안 해 봤는데 이 회사 프로젝트에 나오는 경험"
          }
        >
          <ul className="flex flex-wrap items-center gap-1.5">
            {often.map(({ itemId, count }) => (
              <li key={itemId}>
                <a
                  href={gainHref(itemId)}
                  className="inline-flex items-center gap-2 rounded-pill border border-stage-fit-edge bg-surface px-2.5 py-1 text-caption leading-normal text-ink transition-colors hover:border-stage-fit"
                >
                  {label(itemId)}
                  <span className="text-ink-muted">
                    프로젝트{" "}
                    <span className="font-mono tabular-nums">{count}</span>개
                  </span>
                </a>
              </li>
            ))}
            {moreWanted > 0 && (
              <li className="px-1 text-caption text-ink-muted">
                외 {moreWanted}개
              </li>
            )}
          </ul>
        </DiffRow>
      )}
    </TerminalWindow>
  );
}

/** diff 한 줄. 왼쪽 기호 칸의 색이 줄의 뜻이고, 머리에 그 뜻을 글로 적습니다. */
function DiffRow({
  sign,
  title,
  action,
  children,
}: {
  sign: "✓" | "−" | "+";
  title: React.ReactNode;
  action?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "grid grid-cols-[2.25rem_minmax(0,1fr)] border-t border-line first:border-t-0",
        sign === "+" && "bg-stage-fit-tint",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "pt-3.5 text-center font-mono text-body-sm",
          sign === "✓" && "text-accent",
          sign === "−" && "bg-warn-tint text-warn",
          sign === "+" && "text-stage-fit",
        )}
      >
        {sign}
      </span>
      <div className="flex flex-col gap-2 py-3 pr-4 pl-1 sm:pr-5">
        <div className="flex items-start justify-between gap-3">
          <p className="pt-0.5 text-body-sm font-semibold text-pretty">
            {title}
          </p>
          {action}
        </div>
        {children}
      </div>
    </div>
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
    <div className="-my-1 -mr-2 flex shrink-0 items-center gap-2">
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
