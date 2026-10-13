"use client";

import { useState } from "react";
import type { Counted, Wanted } from "@/lib/me-diff";
import { clearExperience } from "@/lib/experience-store";
import { TerminalWindow } from "@/components/ui/TerminalWindow";
import { Button, ButtonLink } from "@/components/ui/Button";
import { PencilIcon, TrashIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import { withJosa } from "./josa";

/**
 * 내 경험과 이 회사 프로젝트에 나오는 경험을 맞댄 창 — `/me` 의 첫 절.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 왜 split diff 인가
 *
 * 전에는 고른 경험을 칩으로 되읽어 주기만 했습니다. 회사 결과 화면과 모양이
 * 같아서 경험이 들어갔다는 게 칩 몇 개에만 남았고, 그 경험이 이 회사와 어떻게
 * 닿는지는 아래 카드의 ✓ · + 기호를 범례와 맞춰 봐야 알 수 있었습니다.
 *
 * GitHub 의 나란히 보기(split diff)는 "왼쪽에 있고 오른쪽에 없다" 를 자리로
 * 말합니다. 왼쪽 칸을 내 경험, 오른쪽 칸을 이 회사 프로젝트에 나오는 경험으로
 * 두면 세 가지가 범례 없이 갈립니다.
 *
 *   양쪽에 있음     통하는 경험          — 줄 바탕 없음(diff 의 바뀌지 않은 줄)
 *   왼쪽에만 있음   이 회사엔 안 나옴     — 왼쪽 칸 빨간 바탕, `−`
 *   오른쪽에만 있음 채울 경험            — 오른쪽 칸 초록 바탕, `+`
 *
 * 줄마다 칸의 위치가 답이라 기호를 몰라도 읽히고, 세 무리 머리줄이 같은 말을
 * 글로 한 번 더 합니다.
 * ─────────────────────────────────────────────────────────────────────────
 *
 * **색은 이 창에만 씁니다.** 아래 보여 주기 · 채우기 절은 기호(✓ · +)만 빌리고
 * 바탕색을 쓰지 않습니다. 글이 많은 곳까지 색을 칠하면 무엇이 중요한지가
 * 사라집니다. 초록 · 빨강은 새 토큰을 만들지 않고 디자인 시스템의 `stage-fit` ·
 * `warn` 을 씁니다.
 *
 * 창 위의 두 문장이 화면이 답하는 질문 — "지금 어디쯤이고, 다음에 뭘 하면
 * 되나" — 에 바로 답합니다. 표는 그 근거입니다.
 */
export function ExperienceDiff({
  shared,
  mineOnly,
  wanted,
  label,
  fillHref,
  editHref,
  onEdit,
}: {
  shared: Counted[];
  mineOnly: string[];
  wanted: Wanted[];
  label: (id: string) => string;
  /** 채울 경험 줄이 내려갈 묶음 주소(`#…`). 묶음이 없는 경험은 `undefined`. */
  fillHref: (itemId: string) => string | undefined;
  editHref: string;
  onEdit: () => void;
}) {
  const mineTotal = shared.length + mineOnly.length;
  const next = wanted[0];

  return (
    <TerminalWindow
      title="refactor diff --me"
      bodyClassName="bg-surface p-0! font-sans"
    >
      <div className="flex flex-col gap-2 px-4 py-5 sm:px-6">
        <div className="flex items-start justify-between gap-3">
          <p className="text-h1 font-semibold text-balance">
            {shared.length > 0 ? (
              <>
                고른 경험{" "}
                <span className="font-mono tabular-nums">{mineTotal}</span>개 중{" "}
                <span className="font-mono tabular-nums">{shared.length}</span>
                개가 이 회사 프로젝트에 쓰여요
              </>
            ) : (
              <>고른 경험 중 이 회사 프로젝트에 쓰이는 건 아직 없어요</>
            )}
          </p>
          <ExperienceActions editHref={editHref} onEdit={onEdit} />
        </div>
        <p className="text-body text-pretty text-ink-soft">
          {next ? (
            <>
              가장 많이 나오는데 아직 없는 경험은{" "}
              <b className="font-semibold text-ink">
                {withJosa(label(next.itemId), "이에요", "예요")}
              </b>
              {". "}
              프로젝트 {next.count}개에 들어가요.
              {next.unlocks > 0 &&
                ` 이것만 채우면 ${next.unlocks}개는 바로 시작할 수 있어요.`}
            </>
          ) : (
            <>이 회사 프로젝트에 나오는 경험을 모두 해 봤어요.</>
          )}
        </p>
      </div>

      <DiffTable
        mineTotal={mineTotal}
        shared={shared}
        mineOnly={mineOnly}
        wanted={wanted}
        label={label}
        fillHref={fillHref}
      />
    </TerminalWindow>
  );
}

/** 채울 경험은 이만큼만 펼칩니다. 나머지는 줄 하나로 접습니다. */
const WANTED_FOLD = 5;

function DiffTable({
  mineTotal,
  shared,
  mineOnly,
  wanted,
  label,
  fillHref,
}: {
  mineTotal: number;
  shared: Counted[];
  mineOnly: string[];
  wanted: Wanted[];
  label: (id: string) => string;
  fillHref: (itemId: string) => string | undefined;
}) {
  const [open, setOpen] = useState(false);
  const shownWanted = open ? wanted : wanted.slice(0, WANTED_FOLD);
  const companyTotal = shared.length + wanted.length;

  return (
    <table className="w-full table-fixed border-collapse text-body-sm">
      <thead>
        <tr className="border-y border-line-strong bg-sunken text-caption text-ink-muted">
          <th
            scope="col"
            className="w-1/2 px-3 py-2 text-left font-normal sm:px-4"
          >
            내 경험 <span className="font-mono tabular-nums">{mineTotal}</span>
          </th>
          <th
            scope="col"
            className="w-1/2 border-l border-line px-3 py-2 text-left font-normal sm:px-4"
          >
            이 회사 프로젝트에 나오는 경험{" "}
            <span className="font-mono tabular-nums">{companyTotal}</span>
          </th>
        </tr>
      </thead>

      {shared.length > 0 && (
        <tbody>
          <GroupRow>통하는 경험 — 내 경험이 이 회사 프로젝트에 쓰여요</GroupRow>
          {shared.map(({ itemId, count }) => (
            <tr key={itemId} className="border-t border-line">
              <Cell>{label(itemId)}</Cell>
              <Cell side="right" count={count}>
                {label(itemId)}
              </Cell>
            </tr>
          ))}
        </tbody>
      )}

      {mineOnly.length > 0 && (
        <tbody>
          <GroupRow>이 회사 프로젝트에는 안 나와요</GroupRow>
          {mineOnly.map((itemId) => (
            <tr key={itemId} className="border-t border-line">
              <Cell tone="del">{label(itemId)}</Cell>
              <EmptyCell />
            </tr>
          ))}
        </tbody>
      )}

      {wanted.length > 0 && (
        <tbody>
          <GroupRow>
            채울 경험 — 이 회사 프로젝트에 나오는데 나한테 없어요
          </GroupRow>
          {shownWanted.map(({ itemId, count }) => {
            const href = fillHref(itemId);
            return (
              <tr key={itemId} className="border-t border-line">
                <EmptyCell side="left" />
                <Cell side="right" tone="add" count={count}>
                  {href ? (
                    <a
                      href={href}
                      className="underline decoration-stage-fit-edge underline-offset-4 hover:decoration-stage-fit"
                    >
                      {label(itemId)}
                    </a>
                  ) : (
                    label(itemId)
                  )}
                </Cell>
              </tr>
            );
          })}
          {wanted.length > WANTED_FOLD && (
            <tr className="border-t border-line">
              <td colSpan={2} className="p-0">
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => setOpen(!open)}
                  className="min-h-10 w-full cursor-pointer px-3 text-left text-caption text-accent hover:bg-sunken sm:px-4"
                >
                  {open
                    ? "접기"
                    : `채울 경험 ${wanted.length - WANTED_FOLD}개 더 보기`}
                </button>
              </td>
            </tr>
          )}
        </tbody>
      )}
    </table>
  );
}

