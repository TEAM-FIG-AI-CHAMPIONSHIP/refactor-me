"use client";

import { useEffect, useState } from "react";
import type { Analysis, ExperienceCatalog, ExperienceItem } from "@/types/data";
import { saveExperience, useExperience } from "@/lib/experience-store";
import { beginMatchFlow } from "@/lib/match-flow-store";
import {
  applyAnswer,
  cardsOf,
  pickFollowUpQuestions,
  type FollowUpAnswer,
} from "@/lib/follow-up";
import {
  markFollowUpShown,
  repositoryAskedIds,
  wasFollowUpShown,
} from "@/lib/follow-up-shown";
import { meDiff, type Placed } from "@/lib/me-diff";
import { FollowUpQuestions } from "@/components/experience/FollowUpQuestions";
import { ButtonLink } from "@/components/ui/Button";
import { Empty } from "@/components/ui/state/Empty";
import { ArrowRightIcon } from "@/components/ui/icons";
import { TerminalWindow } from "@/components/ui/TerminalWindow";
import { cn } from "@/lib/cn";
import {
  CardHead,
  FoldedGrid,
  ProjectCard,
} from "@/components/result/SuggestionCards";
import { ExperienceDiff } from "./ExperienceDiff";
import {
  RecommendationRoadmap,
  type RoadmapStepView,
} from "./RecommendationRoadmap";
import { connectionMap, roadmapSteps } from "@/lib/connection-map";

/**
 * 고른 경험을 기준으로 이 회사의 제안을 다시 본 화면.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 이 화면이 답하는 질문은 하나입니다 — **"이 회사 기준으로 나는 지금
 * 어디쯤이고, 다음에 뭘 하면 되나?"** 위아래 두 덩어리가 그 순서대로 답합니다.
 *
 *   위     고른 경험 칩과, 그것을 프로젝트에 필요한 경험과 맞댄
 *          diff(`ExperienceDiff`). 경험 하나가 한 줄 — 쓰이는 것 · 새로 얻을
 *          수 있는 것(+)
 *   아래   프로젝트 두 묶음. 가르는 선은 "필요한 경험 중 안 해 본 게 있나"
 *          하나입니다.
 *            이미 해 본 경험으로 할 수 있는 프로젝트 — 경험해 본 것으로 이
 *              회사가 겪은 문제를 풀어 볼 수 있는 것
 *            새 경험을 얻는 프로젝트 — 경험해 보지 못한 것이 있어 새로 도전해
 *              볼 것. 새로 얻는 경험이 적은 것부터
 *
 * 전에는 하나 모자란 카드를 다 갖춘 카드와 같은 위 묶음("지금 경험에서 바로
 * 이어지는")에 넣어, 가르는 기준이 둘로 읽혔습니다.
 * ─────────────────────────────────────────────────────────────────────────
 *
 * ── 회사 결과 화면과 같은 것 · 다른 것 ─────────────────────────────────
 *
 * 머리(명령 줄 · 제목 · 영역 칩), 프로젝트 카드(`ProjectCard`), 접기
 * (`FoldedGrid`)는 회사 결과 화면과 같습니다. 같은 회사×직무의 같은 제안이라
 * 카드 모양까지 바뀌면 다른 것을 보는 것처럼 읽힙니다.
 *
 * 다른 것은 셋입니다. 맨 위 diff 창과 맨 아래 추천 로드맵
 * (`RecommendationRoadmap`)이 이 화면에만 있고, 두 묶음이 창 하나
 * (`refactor suggest --me`)에 같이 담깁니다. 회사 화면은 무리마다 창이
 * 하나입니다. 회사 화면의 md 내보내기 창은 이 화면에 두지 않습니다.
 *
 * 카드에서는 출발점 줄(`# …해 봤다면`)을 쓰지 않습니다. 경험을 넣지 않은
 * 사람을 위한 가정이라, 경험을 넣은 사람에게는 사실과 다를 수 있습니다(RAG 를
 * 안 해 본 사람에게 "RAG 챗봇을 만들어 봤다면"). 그 자리를 "이 프로젝트에
 * 필요한 경험" 이 맡습니다. 새로 얻는 경험은 위 diff 처럼 `+` 줄입니다.
 * ──────────────────────────────────────────────────────────────────────
 */

