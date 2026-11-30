"use client";

import { useId, useState } from "react";
import type { Analysis, Evidence } from "@/types/data";
import { ChevronDownIcon, ExternalIcon, StarIcon } from "@/components/ui/icons";
import { cardStyle } from "@/components/ui/Card";
import { cn } from "@/lib/cn";
import { pickCard, usePicks } from "@/lib/suggestion-picks";
import { track } from "@/lib/analytics/track";
import { foldView } from "@/lib/suggestion-fold";
import type { Scope } from "@/lib/picks-scope";
import { useExperience } from "@/lib/experience-store";
import { groundedFirst, groundedSuggestionIds } from "@/lib/personalize";

/**
 * 카드 머리 — 누르면 카드 하나가 통째로 담깁니다. 두 무리가 같습니다.
 *
 * 제안은 구현 목표 일부만 골라 하는 것이 아니라 한 프로젝트로 해 보는 것이라,
 * 체크를 카드에 하나만 둡니다. 담으면 목표 전부가 내보내기에 들어갑니다
 * (`pickCard`). 목표는 그 아래 `StepsToggle` 안에서 읽기만 합니다.
 *
 * 표시는 체크 네모가 아니라 **별**입니다. 네모는 할 일 줄을 고르던 표시라,
 * 카드에도 네모를 두면 같은 종류의 선택처럼 읽힙니다. 별은 "이 프로젝트를
 * 담아 둔다" 는 뜻이고, 담으면 채워진 강조색, 안 담으면 `ink-soft` 선입니다.
 * 담은 카드는 카드 전체가 고른 상태(`cardStyle` 의 `selected`)로 바뀝니다.
 *
 * 마우스로는 카드 어디를 눌러도 담깁니다(`SuggestionCard` 의 `onSelect`). 이
 * label 은 키보드 · 스크린리더를 위한 것입니다 — Tab 이 숨긴 체크박스에 닿고,
 * 이름은 머리 글(제목, 업그레이드는 출발점과 제목)로 읽힙니다. 카드 전체를 label 로 감싸지 않는 것은 그
 * 안의 접기 줄 · 근거 링크까지 label 이 되어 버리기 때문입니다. 별은 카드
 * 오른쪽 위라, 머리에 `pr-10` 으로 자리를 비워 둡니다 — 경험 입력의 체크박스
 * 카드와 같은 자리입니다.
 *
 * 담은 것을 어디에 두는지는 부르는 쪽이 정합니다(`onPick`). 결과 화면은
 * 메모리의 바구니(`pickCard`)에 둡니다. `/me` 는 담기를 쓰지 않습니다.
 */
function CardPick({
  picked,
  onPick,
  children,
}: {
  picked: boolean;
  onPick: (next: boolean) => void;
  children: React.ReactNode;
}) {
  const inputId = useId();
  return (
    <>
      {/* `peer` 를 답니다. 입력이 `sr-only` 라 Tab 으로 왔을 때 윤곽선을 옆
          label 에 대신 그립니다. */}
      <input
        id={inputId}
        type="checkbox"
        checked={picked}
        onChange={(event) => onPick(event.target.checked)}
        className="peer sr-only"
      />
      <label
        htmlFor={inputId}
        className="flex cursor-pointer flex-col gap-3.5 rounded-[2px] pr-10 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent"
      >
        <StarIcon
          size={20}
          fill={picked ? "currentColor" : "none"}
          className={cn(
            "absolute top-3.5 right-3.5 transition-colors",
            picked ? "text-accent" : "text-ink-soft group-hover:text-accent",
          )}
        />
        {children}
      </label>
    </>
  );
}

/**
 * 구현 목표 목록 — 체크 없이 읽기만 합니다. 카드 체크(`CardPick`)의 하위입니다.
 *
 * 체크가 줄마다 있으면 카드 제목과 같은 위계로 읽혔습니다. 줄 머리는 점 하나로
 * 둡니다. 색은 `ink-soft` 입니다 — `ink-muted` 는 글자 대비 기준 4.5:1 미달.
 */
function StepOutline({ steps }: { steps: string[] }) {
  return (
    <ul className="flex list-disc flex-col gap-1.5 pl-5 text-body-sm text-ink-soft marker:text-ink-muted">
      {steps.map((step) => (
        <li key={step}>{step}</li>
      ))}
    </ul>
  );
}

