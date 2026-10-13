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
import { pickedHref, useRoadmapPicks } from "@/lib/roadmap-picks";
import { roadmapFileName } from "@/lib/roadmap-markdown";
import { ButtonLink } from "@/components/ui/Button";
import { Empty } from "@/components/ui/state/Empty";
import { ArrowRightIcon } from "@/components/ui/icons";
import {
  CardHead,
  FoldedGrid,
  ProjectCard,
} from "@/components/result/SuggestionCards";
import { unfoldedOrder } from "@/lib/suggestion-fold";
import { ExperienceDiff } from "./ExperienceDiff";
import { RoadmapExport } from "./RoadmapExport";
import { withJosa } from "./josa";

/**
 * 고른 경험을 기준으로 이 회사의 제안을 다시 본 화면.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 이 화면이 답하는 질문은 하나입니다 — **"이 회사 기준으로 나는 지금
 * 어디쯤이고, 다음에 뭘 하면 되나?"** 위아래 두 덩어리가 그 순서대로 답합니다.
 *
 *   위     내 경험 ↔ 이 회사 프로젝트에 나오는 경험 diff 세 줄
 *          (`ExperienceDiff`). 쓰이는 것 · 안 나오는 것 · 자주 나오는데 안
 *          해 본 것
 *   아래   얻을 수 있는 경험별 프로젝트 묶음(#327 · #328 의 구성).
 *          바로 시작 → 위 `+` 경험마다 → 다른 경험
 *
 * 전에는 프로젝트를 "바로 이어지는 것 / 새 영역" 둘로 나눴습니다. 다 갖춘
 * 카드와 하나 모자란 카드가 같은 묶음이라 가르는 기준이 하나로 읽히지 않았고,
 * 묶음 이름이 "프로젝트를 하면 무엇을 얻나" 를 말하지 않았습니다. 이제 묶음
 * 이름이 곧 얻는 경험입니다.
 * ─────────────────────────────────────────────────────────────────────────
 *
 * ── 회사 결과 화면과 같은 것 · 다른 것 ─────────────────────────────────
 *
 * 머리(명령 줄 · 제목 · 영역 칩), 프로젝트 카드(`ProjectCard`), 접기
 * (`FoldedGrid`), 내보내기 창은 회사 결과 화면과 같습니다. 같은 회사×직무의
 * 같은 제안이라 카드 모양까지 바뀌면 다른 것을 보는 것처럼 읽힙니다.
 *
 * 다른 것은 둘입니다. 맨 위 diff 창이 이 화면에만 있고, 묶음이 창이 아니라
 * 소제목으로 나뉩니다. 회사 화면은 무리마다 창 하나라, 이 화면까지 창을
 * 늘어놓으면 두 화면이 같아 보였습니다.
 *
 * 카드에서는 출발점 줄(`# …해 봤다면`)을 쓰지 않습니다. 경험을 넣지 않은
 * 사람을 위한 가정이라, 경험을 넣은 사람에게는 사실과 다를 수 있습니다(RAG 를
 * 안 해 본 사람에게 "RAG 챗봇을 만들어 봤다면"). 그 자리를 실제로 이어지는 내
 * 경험(✓)이 맡습니다.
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

/** 화면의 한 묶음. 로드맵 글도 같은 묶음 · 같은 이름으로 나눕니다. */
type Group = {
  key: string;
  /** 소제목. 앞에 붙는 `+` 는 따로 그립니다. */
  title: string;
  gain?: string;
  note?: string;
  rows: Row[];
};

/* ── 화면 ────────────────────────────────────────────────────────────── */

/* ── 화면 ────────────────────────────────────────────────────────────── */

