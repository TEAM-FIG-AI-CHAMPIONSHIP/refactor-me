"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { TerminalWindow } from "@/components/ui/TerminalWindow";
import { CheckIcon, ExternalIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";

/**
 * `/me` 맨 아래 `추천 로드맵` — 이 순서대로 프로젝트를 하면 이 회사 프로젝트를
 * 몇 개나 바로 할 수 있게 되는지(#255).
 *
 * ── 왜 순서와 수인가 ────────────────────────────────────────────────────
 *
 * 처음에는 따로 떨어진 지도 화면에 문제 · 경험 · 프로젝트를 다 깔았고, 그다음은
 * 빈 경험마다 길을 하나씩 바꿔 보게 했습니다. 둘 다 "어디서 나왔나" 는 보여
 * 줬지만 **따라가면 무엇이 달라지나** 는 말하지 않아, 로드맵이 왜 있는지
 * 설득하지 못했습니다.
 *
 * 그래서 단계마다 앞에서 얻은 경험을 가진 것으로 치고 다음 프로젝트를
 * 고릅니다(`roadmapSteps`). 단계마다 `바로 할 수 있는 프로젝트` 수가 쌓이는
 * 것이 이 칸의 요점이라, 맨 위에 `0 → 4` 를 크게 두고 단계마다 막대가
 * 차오릅니다.
 *
 * 단계를 고르면 아래에 그 단계의 길 — 회사 문제 → 필요한 경험 → 프로젝트 —
 * 이 그어집니다. 이 프로젝트가 왜 나왔는지(회사가 실제로 겪은 문제)가
 * 거기서 보입니다.
 *
 * ── 움직임 ──────────────────────────────────────────────────────────────
 *
 * 이 칸이 화면에 처음 들어올 때 막대가 단계 순서대로 차오르고, 길의 선이
 * 왼쪽에서 오른쪽으로 그어집니다. 단계를 바꾸면 선만 다시 그어집니다. 모션
 * 줄이기면 처음부터 다 차 있고 다 그어져 있습니다.
 *
 * 선은 넓은 화면에서만 그립니다. 좁은 화면은 세 칸을 위아래로 쌓고 화살표로
 * 잇습니다. 기호는 맨 위 diff 와 같습니다 — 해 본 경험 ✓, 새로 얻는 경험은
 * 초록 `+`.
 */

/** 선 하나가 그어지는 시간. 경험 → 프로젝트 선은 그 뒤에 이어 긋습니다. */
const DRAW_MS = 650;
/** 막대가 단계마다 늦게 차오르는 간격. */
const BAR_STAGGER_MS = 220;

export type RoadmapStepView = {
  key: string;
  project: string;
  problem: { title: string; url: string; source: "blog" | "job" };
  /** 이 단계 프로젝트에 필요한 경험 가운데 이미 해 본 것. */
  have: string[];
  /** 이 단계에서 새로 얻는 경험. */
  gained: string[];
  readyAfter: number;
};

type Point = { x: number; y: number };
type Line = { key: string; d: string; a: Point; b: Point; gained: boolean };

const circled = (n: number) => String.fromCodePoint(0x2460 + n - 1);

export function RecommendationRoadmap({
  readyNow,
  total,
  steps,
}: {
  readyNow: number;
  total: number;
  steps: RoadmapStepView[];
}) {
  const [picked, setPicked] = useState(0);
  const [seen, setSeen] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  const rootRef = useRef<HTMLElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);

  const step = steps[picked] ?? steps[0];
  const last = steps[steps.length - 1];

  /* 화면에 처음 들어올 때 막대를 채우고 선을 긋습니다. 맨 아래 칸이라,
     들어오자마자 움직이면 내려왔을 때는 이미 끝나 있습니다. */
  useEffect(() => {
    const root = rootRef.current;
    if (!root || seen) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setSeen(true);
          observer.disconnect();
        }
      },
      { threshold: 0.3 },
    );
    observer.observe(root);
    return () => observer.disconnect();
  }, [seen]);

  /* 선 좌표. 노드(`data-node`) 자리를 재서 정하고, 크기나 단계가 바뀌면 다시
     잽니다. */
  useLayoutEffect(() => {
    const board = boardRef.current;
    if (!board) return;
    const measure = () => {
      const origin = board.getBoundingClientRect();
      const nodes = new Map(
        [...board.querySelectorAll<HTMLElement>("[data-node]")].map((el) => [
          el.dataset.node ?? "",
          el,
        ]),
      );
      const at = (key: string, side: "left" | "right"): Point | null => {
        const rect = nodes.get(key)?.getBoundingClientRect();
        if (!rect) return null;
        return {
          x: (side === "left" ? rect.left : rect.right) - origin.left,
          y: rect.top + rect.height / 2 - origin.top,
        };
      };
      const curve = (from: string, to: string) => {
        const a = at(from, "right");
        const b = at(to, "left");
        if (!a || !b) return null;
        const dx = (b.x - a.x) / 2;
        return {
          a,
          b,
          d: `M ${a.x} ${a.y} C ${a.x + dx} ${a.y}, ${b.x - dx} ${b.y}, ${b.x} ${b.y}`,
        };
      };
      const next: Line[] = [];
      for (const [key, node] of nodes) {
        if (!key.startsWith("item:")) continue;
        const gained = node.dataset.gained === "true";
        const left = curve("problem", key);
        const right = curve(key, "project");
        if (left) next.push({ key: `in:${key}`, ...left, gained });
        if (right) next.push({ key: `out:${key}`, ...right, gained });
      }
      setLines(next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(board);
    return () => observer.disconnect();
  }, [picked]);

  if (!step || !last) return null;

  const share = (n: number) => (total > 0 ? (n / total) * 100 : 0);

  return (
    <TerminalWindow
      title="refactor roadmap --me"
      bodyClassName="bg-paper p-4 font-sans sm:p-6"
    >
      <section
        ref={rootRef}
        aria-labelledby="me-roadmap"
        className="flex flex-col gap-6"
      >
        {/* 이 칸의 요점을 먼저 — 로드맵을 따라가면 바로 할 수 있는 프로젝트가
            몇 개에서 몇 개가 되는지. */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-col gap-1">
            <h2 id="me-roadmap" className="text-h1 font-semibold text-balance">
              추천 로드맵
            </h2>
            <p className="text-body text-pretty text-ink-soft">
              이 순서대로 하면 이 회사 프로젝트를 더 많이 바로 시작할 수 있어요
            </p>
          </div>
          <p className="flex shrink-0 flex-col gap-0.5 sm:items-end">
            <span className="text-caption text-ink-soft">
              바로 할 수 있는 프로젝트
            </span>
            <span className="flex items-baseline gap-2 font-mono tabular-nums">
              <span className="text-h2 text-ink-muted">{readyNow}</span>
              <span aria-hidden="true" className="text-ink-muted">
                →
              </span>
              <span className="sr-only">에서</span>
              <span className="text-display leading-none font-semibold text-accent">
                {last.readyAfter}
              </span>
              <span className="font-sans text-body-sm text-ink-soft">
                / {total}개
              </span>
            </span>
          </p>
        </div>

        <ol className="flex flex-col gap-1.5">
          <li className="flex items-center gap-3 px-3 py-2">
            <span className="w-6 shrink-0 text-center font-mono text-caption text-ink-muted">
              지금
            </span>
            <span className="min-w-0 grow text-body-sm text-ink-soft">
              고른 경험 그대로
            </span>
            <Progress
              value={readyNow}
              total={total}
              share={share(readyNow)}
              seen={seen}
              delay={0}
            />
          </li>
          {steps.map((s, index) => {
            const on = index === picked;
            const delta =
              s.readyAfter -
              (index > 0 ? steps[index - 1].readyAfter : readyNow);
            return (
              <li key={s.key}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => setPicked(index)}
                  className={cn(
                    "flex w-full cursor-pointer items-center gap-3 rounded-card border px-3 py-2.5 text-left transition-colors",
                    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                    on
                      ? "border-accent bg-accent-tint"
                      : "border-line-strong bg-surface hover:border-accent",
                  )}
                >
                  <span
                    className={cn(
                      "flex size-6 shrink-0 items-center justify-center rounded-full font-mono text-caption",
                      on
                        ? "bg-accent text-accent-on"
                        : "border border-line-strong text-ink-soft",
                    )}
                  >
                    {index + 1}
                  </span>
                  <span className="flex min-w-0 grow flex-col gap-0.5">
                    <span className="line-clamp-2 text-body-sm font-semibold text-ink sm:line-clamp-1">
                      {s.project}
                    </span>
                    <span className="text-caption text-ink-soft">
                      <span className="font-mono text-stage-fit">+</span>{" "}
                      {s.gained.join(" · ")}
                    </span>
                  </span>
                  <Progress
                    value={s.readyAfter}
                    total={total}
                    share={share(s.readyAfter)}
                    seen={seen}
                    delay={(index + 1) * BAR_STAGGER_MS}
                    delta={delta}
                  />
                </button>
              </li>
            );
          })}
        </ol>

        {/* 고른 단계의 길. */}
        <div className="flex flex-col gap-3 border-t border-line-strong pt-5">
          <p className="text-body-sm text-ink-soft">
            <span className="font-semibold text-ink">
              {circled(picked + 1)} 단계
            </span>
            는 이 회사가 실제로 겪은 문제에서 나왔어요
          </p>

          <div ref={boardRef} className="relative">
            <svg
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 hidden h-full w-full overflow-visible lg:block"
            >
              {seen &&
                lines.map((line) => (
                  <DrawnLine
                    /* 단계를 바꾸면 새로 붙어 처음부터 다시 그어집니다. */
                    key={`${step.key}|${line.key}`}
                    id={`${step.key}|${line.key}`}
                    line={line}
                    delay={line.key.startsWith("out:") ? DRAW_MS * 0.7 : 0}
                  />
                ))}
              {seen &&
                lines.flatMap((line) =>
                  [line.a, line.b].map((p, i) => (
                    <circle
                      key={`${line.key}-${i}`}
                      cx={p.x}
                      cy={p.y}
                      r={3}
                      className={line.gained ? "fill-stage-fit" : "fill-accent"}
                    />
                  )),
                )}
            </svg>

            <ol className="relative grid grid-cols-1 items-center gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)_minmax(0,1fr)] lg:gap-x-20">
              <li className="flex flex-col gap-1.5">
                <Label>
                  {step.problem.source === "blog"
                    ? "회사 문제 · 기술 블로그"
                    : "회사 문제 · 채용 공고"}
                </Label>
                <a
                  data-node="problem"
                  href={step.problem.url}
                  target="_blank"
                  rel="noreferrer"
                  className="group flex items-start gap-2 rounded-card border border-line-strong bg-surface px-4 py-3 transition-colors hover:border-accent"
                >
                  <span className="min-w-0 grow text-body-sm font-medium break-keep text-pretty text-ink">
                    {step.problem.title}
                  </span>
                  <ExternalIcon
                    size={13}
                    className="mt-1 shrink-0 text-ink-soft group-hover:text-accent"
                  />
                </a>
              </li>

              <Down />

              <li className="flex flex-col gap-1.5">
                <Label>필요한 경험</Label>
                <ul className="flex flex-col gap-1.5">
                  {step.have.map((name) => (
                    <li
                      key={`have-${name}`}
                      data-node={`item:have-${name}`}
                      data-gained="false"
                      className="flex items-center gap-2 rounded-card border border-accent bg-accent-tint px-3 py-2 text-body-sm font-medium text-ink"
                    >
                      <CheckIcon size={14} className="shrink-0 text-accent" />
                      <span className="sr-only">이미 있는 경험: </span>
                      {name}
                    </li>
                  ))}
                  {step.gained.map((name) => (
                    <li
                      key={`gain-${name}`}
                      data-node={`item:gain-${name}`}
                      data-gained="true"
                      className="flex items-center gap-2 rounded-card border border-dashed border-stage-fit bg-diff-add px-3 py-2 text-body-sm font-medium text-ink"
                    >
                      <span
                        aria-hidden="true"
                        className="w-3.5 shrink-0 text-center font-mono text-stage-fit"
                      >
                        +
                      </span>
                      <span className="sr-only">새로 얻는 경험: </span>
                      {name}
                    </li>
                  ))}
                </ul>
              </li>

              <Down />

              <li className="flex flex-col gap-1.5">
                <Label>{circled(picked + 1)} 단계 프로젝트</Label>
                <p
                  data-node="project"
                  className="rounded-card border border-accent bg-surface px-4 py-3 text-body-sm font-semibold break-keep text-pretty text-ink"
                >
                  {step.project}
                </p>
              </li>
            </ol>
          </div>
        </div>
      </section>
    </TerminalWindow>
  );
}

/**
 * 바로 할 수 있는 프로젝트 수의 막대. 화면에 들어오면 단계 순서대로
 * 차오릅니다. 앞 단계보다 늘어난 수는 초록으로 붙입니다.
 */
function Progress({
  value,
  total,
  share,
  seen,
  delay,
  delta,
}: {
  value: number;
  total: number;
  share: number;
  seen: boolean;
  delay: number;
  delta?: number;
}) {
  return (
    <span className="flex shrink-0 items-center gap-2.5">
      <span
        aria-hidden="true"
        className="relative hidden h-1.5 w-24 overflow-hidden rounded-full bg-line sm:block"
      >
        <span
          className="absolute inset-y-0 left-0 rounded-full bg-accent transition-[width] duration-700 ease-out motion-reduce:transition-none"
          style={{
            width: seen ? `${share}%` : "0%",
            transitionDelay: `${delay}ms`,
          }}
        />
      </span>
      <span className="w-14 text-right font-mono text-caption whitespace-nowrap tabular-nums text-ink-soft">
        <span className="text-ink">{value}</span> / {total}
      </span>
      <span className="w-7 font-mono text-caption tabular-nums text-stage-fit">
        {delta && delta > 0 ? `+${delta}` : ""}
      </span>
    </span>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return <span className="text-caption text-ink-muted">{children}</span>;
}

/** 좁은 화면에서 세 칸 사이의 화살표. 넓은 화면은 선이 대신합니다. */
function Down() {
  return (
    <li
      aria-hidden="true"
      className="flex justify-center font-mono text-ink-muted lg:hidden"
    >
      ↓
    </li>
  );
}

/**
 * 왼쪽에서 오른쪽으로 그어지는 선.
 *
 * 선 자체에 `stroke-dashoffset` 을 걸면 점선이 그어지는 동안 실선이 됩니다.
 * 그래서 같은 모양의 실선을 가림막(`mask`)으로 그어 그 아래 진짜 선(점선
 * 그대로)이 드러나게 합니다. 가림막 좌표는 화면 기준이라 수평에 가까운 선도
 * 잘리지 않습니다. 모션 줄이기면 애니메이션이 없어 처음부터 다 그어져 있습니다.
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
  const maskId = `me-roadmap-${id.replace(/[^a-zA-Z0-9-]/g, "_")}`;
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
        strokeWidth={1.75}
        strokeDasharray={line.gained ? "5 4" : undefined}
        mask={`url(#${maskId})`}
        className={line.gained ? "stroke-stage-fit" : "stroke-accent"}
      />
    </g>
  );
}