function evidenceOf(ids: string[], evidence: Record<string, Evidence>) {
  return ids.map((id) => evidence[id]).filter((e): e is Evidence => !!e);
}

function EvidenceList({
  items,
  className,
}: {
  items: Evidence[];
  className?: string;
}) {
  return (
    <ul className={cn("flex flex-col gap-1.5", className)}>
      {items.map((e) => (
        <li key={e.id}>
          <a
            href={e.url}
            target="_blank"
            rel="noreferrer"
            onClick={() => track("evidence_clicked", { evidence_id: e.id })}
            className="inline-flex items-start gap-1.5 text-body-sm text-ink-soft hover:text-ink"
          >
            {e.title}
            <ExternalIcon
              size={13}
              strokeWidth={1.5}
              className="mt-1.5 shrink-0"
            />
          </a>
        </li>
      ))}
    </ul>
  );
}

/**
 * 카드의 근거 글 — 접지 않고 늘 보입니다.
 *
 * 카드를 훑을 때 "정말 이 회사 이야기인가" 를 바로 확인할 수 있어야 제안을
 * 믿고 고릅니다. 근거는 한두 편이라 늘 보여도 카드가 무거워지지 않습니다.
 *
 * 링크 위에 붙던 `이 회사 블로그 글` 제목은 뺐습니다. 이 화면의 카드는 모두
 * 한 회사의 블로그 글에서 나왔고, 줄마다 `[영역] 글 제목 ↗` 꼴이라 무엇인지
 * 링크만으로 읽힙니다.
 *
 * 카드 안 보조 글(근거 링크, 접기 줄)은 `text-body-sm` 입니다.
 * `text-caption`(13)은 칩 · 메타용이라, 카드에서 읽어야 하는 글에 쓰면 너무
 * 작아 보이지 않았습니다.
 *
 * 근거 링크는 강조색이 아니라 `ink-soft` 입니다. 카드마다 링크가 한두 줄씩
 * 늘 펼쳐져 있어서, 파랗게 두면 화면에서 파랑이 제목보다 먼저 보였습니다.
 * 눌러서 나가는 줄이라는 것은 새 탭 아이콘과 hover 의 밑줄 · 진한 색이
 * 말합니다.
 */
function ProjectEvidence({
  ids,
  evidence,
}: {
  ids: string[];
  evidence: Record<string, Evidence>;
}) {
  const items = evidenceOf(ids, evidence);
  if (items.length === 0) return null;
  return <EvidenceList items={items} />;
}

/**
 * 카드의 구현 목표 — 이것만 접습니다.
 *
 * 목표는 6줄 안팎이라 늘 펼쳐 두면 카드 네 장이 글로 가득 찹니다. 접힌 줄에
 * 목표 수를 둬서, 펼치지 않아도 프로젝트의 크기가 보입니다. 별로 담으면 목표
 * 전부가 아래 내보내기에 바로 나타나서, 펼쳐 보지 않고 담아도 무엇이
 * 담겼는지는 거기서 보입니다.
 *
 * 이름은 `구현 목표` 입니다. `steps` 는 순서가 있는 단계가 아니라 줄마다 혼자
 * 읽히는 목록이라(`types/data.ts`) `단계` 라고 부르지 않습니다. 줄마다 이
 * 프로젝트에서 만들거나 확인해 볼 것 하나를 적습니다.
 *
 * 카드 바닥(`mt-auto`)에 둡니다 — 같은 줄 카드끼리 접힌 줄 높이가 맞습니다.
 * 접힌 줄은 `ink-soft` 입니다. 카드 본문이 이 안에 들어가 있어서, 근거만
 * 접던 줄(`ink-muted`)보다 눈에 띄어야 합니다.
 */
function StepsToggle({
  steps,
  onExpandChange,
}: {
  steps: string[];
  /** 격자가 옆 카드 높이를 정하는 데 씁니다(`FoldedGrid`). */
  onExpandChange: (expanded: boolean) => void;
}) {
  return (
    <details
      onToggle={(event) => onExpandChange(event.currentTarget.open)}
      className="group/pd mt-auto border-t border-line pt-3"
    >
      {/* 수는 고정폭이고 바로 뒤에 세는 말을 붙입니다(`6개`). */}
      <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 text-body-sm text-ink-soft transition-colors hover:text-ink">
        <span>
          구현 목표{" "}
          <span className="font-mono text-caption tabular-nums">
            {steps.length}
          </span>
          개
        </span>
        <ChevronDownIcon
          size={14}
          className="transition-transform group-open/pd:rotate-180"
        />
      </summary>
      <div className="mt-3">
        <StepOutline steps={steps} />
      </div>
    </details>
  );
}