type Item = {
  id: string;
  domainId: string;
  title: string;
  from?: string;
  steps: string[];
  evidenceIds: string[];
  itemIds: string[];
};

type Row = Placed<Item>;

/** 화면의 한 묶음. */
type Group = {
  key: "ready" | "grow";
  title: string;
  description: string;
  /** 묶음이 비었을 때 설명 자리에 쓰는 말. */
  empty: string;
  rows: Row[];
};

/* ── 화면 ────────────────────────────────────────────────────────────── */

export function MyStages({
  analysis,
  role,
  catalog,
  itemLabels,
  experienceHref,
  candidateItemIds,
  roleItems,
  selfHref,
}: {
  analysis: Analysis;
  /**
   * 화면 주소의 직무. `experienceHref` 를 만든 값과 같아야 합니다 — 돌아갈
   * 곳을 적는 흐름(`beginMatchFlow`)의 직무가 거기서 읽는 직무(`useMatchFlow`)와
   * 다르면, 검사에서 걸러져 아무 말 없이 역매칭 결과로 돌아갑니다(#312 리뷰).
   * 분석 파일의 `job.slug` 대신 이 값을 씁니다.
   */
  role: string;
  /** 경험 목록. 저장된 경험의 판(`version`)을 읽습니다. */
  catalog: ExperienceCatalog;
  /** 경험 항목 id → 사람이 읽는 이름. 화면에 id 를 내보이지 않기 위해 받습니다. */
  itemLabels: Record<string, string>;
  experienceHref: string;
  /** 이 직무에서 고를 수 있는 항목 id(`roleItemIds()`). diff 의 범위입니다. */
  candidateItemIds: string[];
  /** 이 직무에서 고를 수 있는 항목, 카탈로그 순서. 후속 질문 문구와 범위입니다. */
  roleItems: ExperienceItem[];
  /** 이 화면의 주소. 후속 질문을 이 탭에서 이미 보여 줬는지 적는 열쇠입니다. */
  selfHref: string;
}) {
  const input = useExperience(catalog.version);

  /* ── 후속 질문(#256) ──────────────────────────────────────────────────
     바로 시작할 카드가 없고 둘 이상 모자란 카드가 절반 이상이면 여기서
     묻습니다(조건은 `follow-up.ts`). 답하면 diff 와 아래 묶음이 바로 바뀝니다.
     묻는 곳을 이 화면 하나로 둔 이유는 두 흐름(회사 흐름의 경험 입력 뒤,
     역매칭의 회사 카드 뒤)이 모두 여기를 지나기 때문입니다.

     질문은 경험을 처음 읽었을 때 한 번만 정합니다. 답할 때마다 다시 고르면
     보고 있던 질문이 바뀝니다. 이 탭에서 이미 보여 줬으면 묻지 않습니다
     (`follow-up-shown.ts`). 렌더 중에 정하는 것은 경험이 하이드레이션 뒤에야
     읽히기 때문이고, 보여 줬다고 적는 쓰기는 effect 로 미룹니다 — 렌더가 두 번
     돌 때 첫 번째가 적어 버리면 두 번째가 질문을 지웁니다. */
  const [followUp, setFollowUp] = useState<{
    ids: string[];
    answers: Record<string, FollowUpAnswer>;
  } | null>(null);
  if (followUp === null && input && input.itemIds.length > 0) {
    setFollowUp({
      ids: wasFollowUpShown(selfHref)
        ? []
        : pickFollowUpQuestions({
            cards: cardsOf(analysis),
            chosen: input.itemIds,
            askableItemIds: roleItems.map((item) => item.id),
            /* 역매칭의 저장소 확인 칸에서 이미 물어본 것. 켜지 않은 항목을
               결과 화면이 또 묻지 않습니다. */
            alreadyAskedIds: repositoryAskedIds(),
          }),
      answers: {},
    });
  }
  const asking = (followUp?.ids.length ?? 0) > 0;
  useEffect(() => {
    if (asking) markFollowUpShown(selfHref);
  }, [asking, selfHref]);

  const editExperience = () =>
    beginMatchFlow(role, window.location.pathname + window.location.search);

  /* 경험이 없으면 맞댈 것이 없습니다. 입력 화면으로 바로 보내지 않고 이
     화면이 무엇인지 먼저 보여 줍니다 — 링크를 받고 처음 온 사람이 있습니다. */
  if (!input || input.itemIds.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        <Empty
          title="아직 고른 경험이 없어요"
          description="경험을 알려 주면 이 회사 기술 블로그에서 다룬 주제와 비교해, 이미 해 본 경험으로 할 수 있는 프로젝트와 새 경험을 얻는 프로젝트로 나눠 드려요."
        />
        <ButtonLink
          href={experienceHref}
          className="self-start"
          /* 경험을 다 넣으면 이 화면으로 돌아오게 적어 둡니다(#312 리뷰). */
          onClick={editExperience}
        >
          경험 고르러 가기
          <ArrowRightIcon size={16} />
        </ButtonLink>
      </div>
    );
  }

  const items: Item[] = [
    ...analysis.suggestions.new.map((s) => ({
      id: s.id,
      domainId: s.domainId,
      title: s.title,
      steps: s.steps,
      evidenceIds: s.evidenceIds,
      itemIds: s.coversItemIds,
    })),
    ...analysis.suggestions.deepen.map((s) => ({
      id: s.id,
      domainId: s.domainId,
      title: s.to,
      from: s.from,
      steps: s.steps,
      evidenceIds: s.evidenceIds,
      itemIds: s.fromItemIds,
    })),
  ];

  const evidence = Object.fromEntries(
    analysis.evidence.map((item) => [item.id, item]),
  );
  const label = (id: string) => itemLabels[id] ?? id;
  const diff = meDiff(items, input, candidateItemIds);
  /* 맨 아래 `추천 로드맵` 이 읽는 그래프. */
  const mapPreview = connectionMap({
    projects: items,
    evidence: analysis.evidence,
    chosen: input.itemIds,
    candidateItemIds,
  });
  /* 이 회사 프로젝트에 자주 나오는 경험부터 쌓는 순서(`roadmapSteps`).
     화면에는 id 대신 이름 · 제목을 넘깁니다. */
  const roadmap = roadmapSteps(mapPreview);
  const roadmapView: RoadmapStepView[] = roadmap.map((step) => ({
    key: step.id,
    experience: label(step.id),
    description: roleItems.find((item) => item.id === step.id)
      ?.description,
    /* 이 경험이 나오는 이 회사 프로젝트 전부 — 단계에 적는 "N개에 나와요" 와
       같은 수입니다. 순서는 `/me` 카드처럼 새로 얻을 경험이 적은 것부터.
       프로젝트마다 그 프로젝트가 인용한 근거 글을 함께 넘깁니다. */
    projects: mapPreview.projects
      .filter((p) =>
        mapPreview.itemProject.some(
          (e) => e.from === step.id && e.to === p.id,
        ),
      )
      .map((p) => ({
        id: p.id,
        title: p.title,
        evidence: (items.find((i) => i.id === p.id)?.evidenceIds ?? []).flatMap(
          (id) => evidence[id] ?? [],
        ),
      })),
  }));

  /* 묶음은 둘이고, 가르는 선은 "필요한 경험 중 안 해 본 게 있나" 하나입니다.
     위 묶음은 비어도 남깁니다 — 경험에 따라 화면 구조가 달라 보이지 않게,
     비면 한 줄로 없다고 말합니다(#278). */
  const groups: Group[] = [
    {
      key: "ready",
      title: "이미 해 본 경험으로 할 수 있는 프로젝트",
      description: "경험해 본 것으로 이 회사가 겪은 문제를 풀어 볼 수 있어요",
      empty: "필요한 경험을 모두 해 본 프로젝트는 아직 없어요",
      rows: diff.ready,
    },
    {
      key: "grow",
      title: "새 경험을 얻는 프로젝트",
      description:
        "회사가 관심 있는 문제 중 경험해 보지 못한 것이 있어요. 새로운 프로젝트로 도전해 봐요",
      empty: "프로젝트에 필요한 경험을 모두 해 봤어요",
      rows: diff.grow,
    },
  ];

  /* 카드 안 "필요한 경험". 해 본 것은 diff 의 바뀌지 않은 줄처럼 한 줄로
     잇고, 새로 얻는 것만 diff 의 더한 줄처럼 `+` 와 초록 바탕으로 세웁니다.
     다 해 본 카드는 한 줄로 끝납니다.

     두 줄에 이름표를 답니다 — `내 경험`(고른 경험과 겹치는 것)과 `+ 새로
     얻을 경험`(나머지). 전에는 머리말 "필요한 경험" 하나 옆에 해 본 것을 잇고
     그 아래 `+` 줄을 세웠는데, 옆과 아래가 다른 뜻인데도 머리말 하나에 같이
     걸려 읽혔습니다. 그 위에 "이 프로젝트에 필요한 경험" 머리말도 잠깐
     두었지만, 이름표 두 개로 충분히 읽혀 뺐습니다.

     전에는 경험마다 한 줄씩 테두리 상자 안에 늘어놓고 끝에 `해 봤어요` ·
     `새로 얻어요` 를 달았습니다. 카드 안에 상자가 또 생기고, 다 해 본 카드는
     같은 말이 세 번 반복됐습니다. */
  const renderCard = (
    row: Row,
    onExpandChange: (expanded: boolean) => void,
  ) => (
    <ProjectCard
      steps={row.steps}
      evidenceIds={row.evidenceIds}
      evidence={evidence}
      onExpandChange={onExpandChange}
    >
      <div className="flex flex-col gap-3">
        <CardHead title={row.title} />
        {row.doneIds.length + row.gainedIds.length > 0 && (
          <div className="flex flex-col gap-1 text-caption">
            {row.doneIds.length > 0 && (
              <NeedLine label="내 경험" flush={row.gainedIds.length === 0}>
                {row.doneIds.map(label).join(" · ")}
              </NeedLine>
            )}
            {row.gainedIds.length > 0 && (
              <NeedLine sign="+" label="새로 얻을 경험">
                {row.gainedIds.map(label).join(" · ")}
              </NeedLine>
            )}
          </div>
        )}
      </div>
    </ProjectCard>
  );

  const answer = (id: string, value: FollowUpAnswer) => {
    if (!followUp) return;
    const next = applyAnswer(
      { answers: followUp.answers, itemIds: input.itemIds },
      id,
      value,
    );
    setFollowUp({ ...followUp, answers: next.answers });
    if (next.itemIds !== input.itemIds) {
      saveExperience({ ...input, itemIds: next.itemIds });
    }
  };
  const roleItemById = new Map(roleItems.map((item) => [item.id, item]));

  /* 새 경험 묶음은 하나만 더 얻으면 되는 카드부터 펼칩니다. 접힌 4장을 고를
     때도 같은 순서라, 그런 카드가 영역이 겹친다는 이유로 접히지 않습니다. */
  const firstOf = (rows: Row[]) =>
    new Set(
      rows.filter((row) => row.gainedIds.length <= 1).map((row) => row.id),
    );

  return (
    <div className="flex flex-col gap-12">
      <ExperienceDiff
        chosen={diff.chosen}
        projectCount={diff.ready.length + diff.grow.length}
        used={diff.used}
        wanted={diff.wanted}
        label={label}
        editHref={experienceHref}
        onEdit={editExperience}
      />

      {/* 답하면 위 diff 와 아래 묶음이 바로 바뀝니다. 그래서 둘 사이에 둡니다. */}
      {followUp && asking && (
        <FollowUpQuestions
          items={followUp.ids.flatMap((id) => roleItemById.get(id) ?? [])}
          answers={followUp.answers}
          onAnswer={answer}
        />
      )}

      {/* 두 묶음을 창 하나에 담습니다. 맨 위 diff 와 이 창이 명령 둘(`diff` →
          `suggest`)로 이어져 화면이 한 흐름으로 읽힙니다. 회사 결과 화면은 무리마다 창이 하나라, 창 하나에 두 묶음을
          담는 이 화면과 갈립니다. */}
      <TerminalWindow
        title="refactor suggest --me"
        bodyClassName="bg-paper p-4 font-sans sm:p-6"
      >
        <div className="flex flex-col gap-10">
          {groups.map((group, index) => (
            <section
              key={group.key}
              aria-labelledby={`me-${group.key}`}
              className={cn(
                "flex flex-col gap-5",
                index > 0 && "border-t border-line-strong pt-8",
              )}
            >
              <div className="flex flex-col gap-1">
                <h2
                  id={`me-${group.key}`}
                  className="text-h1 font-semibold text-balance"
                >
                  {group.title}
                  {group.rows.length > 0 && (
                    <span className="ml-2.5 font-mono text-body font-normal text-ink-muted tabular-nums">
                      {group.rows.length}
                    </span>
                  )}
                </h2>
                <p className="text-body text-pretty text-ink-soft">
                  {group.rows.length > 0 ? group.description : group.empty}
                </p>
              </div>
              {group.rows.length > 0 && (
                <FoldedGrid
                  items={group.rows}
                  first={firstOf(group.rows)}
                  renderCard={renderCard}
                />
              )}
            </section>
          ))}
        </div>
      </TerminalWindow>

      {/* 위 프로젝트를 어떤 순서로 하면 이 회사에 가까워지는지(#255).
          프로젝트를 다 본 뒤의 다음 걸음이라 창 아래에 둡니다. 빈 경험이
          없으면(다 해 봤으면) 그릴 로드맵이 없습니다. */}
      {roadmapView.length > 0 && <RecommendationRoadmap steps={roadmapView} />}
    </div>
  );
}

