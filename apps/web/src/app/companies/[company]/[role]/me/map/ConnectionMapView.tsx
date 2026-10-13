"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { useExperience } from "@/lib/experience-store";
import { beginMatchFlow } from "@/lib/match-flow-store";
import {
  connectionMap,
  focusPath,
  type MapFocus,
  type MapInputEvidence,
  type MapInputProject,
} from "@/lib/connection-map";
import { cn } from "@/lib/cn";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Empty } from "@/components/ui/state/Empty";
import { TerminalWindow } from "@/components/ui/TerminalWindow";
import {
  ArrowRightIcon,
  CheckIcon,
  ExternalIcon,
  PlusIcon,
} from "@/components/ui/icons";

/**
 * 연결 지도 본체.
 *
 * ── 네 단계 ────────────────────────────────────────────────────────────
 *
 *   1 회사가 겪은 문제      근거 글만
 *   2 내 경험이 닿는 곳     + 가진 경험, 문제와 잇는 실선
 *   3 아직 비어 있는 경험   + 안 해 본 경험, 점선
 *   4 빈칸을 채우는 프로젝트 + 프로젝트
 *
 * 아직 안 연 노드도 자리는 차지합니다(투명). 열 때마다 자리가 바뀌면 선이
 * 튀고, 이미 본 노드가 움직여 무엇이 새로 나왔는지 놓칩니다.
 *
 * ── 선 ──────────────────────────────────────────────────────────────────
 *
 * 넓은 화면에서만 그립니다. 좁은 화면은 세 열이 위아래로 쌓여 선이 화면
 * 밖까지 이어지므로, 대신 노드를 누르면 길에 든 노드만 진하게 남깁니다.
 * 선 좌표는 노드 자리를 재서 정하고, 창 크기가 바뀌면 다시 잽니다.
 */

const STEPS = [
  {
    title: "회사가 겪은 문제",
    body: (n: Counts) =>
      `${n.company}의 ${n.sources}에서 찾은 문제 ${n.problems}개예요.`,
  },
  {
    title: "내 경험이 닿는 곳",
    body: (n: Counts) =>
      n.have > 0
        ? `고른 경험 중 ${n.have}개가 이 문제들과 이어져요.`
        : "고른 경험 중 이 문제들과 바로 이어지는 것은 아직 없어요.",
  },
  {
    title: "아직 비어 있는 경험",
    body: (n: Counts) =>
      `이 문제들을 풀려면 필요한데 아직 안 해 본 경험이 ${n.missing}개 있어요.`,
  },
  {
    title: "빈칸을 채우는 프로젝트",
    body: (n: Counts) =>
      `그 빈칸을 채우며 회사 문제를 직접 풀어 보는 프로젝트 ${n.projects}개예요.`,
  },
] as const;

type Counts = {
  company: string;
  /** 문제가 나온 곳. 있는 출처만 적습니다. */
  sources: string;
  problems: number;
  have: number;
  missing: number;
  projects: number;
};

type Line = { key: string; d: string; dashed: boolean; have: boolean };