/** 카드 바깥틀. 두 무리가 같은 골격을 씁니다. */
function SuggestionCard({
  selected,
  onSelect,
  children,
}: {
  /** 카드를 담았을 때 — 고른 카드 모양(`cardStyle` 의 `selected`) 그대로입니다. */
  selected: boolean;
  /**
   * 카드 어디를 눌러도 담기/빼기. 고르는 카드(`action`)라 hover 에 테두리가
   * 반응합니다.
   *
   * 카드 안에서 따로 눌리는 것(접기 줄, 근거 링크, 담기 label)은 건너뜁니다 —
   * 근거를 펼치려다 담기가 뒤집히면 안 되고, label 은 스스로 체크를 뒤집어서
   * 여기서 한 번 더 뒤집으면 제자리입니다. 글자를 끌어 고른 뒤 손을 뗄 때도
   * 건너뜁니다 — 할 일 한 줄을 복사하려다 담기가 바뀌면 안 됩니다.
   */
  onSelect?: () => void;
  children: React.ReactNode;
}) {
  /* 담기가 없으면 읽기만 하는 카드(`static`)입니다 — 누를 것이 없는데 hover
     에 테두리가 반응하면 눌러 보다가 아무 일도 일어나지 않습니다. */
  if (!onSelect) {
    return (
      <article
        className={cardStyle("static", {
          className: "relative flex h-full flex-col gap-3.5 p-5 sm:p-6",
        })}
      >
        {children}
      </article>
    );
  }
  return (
    <article
      onClick={(event) => {
        const target = event.target as Element;
        if (target.closest("a, summary, label, input")) return;
        if (window.getSelection()?.toString()) return;
        onSelect();
      }}
      className={cardStyle("action", {
        selected,
        className:
          "group relative flex h-full cursor-pointer flex-col gap-3.5 p-5 transition-colors sm:p-6",
      })}
    >
      {children}
    </article>
  );
}

/**
 * 제안 카드 한 장 — 두 무리가 같은 모양입니다(#298).
 *
 * 머리(`children`) → 근거 글(늘 보임) → 구현 목표(접힘) 순서입니다. 무리마다
 * 다른 것은 머리뿐입니다 — 새 프로젝트는 제목, 업그레이드는 출발점과 제목
 * (`CardHead`). `/me` 도 이 카드를 쓰고, 머리에 경험 줄을 더합니다. `/me`
 * 는 담기(`picked` · `onPick`)를 넘기지 않아 별이 없는 읽기 카드입니다.
 */
export function ProjectCard({
  steps,
  evidenceIds,
  evidence,
  picked,
  onPick,
  onExpandChange,
  children,
}: {
  steps: string[];
  evidenceIds: string[];
  evidence: Record<string, Evidence>;
  picked?: boolean;
  /** 담기/빼기. `next` 는 바뀐 뒤의 상태입니다. 없으면 별도 담기도 없습니다. */
  onPick?: (next: boolean) => void;
  onExpandChange: (expanded: boolean) => void;
  children: React.ReactNode;
}) {
  return (
    <SuggestionCard
      selected={!!picked}
      onSelect={onPick && (() => onPick(!picked))}
    >
      {onPick ? (
        <CardPick picked={!!picked} onPick={onPick}>
          {children}
        </CardPick>
      ) : (
        <div className="flex flex-col gap-3.5">{children}</div>
      )}
      <ProjectEvidence ids={evidenceIds} evidence={evidence} />
      <StepsToggle steps={steps} onExpandChange={onExpandChange} />
    </SuggestionCard>
  );
}

/**
 * 카드 머리 — 새 프로젝트는 제목 한 줄, 업그레이드는 출발점과 제목입니다.
 *
 * 출발점은 셸의 `#` 주석 줄입니다. 창이 `refactor suggest --deepen` 이라,
 * 코드에서 주석이 "아래 줄의 맥락" 이듯 출발점이 아래 업그레이드의 맥락으로
 * 읽힙니다. 크기 · 색 · 라벨로만 나누면 두 문장이 서로 다른 제목처럼
 * 겨뤘습니다.
 *
 * 색은 셸 주석 줄 색(`comment`)입니다. `#` 만 고정폭이고 문장은 고딕입니다 —
 * 고정폭 한글은 자간이 벌어집니다. 줄이 넘어가도 `#` 아래로 들어가지 않게
 * 기호를 따로 세웁니다.
 */
