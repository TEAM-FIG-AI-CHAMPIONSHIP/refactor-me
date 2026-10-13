"use client";

import { useEffect, useState } from "react";
import type {
  Analysis,
  Evidence,
  ExperienceCatalog,
  ExperienceItem,
} from "@/types/data";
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
import { meDiff, type Placed, type ShowDomain } from "@/lib/me-diff";
import { FollowUpQuestions } from "@/components/experience/FollowUpQuestions";
import { pickedHref, useRoadmapPicks } from "@/lib/roadmap-picks";
import { roadmapFileName } from "@/lib/roadmap-markdown";
import { ButtonLink } from "@/components/ui/Button";
import { Empty } from "@/components/ui/state/Empty";
import { cardStyle } from "@/components/ui/Card";
import { ArrowRightIcon, CopyIcon, ExternalIcon } from "@/components/ui/icons";
import {
  CardHead,
  FoldedGrid,
  ProjectCard,
} from "@/components/result/SuggestionCards";
import { unfoldedOrder } from "@/lib/suggestion-fold";
import { ExperienceDiff } from "./ExperienceDiff";
import { RoadmapExport } from "./RoadmapExport";

/**
 * 고른 경험을 기준으로 이 회사의 제안을 다시 본 화면.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 이 화면이 답하는 질문은 하나입니다 — **"이 회사 기준으로 나는 지금
 * 어디쯤이고, 다음에 뭘 하면 되나?"** 세 절이 그 순서대로 답합니다.
 *
 *   ① 지금 어디쯤      내 경험 ↔ 이 회사 프로젝트에 나오는 경험 diff
 *                      (`ExperienceDiff`). 통하는 것 · 안 나오는 것 · 채울 것
 *   ② 통하는 경험      보여 주기. 그 경험이 닿는 이 회사의 문제와 회사가 쓴 글,
 *                      자소서 틀. 내 경험만으로 시작할 수 있는 프로젝트는 여기
 *   ③ 채울 경험        채우기. 이 회사에 많이 나오는 경험부터, 그 경험을 얻는
 *                      프로젝트
 *
 * 전에는 프로젝트를 "바로 이어지는 것 / 새 영역" 둘로 나눴습니다. 다 갖춘
 * 카드와 하나 모자란 카드가 같은 묶음이라 가르는 기준이 하나로 읽히지 않았고,
 * 다 갖춘 카드에도 "만들어 보세요" 라고만 해서 이미 해 본 경험을 왜 또
 * 만드는지가 설명되지 않았습니다. 이제 가르는 선은 "모자란 경험이 있나"
 * 하나입니다 — 없으면 ②에서 보여 주기, 있으면 ③에서 채우기.
 * ─────────────────────────────────────────────────────────────────────────
 *
 * ── 회사 결과 화면과 같은 것 · 다른 것 ─────────────────────────────────
 *
 * 머리(명령 줄 · 제목 · 영역 칩), 프로젝트 카드(`ProjectCard`), 접기
 * (`FoldedGrid`), 내보내기 창은 회사 결과 화면과 같습니다. 같은 회사×직무의
 * 같은 제안이라 카드 모양까지 바뀌면 다른 것을 보는 것처럼 읽힙니다.
 *
 * 다른 것은 둘입니다. 맨 위 diff 창이 이 화면에만 있고, 묶음이 창이 아니라
 * 절 제목으로 나뉩니다. 회사 화면은 무리마다 창 하나라, 이 화면까지 창을
 * 늘어놓으면 두 화면이 같아 보였습니다. 창은 diff 와 내보내기 둘뿐입니다.
 *
 * 카드에서는 출발점 줄(`# …해 봤다면`)을 쓰지 않습니다. 경험을 넣지 않은
 * 사람을 위한 가정이라, 경험을 넣은 사람에게는 사실과 다를 수 있습니다(RAG 를
 * 안 해 본 사람에게 "RAG 챗봇을 만들어 봤다면"). 그 자리를 실제로 이어지는 내
 * 경험(✓)이 맡습니다.
 * ──────────────────────────────────────────────────────────────────────
 */

