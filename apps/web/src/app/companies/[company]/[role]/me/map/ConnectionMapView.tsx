"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useExperience } from "@/lib/experience-store";
import { beginMatchFlow } from "@/lib/match-flow-store";
import {
  connectionMap,
  featuredPath,
  focusPath,
  type MapFocus,
  type MapInputEvidence,
  type MapInputProject,
  untangle,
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
 * ── 길 하나를 먼저 긋습니다 ─────────────────────────────────────────────
 *
 * 전에는 단계마다 열 하나를 통째로 깔았습니다. 문제 11 · 경험 13 · 프로젝트
 * 11 에 선이 수십 개라, 다 깔리고 나면 눈이 따라갈 곳이 없었습니다.
 *
 * 이제 지도 전체는 처음부터 옅게 깔아 두고, **대표 길 하나**(`featuredPath`)만
 * 차례로 밝힙니다.
 *
 *   1 회사가 겪은 문제       문제 하나가 밝아집니다
 *   2 내 경험이 닿는 곳      거기서 해 본 경험으로 선이 그어집니다
 *   3 아직 비어 있는 경험    빈 경험으로 점선이 그어집니다
 *   4 빈칸을 채우는 프로젝트  경험에서 프로젝트로 선이 이어집니다
 *   5 전체 지도             나머지 길이 깔리고, 노드를 눌러 볼 수 있습니다
 *
 * 선은 왼쪽에서 오른쪽으로 **그어집니다**(`DrawnLine`). 나타나기만 하면 어느
 * 쪽이 원인인지 안 보이는데, 그어지는 방향이 곧 문제 → 경험 → 프로젝트입니다.
 * 노드는 선이 닿은 뒤에 밝아집니다(`ARRIVE_MS`).
 *
 * 단계는 저절로 넘어갑니다(`STEP_MS`). 모션 줄이기를 켠 사람에게는 처음부터
 * 다 펼쳐 보여 줍니다.
 *
 * ── 선과 화면 ───────────────────────────────────────────────────────────
 *
 * 선은 넓은 화면에서만 그립니다. 좁은 화면은 세 열이 위아래로 쌓여 선이 화면
 * 밖까지 이어지므로, 밝기만으로 길을 보여 줍니다. 지도가 화면보다 길어 밝힐
 * 노드가 화면 밖이면 그쪽으로 스크롤하고(`follow`), 단계 문장은 위에 붙여 둬
 * 스크롤해도 읽힙니다.
 */

/**
 * 한 단계에 머무는 시간. 선이 그어지고(`DRAW_MS`) 노드가 밝아진 뒤(`ARRIVE_MS`)
 * 문장을 읽을 틈만 남깁니다. 2.8초였을 때는 다 그어진 선을 오래 보고 있어
 * 흐름이 끊겼습니다.
 */
const STEP_MS = 1500;
/** 선 하나가 그어지는 시간. 노드는 그 뒤에 밝아집니다. */
const DRAW_MS = 650;
const ARRIVE_MS = 450;

type Story = {
  company: string;
  source: string;
  problem?: string;
  have: string[];
  missing: string[];
  project?: string;
  more: number;
};

const STEPS = [
  {
    title: "회사가 겪은 문제",
    body: (s: Story) =>
      `‘${s.problem}’ — ${s.company}의 ${s.source}에 나온 실제 문제예요.`,
  },
  {
    title: "내 경험이 닿는 곳",
    body: (s: Story) =>
      s.have.length > 0
        ? `이 문제에는 내가 해 본 ${s.have.join(" · ")} 경험이 닿아요.`
        : "이 문제에 바로 닿는 내 경험은 아직 없어요.",
  },
  {
    title: "아직 비어 있는 경험",
    body: (s: Story) =>
      s.missing.length > 0
        ? `하지만 ${s.missing.join(" · ")} 경험은 아직 비어 있어요.`
        : "이 문제에 필요한 경험은 이미 다 해 봤어요.",
  },
  {
    title: "빈칸을 채우는 프로젝트",
    body: (s: Story) =>
      `‘${s.project}’ — 이 프로젝트로 그 빈칸을 채울 수 있어요.`,
  },
  {
    title: "전체 지도",
    body: (s: Story) =>
      s.more > 0
        ? `이런 길이 ${s.more}개 더 있어요. 노드를 눌러 따라가 보세요.`
        : "노드를 눌러 길을 따라가 보세요.",
  },
] as const;
const LAST = STEPS.length;

type Point = { x: number; y: number };

type Line = {
  key: string;
  d: string;
  /** 경험 쪽 끝이 빈 경험이면 점선입니다. */
  dashed: boolean;
  have: boolean;
  /** 경험 → 프로젝트 선인지. 길을 그을 때 문제 → 경험 선 다음에 긋습니다. */
  toProject: boolean;
  /** 양 끝 노드와 닿는 자리. 연결점(`Port`)을 찍는 데 씁니다. */
  fromNode: string;
  toNode: string;
  a: Point;
  b: Point;
};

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
  /* 0 은 아무것도 안 연 상태입니다. 지도가 깔리는 모습부터 보이려고 0 에서
     시작합니다. */
  const [step, setStep] = useState(0);
  const [focus, setFocus] = useState<MapFocus | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const boardRef = useRef<HTMLDivElement>(null);
  const nodeRefs = useRef(new Map<string, HTMLElement>());

  /* 그릴 때는 선이 덜 엉키는 순서로 세웁니다(`untangle`). */
  const map = untangle(
    connectionMap({
      projects,
      evidence,
      chosen: input?.itemIds ?? [],
      candidateItemIds,
    }),
  );
  const featured = featuredPath(map);
  const label = (id: string) => itemLabels[id] ?? id;
  const haveItems = map.items.filter((item) => item.have);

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
        return {
          a,
          b,
          d: `M ${a.x} ${a.y} C ${a.x + dx} ${a.y}, ${b.x - dx} ${b.y}, ${b.x} ${b.y}`,
        };
      };
      const next: Line[] = [];
      for (const pair of edgeKey.split(",")) {
        if (!pair) continue;
        const [from, to] = pair.split(">");
        const fromProblem = nodeRefs.current.has(`problem:${from}`);
        const fromNode = fromProblem ? `problem:${from}` : `item:${from}`;
        const toNode = fromProblem ? `item:${to}` : `project:${to}`;
        const shape = curve(fromNode, toNode);
        if (!shape) continue;
        const itemId = fromProblem ? to : from;
        next.push({
          key: pair,
          ...shape,
          fromNode,
          toNode,
          dashed: !have.has(itemId),
          have: have.has(itemId),
          toProject: !fromProblem,
        });
      }
      setLines(next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(board);
    return () => observer.disconnect();
  }, [edgeKey, haveKey, ready]);

  /* 단계를 저절로 넘깁니다. 대표 길이 서지 않으면 바로 전체 지도입니다. */
  const hasStory = featured !== null;
  useEffect(() => {
    if (!ready || step >= LAST) return;
    const reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const timer = window.setTimeout(
      () => setStep(reduce || !hasStory ? LAST : step + 1),
      reduce ? 0 : step === 0 ? 400 : STEP_MS,
    );
    return () => window.clearTimeout(timer);
  }, [ready, step, hasStory]);

  /* 이번 단계에 밝힐 노드가 화면 밖이면 그쪽으로 갑니다. 지도가 화면보다 길어,
     가만히 두면 대표 길이 화면 아래에서 그어지고 끝납니다. */
  const followKey =
    featured && step >= 1 && step < LAST
      ? step === 1
        ? `problem:${featured.problemId}`
        : step === 4
          ? `project:${featured.projectId}`
          : `item:${(step === 2 ? featured.haveIds : featured.missingIds)[0] ?? featured.missingIds[0]}`
      : null;
  useEffect(() => {
    if (!followKey) return;
    const el = nodeRefs.current.get(followKey);
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.top >= 120 && rect.bottom <= window.innerHeight - 40) return;
    const reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    el.scrollIntoView({
      block: "center",
      behavior: reduce ? "auto" : "smooth",
    });
  }, [followKey]);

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

  const exploring = step === LAST;
  const path = focus && exploring ? focusPath(map, focus) : null;

  /* 지금까지 밝힌 대표 길. 단계가 넘어가도 앞 단계에서 밝힌 것은 남습니다. */
  const litNodes = new Set<string>();
  const litEdges = new Set<string>();
  if (featured && step >= 1) {
    litNodes.add(`problem:${featured.problemId}`);
    const items = [
      ...(step >= 2 ? featured.haveIds : []),
      ...(step >= 3 ? featured.missingIds : []),
    ];
    for (const id of items) {
      litNodes.add(`item:${id}`);
      litEdges.add(`${featured.problemId}>${id}`);
    }
    if (step >= 4) {
      litNodes.add(`project:${featured.projectId}`);
      for (const id of [...featured.haveIds, ...featured.missingIds]) {
        litEdges.add(`${id}>${featured.projectId}`);
      }
    }
  }
  /* 선을 긋는 층에 올릴 선. 노드를 고르면 그 길, 아니면 대표 길입니다. */
  const drawnEdges = path ? path.edges : litEdges;
  /* 노드를 바꿔 고를 때마다 선을 처음부터 다시 긋도록 열쇠에 섞습니다. */
  const drawGen = focus ? `${focus.kind}:${focus.id}` : "story";

  /* 연결점 — 노드 · 방향마다 하나. */
  const portByKey = new Map<string, { key: string; node: string; at: Point }>();
  for (const line of lines) {
    const out = `${line.fromNode}>`;
    const into = `>${line.toNode}`;
    portByKey.set(out, { key: out, node: line.fromNode, at: line.a });
    portByKey.set(into, { key: into, node: line.toNode, at: line.b });
  }
  const ports = [...portByKey.values()];

  /** 노드 하나의 지금 모습. */
  const nodeState = (
    key: string,
  ): "hidden" | "ghost" | "lit" | "on" | "dim" => {
    if (step === 0) return "hidden";
    if (!exploring) return litNodes.has(key) ? "lit" : "ghost";
    if (path) return path.nodes.has(key) ? "lit" : "dim";
    return litNodes.has(key) ? "lit" : "on";
  };
  /* 선이 닿은 뒤에 밝아지게 늦춥니다. 문제는 첫 노드라 기다릴 선이 없습니다. */
  const arrive = (key: string, kind: MapFocus["kind"]) =>
    !exploring && kind !== "problem" && litNodes.has(key)
      ? { transitionDelay: `${ARRIVE_MS}ms` }
      : undefined;
  const nodeWrap = (state: ReturnType<typeof nodeState>) =>
    cn(
      "transition-[opacity,translate] duration-500 ease-out motion-reduce:transition-none",
      state === "hidden" && "invisible translate-y-1.5 opacity-0",
      state === "ghost" && "opacity-25",
      state === "dim" && "opacity-25",
    );

  const ref = (key: string) => (el: HTMLElement | null) => {
    if (el) nodeRefs.current.set(key, el);
    else nodeRefs.current.delete(key);
  };
  const select = (next: MapFocus) => {
    if (!exploring) return;
    setFocus(
      focus && focus.kind === next.kind && focus.id === next.id ? null : next,
    );
  };
  const isFocused = (kind: MapFocus["kind"], id: string) =>
    focus?.kind === kind && focus.id === id;

  const story: Story = {
    company: companyName,
    source:
      map.problems.find((p) => p.id === featured?.problemId)?.source === "job"
        ? "채용 공고"
        : "기술 블로그",
    problem: map.problems.find((p) => p.id === featured?.problemId)?.title,
    have: featured?.haveIds.map(label) ?? [],
    missing: featured?.missingIds.map(label) ?? [],
    project: map.projects.find((p) => p.id === featured?.projectId)?.title,
    more: Math.max(map.projects.length - 1, 0),
  };

  const nodeBase =
    "w-full cursor-pointer rounded-card border text-left transition-[border-color,background-color,box-shadow] duration-300 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-default";
  /* 밝힌 노드. 테두리와 함께 바깥 고리를 둘러 옅은 노드 사이에서 먼저 보입니다. */
  const litRing = "border-accent ring-4 ring-accent/15";

  return (
    <div
      className="flex flex-col gap-6"
      onKeyDown={(event) => {
        if (event.key === "Escape") setFocus(null);
      }}
    >
      <StoryBar
        step={step}
        story={story}
        onReplay={() => {
          setFocus(null);
          setStep(0);
        }}
        onSkip={() => setStep(LAST)}
        focusNote={
          path && focus ? describeFocus(map, focus, path, label) : undefined
        }
        onClearFocus={() => setFocus(null)}
      />

      <TerminalWindow
        title="refactor map --me"
        bodyClassName="bg-paper p-4 font-sans sm:p-6"
      >
        <div ref={boardRef} className="relative">
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 hidden h-full w-full overflow-visible lg:block"
          >
            {/* 바닥 층. 전체 지도에서만 옅게 깝니다. 긋는 층에 오른 선은
                여기서 빼 두 번 겹치지 않게 합니다.

                바닥 선은 모두 가는 실선입니다. 점선은 밝힌 길의 빈 경험에만
                씁니다 — 바닥까지 점선이면 지도 전체가 지글거려 정작 밝힌
                점선이 묻혔습니다. */}
            {lines.map((line) => (
              <path
                key={line.key}
                d={line.d}
                fill="none"
                strokeWidth={1}
                className={cn(
                  "transition-opacity duration-700 motion-reduce:transition-none",
                  line.have ? "stroke-accent" : "stroke-ink-muted",
                  !exploring || drawnEdges.has(line.key)
                    ? "opacity-0"
                    : path
                      ? "opacity-[0.06]"
                      : line.have
                        ? "opacity-45"
                        : "opacity-25",
                )}
              />
            ))}

            {/* 긋는 층. 열쇠가 바뀌면 새로 붙어 처음부터 다시 그어집니다. */}
            {lines
              .filter((line) => drawnEdges.has(line.key))
              .map((line) => (
                <DrawnLine
                  key={`${drawGen}|${line.key}`}
                  id={`${drawGen}|${line.key}`}
                  line={line}
                  /* 노드를 골랐을 때는 문제 → 경험을 먼저, 경험 → 프로젝트를
                     그 뒤에 긋습니다. 이야기에서는 단계가 순서를 정합니다. */
                  delay={path && line.toProject ? DRAW_MS * 0.6 : 0}
                />
              ))}

            {/* 연결점. 선이 카드 가장자리에 그냥 닿으면 어디로 이어지는지
                흐릿해서, 닿는 자리에 점을 찍습니다. 한 노드의 선은 모두 같은
                자리에서 나가므로 노드 · 방향마다 하나입니다. 밝힌 노드의 점은
                채웁니다. */}
            {ports.map((port) => {
              const state = nodeState(port.node);
              return (
                <circle
                  key={port.key}
                  cx={port.at.x}
                  cy={port.at.y}
                  r={state === "lit" ? 3.5 : 2.5}
                  strokeWidth={1.25}
                  style={arrive(
                    port.node,
                    port.node.split(":")[0] as MapFocus["kind"],
                  )}
                  className={cn(
                    "transition-[opacity,r] duration-500 motion-reduce:transition-none",
                    state === "lit"
                      ? "fill-accent stroke-accent"
                      : "fill-paper stroke-ink-muted",
                    state === "hidden" && "opacity-0",
                    (state === "ghost" || state === "dim") && "opacity-30",
                  )}
                />
              );
            })}
          </svg>

          <div className="relative grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.75fr)_minmax(0,1fr)] lg:gap-x-20">
            <Column
              index={1}
              title="회사가 겪은 문제"
              count={map.problems.length}
            >
              {map.problems.map((problem) => {
                const key = `problem:${problem.id}`;
                const state = nodeState(key);
                return (
                  <li
                    key={key}
                    ref={ref(key)}
                    className={cn("relative", nodeWrap(state))}
                  >
                    <button
                      type="button"
                      aria-pressed={isFocused("problem", problem.id)}
                      disabled={!exploring}
                      onClick={() =>
                        select({ kind: "problem", id: problem.id })
                      }
                      title={problem.title}
                      className={cn(
                        nodeBase,
                        "flex flex-col gap-0.5 py-2.5 pr-10 pl-3.5",
                        isFocused("problem", problem.id)
                          ? "border-accent bg-accent-tint"
                          : state === "lit"
                            ? cn(litRing, "bg-surface")
                            : "border-line-strong bg-surface enabled:hover:border-accent",
                      )}
                    >
                      <span className="font-mono text-meta text-ink-muted">
                        {problem.source === "blog"
                          ? "기술 블로그"
                          : "채용 공고"}
                      </span>
                      <span className="line-clamp-2 text-body-sm font-medium break-keep text-ink">
                        {problem.title}
                      </span>
                    </button>
                    <a
                      href={problem.url}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`${problem.title} 원문 열기`}
                      className="absolute top-2 right-2 inline-flex size-7 items-center justify-center rounded-btn text-ink-soft transition-colors hover:bg-sunken hover:text-accent"
                    >
                      <ExternalIcon size={13} />
                    </a>
                  </li>
                );
              })}
            </Column>

            <Column index={2} title="필요한 경험" count={map.items.length}>
              {map.items.map((item) => {
                const key = `item:${item.id}`;
                const state = nodeState(key);
                return (
                  <li
                    key={key}
                    ref={ref(key)}
                    style={arrive(key, "item")}
                    className={nodeWrap(state)}
                  >
                    <button
                      type="button"
                      aria-pressed={isFocused("item", item.id)}
                      disabled={!exploring}
                      onClick={() => select({ kind: "item", id: item.id })}
                      style={arrive(key, "item")}
                      className={cn(
                        nodeBase,
                        "flex items-center gap-2 px-3 py-2",
                        item.have
                          ? "border-accent"
                          : "border-dashed border-ink-muted",
                        state === "lit" && !focus && "ring-4 ring-accent/15",
                        state === "lit" &&
                          !item.have &&
                          !focus &&
                          "border-accent",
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

            <Column index={3} title="다음 프로젝트" count={map.projects.length}>
              {map.projects.map((project) => {
                const key = `project:${project.id}`;
                const state = nodeState(key);
                return (
                  <li
                    key={key}
                    ref={ref(key)}
                    style={arrive(key, "project")}
                    className={nodeWrap(state)}
                  >
                    <button
                      type="button"
                      aria-pressed={isFocused("project", project.id)}
                      disabled={!exploring}
                      onClick={() =>
                        select({ kind: "project", id: project.id })
                      }
                      title={project.title}
                      style={arrive(key, "project")}
                      className={cn(
                        nodeBase,
                        "flex flex-col gap-0.5 px-3.5 py-2.5",
                        isFocused("project", project.id)
                          ? "border-accent bg-accent-tint"
                          : state === "lit"
                            ? cn(litRing, "bg-accent-tint")
                            : "border-line-strong bg-surface enabled:hover:border-accent",
                      )}
                    >
                      <span className="line-clamp-2 text-body-sm font-semibold break-keep text-ink">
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

/**
 * 왼쪽에서 오른쪽으로 그어지는 선.
 *
 * 선 자체에 `stroke-dashoffset` 을 걸면 점선이 그어지는 동안 실선이 됩니다.
 * 그래서 같은 모양의 실선을 가림막(`mask`)으로 그어, 그 아래 진짜 선(점선
 * 그대로)이 드러나게 합니다. 가림막 좌표는 화면 기준이라 수평에 가까운 선도
 * 잘리지 않습니다.
 *
 * 모션 줄이기면 애니메이션이 없고 가림막은 처음부터 다 그어진 상태입니다.
 */
function DrawnLine({
  id,
  line,
  delay,
}: {
  id: string;
  line: Line;
  delay: number;
}) {
  const maskId = `map-draw-${id.replace(/[^a-zA-Z0-9-]/g, "_")}`;
  return (
    <g>
      <mask
        id={maskId}
        maskUnits="userSpaceOnUse"
        x="0"
        y="0"
        width="100%"
        height="100%"
      >
        <path
          d={line.d}
          fill="none"
          stroke="white"
          strokeWidth={6}
          pathLength={1}
          strokeDasharray="1 1"
          className="motion-safe:animate-[map-draw_ease-out_both]"
          style={{
            animationDuration: `${DRAW_MS}ms`,
            animationDelay: `${delay}ms`,
          }}
        />
      </mask>
      <path
        d={line.d}
        fill="none"
        strokeWidth={2}
        strokeDasharray={line.dashed ? "5 4" : undefined}
        mask={`url(#${maskId})`}
        className="stroke-accent"
      />
    </g>
  );
}

/**
 * 지도의 한 열. 머리는 번호 · 이름 · 수이고, 아래 구분선이 열의 시작을 긋습니다.
 * 번호는 왼쪽에서 오른쪽으로 읽는 순서 — 문제 → 경험 → 프로젝트 — 를 말합니다.
 */
function Column({
  index,
  title,
  count,
  children,
}: {
  index: number;
  title: string;
  count: number;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="flex items-baseline gap-2 border-b border-line-strong pb-2.5">
        <span className="font-mono text-meta text-accent tabular-nums">
          {String(index).padStart(2, "0")}
        </span>
        <span className="text-body-sm font-semibold text-ink">{title}</span>
        <span className="ml-auto font-mono text-caption text-ink-muted tabular-nums">
          {count}
        </span>
      </h2>
      {/* 세 열의 높이가 달라 가운데로 모읍니다. 위로 붙이면 짧은 열에서 나가는
          선이 모두 위로 몰려 기울어집니다. */}
      <ul className="flex grow flex-col justify-center gap-2">{children}</ul>
    </section>
  );
}

/**
 * 단계 표시와 지금 단계의 문장. 지도가 화면보다 길어 스크롤해도 읽히도록 위에
 * 붙여 둡니다.
 *
 * 단계마다 막대가 하나씩 있고, 지금 단계 막대는 머무는 동안 차오릅니다 —
 * 저절로 넘어간다는 것과 언제 넘어가는지가 함께 보입니다. 재생 중에는
 * `바로 보기`, 끝나면 `다시 보기` 만 둡니다.
 */
function StoryBar({
  step,
  story,
  onReplay,
  onSkip,
  focusNote,
  onClearFocus,
}: {
  step: number;
  story: Story;
  onReplay: () => void;
  onSkip: () => void;
  focusNote?: string;
  onClearFocus: () => void;
}) {
  const current = STEPS[Math.max(step, 1) - 1];
  const last = step === LAST;
  return (
    <div className="sticky top-0 z-10 -mx-4 flex flex-col gap-3 bg-paper/95 px-4 py-3 backdrop-blur-sm sm:-mx-6 sm:px-6">
      <ol className="grid grid-cols-5 gap-x-2 sm:gap-x-3">
        {STEPS.map((s, index) => {
          const n = index + 1;
          return (
            <li
              key={s.title}
              aria-current={n === step ? "step" : undefined}
              className="flex min-w-0 flex-col gap-1.5"
            >
              <span
                aria-hidden="true"
                className="relative h-1 overflow-hidden rounded-full bg-line"
              >
                {(n < step || (n === step && last)) && (
                  <span className="absolute inset-0 bg-accent" />
                )}
                {n === step && !last && (
                  <span
                    key={step}
                    className="absolute inset-0 origin-left bg-accent motion-safe:animate-[map-step-fill_linear_forwards]"
                    style={{ animationDuration: `${STEP_MS}ms` }}
                  />
                )}
              </span>
              <span
                className={cn(
                  "hidden truncate text-caption transition-colors duration-300 sm:block",
                  n <= step ? "text-ink" : "text-ink-muted",
                  n === step && "font-semibold",
                )}
              >
                {s.title}
              </span>
            </li>
          );
        })}
      </ol>

      <div className="flex min-h-10 items-center justify-between gap-3">
        {/* 단계가 바뀔 때 스크린리더가 새 문장을 읽게 합니다. */}
        <p
          aria-live="polite"
          className="min-w-0 text-body break-keep text-pretty text-ink"
        >
          {step === 0 ? null : (
            <>
              <span className="mr-2 font-mono text-caption text-accent sm:hidden">
                {step}/{LAST}
              </span>
              {focusNote ?? current.body(story)}
            </>
          )}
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
              variant="ghost"
              className="min-h-10 px-3"
              onClick={onReplay}
            >
              다시 보기
            </Button>
          ) : (
            <Button variant="ghost" className="min-h-10 px-3" onClick={onSkip}>
              바로 보기
            </Button>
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