export function CardHead({ from, title }: { from?: string; title: string }) {
  if (!from) {
    return <h3 className="text-h2 font-semibold text-pretty">{title}</h3>;
  }
  return (
    <div className="flex flex-col gap-1.5">
      <p className="flex gap-2 text-body text-pretty text-comment">
        <span aria-hidden="true" className="shrink-0 font-mono">
          #
        </span>
        <span>{from}</span>
      </p>
      <h3 className="text-h2 font-semibold text-pretty">{title}</h3>
    </div>
  );
}

/**
 * 카드 격자. 처음에는 4장만 펼치고 나머지는 접습니다(#286).
 *
 * 4장을 고르는 규칙과 펼친 순서는 `foldView` 에 있습니다 — 영역이 겹치지 않게,
 * 넘겨받은 순서대로(`first` 가 있으면 그 카드부터). 펼치면 접혀 있던 카드가 그
 * 아래에 원래 순서대로 붙고, 펼친 순서는 체크해도 바뀌지 않습니다. 위의 카드가
 * 자리를 바꾸지 않아야 보던 카드를 다시 찾지 않습니다.
 *
 * 체크한 카드는 접어도 보입니다. 한 번 보인 카드는 "접기" 를 누를 때까지
 * 남깁니다 — 체크를 모두 풀었다고 방금 누른 카드가 손 밑에서 사라지면 안
 * 됩니다. `keep` 은 렌더 중에 늘리는데, 체크가 새로 생겼을 때만 바뀌어서 한
 * 번 더 그리고 멈춥니다(React 의 "props 가 바뀔 때 state 맞추기" 방식).
 *
 * 토글은 격자 아래 가운데의 맨 글자 `더보기` 입니다. 테두리가 있는 버튼으로
 * 두면 흰 상자가 카드 옆에 하나 더 놓여 카드처럼 보였습니다. 가운데에 두어
 * 목록이 아래로 이어진다는 것을 말합니다. 글자만 있어도 누르는 높이는 44px
 * (`min-h-11`) 입니다 — 버튼과 같은 최소 히트 영역입니다. 글자는 본문
 * 크기(`text-body`)에 조금 굵게 둡니다 — 카드 안 보조 글(14px)과 같으면 묶음
 * 전체를 여닫는 컨트롤이 카드 속 한 줄처럼 묻혔습니다.
 *
 * 같은 줄의 카드는 높이를 맞춥니다. 카드 바닥 줄(`mt-auto`)이 제목 줄 수와
 * 상관없이 옆 카드와 같은 높이에 놓입니다. 다만 카드 안을 펼치면(`expanded`)
 * 그 옆 카드는 맞추지 않고 제 높이로 둡니다 — 맞추면 옆 카드가 같이 길어져
 * 속이 빈 칸이 됩니다. 2열은 넓은 화면에서만이라 그때만 적용합니다.
 */
export function FoldedGrid<T extends { id: string; domainId: string }>({
  items,
  isPicked = () => false,
  first,
  renderCard,
}: {
  items: T[];
  /** 담은 카드인지. 담은 카드는 접어도 보입니다. 담기가 없는 화면은 넘기지 않습니다. */
  isPicked?: (id: string) => boolean;
  /**
   * 먼저 고를 카드 — 심화 묶음의 경험과 맞는 카드, `/me` 묶음의 바로 시작할
   * 수 있는 카드
   */
  first?: ReadonlySet<string>;
  renderCard: (
    item: T,
    onExpandChange: (expanded: boolean) => void,
  ) => React.ReactNode;
}) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const expandChange = (id: string) => (next: boolean) =>
    setExpanded((prev) => {
      if (prev.has(id) === next) return prev;
      const updated = new Set(prev);
      if (next) updated.add(id);
      else updated.delete(id);
      return updated;
    });
  const pickedIds = items
    .filter((item) => isPicked(item.id))
    .map((item) => item.id);
  const [keep, setKeep] = useState<ReadonlySet<string>>(() => new Set());
  if (pickedIds.some((id) => !keep.has(id))) {
    setKeep(new Set([...keep, ...pickedIds]));
  }
  const { visible, hiddenCount, showToggle } = foldView(items, {
    open,
    keep,
    first,
  });

  return (
    <div className="flex flex-col gap-3">
      <ul id={listId} className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {visible.map((item, index) => {
          /* 2열에서 같은 줄의 짝은 index 의 마지막 비트만 다릅니다. */
          const partner = visible[index ^ 1];
          const shrink =
            !expanded.has(item.id) && !!partner && expanded.has(partner.id);
          return (
            <li key={item.id} className={cn(shrink && "lg:self-start")}>
              {renderCard(item, expandChange(item.id))}
            </li>
          );
        })}
      </ul>
      {showToggle && (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={listId}
          onClick={() => {
            if (open) setKeep(new Set(pickedIds));
            setOpen(!open);
          }}
          className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 self-center px-4 text-body font-medium text-ink-soft transition-colors hover:text-ink"
        >
          {open ? "접기" : "더보기"}
          {/* 스크린리더에는 몇 장이 접혀 있는지 함께 읽힙니다. */}
          {!open && <span className="sr-only">, 프로젝트 {hiddenCount}개</span>}
          <ChevronDownIcon
            size={16}
            className={cn("transition-transform", open && "rotate-180")}
          />
        </button>
      )}
    </div>
  );
}

