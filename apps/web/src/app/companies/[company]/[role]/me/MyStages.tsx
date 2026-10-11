"use client";

import { useEffect, useState } from "react";
import type { Analysis, Evidence, ExperienceItem } from "@/types/data";
import {
  mePlacement,
  type Stage,
} from "@/lib/personalize";
import { saveExperience, useExperience } from "@/lib/experience-store";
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
import { FollowUpQuestions } from "@/components/experience/FollowUpQuestions";
import { useRoadmapPicks } from "@/lib/roadmap-picks";
import { StageBadge, STAGE_ORDER } from "@/components/ui/StageBadge";
import { ButtonLink } from "@/components/ui/Button";
import { cardStyle } from "@/components/ui/Card";
import { CheckMark } from "@/components/ui/CheckMark";
import { Empty } from "@/components/ui/state/Empty";
import { ArrowRightIcon, ChevronDownIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import { RoadmapExport } from "./RoadmapExport";
import { IssueButton } from "@/components/result/IssueButton";

/**
 * 고른 경험을 기준으로 이 회사의 제안을 다시 본 화면.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 분류가 아니라 **할 말**을 그립니다.
 *
 * 전에는 제안을 세 칸에 나눠 놓기만 했습니다. 칸 이름이 "이미 한 것"·"아직
 * 빈 곳" 처럼 상태를 말할 뿐이라, 카드를 다 읽고도 무엇을 하라는 것인지
 * 보이지 않았습니다. 특히 `far` 는 제목만 있는 카드가 경험 5개 기준 평균
 * 5.3장 쌓여 화면의 68% 를 차지했습니다 — 가장 덜 급한 칸이 가장 컸습니다.
 *
 * 세 절을 가르는 것은 카드에 적을 수 있는 경험, 곧 이 직무에서 아직 안 해본
 * 것이 몇 개인가입니다(`mePlacement()`).
 *
 *   FIT     얻을 경험 0개, 요구를 다 갖춤 → 지금 바로 시작
 *   STEP    얻을 경험 1개               → 다음 목표
 *   FAR     얻을 경험 2개 이상           → 도전해보기
 *   unnamed 아직 못 하는데 적을 이름이 없음 → 도전해보기 맨 아래
 *
 * `다음 목표`와 `도전해보기`는 프로젝트를 앞에 둡니다. 카드에는 그 프로젝트를
 * 하면 얻을 수 있는 경험 이름을 붙입니다. 경험을 앞에 세워 "이걸 배워야
 * 프로젝트를 할 수 있다"고 읽히지 않게 합니다.
 * ─────────────────────────────────────────────────────────────────────────
 */
/**
 * 절 제목은 **명사구**입니다(`docs/design-system.md` 말투). 묻는 화면만
 * 질문형이고, 단계·결과 화면의 제목은 "여기가 어디인지" 알려 주는 이름표라
 * 짧게 스캔돼야 합니다. 따뜻함은 제목이 아니라 바로 아래 설명 한 줄이 맡습니다.
 *
 * ── 자격이 아니라 순서입니다 ──────────────────────────────────────────
 *
 * 전 이름은 "지금 바로 만들 수 있는 것 / 한 가지만 채우면 만들 수 있는 것 /
 * 경험을 더 쌓아야 만들 수 있는 것" 이었습니다. 셋 다 **할 수 있다·없다**로
 * 말해서 자격 심사처럼 읽혔습니다. 그런데 여기서 권하는 것은 *만들어 볼
 * 과제*이고, 그 과제를 만들면 경험은 어차피 채워집니다 — "경험이 비었다" 는
 * 결격 사유가 아니라 **한 번에 새로 배워야 하는 양**입니다.
 *
 * 그래서 셋을 순서로 부릅니다. 세 칸을 가르는 수(모자란 경험 0 / 1 / 2 이상,
 * `stageForSuggestion()`)가 그대로 "무엇부터 만들까" 의 답이라 이름과 판정이
 * 같은 말을 하게 됩니다. 실제로 STEP 하나를 만들면 그 경험이 채워져 FAR 이
 * STEP·FIT 으로 내려오므로, 세 칸은 분류가 아니라 움직이는 순서입니다(#221).
 *
 * "것" 을 셋 다 달고 있던 것도 함께 덜어냅니다 — 제목·설명·카드가 한 화면에서
 * "것" 을 여남은 번 되풀이하고 있었습니다.
 * ──────────────────────────────────────────────────────────────────────
 */
const STAGE_TITLE: Record<Stage, string> = {
  fit: "지금 바로 시작",
  step: "다음 목표",
  far: "도전해보기",
};

/**
 * 칸 제목 옆의 한 줄. 아래에는 프로젝트가 놓이고, 그 카드에 얻을 경험이
 * 붙습니다(#282).
 */
const STAGE_NOTE: Record<Stage, string> = {
  fit: "고른 경험으로 아래 프로젝트를 바로 시작할 수 있어요",
  step: "아래 프로젝트를 하면 경험을 하나 얻을 수 있어요",
  far: "아래 프로젝트를 하면 여러 경험을 얻을 수 있어요",
};

type Item = {
  id: string;
  title: string;
  from?: string;
  steps: string[];
  evidenceIds: string[];
  itemIds: string[];
};

/* ── 조각들 ──────────────────────────────────────────────────────────── */

function SectionHead({
  stage,
  count,
  noun,
  unit,
  showNote = false,
}: {
  stage: Stage;
  count: number;
  /**
   * 무엇을 센 수인지. 세 칸 모두 프로젝트 수입니다. 이름 없이 숫자만 놓이면
   * 서로 비교되는 것처럼 보입니다. 리뷰에서 실제로 "3개가 뭐지" 가
   * 나왔습니다(#221).
   */
  noun: string;
  unit: string;
  /** 아래 목록이 이 문장과 맞을 때만. 빈 칸의 `아직 없어요`와는 같이 두지 않습니다. */
  showNote?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-baseline gap-3 border-b border-line-strong pb-2.5">
      <h2 className="text-h2 font-semibold text-ink">{STAGE_TITLE[stage]}</h2>
      {/* 옆의 제목이 이미 무엇인지 말하므로 배지는 코드만 답니다. 색을 못 보는
          경우를 위해 코드는 남깁니다. */}
      <StageBadge stage={stage} label={null} />
      {showNote && (
        <span className="text-caption text-ink-muted">{STAGE_NOTE[stage]}</span>
      )}
      {/* 0이면 숫자 줄을 두지 않습니다. `프로젝트 0개`는 바로 아래 `아직 없어요`와
          같은 말을 두 번 합니다. 세는 이름은 고딕, 수는 고정폭입니다. */}
      {count > 0 && (
        <span className="ml-auto flex items-baseline gap-1.5 text-caption text-ink-muted">
          {noun}
          <span className="font-mono text-meta tabular-nums">
            {count}
            {unit}
          </span>
        </span>
      )}
    </div>
  );
}

/**
 * 칸에 프로젝트가 없을 때의 한 줄.
 *
 * 세 칸은 비어도 제목을 남깁니다(#278). FIT만 자리를 지키고 STEP·FAR는
 * 통째로 빠지면, 고른 경험에 따라 단계가 한두 개로 줄어 보입니다.
 * 마침표는 찍지 않습니다. 절 안의 짧은 상태 표시라, 위 설명과 아래 묶음
 * 머리말이 마침표 없이 이어집니다.
 */
function EmptyStage() {
  return <p className="text-body-sm text-ink-muted">아직 없어요</p>;
}

/** 담기 표시. 카드 전체가 아니라 이 줄만 누르게 둡니다 — 카드 안에 펼치기와 링크가 있습니다. */
function PickToggle({
  picked,
  onToggle,
  label,
}: {
  picked: boolean;
  onToggle: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={picked}
      /* `items-start` + `gap-2.5` 는 `StepList` 와 같은 값입니다. `CheckMark`
         의 inline 이 `mt-[3.5px]` 로 글줄 중앙에 맞춰져 있어서, 줄을
         `items-center` 로 두면 그 여백이 그대로 아래로 밀립니다 — 그래서
         옆에 선 것과 가운데가 어긋나 보였습니다.

         hover 는 **먹색**입니다. 이 화면의 약속은 하나입니다 — 옮겨 가는
         것(링크·새 탭)만 강조색이고, 제자리에서 켜고 끄는 것은 먹색입니다.
         담기는 옮겨 가지 않습니다. 글자만으로는 움직임이 작아 보이지만
         `CheckMark` 의 네모 테두리가 `group-hover:border-accent` 로 함께
         반응합니다. */
      className="group flex cursor-pointer items-start gap-2.5 text-body-sm text-ink-soft transition-colors hover:text-ink"
    >
      <CheckMark checked={picked} placement="inline" />
      <span className={cn(picked && "text-ink")}>{label}</span>
    </button>
  );
}

/**
 * 제안 하나.
 *
 * `steps` 는 접어 둡니다. 원본 결과 화면은 줄마다 체크박스를 깔지만(조합당
 * 평균 42.7개) 거기서는 그게 화면의 일입니다 — 이번에 할 것을 세밀하게
 * 추리는 자리니까요. 여기서는 같은 노동을 또 시키지 않습니다. 담기는 **제안
 * 단위**이고, `steps` 는 무엇을 하게 되는지 확인하고 싶을 때만 펼칩니다.
 */
function SuggestionRow({
  item,
  links,
  picked,
  onToggle,
  issue,
  continuingExperience,
  gainedExperience,
}: {
  item: Item;
  links: Evidence[];
  picked: boolean;
  onToggle: () => void;
  issue: React.ReactNode;
  /** FIT 카드에만. 이 프로젝트와 이어지는, 이미 해 본 경험 이름. */
  continuingExperience?: string;
  /** STEP·FAR 카드. 이 프로젝트를 하면 얻을 수 있는 경험 이름. */
  gainedExperience?: string;
}) {
  let blogCount = 0;
  for (const link of links) {
    if (link.source === "blog") blogCount += 1;
  }

  return (
    <article
      className={cardStyle("static", {
        className: cn(
          "flex flex-col gap-3 p-4 sm:p-5",
          picked && "border-accent",
        ),
      })}
    >
      <div className="flex flex-col gap-1">
        {item.from && (
          <p className="text-caption text-ink-muted">{item.from}</p>
        )}
        <h3 className="text-h3 font-semibold text-pretty">{item.title}</h3>
        {continuingExperience && (
          <p className="text-body-sm break-keep text-ink-soft">
            이어지는 내 경험: {continuingExperience}
          </p>
        )}
        {gainedExperience && (
          <p className="text-body-sm break-keep text-ink-soft">
            이 프로젝트로 얻을 수 있는 경험: {gainedExperience}
          </p>
        )}
      </div>

      {/* 둘 다 왼쪽에서 시작합니다. 카드 안의 다른 줄이 모두 왼쪽 정렬이라
          이 줄만 벌려 두면 혼자 떨어져 보입니다. */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <PickToggle
          picked={picked}
          onToggle={onToggle}
          /* 담은 뒤에도 문구는 그대로입니다. 상태는 네모 · 카드 테두리 ·
             글자 진하기가 이미 말하고 있어서, 글까지 바꾸면 바뀐 글을 다시
             읽어야 합니다. 결과 화면 체크박스도 체크해도 글이 그대로입니다. */
          label="로드맵에 담기"
        />
        {issue}
      </div>

      {/* `group/steps` 로 이름을 붙입니다. 이름 없이 `group` 만 쓰면
          `group-open:` 이 `:where(.group):is([open]) *` 로 풀려 **조상 중
          아무 열린 group 이나** 잡습니다 — 묶음이 펼쳐져 있으면 접혀 있는
          이 줄의 화살표까지 같이 돌아갔습니다. */}
      <details className="group/steps border-t border-line pt-3">
        <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 text-caption text-ink-muted transition-colors hover:text-ink">
          해볼 것
          <span className="font-mono text-meta tabular-nums">
            {item.steps.length}
          </span>
          가지
          {blogCount > 0 && (
            <>
              <span aria-hidden="true">·</span>
              이 회사 블로그 글
              <span className="font-mono text-meta tabular-nums">
                {blogCount}
              </span>
              편
            </>
          )}
          <ChevronDownIcon
            size={13}
            className="transition-transform group-open/steps:rotate-180"
          />
        </summary>
        {/* 펼쳐도 줄마다 체크박스를 깔지 않습니다 — 담기는 제안 단위입니다. */}
        <ul className="mt-2.5 flex flex-col gap-1.5">
          {item.steps.map((step) => (
            <li
              key={step}
              className="text-body-sm break-keep text-ink-soft before:mr-2 before:text-ink-muted before:content-['·']"
            >
              {step}
            </li>
          ))}
        </ul>
        {links.length > 0 && (
          <ul className="mt-3 flex flex-col gap-1.5 border-t border-line pt-2.5">
            {links.map((e) => (
              <li key={e.id}>
                <a
                  href={e.url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-caption"
                >
                  {e.title}
                </a>
              </li>
            ))}
          </ul>
        )}
      </details>
    </article>
  );
}

/* ── 화면 ────────────────────────────────────────────────────────────── */

export function MyStages({
  analysis,
  catalogVersion,
  dataVersion,
  itemLabels,
  experienceHref,
  candidateItemIds,
  resultHref,
  roleItems,
  selfHref,
}: {
  analysis: Analysis;
  catalogVersion: number;
  /** 데이터 판. 주소에 담긴 선택이 이 판에서 나온 것일 때만 읽습니다. */
  dataVersion: string;
  /** 경험 항목 id → 사람이 읽는 이름. 화면에 id 를 내보이지 않기 위해 받습니다. */
  itemLabels: Record<string, string>;
  experienceHref: string;
  /** 이 직무에서 고를 수 있는 항목 id(`roleItemIds()`). 묶음 이름의 범위입니다. */
  candidateItemIds: string[];
  /** 이슈 본문에 적을 출처. */
  resultHref: string;
  /** 이 직무에서 고를 수 있는 항목, 카탈로그 순서. 후속 질문 문구와 범위입니다. */
  roleItems: ExperienceItem[];
  /** 이 화면의 주소. 후속 질문을 이 탭에서 이미 보여 줬는지 적는 열쇠입니다. */
  selfHref: string;
}) {
  const input = useExperience(catalogVersion);
  const picks = useRoadmapPicks(dataVersion);

  /* ── 후속 질문(#256) ──────────────────────────────────────────────────
     경험이 모자라 결과가 `far` 로 쏠려 있으면 여기서 묻습니다. 묻는 곳을 이
     화면 하나로 둔 이유 — 두 흐름(회사 흐름의 경험 입력 뒤, 역매칭의 회사
     카드 뒤)이 모두 이 화면을 지나고, 답하면 바로 아래 칸이 바뀌는 것이
     보여서 "왜 묻는지" 를 따로 설명하지 않아도 됩니다. 경험 입력 화면은
     묻지 않고 그대로 넘어갑니다.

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

  const items: Item[] = [
    ...analysis.suggestions.new.map((s) => ({
      id: s.id,
      title: s.title,
      steps: s.steps,
      evidenceIds: s.evidenceIds,
      itemIds: s.coversItemIds,
    })),
    ...analysis.suggestions.deepen.map((s) => ({
      id: s.id,
      title: s.to,
      from: s.from,
      steps: s.steps,
      evidenceIds: s.evidenceIds,
      itemIds: s.fromItemIds,
    })),
  ];

  /* 경험이 없으면 나눌 기준이 없습니다. 입력 화면으로 바로 보내지 않고 이
     화면이 무엇인지 먼저 보여 줍니다 — 링크를 받고 처음 온 사람이 있습니다. */
  if (!input || input.itemIds.length === 0) {
    return (
      <div className="flex max-w-3xl flex-col gap-4">
        <Empty
          title="아직 고른 경험이 없어요"
          description="만든 것을 알려주면 이 회사에서 만들어 볼 프로젝트를 만들 순서대로 나눠 드려요."
        />
        <ButtonLink href={experienceHref} className="self-start">
          경험 고르러 가기
          <ArrowRightIcon size={16} />
        </ButtonLink>
      </div>
    );
  }

  const evidence = Object.fromEntries(
    analysis.evidence.map((item) => [item.id, item]),
  );
  const label = (id: string) => itemLabels[id] ?? id;

  /* 칸과 카드에 적을 이름을 한 번에 정합니다. 직무 안에서 보이는 경험
     개수로 나누므로, 칸 설명과 카드 줄이 같은 수를 말합니다. */
  const placed = items.map((item) => ({
    item,
    ...mePlacement(item.itemIds, input, candidateItemIds),
  }));
  const fit = placed.filter((row) => row.bucket === "fit");
  const stepItems = placed.filter((row) => row.bucket === "step");
  const farItems = placed.filter((row) => row.bucket === "far");
  const unnamed = placed.filter((row) => row.bucket === "unnamed");
  const gainedLabel = (ids: string[]) => ids.map(label).join(" · ");

  /* 저장소는 경험 입력에 들어 있습니다(역매칭 흐름을 거쳐 왔다면). 서버는
     모르는 값이라 여기서 읽습니다. */
  const repos = input.repos ?? [];

  const issueFor = (item: Item, links: Evidence[]) => (
    <IssueButton
      repos={repos}
      draft={{
        title: item.title,
        from: item.from,
        steps: item.steps,
        evidence: links.map((e) => ({ title: e.title, url: e.url })),
        source: {
          companyName: analysis.company.name,
          jobName: analysis.job.name,
          url: resultHref,
        },
      }}
    />
  );

  const renderRows = (
    list: typeof placed,
    kind: "continuing" | "gained" | "plain" = "plain",
  ) =>
    list.map(({ item, gainedIds }) => {
      const links = item.evidenceIds
        .map((id) => evidence[id])
        .filter((e): e is Evidence => !!e);
      const continuing =
        kind === "continuing"
          ? item.itemIds.map((id) => label(id)).join(" · ")
          : "";
      const gained = kind === "gained" ? gainedLabel(gainedIds) : "";
      return (
        <SuggestionRow
          key={item.id}
          item={item}
          links={links}
          picked={picks.has(item.id)}
          onToggle={() => picks.toggle(item.id)}
          issue={issueFor(item, links)}
          continuingExperience={continuing || undefined}
          gainedExperience={gained || undefined}
        />
      );
    });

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

  return (
    <div className="flex flex-col gap-11">
      {/* 칸들보다 위에 둡니다. 답하면 바로 아래 칸이 바뀌는 것이 보여야
          "답하면 결과에 바로 반영돼요" 가 말이 됩니다. */}
      {followUp && asking && (
        <FollowUpQuestions
          items={followUp.ids.flatMap((id) => roleItemById.get(id) ?? [])}
          answers={followUp.answers}
          onAnswer={answer}
        />
      )}

      {/* 담아 둔 주소를 열었는데 그새 제안이 새로 만들어졌을 때. 말없이 비워
          두면 담은 것이 사라진 것으로 보입니다. 담기 시작하면 주소에 지금 판이
          실리므로 이 줄은 저절로 없어집니다. */}
      {picks.stale && (
        <p className="text-body-sm break-keep text-ink-soft">
          프로젝트가 새로 만들어져서 담아 둔 것을 다시 골라 주세요.
        </p>
      )}

      {/* ── 지금 바로 시작할 수 있는 제안 ── */}
      <section className="flex flex-col gap-3.5">
        <SectionHead
          stage="fit"
          count={fit.length}
          noun="프로젝트"
          unit="개"
          showNote={fit.length > 0}
        />
        {fit.length > 0 ? (
          <div className="flex flex-col gap-3">{renderRows(fit, "continuing")}</div>
        ) : (
          /* 비었을 때 큰 박스를 세우지 않습니다. 경험 5개 기준 77.9% 가 이
             상태라, 화면에서 가장 위·가장 강조된 자리가 늘 빈 상자가 됩니다.
             한 줄로 줄이고 아래 칸이 화면을 이끌게 둡니다. */
          <EmptyStage />
        )}
      </section>

      {/* ── 하면 경험을 하나 얻는 프로젝트 ── */}
      <section className="flex flex-col gap-3.5">
        <SectionHead
          stage="step"
          count={stepItems.length}
          noun="프로젝트"
          unit="개"
          showNote={stepItems.length > 0}
        />
        {stepItems.length > 0 ? (
          <div className="flex flex-col gap-3">
            {renderRows(stepItems, "gained")}
          </div>
        ) : (
          <EmptyStage />
        )}
      </section>

      {/* ── 하면 경험을 여러 개 얻는 프로젝트 ── */}
      <section className="flex flex-col gap-3.5">
        <SectionHead
          stage="far"
          count={farItems.length + unnamed.length}
          noun="프로젝트"
          unit="개"
          showNote={farItems.length > 0}
        />
        {farItems.length > 0 || unnamed.length > 0 ? (
          <div className="flex flex-col gap-3">
            {renderRows(farItems, "gained")}
            {/* 요구 경험이 안 적혔거나 전부 직무 밖인 프로젝트. 이름을 붙일
                수 없을 뿐 존재하는 프로젝트라 지우지 않습니다. 위 문장은
                이름이 있는 카드에만 해당합니다. */}
            {unnamed.length > 0 && (
              <details className="group/rest">
                <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 text-body-sm text-ink-muted transition-colors hover:text-ink">
                  어느 경험에도 묶이지 않은 프로젝트 {unnamed.length}개
                  <ChevronDownIcon
                    size={13}
                    className="transition-transform group-open/rest:rotate-180"
                  />
                </summary>
                <div className="mt-3 flex flex-col gap-3">
                  {renderRows(unnamed)}
                </div>
              </details>
            )}
          </div>
        ) : (
          <EmptyStage />
        )}
      </section>

      <RoadmapExport
        heading={`${analysis.company.name} · ${analysis.job.name} — 내 경험 기준 로드맵`}
        stageTitles={STAGE_TITLE}
        stageOrder={STAGE_ORDER}
        picked={[...picks.picked]
          .map((id) => placed.find((row) => row.item.id === id))
          .filter((row): row is (typeof placed)[number] => !!row)
          .map((row) => ({
            id: row.item.id,
            title: row.item.title,
            from: row.item.from,
            steps: row.item.steps,
            stage: row.bucket === "unnamed" ? "far" : row.bucket,
            gained: gainedLabel(row.gainedIds) || undefined,
          }))}
        onClear={picks.clear}
      />
    </div>
  );
}