export function ConnectionMapView({
  companyName,
  role,
  catalogVersion,
  projects,
  evidence,
  itemLabels,
  candidateItemIds,
  experienceHref,
}: {
  companyName: string;
  role: string;
  catalogVersion: number;
  projects: MapInputProject[];
  evidence: MapInputEvidence[];
  itemLabels: Record<string, string>;
  candidateItemIds: string[];
  experienceHref: string;
}) {
  const input = useExperience(catalogVersion);
  const [step, setStep] = useState(1);
  const [focus, setFocus] = useState<MapFocus | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const boardRef = useRef<HTMLDivElement>(null);
  const nodeRefs = useRef(new Map<string, HTMLElement>());

  const map = connectionMap({
    projects,
    evidence,
    chosen: input?.itemIds ?? [],
    candidateItemIds,
  });
  const label = (id: string) => itemLabels[id] ?? id;
  const haveItems = map.items.filter((item) => item.have);
  const counts: Counts = {
    company: companyName,
    sources: [
      map.problems.some((p) => p.source === "blog") && "기술 블로그",
      map.problems.some((p) => p.source === "job") && "채용 공고",
    ]
      .filter(Boolean)
      .join("와 "),
    problems: map.problems.length,
    have: haveItems.length,
    missing: map.items.length - haveItems.length,
    projects: map.projects.length,
  };

  /* 선 좌표. 노드 자리는 단계와 상관없이 그대로라 크기가 바뀔 때만 잽니다. */
  const edgeKey = map.problemItem
    .concat(map.itemProject)
    .map((e) => `${e.from}>${e.to}`)
    .join(",");
  const haveKey = haveItems.map((item) => item.id).join(",");
  /* 경험은 하이드레이션 뒤에 읽혀 그때 지도가 처음 그려집니다. */
  const ready = (input?.itemIds.length ?? 0) > 0;
  useLayoutEffect(() => {
    const board = boardRef.current;
    if (!board) return;
    const have = new Set(haveKey.split(","));
    const measure = () => {
      const origin = board.getBoundingClientRect();
      const at = (key: string, side: "left" | "right") => {
        const rect = nodeRefs.current.get(key)?.getBoundingClientRect();
        if (!rect) return null;
        return {
          x: (side === "left" ? rect.left : rect.right) - origin.left,
          y: rect.top + rect.height / 2 - origin.top,
        };
      };
      const curve = (fromKey: string, toKey: string) => {
        const a = at(fromKey, "right");
        const b = at(toKey, "left");
        if (!a || !b) return null;
        const dx = (b.x - a.x) / 2;
        return `M ${a.x} ${a.y} C ${a.x + dx} ${a.y}, ${b.x - dx} ${b.y}, ${b.x} ${b.y}`;
      };
      const next: Line[] = [];
      for (const pair of edgeKey.split(",")) {
        if (!pair) continue;
        const [from, to] = pair.split(">");
        const fromProblem = nodeRefs.current.has(`problem:${from}`);
        const d = fromProblem
          ? curve(`problem:${from}`, `item:${to}`)
          : curve(`item:${from}`, `project:${to}`);
        if (!d) continue;
        const itemId = fromProblem ? to : from;
        next.push({
          key: pair,
          d,
          dashed: !have.has(itemId),
          have: have.has(itemId),
        });
      }
      setLines(next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(board);
    return () => observer.disconnect();
  }, [edgeKey, haveKey, ready]);

  if (!input || input.itemIds.length === 0) {
    return (
      <div className="flex max-w-3xl flex-col gap-4">
        <Empty
          title="아직 고른 경험이 없어요"
          description="경험을 알려주면 이 회사의 문제와 내 경험이 어디서 만나는지 그려 드려요."
        />
        <ButtonLink
          href={experienceHref}
          className="self-start"
          onClick={() =>
            beginMatchFlow(
              role,
              window.location.pathname + window.location.search,
            )
          }
        >
          경험 고르러 가기
          <ArrowRightIcon size={16} />
        </ButtonLink>
      </div>
    );
  }

  const exploring = step === STEPS.length;
  const path = focus && exploring ? focusPath(map, focus) : null;

  /* 노드가 지금 단계에 열렸는지. */
  const shown = {
    problem: () => step >= 1,
    item: (have: boolean) => (have ? step >= 2 : step >= 3),
    project: () => step >= 4,
  };
  const lineShown = (line: Line) => {
    const toProject = map.itemProject.some(
      (e) => `${e.from}>${e.to}` === line.key,
    );
    if (toProject) return step >= 4;
    return line.have ? step >= 2 : step >= 3;
  };

  const ref = (key: string) => (el: HTMLElement | null) => {
    if (el) nodeRefs.current.set(key, el);
    else nodeRefs.current.delete(key);
  };
  const dim = (key: string) => path !== null && !path.nodes.has(key);
  const select = (next: MapFocus) => {
    if (!exploring) return;
    setFocus(
      focus && focus.kind === next.kind && focus.id === next.id ? null : next,
    );
  };
  const isFocused = (kind: MapFocus["kind"], id: string) =>
    focus?.kind === kind && focus.id === id;

  const nodeBase =
    "w-full cursor-pointer rounded-card border text-left transition-[opacity,border-color,background-color] duration-300 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

  return (
    <div
      className="flex flex-col gap-6"
      onKeyDown={(event) => {
        if (event.key === "Escape") setFocus(null);
      }}
    >
      <StoryBar
        step={step}
        counts={counts}
        onNext={() => setStep(Math.min(step + 1, STEPS.length))}
        onRestart={() => {
          setFocus(null);
          setStep(1);
        }}
        onSkip={() => setStep(STEPS.length)}
        focusNote={
          path && focus ? describeFocus(map, focus, path, label) : undefined
        }
        onClearFocus={() => setFocus(null)}
      />

      <TerminalWindow
        title={`refactor map --me`}
        bodyClassName="bg-paper p-4 font-sans sm:p-6"
      >
        <div ref={boardRef} className="relative">
          {/* 선. 노드 아래 깔고, 누를 수 없습니다. */}
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 hidden h-full w-full overflow-visible lg:block"
          >
            {lines.map((line) => {
              const lit = path?.edges.has(line.key) ?? false;
              const visible = lineShown(line);
              return (
                <path
                  key={line.key}
                  d={line.d}
                  fill="none"
                  strokeWidth={lit ? 2 : 1.25}
                  strokeDasharray={line.dashed ? "4 4" : undefined}
                  className={cn(
                    "transition-opacity duration-500 motion-reduce:transition-none",
                    lit || (line.have && !path)
                      ? "stroke-accent"
                      : "stroke-ink-muted",
                    !visible
                      ? "opacity-0"
                      : path
                        ? lit
                          ? "opacity-100"
                          : "opacity-10"
                        : line.have
                          ? "opacity-70"
                          : "opacity-40",
                  )}
                />
              );
            })}
          </svg>

          <div className="relative grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.75fr)_minmax(0,1fr)] lg:gap-x-20">
            <Column title="회사가 겪은 문제" count={map.problems.length}>
              {map.problems.map((problem) => {
                const key = `problem:${problem.id}`;
                return (
                  <li
                    key={key}
                    ref={ref(key)}
                    className={cn(
                      "relative transition-opacity duration-300 motion-reduce:transition-none",
                      !shown.problem() && "invisible opacity-0",
                      dim(key) && "opacity-30",
                    )}
                  >
                    <button
                      type="button"
                      aria-pressed={isFocused("problem", problem.id)}
                      disabled={!exploring}
                      onClick={() =>
                        select({ kind: "problem", id: problem.id })
                      }
                      className={cn(
                        nodeBase,
                        "flex flex-col gap-1 py-3 pr-10 pl-4 disabled:cursor-default",
                        isFocused("problem", problem.id)
                          ? "border-accent bg-accent-tint"
                          : "border-line-strong bg-surface enabled:hover:border-accent",
                      )}
                    >
                      <span className="font-mono text-meta text-ink-muted uppercase">
                        {problem.source === "blog"
                          ? "기술 블로그"
                          : "채용 공고"}
                      </span>
                      <span className="text-body-sm font-medium break-keep text-pretty text-ink">
                        {problem.title}
                      </span>
                    </button>
                    <a
                      href={problem.url}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`${problem.title} 원문 열기`}
                      className="absolute top-2.5 right-2.5 inline-flex size-7 items-center justify-center rounded-btn text-ink-soft transition-colors hover:bg-sunken hover:text-accent"
                    >
                      <ExternalIcon size={13} />
                    </a>
                  </li>
                );
              })}
            </Column>

            <Column title="필요한 경험" count={map.items.length}>
              {map.items.map((item) => {
                const key = `item:${item.id}`;
                return (
                  <li
                    key={key}
                    ref={ref(key)}
                    className={cn(
                      "transition-opacity duration-500 motion-reduce:transition-none",
                      !shown.item(item.have) && "invisible opacity-0",
                      dim(key) && "opacity-30",
                    )}
                  >
                    <button
                      type="button"
                      aria-pressed={isFocused("item", item.id)}
                      disabled={!exploring}
                      onClick={() => select({ kind: "item", id: item.id })}
                      className={cn(
                        nodeBase,
                        "flex items-center gap-2 px-3 py-2.5 disabled:cursor-default",
                        item.have
                          ? "border-accent"
                          : "border-dashed border-ink-muted",
                        isFocused("item", item.id)
                          ? "bg-accent-tint"
                          : item.have
                            ? "bg-accent-tint/60 enabled:hover:bg-accent-tint"
                            : "bg-surface enabled:hover:border-accent",
                      )}
                    >
                      {item.have ? (
                        <CheckIcon size={14} className="shrink-0 text-accent" />
                      ) : (
                        <PlusIcon
                          size={14}
                          className="shrink-0 text-ink-soft"
                        />
                      )}
                      <span
                        className={cn(
                          "min-w-0 grow text-body-sm break-keep",
                          item.have ? "font-medium text-ink" : "text-ink-soft",
                        )}
                      >
                        {label(item.id)}
                        <span className="sr-only">
                          {item.have
                            ? " — 해 본 경험"
                            : " — 아직 비어 있는 경험"}
                        </span>
                      </span>
                      <span
                        className="shrink-0 font-mono text-caption tabular-nums text-ink-muted"
                        title={`프로젝트 ${item.projectCount}개에 들어가요`}
                      >
                        {item.projectCount}
                      </span>
                    </button>
                  </li>
                );
              })}
            </Column>

            <Column title="다음 프로젝트" count={map.projects.length}>
              {map.projects.map((project) => {
                const key = `project:${project.id}`;
                return (
                  <li
                    key={key}
                    ref={ref(key)}
                    className={cn(
                      "transition-opacity duration-500 motion-reduce:transition-none",
                      !shown.project() && "invisible opacity-0",
                      dim(key) && "opacity-30",
                    )}
                  >
                    <button
                      type="button"
                      aria-pressed={isFocused("project", project.id)}
                      disabled={!exploring}
                      onClick={() =>
                        select({ kind: "project", id: project.id })
                      }
                      className={cn(
                        nodeBase,
                        "flex flex-col gap-1 px-4 py-3 disabled:cursor-default",
                        isFocused("project", project.id)
                          ? "border-accent bg-accent-tint"
                          : "border-line-strong bg-surface enabled:hover:border-accent",
                      )}
                    >
                      <span className="text-body-sm font-semibold break-keep text-pretty text-ink">
                        {project.title}
                      </span>
                      <span className="text-caption text-ink-soft">
                        {project.gainedIds.length > 0 ? (
                          <>
                            <PlusIcon
                              size={11}
                              className="mr-1 inline-block align-[-0.1em]"
                            />
                            {project.gainedIds.map(label).join(" · ")}
                          </>
                        ) : (
                          "지금 경험으로 바로 시작"
                        )}
                      </span>
                    </button>
                  </li>
                );
              })}
            </Column>
          </div>
        </div>
      </TerminalWindow>
    </div>
  );
}

function Column({
  title,
  count,
  children,
}: {
  title: string;
  count: number;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="flex items-baseline gap-2 text-body-sm font-medium text-ink-soft">
        {title}
        <span className="font-mono text-caption tabular-nums text-ink-muted">
          {count}
        </span>
      </h2>
      {/* 세 열의 높이가 달라 가운데로 모읍니다. 위로 붙이면 짧은 열에서 나가는
          선이 모두 위로 몰려 기울어집니다. */}
      <ul className="flex grow flex-col justify-center gap-2">{children}</ul>
    </section>
  );
}

function StoryBar({
  step,
  counts,
  onNext,
  onRestart,
  onSkip,
  focusNote,
  onClearFocus,
}: {
  step: number;
  counts: Counts;
  onNext: () => void;
  onRestart: () => void;
  onSkip: () => void;
  focusNote?: string;
  onClearFocus: () => void;
}) {
  const current = STEPS[step - 1];
  const last = step === STEPS.length;
  return (
    <div className="flex flex-col gap-4">
      <ol className="flex flex-wrap gap-x-5 gap-y-1">
        {STEPS.map((s, index) => (
          <li
            key={s.title}
            aria-current={index + 1 === step ? "step" : undefined}
            className={cn(
              "flex items-center gap-1.5 text-body-sm",
              index + 1 <= step ? "text-ink" : "text-ink-muted",
              index + 1 === step && "font-semibold",
            )}
          >
            <span
              className={cn(
                "inline-flex size-5 items-center justify-center rounded-full font-mono text-meta",
                index + 1 <= step
                  ? "bg-accent text-accent-on"
                  : "border border-line-strong",
              )}
            >
              {index + 1}
            </span>
            {s.title}
          </li>
        ))}
      </ol>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {/* 단계가 바뀔 때 스크린리더가 새 문장을 읽게 합니다. */}
        <p
          aria-live="polite"
          className="max-w-2xl text-body break-keep text-pretty text-ink"
        >
          {focusNote ??
            (last
              ? `${current.body(counts)} 노드를 눌러 길을 따라가 보세요.`
              : current.body(counts))}
        </p>
        <div className="flex shrink-0 items-center gap-2">
          {focusNote ? (
            <Button
              variant="secondary"
              className="min-h-10 px-4"
              onClick={onClearFocus}
            >
              전체 보기
            </Button>
          ) : last ? (
            <Button
              variant="secondary"
              className="min-h-10 px-4"
              onClick={onRestart}
            >
              처음부터
            </Button>
          ) : (
            <>
              <Button
                variant="ghost"
                className="min-h-10 px-3"
                onClick={onSkip}
              >
                건너뛰기
              </Button>
              <Button
                variant="primary"
                className="min-h-10 px-4"
                onClick={onNext}
              >
                다음
                <ArrowRightIcon size={14} />
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/** 고른 노드의 길을 한 문장으로. */
function describeFocus(
  map: ReturnType<typeof connectionMap>,
  focus: MapFocus,
  path: ReturnType<typeof focusPath>,
  label: (id: string) => string,
): string {
  const ids = (kind: string) =>
    [...path.nodes]
      .filter((key) => key.startsWith(`${kind}:`))
      .map((key) => key.slice(kind.length + 1));
  const problems = ids("problem").length;
  const projects = ids("project").length;
  const items = ids("item");
  const have = items.filter((id) =>
    map.items.some((item) => item.id === id && item.have),
  ).length;

  if (focus.kind === "problem") {
    const title = map.problems.find((p) => p.id === focus.id)?.title ?? "";
    return `‘${title}’ — 경험 ${items.length}개를 거쳐 프로젝트 ${projects}개로 이어져요.`;
  }
  if (focus.kind === "item") {
    const item = map.items.find((i) => i.id === focus.id);
    return `${label(focus.id)}${item?.have ? "(해 본 경험)" : "(아직 비어 있음)"} — 회사 문제 ${problems}개와 닿고, 프로젝트 ${projects}개에 들어가요.`;
  }
  const title = map.projects.find((p) => p.id === focus.id)?.title ?? "";
  /* 0개인 쪽은 말하지 않습니다 — "해 본 경험 0개" 는 읽는 사람을 깎아내립니다. */
  const parts = [
    have > 0 && `해 본 경험 ${have}개`,
    items.length - have > 0 && `새로 얻을 경험 ${items.length - have}개`,
  ].filter(Boolean);
  return `‘${title}’ — 회사 문제 ${problems}개에서 나왔고, ${parts.join(" · ")}가 들어가요.`;
}
