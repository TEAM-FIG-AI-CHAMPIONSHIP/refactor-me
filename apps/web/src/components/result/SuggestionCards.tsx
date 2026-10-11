"use client";

import { useId, useState } from "react";
import type { Analysis, Evidence } from "@/types/data";
import { ChevronDownIcon, ExternalIcon } from "@/components/ui/icons";
import { CheckMark } from "@/components/ui/CheckMark";
import { cardStyle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { cn } from "@/lib/cn";
import {
  countPickedIn,
  isPicked,
  togglePick,
  usePicks,
  type Picks,
} from "@/lib/suggestion-picks";
import { foldView } from "@/lib/suggestion-fold";
import type { Scope } from "@/lib/picks-scope";
import { useExperience } from "@/lib/experience-store";
import { groundedFirst, groundedSuggestionIds } from "@/lib/personalize";
import { IssueButton } from "@/components/result/IssueButton";

/**
 * 카드 맨 윗줄.
 *
 * 어느 영역에서 나온 제안인지를 제목보다 먼저 둡니다. 본문 아래에 있으면
 * 세 줄을 읽고 나서야 분류를 알게 되어, 훑어보는 사람에게는 보이지 않습니다.
 *
 * 위쪽 영역 목록과 같은 칩 모양을 씁니다. 형태가 같아야 "저 영역에서 나온
 * 제안" 이라는 연결이 색 없이도 읽힙니다.
 */
function CardMeta({
  domain,
  juniorDemand,
}: {
  domain?: string;
  juniorDemand?: boolean;
}) {
  if (!domain && !juniorDemand) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {domain && <Chip>{domain}</Chip>}
    </div>
  );
}

/**
 * 이미 만든 것 → 갈 곳.
 *
 * 기호도 라벨도 쓰지 않습니다. 출발점 문장이 "…만들었다면" 으로 끝나 스스로
 * 조건이라고 말하고 있어서, 앞에 라벨을 붙이면 같은 말을 두 번 합니다.
 * 화살표도 마찬가지로 제목 첫 글자를 밀어낼 뿐 새로 말해 주는 것이 없습니다.
 *
 * 관계는 명도와 크기로 말합니다 — 조건은 작고 흐리게, 갈 곳은 크고 진하게.
 */