/**
 * 카드 안 "필요한 경험" 의 한 줄 — 기호 · 이름표 · 경험 이름. 이름표 칸 너비를
 * 맞춰 두 줄의 경험 이름이 같은 세로선에서 시작합니다. `+` 줄만 맨 위 diff 의
 * 더한 줄처럼 초록 바탕입니다.
 */
function NeedLine({
  sign,
  flush,
  label,
  children,
}: {
  sign?: "+";
  /**
   * 아래 `+` 줄이 없을 때(다 해 본 카드). 맞출 줄이 없으니 기호 칸 · 안쪽
   * 여백 · 이름표 칸 너비를 빼고 카드 제목과 같은 세로선에서 시작합니다 —
   * 비워 두면 혼자 들여 쓴 것처럼 보였습니다.
   */
  flush?: boolean;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <p
      className={cn(
        "flex gap-2 rounded-card py-0.5",
        !flush && "px-2",
        sign && "bg-diff-add",
      )}
    >
      {!flush && (
        <span
          aria-hidden="true"
          className="w-2 shrink-0 font-mono text-stage-fit"
        >
          {sign}
        </span>
      )}
      <span className={cn("shrink-0 text-ink-muted", !flush && "w-[5.5rem]")}>
        {label}
      </span>
      <span className="min-w-0 text-ink">{children}</span>
    </p>
  );
}