/**
 * 새로 시작할 것.
 *
 * 만든 게 없어도 착수할 수 있는 제안입니다. 순서는 파이프라인이 준 순서를
 * 그대로 씁니다.
 */
/* 심화와 달리 순서를 건드리지 않아서 고른 경험이 필요 없습니다 — 해본 기술이
   들어간 제안이 먼저 와야 할 이유가 없고, 오히려 안 해본 쪽이 배울 것이
   많습니다. 경험을 기준으로 나눠 보는 것은 `/me` 가 맡습니다. */
export function NewSuggestions({
  scope,
  suggestions,
  evidence,
}: {
  scope: Scope;
  suggestions: Analysis["suggestions"]["new"];
  evidence: Record<string, Evidence>;
}) {
  const picks = usePicks(scope);

  return (
    <FoldedGrid
      items={suggestions}
      isPicked={(id) => !!picks[id]}
      renderCard={(s, onExpandChange) => (
        <ProjectCard
          steps={s.steps}
          evidenceIds={s.evidenceIds}
          evidence={evidence}
          picked={!!picks[s.id]}
          onPick={(next) => {
            pickCard(scope, s.id, s.title, s.steps, next);
            track("card_picked", { card_id: s.id, group: "new", picked: next });
          }}
          onExpandChange={onExpandChange}
        >
          <CardHead title={s.title} />
        </ProjectCard>
      )}
    />
  );
}

/**
 * 이미 만든 것을 발전시킬 것 — A를 만들어 봤다면 → B하기.
 *
 * 출발점(from)이 자유 문장이라 경험 입력 항목과 대조되지 않습니다. 지금은
 * 고른 경험과 무관하게 모든 제안을 보여줍니다.
 */
export function DeepenSuggestions({
  scope,
  suggestions,
  evidence,
  catalogVersion,
}: {
  scope: Scope;
  suggestions: Analysis["suggestions"]["deepen"];
  evidence: Record<string, Evidence>;
  catalogVersion: number;
}) {
  const picks = usePicks(scope);
  const input = useExperience(catalogVersion);
  /* 이쪽은 순서를 바꿉니다. 출발점이 없는 사람에게는 제안 자체가 성립하지
     않아서, 성립하는 것부터 보는 편이 낫습니다. */
  const grounded = groundedSuggestionIds(
    suggestions.map((s) => ({ id: s.id, itemIds: s.fromItemIds })),
    input,
  );
  const ordered = groundedFirst(suggestions, grounded);

  return (
    <FoldedGrid
      items={ordered}
      isPicked={(id) => !!picks[id]}
      first={grounded}
      renderCard={(s, onExpandChange) => (
        <ProjectCard
          steps={s.steps}
          evidenceIds={s.evidenceIds}
          evidence={evidence}
          picked={!!picks[s.id]}
          onPick={(next) => {
            pickCard(scope, s.id, s.to, s.steps, next);
            track("card_picked", {
              card_id: s.id,
              group: "deepen",
              picked: next,
            });
          }}
          onExpandChange={onExpandChange}
        >
          <CardHead from={s.from} title={s.to} />
        </ProjectCard>
      )}
    />
  );
}
