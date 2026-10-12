"use client";

import { useEffect, useState } from "react";
import type { Analysis, Evidence, ExperienceItem } from "@/types/data";
import {
  mePlacement,
  type Stage,
} from "@/lib/personalize";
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
import { FollowUpQuestions } from "@/components/experience/FollowUpQuestions";
import { useRoadmapPicks } from "@/lib/roadmap-picks";
import { ButtonLink } from "@/components/ui/Button";
import { cardStyle } from "@/components/ui/Card";
import { CheckMark } from "@/components/ui/CheckMark";
import { Empty } from "@/components/ui/state/Empty";
import { ArrowRightIcon, ChevronDownIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import { RoadmapExport } from "./RoadmapExport";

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
 * 가르는 것은 카드에 적을 수 있는 경험, 곧 이 직무에서 아직 안 해본 것이
 * 몇 개인가입니다(`mePlacement()`). 이름표는 없고 묶음은 둘입니다.
 *
 *   near     얻을 경험 0~1개 → 지금 경험에서 바로 이어지는 프로젝트
 *   wide     얻을 경험 2개 이상, 이름을 적을 수 없는 카드 → 새 영역
 *
 * 얻을 경험이 0개인 카드만 `지금 바로 시작할 수 있어요` 를 답니다. 카드에는
 * 그 프로젝트를 하면 얻을 수 있는 경험 이름을 붙입니다. 경험을 앞에 세워
 * "이걸 배워야 프로젝트를 할 수 있다"고 읽히지 않게 합니다.
 * ─────────────────────────────────────────────────────────────────────────
 */
/**
 * 화면에서는 **설명 한 줄만** 씁니다(`GROUP_NOTE`). 이름표를 읽고 다시 그
 * 뜻을 읽던 것을 뜻 하나로 줄입니다. `FIT`·`STEP`·`FAR` 배지도 같이 걷습니다
 * — 세 글자를 읽어도 뜻을 모르고, 아는 사람에게는 옆 문장과 같은 말이었습니다.
 *
 * ── 왜 셋이 아니라 둘인가 ──────────────────────────────────────────────
 *
 * 세 칸은 **모자란 전제가 0개 / 1개 / 2개 이상**으로 갈렸습니다. 그런데 하나
 * 얻는 것과 여러 개 얻는 것을 가르는 데에 뜻이 없습니다 — 프로젝트를 해서
 * 경험을 얻는 것이 이 화면이 권하는 일이라, 여러 개 얻는 쪽이 벌점이 아닙니다.
 *
 * 0개짜리를 혼자 칸으로 두는 것도 못 씁니다. 79조합을 경험 수를 바꿔 가며
 * 돌려 보면 그 칸은 경험 1·3·5·8개에서 각각 95% · 86% · 78% · 60% 확률로
 * **빕니다.** 화면에서 가장 위·가장 강조된 자리가 늘 빈 칸이 됩니다.
 *
 * 갈래(`new`/`deepen`)로 자르는 것도 재 봤는데, 전제가 적은 `deepen` 쪽이
 * 먼저 채워져서 **지금 바로 시작할 수 있는 카드의 88~100%가 아래 묶음으로**
 * 내려갔습니다. 가장 먼저 보여야 할 것이 가장 아래로 갑니다.
 *
 * 그래서 **0~1개 / 2개 이상**으로 자릅니다. 가르는 선이 "경험을 몇 개 얻나"가
 * 아니라 "가진 것에서 이어지나, 새 영역으로 가나"가 되고, 위 묶음이 비는
 * 경우는 경험 1·3·5·8개에서 33% · 21% · 13% · 5.6% 로 내려갑니다.
 *
 * 오늘 바로 시작할 수 있다는 것(모자란 전제 0개)은 칸이 아니라 **카드 표시**로
 * 남깁니다 — 위 묶음 안에서 먼저 놓고 `바로 시작할 수 있어요` 를 답니다.
 * ──────────────────────────────────────────────────────────────────────
 */
type MeGroup = "near" | "wide";

const GROUP_ORDER: MeGroup[] = ["near", "wide"];

/**
 * 묶음은 **카드에 이름을 적을 수 있는 얻을 경험 수**로 정합니다(`mePlacement()`).
 *
 *   fit      0 개 — 전제를 다 갖춤   → near
 *   step     1 개                   → near
 *   far      2 개 이상               → wide
 *   unnamed  적을 이름이 없음         → wide, 묶음 맨 뒤
 *
 * `unnamed` 는 모자란 전제가 **전부 직무 밖**이거나 요구 경험이 비어 있을
 * 때입니다. 모자란 개수로만 보면 하나여서 `near` 로 갈 수도 있지만, 그 하나를
 * 이 직무 화면에서는 이름으로 적을 수 없습니다 — "바로 이어진다" 고 말해 놓고
 * 무엇이 이어지는지는 못 적습니다. 그래서 `wide` 로 보냅니다.
 */
function groupOf(bucket: Stage | "unnamed"): MeGroup {
  return bucket === "fit" || bucket === "step" ? "near" : "wide";
}

/**
 * 오늘 바로 시작할 수 있는 카드. 모자란 전제가 하나도 없습니다.
 *
 * 정렬 · 카드 그리기 · 내보내기 세 곳이 같은 판정을 씁니다. 기준이 바뀌면
 * 셋이 같이 바뀌어야 해서 한 곳에 둡니다.
 */
function isReady(row: { bucket: Stage | "unnamed" }): boolean {
  return row.bucket === "fit";
}

/**
 * 묶음의 **제목 자리**에 놓이는 한 줄. 아래에는 프로젝트가 놓이고, 그 카드에
 * 얻을 경험이 붙습니다(#282).
 */
const GROUP_NOTE: Record<MeGroup, string> = {
  near: "지금 경험에서 바로 이어지는 프로젝트예요",
  wide: "새로운 영역으로 넓히는 프로젝트예요",
};

/** 전제를 다 갖춘 카드에만. 내보내기 글도 이 문장을 그대로 씁니다. */
const READY_NOTE = "지금 바로 시작할 수 있어요";

/**
 * 묶음이 비었을 때의 같은 자리.
 *
 * 두 묶음은 비어도 남깁니다(#278) — 하나가 통째로 빠지면 고른 경험에 따라
 * 화면 구조가 달라 보입니다. 그런데 제목 자리를 설명이 맡게 되면서, 빈 묶음에
 * `GROUP_NOTE` 를 그대로 두면 **아래에 없는 프로젝트를 가리키는 말**이
 * 됩니다. 그래서 빈 묶음만 문장을 바꿔 답니다.
 */
const GROUP_NOTE_EMPTY: Record<MeGroup, string> = {
  near: "지금 경험에서 바로 이어지는 프로젝트는 아직 없어요",
  wide: "새로운 영역으로 넓히는 프로젝트는 아직 없어요",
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
  group,
  count,
  noun,
  unit,
}: {
  group: MeGroup;
  count: number;
  /**
   * 무엇을 센 수인지. 두 묶음 모두 프로젝트 수입니다. 이름 없이 숫자만 놓이면
   * 서로 비교되는 것처럼 보입니다. 리뷰에서 실제로 "3개가 뭐지" 가
   * 나왔습니다(#221).
   */
  noun: string;
  unit: string;
}) {
  return (
    <div className="flex flex-wrap items-baseline gap-3 border-b border-line-strong pb-2.5">
      {/* 제목 자리를 설명이 맡습니다. 이름표 하나를 읽고 다시 그 뜻을 읽던
          것을, 뜻 하나로 줄입니다. 문장이라 `text-h2` 는 너무 큽니다 — 묶음을
          가르는 무게는 아래 테두리와 `font-semibold` 가 냅니다. */}
      <h2 className="text-h3 font-semibold break-keep text-ink">
        {count > 0 ? GROUP_NOTE[group] : GROUP_NOTE_EMPTY[group]}
      </h2>
      {/* 0이면 숫자를 두지 않습니다. 제목이 이미 `아직 없어요`라고 말하는데
          `프로젝트 0개`까지 두면 같은 말이 두 번입니다. 세는 이름은 고딕,
          수는 고정폭입니다. */}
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
 * `steps` 는 접어 둡니다. 담기는 **제안 단위**이고, `steps` 는 무엇을 하게
 * 되는지 확인하고 싶을 때만 펼칩니다. 결과 화면도 이제 같은 방식입니다 — 전에는
 * 거기서 줄마다 체크박스를 깔았지만(조합당 평균 42.7개), 카드를 통째로 담고
 * 구현 목표는 접도록 바꿨습니다(#298).
 */
function SuggestionRow({
  item,
  links,
  picked,
  onToggle,
  ready = false,
  continuingExperience,
  gainedExperience,
}: {
  item: Item;
  links: Evidence[];
  picked: boolean;
  onToggle: () => void;
  /**
   * 모자란 전제가 하나도 없는 카드. 묶음 이름으로는 더 말할 수 없어서(위
   * `GROUP_NOTE` 주석) 카드가 직접 답니다.
   */
  ready?: boolean;
  /** 전제를 다 갖춘 카드에만. 이 프로젝트와 이어지는, 이미 해 본 경험 이름. */
  continuingExperience?: string;
  /** 전제가 모자란 카드. 이 프로젝트를 하면 얻을 수 있는 경험 이름. */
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
        {/* 제목 **위**입니다. 아래에 두면 `이어지는 내 경험` 줄과 섞여서 둘 다
            카드의 부연처럼 읽힙니다. 이 줄만 지금 할지 말지를 정하는 값이라
            제목과 함께 눈에 들어와야 합니다. */}
        {ready && (
          <p className="flex items-center gap-1.5 text-caption text-accent">
            <span
              aria-hidden="true"
              className="inline-block h-1.5 w-1.5 rounded-full bg-accent"
            />
            {READY_NOTE}
          </p>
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
  role,
  catalogVersion,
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
  catalogVersion: number;
  /** 데이터 판. 주소에 담긴 선택이 이 판에서 나온 것일 때만 읽습니다. */
  dataVersion: string;
  /** 경험 항목 id → 사람이 읽는 이름. 화면에 id 를 내보이지 않기 위해 받습니다. */
  itemLabels: Record<string, string>;
  experienceHref: string;
  /** 이 직무에서 고를 수 있는 항목 id(`roleItemIds()`). 묶음 이름의 범위입니다. */
  candidateItemIds: string[];
  /** 이 직무에서 고를 수 있는 항목, 카탈로그 순서. 후속 질문 문구와 범위입니다. */
  roleItems: ExperienceItem[];
  /** 이 화면의 주소. 후속 질문을 이 탭에서 이미 보여 줬는지 적는 열쇠입니다. */
  selfHref: string;
}) {
  const input = useExperience(catalogVersion);
  const picks = useRoadmapPicks(dataVersion);

  /* ── 후속 질문(#256) ──────────────────────────────────────────────────
     바로 시작할 카드가 없고 아래 묶음이 절반 이상이면 여기서 묻습니다.
     조건은 `follow-up.ts` 가 `fit`·`far` 로 셉니다. 화면은 칸이 아니라 두
     묶음이라, 전제가 하나였던 카드는 "해 봤어요" 로 같은 위 묶음 안에서
     `지금 바로 시작할 수 있어요` 만 붙습니다. 전제가 둘 이상이던 카드는
     하나가 줄면 아래 묶음에서 위로 올라옵니다. 묻는 곳을 이 화면 하나로 둔
     이유는 두 흐름(회사 흐름의 경험 입력 뒤, 역매칭의 회사 카드 뒤)이 모두
     여기를 지나기 때문입니다. 경험 입력 화면은 묻지 않고 그대로 넘어갑니다.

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
          description="경험을 알려주면 이 회사에서 만들어 볼 프로젝트를 만들 순서대로 나눠 드려요."
        />
        <ButtonLink
          href={experienceHref}
          className="self-start"
          /* 경험을 다 넣으면 이 화면(담은 프로젝트 `?picked=` 포함)으로
             돌아오게 적어 둡니다. 적지 않으면 역매칭 결과 목록으로 가서 보던
             회사를 다시 찾아야 했습니다(#312 리뷰). */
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

  const evidence = Object.fromEntries(
    analysis.evidence.map((item) => [item.id, item]),
  );
  const label = (id: string) => itemLabels[id] ?? id;

  /* 묶음과 카드에 적을 이름을 한 번에 정합니다. 직무 안에서 보이는 경험
     개수로 나누므로, 묶음 설명과 카드 줄이 같은 수를 말합니다. */
  const placed = items.map((item) => ({
    item,
    ...mePlacement(item.itemIds, input, candidateItemIds),
  }));
  const gainedLabel = (ids: string[]) => ids.map(label).join(" · ");

  /* 묶음 안의 순서. 두 가지만 봅니다.

     **전제를 다 갖춘 것이 맨 앞**입니다. 오늘 시작할 수 있는 카드가 묶음
     머리말 바로 아래에 옵니다.

     **이름 없는 것(`unnamed`)이 맨 뒤**입니다. 이 카드들은 적을 이름이 없어
     `얻을 수 있는 경험` 줄이 비는데, 이름 붙은 카드 사이에 끼면 그 줄만 빠진
     깨진 카드로 보입니다. 전에 접힌 `<details>` 로 맨 아래 두던 것을 정렬로
     옮깁니다 — 게시본 624장에 해당하는 제안이 0장이라 접는 장치까지 둘 일은
     아니지만, 생겼을 때 섞이지는 않게 합니다.

     나머지는 원래 순서를 지킵니다 — 같은 수만큼 모자란 것끼리 다시 줄 세울
     기준이 없습니다. */
  const rank = (row: (typeof placed)[number]) =>
    isReady(row) ? 0 : row.bucket === "unnamed" ? 2 : 1;
  const grouped: Record<MeGroup, typeof placed> = { near: [], wide: [] };
  for (const row of placed) grouped[groupOf(row.bucket)].push(row);
  for (const group of GROUP_ORDER) {
    grouped[group].sort((a, b) => rank(a) - rank(b));
  }

  const renderRows = (list: typeof placed) =>
    list.map((row) => {
      const { item, gainedIds } = row;
      const links = item.evidenceIds
        .map((id) => evidence[id])
        .filter((e): e is Evidence => !!e);
      /* 전제를 다 갖춘 카드는 얻을 것이 없으니 **가진 것**을 적고, 나머지는
         모자란 전제를 **얻을 것**으로 적습니다. 묶음이 아니라 카드마다
         정합니다 — 이제 한 묶음 안에 둘이 섞여 있습니다. */
      const ready = isReady(row);
      return (
        <SuggestionRow
          key={item.id}
          item={item}
          links={links}
          picked={picks.has(item.id)}
          onToggle={() => picks.toggle(item.id)}
          ready={ready}
          continuingExperience={
            ready ? item.itemIds.map((id) => label(id)).join(" · ") : undefined
          }
          gainedExperience={
            ready ? undefined : gainedLabel(gainedIds) || undefined
          }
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
      {/* 묶음보다 위에 둡니다. 답하면 아래 카드의 표시나 묶음이 바뀌어야
          "답하면 결과에 바로 반영돼요" 가 말이 됩니다. 전제 하나만 지워지면
          같은 위 묶음 안에서 문구만 바뀝니다. */}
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

      {/* 비었을 때 큰 박스를 세우지 않습니다. 머리말 한 줄만 남기고 아래 묶음이
          화면을 이끌게 둡니다. */}
      {GROUP_ORDER.map((group) => (
        <section key={group} className="flex flex-col gap-3.5">
          <SectionHead
            group={group}
            count={grouped[group].length}
            noun="프로젝트"
            unit="개"
          />
          {grouped[group].length > 0 && (
            <div className="flex flex-col gap-3">
              {renderRows(grouped[group])}
            </div>
          )}
        </section>
      ))}

      <RoadmapExport
        heading={`${analysis.company.name} · ${analysis.job.name} — 내 경험 기준 로드맵`}
        /* 화면에 쓴 문장 그대로 내보냅니다. 붙여 넣은 글을 나중에 화면과 맞춰
           볼 사람이 있어서, 여기만 짧은 이름을 따로 두지 않습니다. */
        groupTitles={GROUP_NOTE}
        groupOrder={GROUP_ORDER}
        /* 고른 순서가 아니라 화면 순서입니다. 묶음은 `near` 다음 `wide` 이고,
           묶음 안은 `grouped` 가 이미 맞춰 둔 순서(바로 시작이 앞, 이름 없는
           카드가 뒤)입니다. */
        picked={GROUP_ORDER.flatMap((group) =>
          grouped[group]
            .filter((row) => picks.has(row.item.id))
            .map((row) => ({
              id: row.item.id,
              title: row.item.title,
              from: row.item.from,
              steps: row.item.steps,
              group,
              ready: isReady(row) ? READY_NOTE : undefined,
              gained: isReady(row)
                ? undefined
                : gainedLabel(row.gainedIds) || undefined,
            })),
        )}
        onClear={picks.clear}
      />
    </div>
  );
}
