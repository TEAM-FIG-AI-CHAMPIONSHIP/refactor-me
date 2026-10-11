"use client";

import { useId, useState } from "react";
import type { Analysis, Evidence } from "@/types/data";
import { ChevronDownIcon, ExternalIcon, StarIcon } from "@/components/ui/icons";
import { CheckMark } from "@/components/ui/CheckMark";
import { cardStyle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import {
  countPickedIn,
  isPicked,
  pickCard,
  togglePick,
  usePicks,
  type Picks,
} from "@/lib/suggestion-picks";
import { foldView } from "@/lib/suggestion-fold";
import type { Scope } from "@/lib/picks-scope";
import { useExperience } from "@/lib/experience-store";
import { groundedFirst, groundedSuggestionIds } from "@/lib/personalize";

/**
 * 이미 만든 것 → 갈 곳.
 *
 * 기호도 라벨도 쓰지 않습니다. 출발점 문장이 "…만들었다면" 으로 끝나 스스로
 * 조건이라고 말하고 있어서, 앞에 라벨을 붙이면 같은 말을 두 번 합니다.
 * 화살표도 마찬가지로 제목 첫 글자를 밀어낼 뿐 새로 말해 주는 것이 없습니다.
 *
 * 관계는 명도와 크기로 말합니다 — 조건은 작고 흐리게, 갈 곳은 크고 진하게.
 * 갈 곳은 새 프로젝트 카드의 제목과 같은 크기(`text-h2`)입니다(#298).
 */
function FromTo({ from, to }: { from: string; to: string }) {
  return (
    <div className="flex flex-col gap-1">
      <p className="text-caption text-ink-muted">{from}</p>
      <h3 className="text-h2 font-semibold text-pretty">{to}</h3>
    </div>
  );
}

/**
 * 해볼 것 목록.
 *
 * 체크는 담아 두는 것이지 완료 표시가 아닙니다. 그래서 고른 줄에 취소선을
 * 긋지 않습니다 — 취소선은 "끝냈다" 는 뜻이라, 이제 막 하기로 한 일에
 * 그으면 반대로 읽힙니다.
 *
 * 목록 위에 머리 줄을 둡니다. 체크박스만 늘어서 있으면 읽는 목록인지 고르는
 * 목록인지가 눌러 봐야 드러났습니다(#253). 왼쪽은 무엇을 고르는지, 오른쪽은
 * 이 카드에서 몇 개를 골랐는지입니다. 수는 체크하는 즉시 바뀝니다.
 */
function StepList({
  scope,
  id,
  title,
  steps,
}: {
  scope: Scope;
  id: string;
  title: string;
  steps: string[];
}) {
  const picks = usePicks(scope);
  const prefix = useId();
  const labelId = `${prefix}-label`;
  const count = countPickedIn(picks, id, steps);

  return (
    /* 제목과의 거리(카드 `gap-3.5` + `mt-2.5` = 24px)를 라벨과 목록 사이(12px)의
       두 배로 둡니다. 둘이 비슷하면 라벨이 제목에 붙은 설명인지 목록의 머리인지
       갈리지 않습니다. */
    <div
      role="group"
      aria-labelledby={labelId}
      className="mt-2.5 flex flex-col gap-3"
    >
      {/* 줄바꿈을 허락합니다 — 좁은 화면에서 개수가 아래 줄로 내려가도 가로로
          넘치지 않게 합니다. 수는 고정폭입니다(`/me` 단계 머리와 같은 규칙). */}
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <p id={labelId} className="text-caption text-ink-soft">
          해볼 것 고르기
        </p>
        {/* 화면에는 수만 둡니다. 옆 라벨이 무엇을 세는지 말하고 있어서
            "골랐어요" 를 붙이면 글만 늘어납니다. 스크린리더는 라벨과 떨어져
            수만 듣게 되므로 "골랐어요" 를 숨겨 둔 채 함께 읽힙니다.

            `aria-atomic` 이 없으면 바뀐 숫자 노드 하나("2")만 읽혀서 무엇의
            수인지 들리지 않습니다. 0일 때도 `ink-soft` 입니다 — `ink-muted` 는
            라이트에서 3.99:1 이라 기준(4.5:1)에 못 미칩니다. */}
        <p
          aria-live="polite"
          aria-atomic="true"
          className={cn(
            "font-mono text-meta tabular-nums",
            count > 0 ? "text-ink" : "text-ink-soft",
          )}
        >
          {count}/{steps.length}
          <span className="sr-only"> 골랐어요</span>
        </p>
      </div>
      {/* 할 일은 카드 제목과 위계가 갈리게 둡니다(#298). 비슷한 무게면 체크
          줄이 제목과 같은 층으로 읽혀 카드가 무엇을 하자는 건지 묻힙니다.
          그래서 제목을 키우고(`text-h2`) 줄 사이를 좁혀 목록을 한 덩어리로
          묶습니다. 글자 크기 · 색은 그대로입니다 — 13px 로 줄이면 체크 네모가
          첫 줄 가운데(`CheckMark` 의 14px 기준)에서 어긋나고, `ink-muted` 는
          글자 대비 기준(4.5:1)에 못 미칩니다. 간격은 한 줄이 두 줄로 접혀도
          다음 항목이 어디서 시작하는지 갈리는 만큼은 남깁니다. */}
      <ul className="flex flex-col gap-2.5">
        {steps.map((step, index) => {
          const inputId = `${prefix}-${index}`;
          const checked = isPicked(picks, id, step);
          return (
            <li key={step} className="flex items-start gap-2.5">
              {/* `peer` 를 답니다. 입력이 `sr-only` 라 전역 `:focus-visible`
                  윤곽선이 잘린 1px 상자에 그려져 보이지 않습니다 — Tab 으로
                  왔을 때는 옆 label 에 윤곽선을 대신 그립니다. */}
              <input
                id={inputId}
                type="checkbox"
                checked={checked}
                onChange={(event) =>
                  togglePick(scope, id, title, step, event.target.checked)
                }
                className="peer sr-only"
              />
              {/* 체크 표시는 `CheckMark` 한 곳에서 정합니다. 경험 입력의
                  카탈로그 카드·확인 칸과 같은 모양이어야 합니다 — 한 사람이 세
                  화면을 지나가는데 고르는 방식이 다르게 보이면 안 됩니다.
                  `group` 은 hover 가 눌리는 영역에서만 켜지도록 label 에 답니다. */}
              <label
                htmlFor={inputId}
                /* 글자도 함께 반응합니다. 네모 테두리만 바뀌면 움직인 티가 덜
                   납니다.

                   먹색입니다 — 이 제품의 약속은 옮겨 가는 것(링크·새 탭)만
                   강조색이고, 제자리에서 켜고 끄는 것은 먹색입니다. 체크는
                   옮겨 가지 않습니다. */
                className="group flex cursor-pointer items-start gap-2.5 rounded-[2px] text-body-sm text-ink-soft transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent hover:text-ink"
              >
                <CheckMark checked={checked} placement="inline" />
                <span className={cn(checked && "text-ink")}>{step}</span>
              </label>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/**
 * 카드 머리 — 누르면 카드 하나가 통째로 담깁니다(새 프로젝트 아이디어).
 *
 * 새 프로젝트는 구현 목표 일부만 골라 하는 것이 아니라 한 프로젝트로 해 보는
 * 것이라, 체크를 카드에 하나만 둡니다. 담으면 목표 전부가 내보내기에 들어갑니다
 * (`pickCard`). 목표는 그 아래 `StepsToggle` 안에서 읽기만 합니다.
 *
 * 표시는 체크 네모가 아니라 **별**입니다. 네모는 할 일 줄을 고르던 표시라,
 * 카드에도 네모를 두면 같은 종류의 선택처럼 읽힙니다. 별은 "이 프로젝트를
 * 담아 둔다" 는 뜻이고, 담으면 채워진 강조색, 안 담으면 `ink-soft` 선입니다.
 * 담은 카드는 카드 전체가 고른 상태(`cardStyle` 의 `selected`)로 바뀝니다.
 *
 * 마우스로는 카드 어디를 눌러도 담깁니다(`SuggestionCard` 의 `onSelect`). 이
 * label 은 키보드 · 스크린리더를 위한 것입니다 — Tab 이 숨긴 체크박스에 닿고,
 * 이름은 영역과 제목으로 읽힙니다. 카드 전체를 label 로 감싸지 않는 것은 그
 * 안의 접기 줄 · 근거 링크까지 label 이 되어 버리기 때문입니다. 별은 카드
 * 오른쪽 위라, 머리에 `pr-10` 으로 자리를 비워 둡니다 — 경험 입력의 체크박스
 * 카드와 같은 자리입니다.
 */
function CardPick({
  scope,
  id,
  title,
  steps,
  picked,
  children,
}: {
  scope: Scope;
  id: string;
  title: string;
  steps: string[];
  picked: boolean;
  children: React.ReactNode;
}) {
  const inputId = useId();
  return (
    <>
      {/* `peer` 를 답니다. 입력이 `sr-only` 라 Tab 으로 왔을 때 윤곽선을 옆
          label 에 대신 그립니다(`StepList` 와 같은 방식). */}
      <input
        id={inputId}
        type="checkbox"
        checked={picked}
        onChange={(event) =>
          pickCard(scope, id, title, steps, event.target.checked)
        }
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
 * 두고, 글자 크기·색은 체크가 있던 목록과 같습니다(`ink-soft` — `ink-muted` 는
 * 글자 대비 기준 4.5:1 미달).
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

/* 서버에서 넘어오는 값은 평범한 객체여야 합니다. 이 파일이 클라이언트
   컴포넌트라 Map 이나 함수는 경계를 넘지 못합니다. */
function EvidenceLinks({
  ids,
  evidence,
}: {
  ids: string[];
  evidence: Record<string, Evidence>;
}) {
  const items = evidenceOf(ids, evidence);
  if (items.length === 0) return null;

  const blogCount = items.filter((item) => item.source === "blog").length;

  return (
    /* 바닥에 붙이는 일은 `CardFooter` 가 합니다.
       한글 문장은 고딕, 수만 고정폭입니다. 제안 근거에는 채용 공고가
       붙지 않아 `/me` 와 같은 말로 셉니다. */
    <details className="group/ev border-t border-line pt-3">
      <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 text-caption text-ink-muted transition-colors hover:text-ink">
        이 회사 블로그 글
        <span className="font-mono text-meta tabular-nums">{blogCount}</span>
        편
        <ChevronDownIcon
          size={13}
          className="transition-transform group-open/ev:rotate-180"
        />
      </summary>
      <EvidenceList items={items} className="mt-2" />
    </details>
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
            className="inline-flex items-start gap-1.5 text-caption"
          >
            {e.title}
            <ExternalIcon
              size={12}
              strokeWidth={1.5}
              className="mt-1 shrink-0"
            />
          </a>
        </li>
      ))}
    </ul>
  );
}

/**
 * 새 프로젝트 카드의 근거 글 — 접지 않고 늘 보입니다.
 *
 * 카드를 훑을 때 "정말 이 회사 이야기인가" 를 바로 확인할 수 있어야 제안을
 * 믿고 고릅니다. 근거는 한두 편이라 늘 보여도 카드가 무거워지지 않습니다.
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
  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-caption text-ink-soft">이 회사 블로그 글</p>
      <EvidenceList items={items} />
    </div>
  );
}

/**
 * 새 프로젝트 카드의 구현 목표 — 이것만 접습니다.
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
      <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 text-caption text-ink-soft transition-colors hover:text-ink">
        <span>
          구현 목표{" "}
          <span className="font-mono text-meta tabular-nums">
            {steps.length}
          </span>
          개
        </span>
        <ChevronDownIcon
          size={13}
          className="transition-transform group-open/pd:rotate-180"
        />
      </summary>
      <div className="mt-3">
        <StepOutline steps={steps} />
      </div>
    </details>
  );
}

/**
 * 카드 바닥. 근거 줄이 여기 앉습니다.
 *
 * 카드가 격자에 들어가면 같은 줄끼리 높이를 맞춥니다. 그런데 `steps` 개수가
 * 카드마다 달라서, 근거 줄을 목록 바로 뒤에 두면 옆 카드와 높이가 어긋나
 * 들뜬 것처럼 보였습니다. `mt-auto` 로 바닥에 붙여 두면 같은 줄의 카드들이
 * 같은 높이에서 같은 줄을 보여 줍니다.
 */
function CardFooter({ evidence }: { evidence: React.ReactNode }) {
  return <div className="mt-auto flex flex-col gap-3">{evidence}</div>;
}

/** 카드 바깥틀. 두 무리가 같은 골격을 씁니다. */
function SuggestionCard({
  picked,
  selected = false,
  onSelect,
  children,
}: {
  picked: boolean;
  /** 카드를 통째로 담았을 때 — 새 프로젝트 아이디어. 고른 카드 모양 그대로입니다. */
  selected?: boolean;
  /**
   * 카드 어디를 눌러도 담기/빼기 — 새 프로젝트 아이디어. 주면 고르는 카드
   * (`action`)라 hover 에 테두리가 반응합니다.
   *
   * 카드 안에서 따로 눌리는 것(접기 줄, 근거 링크, 담기 label)은 건너뜁니다 —
   * 근거를 펼치려다 담기가 뒤집히면 안 되고, label 은 스스로 체크를 뒤집어서
   * 여기서 한 번 더 뒤집으면 제자리입니다. 글자를 끌어 고른 뒤 손을 뗄 때도
   * 건너뜁니다 — 할 일 한 줄을 복사하려다 담기가 바뀌면 안 됩니다.
   */
  onSelect?: () => void;
  children: React.ReactNode;
}) {
  return (
    <article
      onClick={
        onSelect &&
        ((event) => {
          const target = event.target as Element;
          if (target.closest("a, summary, label, input")) return;
          if (window.getSelection()?.toString()) return;
          onSelect();
        })
      }
      className={cardStyle(onSelect ? "action" : "static", {
        selected,
        className: cn(
          "relative flex h-full flex-col gap-3.5 p-5 transition-colors sm:p-6",
          onSelect && "group cursor-pointer",
          /* 하나라도 담기면 테두리만 바꿉니다. 바탕까지 칠하면 카드가 여러 장
             담겼을 때 화면 절반이 물들어 무엇이 제목인지 흐려집니다. */
          picked && !selected && "border-accent",
        ),
      })}
    >
      {children}
    </article>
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
 * 토글은 테두리가 있는 버튼입니다. 묶음 전체를 여닫는 컨트롤이라 본문 글자
 * 사이의 맨 글자 토글(근거 펼치기)과 무게가 다릅니다. 수에는 무엇을 센 것인지
 * 붙입니다 — `프로젝트 2개`(design-system).
 *
 * 같은 줄의 카드는 높이를 맞춥니다. 카드 바닥 줄(`mt-auto`)이 제목 줄 수와
 * 상관없이 옆 카드와 같은 높이에 놓입니다. 다만 카드 안을 펼치면(`expanded`)
 * 그 옆 카드는 맞추지 않고 제 높이로 둡니다 — 맞추면 옆 카드가 같이 길어져
 * 속이 빈 칸이 됩니다. 2열은 넓은 화면에서만이라 그때만 적용합니다.
 */
function FoldedGrid<T extends { id: string; domainId: string }>({
  items,
  picks,
  first,
  renderCard,
}: {
  items: T[];
  picks: Picks;
  /** 먼저 고를 카드 — 심화 묶음의 경험과 맞는 카드 */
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
    .filter((item) => picks[item.id])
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
        <Button
          variant="secondary"
          aria-expanded={open}
          aria-controls={listId}
          onClick={() => {
            if (open) setKeep(new Set(pickedIds));
            setOpen(!open);
          }}
          className="self-start"
        >
          {open ? (
            "접기"
          ) : (
            <span>
              프로젝트{" "}
              <span className="font-mono tabular-nums">{hiddenCount}</span>개 더
              보기
            </span>
          )}
          <ChevronDownIcon
            size={14}
            className={cn("transition-transform", open && "rotate-180")}
          />
        </Button>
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
      picks={picks}
      renderCard={(s, onExpandChange) => (
        <SuggestionCard
          picked={!!picks[s.id]}
          selected={!!picks[s.id]}
          onSelect={() => pickCard(scope, s.id, s.title, s.steps, !picks[s.id])}
        >
          <CardPick
            scope={scope}
            id={s.id}
            title={s.title}
            steps={s.steps}
            picked={!!picks[s.id]}
          >
            <h3 className="text-h2 font-semibold text-pretty">{s.title}</h3>
          </CardPick>
          <ProjectEvidence ids={s.evidenceIds} evidence={evidence} />
          <StepsToggle steps={s.steps} onExpandChange={onExpandChange} />
        </SuggestionCard>
      )}
    />
  );
}

/**
 * 이미 만든 것을 발전시킬 것 — A를 만들었다면 → B.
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
      picks={picks}
      first={grounded}
      renderCard={(s) => (
        <SuggestionCard picked={!!picks[s.id]}>
          <FromTo from={s.from} to={s.to} />
          <StepList scope={scope} id={s.id} title={s.to} steps={s.steps} />
          <CardFooter
            evidence={<EvidenceLinks ids={s.evidenceIds} evidence={evidence} />}
          />
        </SuggestionCard>
      )}
    />
  );
}
