"use client";

import type { Analysis } from "@/types/data";
import { stageForSuggestion, type Stage } from "@/lib/personalize";
import { useExperience } from "@/lib/experience-store";
import { StageBadge, STAGE_ORDER } from "@/components/ui/StageBadge";
import { ButtonLink } from "@/components/ui/Button";
import { cardStyle } from "@/components/ui/Card";
import { Empty } from "@/components/ui/state/Empty";
import { ArrowRightIcon } from "@/components/ui/icons";

/**
 * 제안을 세 칸으로 나눠 그립니다.
 *
 * 칸 이름은 회사를 나누는 화면(`ReverseStages`)과 다릅니다 — 거기서는 회사가
 * "잘 맞아요" 지만 여기서는 제안이 "이미 한 것" 입니다. 색과 코드(FIT/STEP/FAR)
 * 는 그대로 두어 두 화면이 같은 체계로 읽히게 합니다.
 *
 * 세 칸을 모두 노출합니다. 비어 있어도 접거나 숨기지 않습니다 — "아직 빈 곳"
 * 이 비었다는 것은 좋은 소식이고, 칸이 사라지면 그 소식을 전할 자리가 없습니다.
 *
 * 줄을 세우지 않습니다. 칸 안에서는 데이터가 준 순서 그대로입니다.
 */
const STAGE_TITLE: Record<Stage, string> = {
  fit: "이미 한 것",
  step: "다음 단계",
  far: "아직 빈 곳",
};

const STAGE_NOTE: Record<Stage, string> = {
  fit: "고른 경험이 이 제안이 쓰는 것과 겹쳐요",
  step: "한 가지만 더 해두면 겹쳐요",
  far: "겹치는 경험이 아직 없을 뿐, 못 한다는 뜻은 아니에요",
};

/** 칸마다 빈 것의 뜻이 달라서 문장도 다릅니다. */
const STAGE_EMPTY: Record<Stage, string> = {
  fit: "겹치는 제안이 아직 없어요. 아래 두 칸을 보세요.",
  step: "한 가지만 더 하면 되는 제안이 없어요.",
  far: "지금 순서를 미뤄 둘 제안이 없어요.",
};

type Row = {
  id: string;
  /** 신규는 제목, 심화는 도착점. 카드에서 가장 진한 글자입니다. */
  title: string;
  /** 심화의 출발점. 신규에는 없습니다. */
  from?: string;
  stage: Stage;
  /** 아직 안 골라 둔 경험 항목. `step` 일 때 한 개입니다. */
  missing: string[];
};

export function MyStages({
  analysis,
  catalogVersion,
  itemLabels,
  experienceHref,
}: {
  analysis: Analysis;
  catalogVersion: number;
  /** 경험 항목 id → 사람이 읽는 이름. 화면에 id 를 내보이지 않기 위해 받습니다. */
  itemLabels: Record<string, string>;
  /** 경험 입력 화면. 회사 흐름 전용 주소라 세션에 복귀 경로를 적을 필요가 없습니다. */
  experienceHref: string;
}) {
  const input = useExperience(catalogVersion);

  /* 경험이 없으면 나눌 기준이 없습니다. 입력 화면으로 바로 보내지 않고 이
     화면이 무엇인지 먼저 보여 줍니다 — 링크를 받고 처음 온 사람이 있습니다.

     고른 항목이 하나도 없는 경우도 같습니다. 그대로 두면 모든 제안이
     `아직 빈 곳` 으로 몰려, 나눠 준 것처럼 보이지만 실은 아무것도 나누지
     못한 화면이 됩니다. */
  if (!input || input.itemIds.length === 0) {
    return (
      <div className="flex max-w-3xl flex-col gap-4">
        <Empty
          title="아직 고른 경험이 없어요"
          description="만든 것을 알려주면 이 회사의 제안을 이미 한 것·다음 단계·아직 빈 곳으로 나눠 드려요."
        />
        <ButtonLink
          href={experienceHref}
          className="self-start"
        >
          경험 고르러 가기
          <ArrowRightIcon size={16} />
        </ButtonLink>
      </div>
    );
  }

  const rows: Row[] = [
    ...analysis.suggestions.new.map((s) => ({
      id: s.id,
      title: s.title,
      ...stageForSuggestion(s.coversItemIds, input),
    })),
    ...analysis.suggestions.deepen.map((s) => ({
      id: s.id,
      title: s.to,
      from: s.from,
      ...stageForSuggestion(s.fromItemIds, input),
    })),
  ];

  return (
    <div className="flex flex-col gap-8">
      {STAGE_ORDER.map((stage) => {
        const inStage = rows.filter((row) => row.stage === stage);
        return (
          <section key={stage} className="flex flex-col gap-3.5">
            <div className="flex flex-wrap items-baseline gap-3 border-b border-line-strong pb-2.5">
              <h2 className="text-h2 font-semibold text-ink">
                {STAGE_TITLE[stage]}
              </h2>
              <StageBadge stage={stage} label={STAGE_TITLE[stage]} />
              <span className="text-caption text-ink-muted">
                {STAGE_NOTE[stage]}
              </span>
              <span className="ml-auto font-mono text-meta text-ink-muted tabular-nums">
                {inStage.length}개
              </span>
            </div>

            {inStage.length > 0 ? (
              <ul className="flex flex-col gap-3">
                {inStage.map((row) => (
                  <li key={row.id}>
                    <article
                      className={cardStyle("static", {
                        className: "flex flex-col gap-1.5 p-5 sm:p-6",
                      })}
                    >
                      {row.from && (
                        <p className="text-caption text-ink-muted">{row.from}</p>
                      )}
                      <h3 className="text-h3 font-semibold text-pretty">
                        {row.title}
                      </h3>
                      {/* `step` 에만 적습니다. `far` 는 모자란 것이 여럿이라
                          늘어놓으면 할 일 목록처럼 읽히고, `fit` 은 모자란
                          것이 없습니다. */}
                      {stage === "step" && row.missing.length === 1 && (
                        <p className="text-body-sm text-ink-soft">
                          한 걸음 — {itemLabels[row.missing[0]] ?? row.missing[0]}
                        </p>
                      )}
                    </article>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-body-sm text-ink-soft">{STAGE_EMPTY[stage]}</p>
            )}
          </section>
        );
      })}
    </div>
  );
}