export function MyStages({
  analysis,
  role,
  catalog,
  dataVersion,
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
  /** 데이터 판. 주소에 담긴 선택이 이 판에서 나온 것일 때만 읽습니다. */
  dataVersion: string;
  /** 경험 항목 id → 사람이 읽는 이름. 화면에 id 를 내보이지 않기 위해 받습니다. */
  itemLabels: Record<string, string>;
  experienceHref: string;
  /** 이 직무에서 고를 수 있는 항목 id(`roleItemIds()`). diff 의 범위입니다. */
  candidateItemIds: string[];
  /** 이 직무에서 고를 수 있는 항목, 카탈로그 순서. 후속 질문 문구와 범위입니다. */
  roleItems: ExperienceItem[];
  /**
   * 이 화면의 주소. 후속 질문을 이 탭에서 이미 보여 줬는지 적는 열쇠이고,
   * 로드맵 출처 줄에 다는 주소(`pickedHref`)의 앞부분입니다.
   */
  selfHref: string;
}) {
  const input = useExperience(catalog.version);
  const picks = useRoadmapPicks(dataVersion);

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
      <div className="flex max-w-3xl flex-col gap-4">
        <Empty
          title="아직 고른 경험이 없어요"
          description="경험을 알려주면 이 회사 프로젝트와 맞대서, 얻을 수 있는 경험별로 프로젝트를 묶어 드려요."
        />
        <ButtonLink
          href={experienceHref}
          className="self-start"
          /* 경험을 다 넣으면 이 화면(담은 프로젝트 `?picked=` 포함)으로
             돌아오게 적어 둡니다(#312 리뷰). */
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
  const gainAnchor = (itemId: string) => `gain-${itemId}`;

  /* 묶음은 셋입니다. 바로 시작 → 위 `+` 경험마다 → 다른 경험. 비는 묶음은
     그리지 않습니다. */
  const groups: Group[] = [
    {
      key: "ready",
      title: "지금 바로 시작할 수 있는 프로젝트",
      note: "필요한 경험을 이미 다 해 봤어요",
      rows: diff.ready,
    },
    ...diff.gains.map((group) => ({
      key: gainAnchor(group.itemId),
      title: `${withJosa(label(group.itemId), "을", "를")} 얻는 프로젝트`,
      gain: group.itemId,
      rows: group.cards,
    })),
    {
      key: "rest",
      title: "다른 경험을 얻는 프로젝트",
      note: "위에 없는 경험을 얻는 프로젝트예요",
      rows: diff.rest,
    },
  ].filter((group) => group.rows.length > 0);

  /* 카드 아래 경험 줄. 바탕색 없이 기호만 위 diff 와 같은 것을 씁니다.

     얻는 경험 묶음에서는 묶음 이름이 이미 그 경험이라 카드마다 다시 적지
     않습니다. 같이 얻는 나머지만 적습니다. */
  const renderCard = (
    group: Group,
    row: Row,
    onExpandChange: (expanded: boolean) => void,
  ) => {
    const gained = row.gainedIds.filter((id) => id !== group.gain);
    return (
      <ProjectCard
        steps={row.steps}
        evidenceIds={row.evidenceIds}
        evidence={evidence}
        picked={picks.has(row.id)}
        onPick={(next) => (next ? picks.add([row.id]) : picks.remove([row.id]))}
        onExpandChange={onExpandChange}
      >
        <div className="flex flex-col gap-2.5">
          <CardHead title={row.title} />
          {(row.doneIds.length > 0 || gained.length > 0) && (
            <ul className="flex flex-col gap-0.5 text-caption text-ink-soft">
              {row.doneIds.length > 0 && (
                <ExperienceLine sign="✓" hint="이어지는 내 경험">
                  {row.doneIds.map(label).join(" · ")}
                </ExperienceLine>
              )}
              {gained.length > 0 && (
                <ExperienceLine sign="+" hint="얻는 경험">
                  {gained.map(label).join(" · ")}
                  {group.gain ? "도 같이 얻어요" : ""}
                </ExperienceLine>
              )}
            </ul>
          )}
        </div>
      </ProjectCard>
    );
  };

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

  /* 묶음 안은 얻을 경험이 적은 카드부터 펼칩니다. 접힌 4장을 고를 때도 같은
     순서라, 그 경험 하나만 더하면 되는 프로젝트가 접히지 않습니다. */
  const firstOf = (rows: Row[]) =>
    new Set(
      rows.filter((row) => row.gainedIds.length <= 1).map((row) => row.id),
    );

  /* 로드맵에 실을 것. 화면 순서 그대로이고, 두 묶음에 나온 카드는 처음 나온
     묶음에만 적습니다. 묶음 안은 다 펼친 화면과 같은 순서(`unfoldedOrder`)라
     접힌 카드가 글에서만 앞으로 오지 않습니다(#325 리뷰). */
  const seen = new Set<string>();
  const roadmapItems = groups.flatMap((group) =>
    unfoldedOrder(group.rows, { first: firstOf(group.rows) })
      .filter((row) => picks.has(row.id) && !seen.has(row.id))
      .map((row) => {
        seen.add(row.id);
        return {
          id: row.id,
          title: row.title,
          steps: row.steps,
          group: group.key,
          gained:
            row.gainedIds.length > 0
              ? row.gainedIds.map(label).join(" · ")
              : undefined,
        };
      }),
  );

  return (
    <div className="flex flex-col gap-12">
      <ExperienceDiff
        chosenCount={diff.chosenCount}
        used={diff.used}
        unused={diff.unused}
        often={diff.often}
        moreWanted={diff.moreWanted}
        label={label}
        gainHref={(itemId) => `#${gainAnchor(itemId)}`}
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

      {/* 담아 둔 주소를 열었는데 그새 제안이 새로 만들어졌을 때. 말없이 비워
          두면 담은 것이 사라진 것으로 보입니다. */}
      {picks.stale && (
        <p className="text-body-sm break-keep text-ink-soft">
          프로젝트가 새로 만들어져서 담아 둔 것을 다시 골라 주세요.
        </p>
      )}

      <section aria-labelledby="me-groups" className="flex flex-col gap-10">
        <div className="flex max-w-3xl flex-col gap-1.5">
          <h2 id="me-groups" className="text-h1 font-semibold text-balance">
            얻을 수 있는 경험별로 프로젝트를 묶었어요
          </h2>
          <p className="text-body text-pretty text-ink-soft">
            여러 경험을 얻는 프로젝트는 그 경험 묶음마다 나와요.
          </p>
        </div>

        {groups.map((group) => (
          <section
            key={group.key}
            id={group.key}
            aria-labelledby={`${group.key}-h`}
            className="flex scroll-mt-6 flex-col gap-4"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line-strong pb-2.5">
              <h3
                id={`${group.key}-h`}
                className="flex items-baseline gap-2 text-h2 font-semibold"
              >
                {group.gain && (
                  <span aria-hidden="true" className="font-mono text-stage-fit">
                    +
                  </span>
                )}
                {group.title}
                <span className="font-mono text-body font-normal text-ink-muted tabular-nums">
                  {group.rows.length}
                </span>
              </h3>
              {group.note && (
                <p className="text-caption text-ink-muted">{group.note}</p>
              )}
            </div>
            <FoldedGrid
              items={group.rows}
              isPicked={picks.has}
              first={firstOf(group.rows)}
              renderCard={(row, onExpandChange) =>
                renderCard(group, row, onExpandChange)
              }
            />
          </section>
        ))}
      </section>

      <RoadmapExport
        heading={`${analysis.company.name} · ${analysis.job.name} — 내 경험 기준 로드맵`}
        fileName={roadmapFileName(analysis.company.slug, role)}
        sourceHref={pickedHref(
          selfHref,
          roadmapItems.map((item) => item.id),
          dataVersion,
        )}
        /* 화면의 소제목 그대로 내보냅니다. 붙여 넣은 글을 나중에 화면과 맞춰
           볼 사람이 있어서, 여기만 짧은 이름을 따로 두지 않습니다. */
        groupTitles={Object.fromEntries(
          groups.map((group) => [group.key, group.title]),
        )}
        groupOrder={groups.map((group) => group.key)}
        picked={roadmapItems}
      />
    </div>
  );
}

/** 카드 아래 경험 한 줄. 기호는 위 diff 와 같고 바탕색은 쓰지 않습니다. */
function ExperienceLine({
  sign,
  hint,
  children,
}: {
  sign: "✓" | "+";
  /** 스크린리더가 기호 대신 읽는 말. */
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <li className="flex gap-2">
      <span
        aria-hidden="true"
        className={
          sign === "+"
            ? "w-3 shrink-0 font-mono text-stage-fit"
            : "w-3 shrink-0 font-mono text-ink-muted"
        }
      >
        {sign}
      </span>
      <span className="sr-only">{hint}:</span>
      <span className="min-w-0">{children}</span>
    </li>
  );
}
