"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { TerminalWindow } from "@/components/ui/TerminalWindow";
import { CheckIcon, ExternalIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";

/**
 * `/me` 맨 아래 `추천 로드맵` — 이 순서대로 프로젝트를 하면 이 회사 프로젝트를
 * 몇 개나 할 수 있게 되는지(#255).
 *
 * ── 왜 순서와 수인가 ────────────────────────────────────────────────────
 *
 * 처음에는 따로 떨어진 지도 화면에 문제 · 경험 · 프로젝트를 다 깔았고, 그다음은
 * 빈 경험마다 길을 하나씩 바꿔 보게 했습니다. 둘 다 "어디서 나왔나" 는 보여
 * 줬지만 **따라가면 무엇이 달라지나** 는 말하지 않아, 로드맵이 왜 있는지
 * 설득하지 못했습니다.
 *
 * 그래서 단계마다 앞에서 얻은 경험을 가진 것으로 치고 다음 프로젝트를
 * 고릅니다(`roadmapSteps`). 설명 문장이 다 마쳤을 때의 수(`11개 중 6개`)를
 * 말합니다. 지금 수는 따로 두지 않습니다 — 머리가 무거워지고, 각 줄의 이유와
 * 설명 문장만으로 로드맵이 읽힙니다.
 *
 * ── 순서 기준은 하나 ───────────────────────────────────────────────────
 *
 * 이 회사 프로젝트에 자주 나오는 경험부터 쌓습니다(`roadmapSteps`). 각 줄
 * 오른쪽에 그 이유 하나 — `동시성 제어 · 프로젝트 4개에 나와요` — 만 적습니다.
 * 기준을 탭 둘(새 경험 많은 순 · 회사가 자주 쓰는 경험부터)로 두었다가
 * 하나로 줄였습니다. 기준이 둘이면 무엇이 추천인지 흐려졌습니다. 전에는
 * `3 / 7 +1` 처럼 쌓인 수와 늘어난 수를 함께 적어 둘을 한꺼번에 읽어야
 * 했습니다.
 *
 * 단계를 고르면 아래에 그 단계의 길 — 회사 문제 → 필요한 경험 → 프로젝트 —
 * 이 그어집니다. 앞 단계에서 얻은 경험은 `①에서 배워요` 로 적어, 로드맵이 앞
 * 단계 위에 쌓인다는 것이 보입니다.
 *
 * ── 움직임 ──────────────────────────────────────────────────────────────
 *
 * 이 칸이 화면에 처음 들어올 때, 그리고 단계를 바꿀 때 길의 선이
 * 왼쪽에서 오른쪽으로 그어집니다. 모션 줄이기면 처음부터 다 그어져 있습니다.
 *
 * 선은 넓은 화면에서만 그립니다. 좁은 화면은 세 칸을 위아래로 쌓고 화살표로
 * 잇습니다. 기호는 맨 위 diff 와 같습니다 — 해 본 경험 ✓, 새로 얻는 경험은
 * 초록 `+`.
 */

/** 선 하나가 그어지는 시간. 경험 → 프로젝트 선은 그 뒤에 이어 긋습니다. */
const DRAW_MS = 650;

export type RoadmapStepView = {
  key: string;
  project: string;
  problem: { title: string; url: string; source: "blog" | "job" };
  /** 이 단계에 들어설 때 이미 있는 경험. `step` 은 그 경험을 얻은 앞 단계. */
  have: { label: string; step?: number }[];
  /** 이 단계에서 새로 얻는 경험. */
  gained: string[];
  readyAfter: number;
  /** 이 단계를 고른 이유 — 채우는 경험과, 그 경험이 나오는 이 회사 프로젝트 수. */
  demand: { label: string; projects: number };
};

type Point = { x: number; y: number };
type Line = { key: string; d: string; a: Point; b: Point; gained: boolean };

/**
 * 로드맵 설명 한 줄. 무엇이 얼마나 달라지는지를 수로 말합니다.
 *
 * 처음에는 "더 많이 바로 시작할 수 있어요" 처럼 부사만 겹쳐 읽히지 않았고,
 * 수를 끼워 넣은 한 틀("프로젝트 2개를 하면, 4개 중 4개를…")은 사람이 쓴
 * 말로 들리지 않았습니다. 그래서 하나 · 여럿, 일부 · 전부를 갈라 말합니다.
 *
 * "할 수 있게 돼요" 도 쓰지 않습니다. 무엇을 할 수 있다는 건지가 문장에
 * 없었습니다. 실제 뜻 — 그 프로젝트에 필요한 경험을 다 갖췄다 — 을 그대로
 * 씁니다.
 * 끝 마침표는 `/me` 의 다른 설명 문장처럼 두지 않습니다.
 */
function roadmapPitch(count: number, after: number, total: number): string {
  /* 쌓는 것은 경험이라 경험을 주어로 둡니다. 프로젝트는 그 수단입니다. */
  const ask =
    count === 1
      ? "아래 경험 하나만 쌓아 보세요."
      : "아래 순서대로 경험을 쌓아 보세요.";
  const gain =
    after >= total
      ? `이 회사 프로젝트 ${total}개 모두에 필요한 경험을 갖추게 돼요`
      : `이 회사 프로젝트 ${total}개 중 ${after}개에 필요한 경험을 갖추게 돼요`;
  return `${ask} ${gain}`;
}

const circled = (n: number) => String.fromCodePoint(0x2460 + n - 1);

export function RecommendationRoadmap({
  total,
  steps,
}: {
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

  /* 화면에 처음 들어올 때 선을 긋습니다. 맨 아래 칸이라, 들어오자마자 그으면
     내려왔을 때는 이미 다 그어져 있습니다. */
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

  /* 선 좌표. 노드(`data-node`) 자리를 재서 정하고, 크기나 단계가 바뀌면
     다시 잽니다. */
  const stepKey = step?.key ?? "";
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
  }, [stepKey]);

  if (!step || !last) return null;

  return (
    <TerminalWindow
      title="refactor roadmap --me"
      bodyClassName="bg-paper p-4 font-sans sm:p-6"
    >
      <section
        ref={rootRef}
        aria-labelledby="me-roadmap"
        className="flex flex-col gap-5"
      >
        <div className="flex flex-col gap-1">
          <h2 id="me-roadmap" className="text-h1 font-semibold text-balance">
            추천 로드맵
          </h2>
          <p className="text-body text-pretty text-ink-soft">
            {roadmapPitch(steps.length, last.readyAfter, total)}
          </p>
          {/* 순서의 기준. 각 줄 오른쪽이 그 단계의 이유입니다. */}
          <p className="text-caption text-ink-soft">
            이 회사 프로젝트에 자주 나오는 경험부터 쌓는 순서예요
          </p>
        </div>

        <ol className="flex flex-col gap-1.5">
          {steps.map((s, index) => {
            const on = index === picked;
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
                  {/* 경험이 주인공입니다. 이 로드맵에서 쌓는 것은 경험이고,
                      프로젝트는 그 경험을 얻는 수단이라 아래에 이름만 흐리게 둡니다.
                      전에는 프로젝트 제목이 제목 자리에 있어 순서의
                      기준(경험)과 보이는 것이 어긋났습니다. 같은 프로젝트로
                      함께 배우는 경험은 카드에 적지 않고 아래 길 그림에서
                      보입니다 — 카드에 두면 대표 경험이 묻혔습니다. */}
                  <span className="flex min-w-0 grow flex-col gap-1">
                    <span className="text-body font-semibold text-ink">
                      {s.demand.label} 배우기
                    </span>
                    <span className="line-clamp-2 text-caption text-ink-soft sm:line-clamp-1">
                      {s.project}
                    </span>
                    {/* 좁은 화면에서는 이유를 아래로 내립니다. 오른쪽에 두면
                        본문이 한두 글자씩 찌그러졌습니다. */}
                    <span className="text-caption text-ink-soft sm:hidden">
                      이 회사 프로젝트{" "}
                      <span className="font-medium text-ink">
                        {s.demand.projects}개
                      </span>
                      에 나와요
                    </span>
                  </span>
                  {/* 이 경험이 먼저인 이유 — 이 회사 프로젝트에 몇 번 나오나. */}
                  <span className="hidden shrink-0 flex-col items-end sm:flex">
                    <span className="text-caption text-ink-soft">
                      이 회사 프로젝트
                    </span>
                    <span className="text-body-sm text-ink-soft">
                      <span className="font-mono text-h2 leading-none font-semibold text-ink tabular-nums">
                        {s.demand.projects}
                      </span>
                      개에 나와요
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>

        {/* 고른 단계의 길. */}
        <div className="flex flex-col gap-3 border-t border-line-strong pt-5">
          <div ref={boardRef} className="relative">
            <svg
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 hidden h-full w-full overflow-visible lg:block"
            >
              {seen &&
                lines.map((line) => (
                  <DrawnLine
                    /* 단계를 바꾸면 새로 붙어 처음부터 다시 그어집니다. */
                    key={`${stepKey}|${line.key}`}
                    id={`${stepKey}|${line.key}`}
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
                    ? "회사가 겪은 문제 (기술 블로그)"
                    : "회사가 겪은 문제 (채용 공고)"}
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
                  {step.have.map((h) => (
                    <li
                      key={`have-${h.label}`}
                      data-node={`item:have-${h.label}`}
                      data-gained="false"
                      className="flex items-center gap-2 rounded-card border border-accent bg-accent-tint px-3 py-2 text-body-sm font-medium text-ink"
                    >
                      <CheckIcon size={14} className="shrink-0 text-accent" />
                      <span className="sr-only">이미 있는 경험: </span>
                      <span className="min-w-0 grow">{h.label}</span>
                      {h.step && (
                        <span className="shrink-0 text-caption font-normal text-ink-soft">
                          {circled(h.step)}에서 배워요
                        </span>
                      )}
                    </li>
                  ))}
                  {step.gained.map((name) => (
                    <li
                      key={`gain-${name}`}
                      data-node={`item:gain-${name}`}
                      data-gained="true"
                      className={cn(
                        "flex items-center gap-2 rounded-card border border-dashed border-stage-fit px-3 py-2 text-body-sm text-ink",
                        /* 이 단계의 대표 경험을 가장 진하게. */
                        name === step.demand.label
                          ? "bg-diff-add font-semibold ring-4 ring-stage-fit/15"
                          : "bg-surface",
                      )}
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
                <Label>이 경험을 배우는 프로젝트</Label>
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