/** 세 무리의 머리줄. diff 의 `@@` 줄 자리를 글로 씁니다. */
function GroupRow({ children }: { children: React.ReactNode }) {
  return (
    <tr className="border-t border-line-strong">
      <th
        scope="rowgroup"
        colSpan={2}
        className="bg-paper px-3 py-1.5 text-left text-caption font-normal text-ink-muted sm:px-4"
      >
        {children}
      </th>
    </tr>
  );
}

function Cell({
  side = "left",
  tone,
  count,
  children,
}: {
  side?: "left" | "right";
  tone?: "add" | "del";
  /** 오른쪽 칸 끝의 수 — 이 경험이 들어간 프로젝트 수. */
  count?: number;
  children: React.ReactNode;
}) {
  return (
    <td
      className={cn(
        "px-3 py-2 align-top sm:px-4",
        side === "right" && "border-l border-line",
        tone === "add" && "bg-stage-fit-tint",
        tone === "del" && "bg-warn-tint text-ink-soft",
      )}
    >
      <span className="grid grid-cols-1 items-center gap-x-3 sm:grid-cols-[minmax(0,1fr)_auto]">
        <span className="flex min-w-0 gap-2">
          <span
            aria-hidden="true"
            className={cn(
              "w-3 shrink-0 font-mono",
              tone === "add" && "text-stage-fit",
              tone === "del" && "text-warn",
            )}
          >
            {tone === "add" ? "+" : tone === "del" ? "−" : ""}
          </span>
          <span className="min-w-0 break-keep">{children}</span>
        </span>
        {/* 좁은 화면에서는 수를 이름 아래로 내립니다. 옆에 두면 오른쪽 칸
            이름이 두세 줄로 쪼개집니다. */}
        {count !== undefined && (
          <span className="pl-5 text-caption whitespace-nowrap text-ink-muted sm:pl-0">
            프로젝트 <span className="font-mono tabular-nums">{count}</span>
          </span>
        )}
      </span>
    </td>
  );
}

/** 한쪽에만 있는 줄의 빈 칸. split diff 처럼 파인 바탕으로 비웁니다. */
function EmptyCell({ side = "right" }: { side?: "left" | "right" }) {
  return (
    <td
      aria-label="없음"
      className={cn("bg-sunken", side === "right" && "border-l border-line")}
    />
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
    <div className="-mt-1 -mr-2 flex shrink-0 items-center gap-2">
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