function FromTo({ from, to }: { from: string; to: string }) {
  return (
    <div className="flex flex-col gap-1">
      <p className="text-caption text-ink-muted">{from}</p>
      <h3 className="text-h3 font-semibold text-pretty">{to}</h3>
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
      {/* 줄 사이를 넉넉히 둡니다. 한 줄이 두 줄로 접히는 일이 많아서, 간격이
          줄높이보다 작으면 어디서 다음 항목이 시작하는지 흐려집니다. */}
      <ul className="flex flex-col gap-4">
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

/* 서버에서 넘어오는 값은 평범한 객체여야 합니다. 이 파일이 클라이언트
   컴포넌트라 Map 이나 함수는 경계를 넘지 못합니다. */
function EvidenceLinks({
  ids,
  evidence,
}: {
  ids: string[];
  evidence: Record<string, Evidence>;
}) {
  const items = ids.map((id) => evidence[id]).filter((e): e is Evidence => !!e);
  if (items.length === 0) return null;

  const blogCount = items.filter((item) => item.source === "blog").length;

  return (
    /* 바닥에 붙이는 일은 `CardFooter` 가 합니다 — 근거 줄만 내려가면 그 위
       이슈 줄이 `steps` 뒤에 그대로 남아 카드마다 높이가 어긋납니다.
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
      <ul className="mt-2 flex flex-col gap-1.5">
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
    </details>
  );
}

/**
 * 카드 하나를 GitHub 이슈로 넘기는 줄.
 *
 * md 는 붙여 넣을 곳을 사용자가 정해야 해서 행동 직전에서 멈춥니다. 여기
 * 하나를 두면 "체크 → 복사 → 그래서 어디에?" 가 한 번에 끝납니다. 담기
 * 바구니를 건드리지 않으므로 체크 상태와 무관하게 언제나 누를 수 있습니다.
 */
export type Source = { companyName: string; jobName: string; url?: string };

/**
 * 카드 바닥. 이슈 줄과 근거 줄이 여기 함께 앉습니다.
 *
 * 카드가 격자에 들어가면 같은 줄끼리 높이를 맞춥니다. 그런데 `steps` 개수가
 * 카드마다 달라서, 이슈 줄을 목록 바로 뒤에 두면 옆 카드와 높이가 어긋나
 * 들뜬 것처럼 보였습니다. `mt-auto` 로 바닥에 붙여 두면 같은 줄의 카드들이
 * 같은 높이에서 같은 줄을 보여 줍니다.
 *
 * 줄은 왼쪽에서 시작합니다. 카드 안의 다른 줄(제목·해볼 것·근거)이 모두
 * 왼쪽에서 시작하는데 이것만 오른쪽에 붙으면 혼자 떨어져 보입니다.
 */
function CardFooter({
  issue,
  evidence,
}: {
  issue: React.ReactNode;
  evidence: React.ReactNode;
}) {
  return (
    <div className="mt-auto flex flex-col gap-3">
      {issue}
      {evidence}
    </div>
  );
}

function CardIssue({
  title,
  from,
  steps,
  evidenceIds,
  evidence,
  source,
  catalogVersion,
}: {
  title: string;
  from?: string;
  steps: string[];
  evidenceIds: string[];
  evidence: Record<string, Evidence>;
  source: Source;
  /** 저장소는 경험 입력에 들어 있고, 카탈로그 버전이 맞아야 살아 있습니다. */
  catalogVersion: number;
}) {
  const repos = useExperience(catalogVersion)?.repos ?? [];
  return (
    <IssueButton
      repos={repos}
      draft={{
        title,
        from,
        steps,
        evidence: evidenceIds
          .map((id) => evidence[id])
          .filter((e): e is Evidence => !!e)
          .map((e) => ({ title: e.title, url: e.url })),
        source,
      }}
    />
  );
}

/** 카드 바깥틀. 두 무리가 같은 골격을 씁니다. */
function SuggestionCard({
  picked,
  children,
}: {
  picked: boolean;
  children: React.ReactNode;
}) {
  return (
    <article
      className={cardStyle("static", {
        className: cn(
          "flex h-full flex-col gap-3.5 p-5 transition-colors sm:p-6",
          /* 하나라도 담기면 테두리만 바꿉니다. 바탕까지 칠하면 카드가 여러 장
             담겼을 때 화면 절반이 물들어 무엇이 제목인지 흐려집니다. */
          picked && "border-accent",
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
  renderCard: (item: T) => React.ReactNode;
}) {
  const listId = useId();
  const [open, setOpen] = useState(false);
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
        {visible.map((item) => (
          <li key={item.id}>{renderCard(item)}</li>
        ))}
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
  domainLabels,
  catalogVersion,
  source,
}: {
  scope: Scope;
  suggestions: Analysis["suggestions"]["new"];
  evidence: Record<string, Evidence>;
  domainLabels: Record<string, string>;
  catalogVersion: number;
  source: Source;
}) {
  const picks = usePicks(scope);

  return (
    <FoldedGrid
      items={suggestions}
      picks={picks}
      renderCard={(s) => (
        <SuggestionCard picked={!!picks[s.id]}>
          <CardMeta
            domain={domainLabels[s.domainId]}
            juniorDemand={s.juniorDemand}
          />
          <h3 className="text-h3 font-semibold text-pretty">{s.title}</h3>
          <StepList scope={scope} id={s.id} title={s.title} steps={s.steps} />
          <CardFooter
            issue={
              <CardIssue
                title={s.title}
                steps={s.steps}
                evidenceIds={s.evidenceIds}
                evidence={evidence}
                source={source}
                catalogVersion={catalogVersion}
              />
            }
            evidence={<EvidenceLinks ids={s.evidenceIds} evidence={evidence} />}
          />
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
  domainLabels,
  catalogVersion,
  source,
}: {
  scope: Scope;
  suggestions: Analysis["suggestions"]["deepen"];
  evidence: Record<string, Evidence>;
  domainLabels: Record<string, string>;
  catalogVersion: number;
  source: Source;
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
          <CardMeta
            domain={domainLabels[s.domainId]}
            juniorDemand={s.juniorDemand}
          />
          <FromTo from={s.from} to={s.to} />
          <StepList scope={scope} id={s.id} title={s.to} steps={s.steps} />
          <CardFooter
            issue={
              <CardIssue
                title={s.to}
                from={s.from}
                steps={s.steps}
                evidenceIds={s.evidenceIds}
                evidence={evidence}
                source={source}
                catalogVersion={catalogVersion}
              />
            }
            evidence={<EvidenceLinks ids={s.evidenceIds} evidence={evidence} />}
          />
        </SuggestionCard>
      )}
    />
  );
}