/** 로드맵의 두 묶음. 화면의 ② · ③ 순서입니다. */
type RoadmapGroup = "ready" | "fill";

const ROADMAP_ORDER: RoadmapGroup[] = ["ready", "fill"];

/** 로드맵 글의 묶음 머리말. 화면의 소제목과 같은 말입니다. */
const ROADMAP_TITLES: Record<RoadmapGroup, string> = {
  ready: "내 경험만으로 시작할 수 있는 프로젝트",
  fill: "모자란 경험을 채우는 프로젝트",
};

/** 내 경험만으로 시작할 수 있는 카드에 붙는 말. 내보내기 글도 그대로 씁니다. */
const READY_NOTE = "지금 바로 시작할 수 있어요";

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
          description="경험을 알려주면 이 회사 프로젝트와 맞대서, 통하는 경험과 채울 경험을 나눠 드려요."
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
  const companyName = analysis.company.name;

  const diff = meDiff(
    items,
    input,
    candidateItemIds,
    analysis.domains.map((domain) => domain.id),
  );
  const fillAnchor = (itemId: string | null) => `fill-${itemId ?? "other"}`;
  /* diff 의 채울 경험 줄이 내려갈 묶음. 묶음 제목이 된 경험은 그 묶음으로,
     카드 한 장뿐이라 "그 밖의 채울 경험" 에 모인 경험은 그쪽으로 갑니다. */
  const fillTarget = new Map<string, string | null>();
  for (const group of diff.fill) {
    if (group.itemId) fillTarget.set(group.itemId, group.itemId);
  }
  for (const group of diff.fill) {
    if (group.itemId !== null) continue;
    for (const card of group.cards) {
      for (const id of card.gainedIds) {
        if (!fillTarget.has(id)) fillTarget.set(id, null);
      }
    }
  }

  /* 카드 아래 경험 줄. 바탕색 없이 기호만 diff 와 같은 것을 씁니다.

     채우기 카드는 묶음 제목이 이미 채울 경험이라 그 이름을 카드마다 다시
     적지 않습니다. 같이 채워지는 나머지만 적습니다. */
  const renderCard = (
    groupItemId: string | null,
    row: Row,
    onExpandChange: (expanded: boolean) => void,
  ) => {
    const alsoGained = row.gainedIds.filter((id) => id !== groupItemId);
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
          {(row.doneIds.length > 0 || alsoGained.length > 0) && (
            <ul className="flex flex-col gap-0.5 text-caption text-ink-soft">
              {row.doneIds.length > 0 && (
                <ExperienceLine sign="✓">
                  {row.doneIds.map(label).join(" · ")}
                </ExperienceLine>
              )}
              {alsoGained.length > 0 && (
                <ExperienceLine sign="+">
                  {alsoGained.map(label).join(" · ")}
                  {groupItemId ? "도 같이 채워요" : " 채워요"}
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

  /* 로드맵에 실을 것. 화면 순서 그대로입니다 — ② 의 바로 시작할 수 있는
     프로젝트, 그다음 ③ 의 묶음 순서. 묶음 안은 다 펼친 화면과 같은 순서
     (`unfoldedOrder`, 창과 같은 `first`)라 접힌 카드가 글에서만 앞으로 오지
     않습니다(#325 리뷰). */
  const stepIds = (rows: Row[]) =>
    new Set(rows.filter((row) => row.bucket === "step").map((row) => row.id));
  const roadmapItems = [
    ...unfoldedOrder(diff.ready).map((row) => ({
      row,
      group: "ready" as const,
    })),
    ...diff.fill.flatMap((group) =>
      unfoldedOrder(group.cards, { first: stepIds(group.cards) }).map(
        (row) => ({ row, group: "fill" as const }),
      ),
    ),
  ]
    .filter(({ row }) => picks.has(row.id))
    .map(({ row, group }) => ({
      id: row.id,
      title: row.title,
      steps: row.steps,
      group,
      ready: group === "ready" ? READY_NOTE : undefined,
      gained:
        group === "fill" && row.gainedIds.length > 0
          ? row.gainedIds.map(label).join(" · ")
          : undefined,
    }));

  const domainById = new Map(
    analysis.domains.map((domain) => [domain.id, domain]),
  );

  return (
    <div className="flex flex-col gap-14">
      {/* ① 지금 어디쯤 */}
      <ExperienceDiff
        shared={diff.shared}
        mineOnly={diff.mineOnly}
        wanted={diff.wanted}
        label={label}
        fillHref={(itemId) =>
          fillTarget.has(itemId)
            ? `#${fillAnchor(fillTarget.get(itemId) ?? null)}`
            : undefined
        }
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

      {/* ② 통하는 경험 — 통하는 경험이 하나도 없으면 절을 통째로 뺍니다.
          diff 가 이미 "아직 없어요" 를 말합니다. */}
      {diff.show.length > 0 && (
        <section aria-labelledby="me-show" className="flex flex-col gap-6">
          <SectionHead
            id="me-show"
            title="통하는 경험은 이렇게 보여 주세요"
            description="새로 만들지 않아도 돼요. 해 본 경험이 닿는 이 회사의 문제와 회사가 그 문제를 쓴 글이에요. 자소서와 면접에서 이 문제의 말로 내 경험을 이어 보세요."
          />
          <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {diff.show.map((show) => {
              const domain = domainById.get(show.domainId);
              if (!domain) return null;
              return (
                <li key={show.domainId}>
                  <DomainCard
                    companyName={companyName}
                    domainLabel={domain.label}
                    show={show}
                    posts={domain.evidenceIds.flatMap(
                      (id) => evidence[id] ?? [],
                    )}
                    label={label}
                  />
                </li>
              );
            })}
          </ul>

          {diff.ready.length > 0 && (
            <div className="flex flex-col gap-4 pt-2">
              <SubHead
                title="처음부터 만들어 보고 싶다면"
                description={`내 경험만으로 시작할 수 있는 프로젝트 ${diff.ready.length}개예요. 해 본 것을 ${companyName}의 문제에 맞춰 다시 보여 줄 때 쓰세요.`}
              />
              <FoldedGrid
                items={diff.ready}
                isPicked={picks.has}
                renderCard={(row, onExpandChange) =>
                  renderCard(null, row, onExpandChange)
                }
              />
            </div>
          )}
        </section>
      )}

      {/* ③ 채울 경험 */}
      {diff.fill.length > 0 && (
        <section aria-labelledby="me-fill" className="flex flex-col gap-8">
          <SectionHead
            id="me-fill"
            title="모자란 경험은 프로젝트로 채워요"
            description="이 회사 프로젝트에 많이 나오는 경험부터 묶었어요. 하나만 채우면 되는 프로젝트가 묶음 맨 앞에 와요."
          />
          {diff.fill.map((group) => {
            const wanted = diff.wanted.find((w) => w.itemId === group.itemId);
            return (
              <section
                key={group.itemId ?? "other"}
                id={fillAnchor(group.itemId)}
                aria-label={
                  group.itemId
                    ? `${label(group.itemId)} 채우기`
                    : "그 밖의 채울 경험"
                }
                className="flex scroll-mt-6 flex-col gap-4"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line-strong pb-2.5">
                  <h3 className="flex items-baseline gap-2 text-h2 font-semibold">
                    {group.itemId ? (
                      <>
                        <span
                          aria-hidden="true"
                          className="font-mono text-stage-fit"
                        >
                          +
                        </span>
                        {label(group.itemId)}
                      </>
                    ) : (
                      "그 밖의 채울 경험"
                    )}
                  </h3>
                  <p className="text-caption text-ink-muted">
                    {wanted ? (
                      <>
                        이 회사 프로젝트{" "}
                        <span className="font-mono tabular-nums">
                          {wanted.count}
                        </span>
                        개에 나와요
                      </>
                    ) : (
                      "이 회사 프로젝트에 한 번씩 나오는 경험이에요"
                    )}
                    {group.unlocks > 0 && (
                      <>
                        {" · "}
                        {group.itemId ? "이것만 채우면 " : "하나만 채우면 "}
                        <span className="font-mono text-ink tabular-nums">
                          {group.unlocks}
                        </span>
                        개 바로 시작
                      </>
                    )}
                  </p>
                </div>
                <FoldedGrid
                  items={group.cards}
                  isPicked={picks.has}
                  first={stepIds(group.cards)}
                  renderCard={(row, onExpandChange) =>
                    renderCard(group.itemId, row, onExpandChange)
                  }
                />
              </section>
            );
          })}
        </section>
      )}

      <RoadmapExport
        heading={`${companyName} · ${analysis.job.name} — 내 경험 기준 로드맵`}
        fileName={roadmapFileName(analysis.company.slug, role)}
        sourceHref={pickedHref(
          selfHref,
          roadmapItems.map((item) => item.id),
          dataVersion,
        )}
        /* 화면에 쓴 문장 그대로 내보냅니다. 붙여 넣은 글을 나중에 화면과 맞춰
           볼 사람이 있어서, 여기만 짧은 이름을 따로 두지 않습니다. */
        groupTitles={ROADMAP_TITLES}
        groupOrder={ROADMAP_ORDER}
        picked={roadmapItems}
      />
    </div>
  );
}

/* ── 부품 ────────────────────────────────────────────────────────────── */

/** ② · ③ 의 절 제목. 회사 화면의 창 제목과 같은 크기라 카드보다 먼저 읽힙니다. */
function SectionHead({
  id,
  title,
  description,
}: {
  id: string;
  title: string;
  description: string;
}) {
  return (
    <div className="flex max-w-3xl flex-col gap-1.5">
      <h2 id={id} className="text-h1 font-semibold text-balance">
        {title}
      </h2>
      <p className="text-body text-pretty text-ink-soft">{description}</p>
    </div>
  );
}

function SubHead({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="flex max-w-3xl flex-col gap-1">
      <h3 className="text-h2 font-semibold">{title}</h3>
      <p className="text-body-sm text-pretty text-ink-soft">{description}</p>
    </div>
  );
}

/** 카드 아래 경험 한 줄. 기호는 diff 와 같고 바탕색은 쓰지 않습니다. */
function ExperienceLine({
  sign,
  children,
}: {
  sign: "✓" | "+";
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
      <span className="sr-only">
        {sign === "+" ? "같이 얻을 경험:" : "이어지는 내 경험:"}
      </span>
      <span className="min-w-0">{children}</span>
    </li>
  );
}

/** 회사 글은 이만큼만 이름을 적고 나머지는 수로 줄입니다. */
const POSTS_SHOWN = 2;

/**
 * 보여 주기 카드 하나 — 이 회사가 풀고 있는 문제(영역)와, 거기 닿는 내 경험.
 *
 * 모두 게시본에 있는 값입니다. 영역 이름, 그 영역의 근거 글, 영역 카드에 적힌
 * 경험 항목. 자소서 틀은 이 값으로 앞을 채우고 내 이야기가 들어갈 자리는
 * 비웁니다 — 그 빈칸까지 채우려면 생성이 필요해서 이번에는 두지 않습니다.
 */
function DomainCard({
  companyName,
  domainLabel,
  show,
  posts,
  label,
}: {
  companyName: string;
  domainLabel: string;
  show: ShowDomain;
  posts: Evidence[];
  label: (id: string) => string;
}) {
  const mineNames = show.mine.map((entry) => label(entry.itemId));
  const lead = posts[0];
  /* 회사 이름 뒤에는 조사를 붙이지 않습니다. 영문 이름(`NHN Cloud`)은 끝
     글자로 받침을 가릴 수 없습니다. */
  const template = [
    lead
      ? `${companyName}의 「${lead.title}」 글에서 ${domainLabel} 이야기를 읽었습니다.`
      : `${companyName}에서 ${domainLabel} 일을 하고 있다는 것을 알게 됐습니다.`,
    `저는 ${mineNames.slice(0, 2).join(", ")} 경험으로 (     )을 해 봤고, 이 경험을 이 문제에 (     ) 이어 보고 싶습니다.`,
  ].join(" ");

  return (
    <article
      className={cardStyle("static", {
        className: "flex h-full flex-col gap-4 p-5",
      })}
    >
      <div className="flex flex-col gap-1">
        <p className="text-caption text-ink-muted">이 회사가 풀고 있는 문제</p>
        <h3 className="text-h2 font-semibold text-pretty">{domainLabel}</h3>
        <p className="text-body-sm text-ink-soft">
          이 문제의 프로젝트{" "}
          <span className="font-mono tabular-nums">{show.total}</span>개 중{" "}
          <span className="font-mono tabular-nums">{show.touched}</span>개에 내
          경험이 들어가요
        </p>
      </div>

      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-body-sm">
        <dt className="text-ink-muted">닿는 경험</dt>
        <dd className="flex flex-col gap-0.5">
          {show.mine.map(({ itemId, count }) => (
            <span key={itemId} className="flex gap-2">
              <span
                aria-hidden="true"
                className="w-3 shrink-0 font-mono text-ink-muted"
              >
                ✓
              </span>
              <span className="min-w-0">
                {label(itemId)}{" "}
                <span className="font-mono text-caption text-ink-muted tabular-nums">
                  {count}
                </span>
              </span>
            </span>
          ))}
        </dd>
        {posts.length > 0 && (
          <>
            <dt className="text-ink-muted">회사 글</dt>
            <dd className="flex flex-col gap-1">
              {posts.slice(0, POSTS_SHOWN).map((post) => (
                <a
                  key={post.id}
                  href={post.url}
                  target="_blank"
                  rel="noreferrer"
                  className="group flex gap-1.5 text-ink hover:text-accent"
                >
                  <span className="min-w-0 underline decoration-line-strong underline-offset-4 group-hover:decoration-accent">
                    {post.title}
                  </span>
                  <ExternalIcon
                    size={13}
                    className="mt-1.5 shrink-0 text-ink-muted"
                  />
                </a>
              ))}
              {posts.length > POSTS_SHOWN && (
                <span className="text-caption text-ink-muted">
                  외 {posts.length - POSTS_SHOWN}편
                </span>
              )}
            </dd>
          </>
        )}
      </dl>

      <details className="group mt-auto border-t border-line pt-3">
        <summary className="flex min-h-9 cursor-pointer list-none items-center gap-1.5 text-body-sm text-accent [&::-webkit-details-marker]:hidden">
          <span
            aria-hidden="true"
            className="font-mono text-caption group-open:rotate-90"
          >
            ›
          </span>
          자소서 틀 보기
        </summary>
        <div className="mt-2 flex flex-col gap-3 rounded-card bg-sunken p-4">
          <p className="text-body-sm text-pretty">{template}</p>
          <CopyButton text={template} />
        </div>
      </details>
    </article>
  );
}

function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        navigator.clipboard
          ?.writeText(text)
          .then(() => {
            setDone(true);
            setTimeout(() => setDone(false), 1600);
          })
          .catch(() => {});
      }}
      className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 self-start text-caption text-ink-soft hover:text-ink"
    >
      <CopyIcon size={14} />
      {done ? "복사했어요" : "복사"}
    </button>
  );
}
