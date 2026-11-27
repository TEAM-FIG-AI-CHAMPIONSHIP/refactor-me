"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { TerminalWindow } from "@/components/ui/TerminalWindow";
import { ExternalIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import type { Evidence } from "@/types/data";
import { track } from "@/lib/analytics/track";

/**
 * `/me` 맨 아래 `추천 로드맵` — 이 회사가 가장 많이 다루는 경험부터 순서대로
 * 쌓아 보라는 칸(#255).
 *
 * ── 위는 순서, 아래는 근거 ──────────────────────────────────────────────
 *
 * 이 칸이 하는 말은 "이 경험 3개를 순서대로 쌓아 보세요" 하나입니다. 위
 * 목록에는 그 순서만 둡니다 — 아직 없는 경험 가운데 이 회사 프로젝트에 가장
 * 많이 나오는 것부터(`roadmapSteps`), 번호와 세로선으로 이어서.
 *
 * 단계를 고르면 아래에 그 경험이 왜 먼저인지를 그립니다. 회사가 겪은
 * 문제(근거 글) → 그 글에서 나온 이 회사 프로젝트 → 쌓을 경험. 그 경험이
 * 나오는 프로젝트를 **모두** 잇습니다 — 전에는 "이 회사 프로젝트 4개에
 * 나와요" 라고 적고 프로젝트는 하나만 보여 수가 어긋나 읽혔습니다.
 *
 * 프로젝트 제목과 근거 글을 목록에 글로 늘어놓았을 때는 목록이 길어져 순서가
 * 묻혔습니다. 그림으로 옮기면 목록은 순서만 말하고, 선이 "이 글 → 이
 * 프로젝트 → 이 경험" 을 잇습니다.
 *
 * ── 움직임 ──────────────────────────────────────────────────────────────
 *
 * 이 칸이 화면에 처음 들어올 때, 그리고 단계를 바꿀 때 선이 왼쪽에서
 * 오른쪽으로 그어집니다. 모션 줄이기면 처음부터 다 그어져 있습니다. 선은
 * 넓은 화면에서만 그립니다. 좁은 화면은 프로젝트 아래에 근거 글을 적고,
 * 쌓을 경험과는 화살표로 잇습니다.
 */

/** 선 하나가 그어지는 시간. 프로젝트 → 경험 선은 그 뒤에 이어 긋습니다. */
const DRAW_MS = 650;

export type RoadmapStepView = {
  key: string;
  /** 이 단계에서 쌓을 경험. */
  experience: string;
  /** 그 경험의 부연 설명(경험 목록의 `description`). */
  description?: string;
  /** 이 경험이 나오는 이 회사 프로젝트와, 그 프로젝트의 근거 글. */
  projects: { id: string; title: string; evidence: Evidence[] }[];
};

type Point = { x: number; y: number };
type Line = { key: string; d: string; a: Point; b: Point; out: boolean };

export function RecommendationRoadmap({ steps }: { steps: RoadmapStepView[] }) {
  /* 고른 단계는 번호가 아니라 경험 id 로 듭니다. 같은 화면에서 경험이 바뀌면
     단계가 다시 계산돼, 번호로 들면 다른 경험을 가리키거나 목록에서 아무것도
     강조되지 않았습니다. */
  const [pickedKey, setPickedKey] = useState<string | null>(null);
  const [seen, setSeen] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  const rootRef = useRef<HTMLElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);

  const step = steps.find((s) => s.key === pickedKey) ?? steps[0];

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

  /* 선 좌표. 노드(`data-node`)마다 이어질 곳(`data-to`)을 적어 두고, 두
     자리를 재서 정합니다. 크기나 단계가 바뀌면 다시 잽니다. */
  const stepKey = step?.key ?? "";
  useLayoutEffect(() => {
    const board = boardRef.current;
    if (!board) return;
    const measure = () => {
      const origin = board.getBoundingClientRect();
      const nodes = [...board.querySelectorAll<HTMLElement>("[data-node]")];
      const byKey = new Map(nodes.map((el) => [el.dataset.node ?? "", el]));
      const at = (el: HTMLElement, side: "left" | "right"): Point => {
        const rect = el.getBoundingClientRect();
        return {
          x: (side === "left" ? rect.left : rect.right) - origin.left,
          y: rect.top + rect.height / 2 - origin.top,
        };
      };
      const next: Line[] = [];
      for (const from of nodes) {
        const to = byKey.get(from.dataset.to ?? "");
        if (!to) continue;
        const a = at(from, "right");
        const b = at(to, "left");
        const dx = (b.x - a.x) / 2;
        next.push({
          key: `${from.dataset.node}>${from.dataset.to}`,
          d: `M ${a.x} ${a.y} C ${a.x + dx} ${a.y}, ${b.x - dx} ${b.y}, ${b.x} ${b.y}`,
          a,
          b,
          out: from.dataset.to === "experience",
        });
      }
      setLines(next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(board);
    return () => observer.disconnect();
  }, [stepKey]);

  if (!step) return null;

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
          {/* 끝 마침표는 `/me` 의 다른 설명 문장처럼 두지 않습니다. */}
          <p className="text-body font-medium text-pretty text-ink">
            {steps.length === 1
              ? "이 경험 하나만 쌓아 보세요"
              : `이 경험 ${steps.length}개를 순서대로 쌓아 보세요`}
          </p>
        </div>

        {/* 목록 전체가 한 격자입니다 — 번호 · 경험 이름 · 설명 · 프로젝트 수.
            단계와 버튼은 그 칸을 물려받아(`subgrid`) 설명이 줄마다 같은
            자리에서 시작합니다. 이름 길이대로 밀리면 목록이 흐트러져
            읽혔습니다. 좁은 화면은 번호 옆 한 칸에 쌓습니다. */}
        <ol className="grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-3 sm:grid-cols-[1.75rem_max-content_minmax(0,1fr)_max-content]">
          {steps.map((s, index) => {
            const on = s.key === step.key;
            return (
              <li
                key={s.key}
                className="relative col-span-full grid grid-cols-subgrid items-start pb-2 last:pb-0"
              >
                {/* 다음 단계로 잇는 세로선. 이 번호 가운데(위 2 + 반지름
                    3.5 = 5.5)에서 다음 번호 가운데까지 긋고, 번호가 그 위를
                    덮습니다. 칸 끝에서 멈추면 다음 번호의 위 여백만큼 끊겨
                    보였습니다. */}
                {index < steps.length - 1 && (
                  <span
                    aria-hidden="true"
                    className="absolute top-5.5 -bottom-5.5 left-3.5 w-px -translate-x-1/2 bg-line-strong"
                  />
                )}
                <span className="relative mt-2 flex size-7 shrink-0 items-center justify-center rounded-full bg-accent font-mono text-body-sm font-semibold text-accent-on">
                  {index + 1}
                </span>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => setPickedKey(s.key)}
                  className={cn(
                    /* 넓은 화면의 칸 간격은 목록 격자와 같아야 합니다(`gap-x-3`).
                       다르면 물려받은 칸 안에서 글이 그만큼 밀립니다. */
                    "col-start-2 flex min-w-0 cursor-pointer flex-col gap-0.5 rounded-card border px-4 py-2.5 text-left transition-colors sm:col-span-3 sm:grid sm:grid-cols-subgrid sm:items-baseline sm:gap-x-3",
                    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                    on
                      ? "border-accent bg-accent-tint"
                      : "border-line-strong bg-surface hover:border-accent",
                  )}
                >
                  {/* 경험 이름 옆에 무엇을 해 본 것인지 한 줄. 이름만으로는
                      어디까지 해 봐야 그 경험인지가 읽히지 않습니다. 좁은
                      화면에서는 이름 아래로 내립니다. */}
                  <span className="text-body font-semibold text-ink">
                    {s.experience}
                  </span>
                  {s.description && (
                    <span className="text-body-sm break-keep text-pretty text-ink-soft">
                      {s.description}
                    </span>
                  )}
                  {/* 설명이 없어도 프로젝트 수는 맨 끝 칸에 섭니다. */}
                  <span className="text-caption text-ink-soft sm:col-start-3">
                    이 회사 프로젝트{" "}
                    <span className="font-medium text-ink">
                      {s.projects.length}개
                    </span>
                    에 나와요
                  </span>
                </button>
              </li>
            );
          })}
        </ol>

        {/* 고른 단계의 근거 — 회사가 겪은 문제 → 프로젝트 → 쌓을 경험. */}
        <div className="border-t border-line-strong pt-5">
          <div ref={boardRef} className="relative">
            <svg
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 hidden h-full w-full overflow-visible lg:block"
            >
              {seen &&
                lines.map((line) => (
                  <path
                    /* 단계를 바꾸면 새로 붙어 처음부터 다시 그어집니다. */
                    key={`${stepKey}|${line.key}`}
                    d={line.d}
                    fill="none"
                    strokeWidth={1.75}
                    pathLength={1}
                    strokeDasharray="1 1"
                    className={cn(
                      "motion-safe:animate-[map-draw_ease-out_both]",
                      line.out ? "stroke-stage-fit" : "stroke-accent",
                    )}
                    style={{
                      animationDuration: `${DRAW_MS}ms`,
                      animationDelay: `${line.out ? DRAW_MS * 0.7 : 0}ms`,
                    }}
                  />
                ))}
              {seen &&
                lines.flatMap((line) =>
                  [line.a, line.b].map((p, i) => (
                    <circle
                      key={`${stepKey}|${line.key}-${i}`}
                      cx={p.x}
                      cy={p.y}
                      r={3}
                      className={line.out ? "fill-stage-fit" : "fill-accent"}
                    />
                  )),
                )}
            </svg>

            {/* 넓은 화면은 세 열이 한 격자입니다 — 열 머리 셋이 한 줄에 서고,
                한 줄의 근거 글과 프로젝트는 같은 높이로 맞춥니다. 쌓을 경험은
                프로젝트 목록 전체의 가운데에 둡니다. 목록과 줄은 열을 물려받아
                (`subgrid`) 머리와 같은 세로줄에 섭니다. 물려받은 칸의 간격은
                격자와 같아야 해서(`gap-x-16`) 따로 적습니다. */}
            <div className="relative grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.7fr)] lg:gap-x-16">
              {/* 열 머리. 좁은 화면은 한 줄로 쌓여 머리가 필요 없습니다. */}
              <Label className="hidden lg:block">
                회사가 겪은 문제 (기술 블로그)
              </Label>
              <Label className="hidden lg:block">이 회사 프로젝트</Label>
              <Label className="hidden lg:block">쌓을 경험</Label>

              <ul className="flex flex-col gap-3 lg:col-span-2 lg:col-start-1 lg:row-start-2 lg:grid lg:grid-cols-subgrid lg:gap-x-16">
                {step.projects.map((project) => (
                  <li
                    key={project.id}
                    className="grid grid-cols-1 gap-1.5 lg:col-span-2 lg:grid-cols-subgrid lg:gap-x-16"
                  >
                    {/* 좁은 화면은 프로젝트를 먼저, 근거 글을 그 아래에
                        적습니다. 넓은 화면은 근거 글이 왼쪽 열입니다. */}
                    <ul className="order-2 flex flex-col gap-1.5 lg:order-1">
                      {project.evidence.map((e) => (
                        <li key={e.id} className="lg:flex lg:flex-1">
                          <a
                            data-node={`evidence:${project.id}:${e.id}`}
                            data-to={`project:${project.id}`}
                            href={e.url}
                            target="_blank"
                            rel="noreferrer"
                            onClick={() =>
                              track("evidence_clicked", { evidence_id: e.id })
                            }
                            className="group block text-caption break-keep text-pretty text-ink-soft transition-colors hover:text-ink lg:flex lg:w-full lg:items-center lg:rounded-card lg:border lg:border-line-strong lg:bg-surface lg:px-3 lg:py-2 lg:text-body-sm lg:text-ink lg:hover:border-accent"
                          >
                            {/* 아이콘이 글 끝에 붙어 흐르도록 한 덩어리로
                                감쌉니다. */}
                            <span>
                              <span className="text-ink-muted lg:hidden">
                                근거
                                <span aria-hidden="true" className="mx-1.5">
                                  ·
                                </span>
                              </span>
                              {e.title}
                              <span className="sr-only"> (새 탭)</span>
                              <ExternalIcon
                                size={12}
                                strokeWidth={1.5}
                                className="ml-1 inline-block align-[-1px] text-ink-muted group-hover:text-accent"
                              />
                            </span>
                          </a>
                        </li>
                      ))}
                    </ul>
                    <p
                      data-node={`project:${project.id}`}
                      data-to="experience"
                      className="order-1 rounded-card border border-accent bg-surface px-3 py-2 text-body-sm font-medium break-keep text-pretty text-ink lg:order-2 lg:flex lg:items-center"
                    >
                      {project.title}
                    </p>
                  </li>
                ))}
              </ul>

              <Down />

              <div className="flex flex-col gap-1.5 lg:col-start-3 lg:row-start-2 lg:self-center">
                <Label className="lg:hidden">쌓을 경험</Label>
                <p
                  data-node="experience"
                  className="flex items-center gap-2 rounded-card border border-dashed border-stage-fit bg-diff-add px-3 py-2.5 text-body font-semibold text-ink ring-4 ring-stage-fit/15"
                >
                  <span
                    aria-hidden="true"
                    className="w-3.5 shrink-0 text-center font-mono text-stage-fit"
                  >
                    +
                  </span>
                  <span className="sr-only">새로 쌓을 경험: </span>
                  {step.experience}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </TerminalWindow>
  );
}

function Label({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span className={cn("text-caption text-ink-muted", className)}>
      {children}
    </span>
  );
}

/** 좁은 화면에서 프로젝트와 경험 사이의 화살표. 넓은 화면은 선이 대신합니다. */
function Down() {
  return (
    <span
      aria-hidden="true"
      className="flex justify-center font-mono text-ink-muted lg:hidden"
    >
      ↓
    </span>
  );
}
