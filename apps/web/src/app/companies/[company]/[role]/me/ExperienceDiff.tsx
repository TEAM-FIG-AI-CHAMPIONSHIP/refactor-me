"use client";

import { useState } from "react";
import type { Counted } from "@/lib/me-diff";
import { clearExperience } from "@/lib/experience-store";
import { TerminalWindow } from "@/components/ui/TerminalWindow";
import { Chip } from "@/components/ui/Chip";
import { Button, ButtonLink } from "@/components/ui/Button";
import { PencilIcon, TrashIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";

/** 무리마다 처음에 펼쳐 둘 줄 수. 경험을 많이 골라도 창 높이가 거의 같습니다. */
const SHOWN = { used: 2, wanted: 2 } as const;

/** 줄의 칸. 머리줄과 경험 줄이 같은 칸을 씁니다. */
const COLUMNS = "grid grid-cols-[1.75rem_minmax(0,1fr)]";

/**
 * 내 경험과 이 회사 기술 블로그에서 나온 프로젝트를 맞댄 diff — `/me` 의 맨 위.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 머리줄 바로 아래에 내가 고른 경험을 칩으로 한 번 다 보여 줍니다(경험 입력
 * 화면 순서). 그 아래 diff 에서 경험 하나가 한 줄이고, 줄에는 경험 이름만
 * 둡니다. 많이 나오는 경험이 위에 옵니다.
 *
 *   @@ 프로젝트에서 쓰이는 내 경험 6개 @@  │ @@ 프로젝트에서 새로 얻을 수 있는 경험 13개 @@
 *      API 계약 설계                       │ +  성능 병목 개선
 *
 * 넓은 화면에서는 두 무리를 GitHub 의 split diff 처럼 좌우로 나란히 둡니다.
 * 한 줄로 길게 두면 이름과 오른쪽 끝 정보가 양 끝으로 갈라져 한눈에 읽히지
 * 않았고, 창 높이도 줄어듭니다.
 *
 * 줄마다 붙이는 정보는 몇 번 바꿔 봤습니다. 영역 이름은 영역이 한두 개뿐인
 * 회사가 많아 모든 줄에 같은 이름이 되풀이됐고(영역은 제목 아래 칩이 이미
 * 말합니다), 나오는 프로젝트 수(수 · 막대)는 경험의 63% 가 프로젝트 하나에만
 * 나와 거의 모든 줄이 "1" 이었습니다. 순서가 이미 그 차이를 말하므로 이름만
 * 남깁니다.
 *
 * 프로젝트에 안 나오는 내 경험은 diff 줄로 두지 않습니다. 전에는 `−` 무리
 * ("프로젝트 밖에서 쌓은 내 경험")로 늘어놨는데, 맞지 않는 경험을 diff 에서
 * 길게 보여 주는 게 어색하다는 의견이 있었습니다. 고른 경험은 위 칩 줄이 다
 * 보여 주므로, 그중 어느 것이 쓰이는지는 첫 무리가 말합니다.
 *
 * 전에는 영역과 수를 `→ 영역 · 프로젝트 2` 로 이름 옆에 작게 붙였는데, 넓은
 * 화면에서 모든 글이 왼쪽에 몰리고 작은 글씨가 읽히지 않았습니다. 칸으로
 * 나눠 넓이를 쓰고 글자 크기를 이름과 맞춥니다.
 *
 * 머리줄은 무엇과 무엇을 맞댔는지 적습니다 — 내 경험과, 이 회사 기술
 * 블로그에서 나온 프로젝트(아래 카드). 무리 이름의 "프로젝트" 는 이 머리줄의
 * 프로젝트입니다. 전에는 "이 회사 프로젝트" 라 적어 회사가 실제로 하는 일로,
 * "필요한 경험" 이 채용 조건으로 읽혔고, "제안된 프로젝트" 로 바꾸니 누가 어디서
 * 제안했는지가 빠졌습니다.
 *
 * `+` 는 "안 해 본 경험" 이 아니라 "새로 얻을 수 있는 경험" 으로 적습니다 —
 * 모자람이 아니라 할 수 있는 것으로 읽히게 합니다.
 *
 * 무게는 순서로 둡니다. "내 경험이 이 회사의 무엇과 맞닿나" 가 가장 중요해서
 * 맨 위, 다음에 뭘 하면 되나(+)가 그다음입니다.
 * 무리마다 처음 몇 줄만 펼치고(`SHOWN`) 나머지는 GitHub 의 접힌 줄처럼 한 줄로
 * 접어, 경험을 많이 골라도 창이 길어지지 않습니다.
 * ─────────────────────────────────────────────────────────────────────────
 *
 * 카드 안의 "필요한 경험" 에서 새로 얻는 경험도 같은 `+` 줄 모양입니다.
 *
 * 기호 색은 디자인 시스템의 `stage-fit` 이고, 줄 바탕은 `diff-add` ·
 * `diff-hunk` 입니다. `*-tint` 는 테두리와 짝짓는 이름표 바탕이라
 * 다크에서 창보다 어두워, 테두리 없이 줄을 칠하면 패인 구멍처럼 보였습니다.
 */
export function ExperienceDiff({
  chosen,
  projectCount,
  used,
  wanted,
  label,
  editHref,
  onEdit,
}: {
  /** 고른 경험, 경험 입력 화면 순서. */
  chosen: string[];
  /** 아래 두 묶음의 프로젝트 수 — 이 diff 가 맞대는 상대. */
  projectCount: number;
  used: Counted[];
  wanted: Counted[];
  label: (id: string) => string;
  editHref: string;
  onEdit: () => void;
}) {
  const countedRow = (entry: Counted, sign?: "+") => (
    <MatchLine key={entry.itemId} sign={sign}>
      {label(entry.itemId)}
    </MatchLine>
  );

  return (
    <TerminalWindow
      title="refactor diff --me"
      bodyClassName="bg-surface p-0! font-sans"
    >
      <div className="flex items-center justify-between gap-3 border-b border-line bg-sunken py-2 pr-3 pl-7">
        <p className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-body-sm">
          <span className="font-semibold">
            내 경험{" "}
            <span className="font-mono tabular-nums">{chosen.length}</span>개{" "}
            <span aria-hidden="true">↔</span> 이 회사 기술 블로그에서 나온
            프로젝트{" "}
            <span className="font-mono tabular-nums">{projectCount}</span>개
          </span>
          <span className="font-mono text-caption tabular-nums">
            <span className="text-stage-fit">+{wanted.length}</span>
          </span>
        </p>
        <ExperienceActions editHref={editHref} onEdit={onEdit} />
      </div>

      {chosen.length > 0 && (
        <ul
          aria-label="내가 고른 경험"
          className="flex flex-wrap gap-1.5 border-b border-line py-3 pr-4 pl-7"
        >
          {chosen.map((id) => (
            <li key={id}>
              <Chip tone="selected" className="font-normal">
                {label(id)}
              </Chip>
            </li>
          ))}
        </ul>
      )}

      <div className={cn("grid", wanted.length > 0 && "lg:grid-cols-2")}>
        <ul className="pb-1">
          {used.length > 0 ? (
            <Hunk
              title={`프로젝트에서 쓰이는 내 경험 ${used.length}개`}
              rows={used}
              shown={SHOWN.used}
              render={(entry) => countedRow(entry)}
            />
          ) : (
            <HunkHead>프로젝트에서 쓰이는 내 경험은 아직 없어요</HunkHead>
          )}
        </ul>
        {wanted.length > 0 && (
          <ul className="border-t border-line pb-1 lg:border-t-0 lg:border-l">
            <Hunk
              title={`프로젝트에서 새로 얻을 수 있는 경험 ${wanted.length}개`}
              rows={wanted}
              shown={SHOWN.wanted}
              render={(entry) => countedRow(entry, "+")}
            />
          </ul>
        )}
      </div>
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
      {/* 접은 줄도 경험 줄처럼 위에 옅은 선을 긋습니다. */}
      {folded > 0 && (
        <li className="border-t border-diff-line">
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className="flex min-h-8 w-full cursor-pointer items-center gap-1.5 pr-4 pl-7 text-left text-caption text-accent hover:bg-diff-hunk"
          >
            <span aria-hidden="true" className="font-mono">
              {open ? "⌃" : "⋯"}
            </span>
            {open ? "접기" : `${folded}개 더 보기`}
          </button>
        </li>
      )}
    </>
  );
}

/**
 * 무리 머리줄. 기호만 고정폭입니다 — 고정폭 한글은 자간이 벌어집니다.
 *
 * 글자는 경험 이름과 같은 세로선(기호 칸 `1.75rem` 뒤)에서 시작합니다.
 * diff 기호 `+` 만 그 왼쪽 칸에 걸칩니다 — GitHub diff 처럼. 전에는
 * 머리줄만 `px-4` 에서 시작해 이름 · 머리줄 · 접은 줄이 세 군데서 시작했습니다.
 * 창 맨 위 머리줄과 고른 경험 칩 줄, 접은 줄(`⋯ N개 더 보기`)도 같은 세로선
 * (`pl-7`)에서 시작합니다. 왼쪽 칸에 걸치는 건 diff 기호 `+` 하나뿐입니다 —
 * `⋯` 까지 걸치면 `+` 가 없는 무리에서 혼자 튀어나와 보였습니다.
 */
function HunkHead({ children }: { children: React.ReactNode }) {
  return (
    <li className="border-y border-line bg-diff-hunk py-1 pr-4 pl-7 text-caption text-ink-soft first:border-t-0">
      <span className="font-mono text-ink-muted">@@</span> {children}{" "}
      <span className="font-mono text-ink-muted">@@</span>
    </li>
  );
}

/**
 * 맨 위 diff 의 경험 한 줄 — 기호와 경험 이름. 줄과 줄 사이에 옅은 선을
 * 긋습니다(`[&+&]` — 바로 앞도 경험 줄일 때만). 머리줄 바로 아래 첫 줄은
 * 머리줄 선이 이미 있어 겹치지 않습니다. 넓은 화면(좌우 split)에서는 무리의
 * 마지막 줄 아래에도 긋습니다 — 옆 무리의 "더 보기" 위 선과 높이가 맞습니다.
 */
function MatchLine({
  sign,
  children,
}: {
  sign?: "+";
  children: React.ReactNode;
}) {
  return (
    <li
      className={cn(
        COLUMNS,
        "text-body-sm [&+&]:border-t [&+&]:border-diff-line lg:last:border-b lg:last:border-diff-line",
        sign && "bg-diff-add",
      )}
    >
      <span
        aria-hidden="true"
        className="py-2 text-center font-mono text-stage-fit"
      >
        {sign}
      </span>
      <span className="py-2 pr-4 font-medium text-ink">{children}</span>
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
