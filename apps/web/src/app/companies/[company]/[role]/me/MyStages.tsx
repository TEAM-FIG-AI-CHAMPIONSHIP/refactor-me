"use client";

import { useEffect, useState } from "react";
import type {
  Analysis,
  ExperienceCatalog,
  ExperienceItem,
} from "@/types/data";
import {
  describeExperience,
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
import { ExperienceSummary } from "@/components/experience/ExperienceSummary";
import { pickedHref, useRoadmapPicks } from "@/lib/roadmap-picks";
import { roadmapFileName } from "@/lib/roadmap-markdown";
import { ButtonLink } from "@/components/ui/Button";
import { CardLink } from "@/components/ui/Card";
import { routes } from "@/lib/routes";
import { Empty } from "@/components/ui/state/Empty";
import { Chip } from "@/components/ui/Chip";
import { ArrowRightIcon, CheckIcon, PlusIcon } from "@/components/ui/icons";
import {
  CardHead,
  FoldedGrid,
  ProjectCard,
} from "@/components/result/SuggestionCards";
import { SuggestionWindow } from "@/components/result/SuggestionWindow";
import { unfoldedOrder } from "@/lib/suggestion-fold";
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
 *
 * ── 모양은 원본 결과 화면과 같습니다 ────────────────────────────────────
 *
 * 묶음마다 창(`SuggestionWindow`) 하나, 그 안에 원본과 같은 카드
 * (`ProjectCard`)를 2열로 놓고 4장 뒤는 접습니다(`FoldedGrid`). 담기도 원본처럼
 * 별 · 카드 전체이고, 근거 링크는 늘 보이고 구현 목표만 접힙니다. 내보내기
 * 창도 원본과 같습니다(`ExportWindow`).
 *
 * 전에는 이 화면만 1열 목록에 `로드맵에 담기` 체크 줄, `해볼 것 N가지 · 이 회사
 * 블로그 글 N편` 접힌 줄을 따로 그렸습니다. 같은 회사×직무의 같은 제안인데
 * 화면을 옮기면 카드 모양과 담는 법이 바뀌어, 다른 것을 보고 있는 것처럼
 * 읽혔습니다. 이 화면에만 있는 것 — 묶는 기준, 카드의 경험 줄, 주소에 싣는
 * 담기, 경험 순서의 로드맵 — 은 그대로 둡니다.
 * ──────────────────────────────────────────────────────────────────────
 *
 * ── 개인화가 됐다는 것을 보이게 ────────────────────────────────────────
 *
 * 모양을 원본과 맞추고 나니 두 화면이 거의 같아 보여, 이 화면이 내 경험으로
 * 다시 나눈 것이라는 점이 카드 속 작은 글씨에만 남았습니다. 그래서 둘을
 * 더합니다.
 *
 *   맨 위   `내 경험` 요약 — 무엇을 기준으로 나눴는지. 역매칭 결과 화면과 같은
 *           부품(`ExperienceSummary`)이라, 바로 앞 화면에서 본 것이 이어집니다
 *   카드    해 본 경험 ✓ · 얻을 경험 + 칩 — 이 프로젝트가 내 경험과 어떻게
 *           이어지는지. ✓ 칩은 요약의 칩과 같은 모양이라 위아래가 같은 것을
 *           가리킨다는 게 보입니다
 * ──────────────────────────────────────────────────────────────────────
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
 * 묶음의 **제목 자리**에 놓이는 한 줄. 창 안의 큰 제목입니다 — 원본 결과
 * 화면의 무리 이름 자리입니다. 아래에는 프로젝트가 놓이고, 그 카드에 얻을
 * 경험이 붙습니다(#282).
 */
const GROUP_NOTE: Record<MeGroup, string> = {
  near: "지금 경험에서 바로 이어지는 프로젝트예요",
  wide: "새로운 영역으로 넓히는 프로젝트예요",
};

/**
 * 창 제목줄의 명령. 원본 결과 화면이 무리마다 `refactor suggest --new` ·
 * `--deepen` 을 쓰듯, 묶음 이름(`near` · `wide`)을 옵션으로 씁니다.
 */
const GROUP_COMMAND: Record<MeGroup, string> = {
  near: "refactor suggest --near",
  wide: "refactor suggest --wide",
};

/** 전제를 다 갖춘 카드에만. 내보내기 글도 이 문장을 그대로 씁니다. */
const READY_NOTE = "지금 바로 시작할 수 있어요";

/**
 * 묶음이 비었을 때의 같은 자리.
 *
 * 두 묶음은 비어도 남깁니다(#278) — 하나가 통째로 빠지면 고른 경험에 따라
 * 화면 구조가 달라 보입니다. 그런데 제목 자리를 설명이 맡게 되면서, 빈 묶음에
 * `GROUP_NOTE` 를 그대로 두면 **아래에 없는 프로젝트를 가리키는 말**이
 * 됩니다. 그래서 빈 묶음만 문장을 바꿔 답니다. 빈 창에는 이 한 줄만 남고
 * 프로젝트 수와 카드 자리는 없습니다.
 */
const GROUP_NOTE_EMPTY: Record<MeGroup, string> = {
  near: "지금 경험에서 바로 이어지는 프로젝트는 아직 없어요",
  wide: "새로운 영역으로 넓히는 프로젝트는 아직 없어요",
};

type Item = {
  id: string;
  /** 접을 때 4장을 영역이 겹치지 않게 고르는 데 씁니다(`FoldedGrid`). */
  domainId: string;
  title: string;
  from?: string;
  steps: string[];
  evidenceIds: string[];
  itemIds: string[];
};

/** 카드 하나와 그 카드를 어느 묶음에, 어떤 경험 줄로 놓을지. */
type Row = Item & ReturnType<typeof mePlacement>;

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
  /** 경험 목록. 저장된 경험의 판(`version`)과, 내 경험 요약의 이름을 읽습니다. */
  catalog: ExperienceCatalog;
  /** 데이터 판. 주소에 담긴 선택이 이 판에서 나온 것일 때만 읽습니다. */
  dataVersion: string;
  /** 경험 항목 id → 사람이 읽는 이름. 화면에 id 를 내보이지 않기 위해 받습니다. */
  itemLabels: Record<string, string>;
  experienceHref: string;
  /** 이 직무에서 고를 수 있는 항목 id(`roleItemIds()`). 묶음 이름의 범위입니다. */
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
  /* 카드마다 해 본 경험을 가려내는 데 씁니다(✓ 칩). */
  const chosen = new Set(input.itemIds);
  /* 맨 위 `내 경험` 요약. 역매칭 결과 화면과 같은 값 · 같은 모양입니다. */
  const done = describeExperience(input, catalog, role);

  /* 묶음과 카드에 적을 이름을 한 번에 정합니다. 직무 안에서 보이는 경험
     개수로 나누므로, 묶음 설명과 카드 줄이 같은 수를 말합니다. */
  const placed: Row[] = items.map((item) => ({
    ...item,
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
     기준이 없습니다.

     접을 때도 이 순서를 지킵니다. 원본 결과 화면처럼 4장만 펼치는데, 4장은
     영역을 번갈아 고르므로(`FoldedGrid`) 그대로 두면 바로 시작할 수 있는
     카드가 같은 영역이라는 이유로 접힐 수 있습니다. 그래서 위 묶음은 바로
     시작할 수 있는 카드를, 아래 묶음은 이름 붙은 카드를 먼저 고르게
     넘깁니다(`first`). */
  const rank = (row: Row) =>
    isReady(row) ? 0 : row.bucket === "unnamed" ? 2 : 1;
  const grouped: Record<MeGroup, Row[]> = { near: [], wide: [] };
  for (const row of placed) grouped[groupOf(row.bucket)].push(row);
  for (const group of GROUP_ORDER) {
    grouped[group].sort((a, b) => rank(a) - rank(b));
  }
  const firstOf: Record<MeGroup, ReadonlySet<string>> = {
    near: new Set(grouped.near.filter(isReady).map((row) => row.id)),
    wide: new Set(
      grouped.wide
        .filter((row) => row.bucket !== "unnamed")
        .map((row) => row.id),
    ),
  };

  /* 원본 결과 화면과 같은 카드에, 머리만 이 화면의 말을 더합니다.

     전제를 다 갖춘 카드는 제목 **위**에 `지금 바로 시작할 수 있어요` 를
     답니다. 이 줄만 지금 할지 말지를 정하는 값이라 제목과 함께 눈에 들어와야
     합니다. 업그레이드 카드에서는 `#` 출발점 줄보다도 위입니다 — 출발점과
     제목은 "주석 → 아래 줄" 로 붙어 읽혀야 해서 그 사이에 끼우지 않습니다.

     제목 **아래**에는 경험 칩을 답니다. 이 프로젝트가 요구하는 경험 가운데
     **해 본 것은 ✓**, 이 직무에서 아직 안 해 봐서 **이 프로젝트로 얻을 것은
     +** 입니다. 전에는 글 한 줄로, 전제를 다 갖춘 카드는 가진 것만, 나머지는
     얻을 것만 적어서 경험이 하나 모자란 카드는 이미 이어지는 경험이 안
     보였습니다. 이제 카드마다 둘 다 보입니다.

     ✓ 칩은 맨 위 `내 경험` 요약의 칩과 같은 모양(`selected`)입니다 — 위에서
     고른 것이 카드 어디에 닿았는지가 모양으로 이어집니다. + 칩은 이름표
     (`neutral`)입니다. 아직 내 것이 아니라 강조색을 쓰지 않습니다. */
  const renderCard = (
    row: Row,
    onExpandChange: (expanded: boolean) => void,
  ) => {
    const ready = isReady(row);
    const doneIds = row.itemIds.filter((id) => chosen.has(id));
    return (
      <ProjectCard
        steps={row.steps}
        evidenceIds={row.evidenceIds}
        evidence={evidence}
        picked={picks.has(row.id)}
        onPick={(next) =>
          next ? picks.add([row.id]) : picks.remove([row.id])
        }
        onExpandChange={onExpandChange}
      >
        <div className="flex flex-col gap-2">
          {ready && (
            <p className="flex items-center gap-1.5 text-body-sm text-accent">
              <span
                aria-hidden="true"
                className="inline-block h-1.5 w-1.5 rounded-full bg-accent"
              />
              {READY_NOTE}
            </p>
          )}
          <CardHead from={row.from} title={row.title} />
          {doneIds.length + row.gainedIds.length > 0 && (
            <ul className="flex flex-wrap gap-1.5 pt-1">
              {doneIds.map((id) => (
                <li key={`done-${id}`}>
                  <Chip tone="selected" className="gap-1 font-normal">
                    <CheckIcon size={12} className="text-accent" />
                    <span className="sr-only">해 본 경험:</span>
                    {label(id)}
                  </Chip>
                </li>
              ))}
              {row.gainedIds.map((id) => (
                <li key={`gain-${id}`}>
                  <Chip className="gap-1 font-normal">
                    <PlusIcon size={12} className="text-ink-soft" />
                    <span className="sr-only">얻을 수 있는 경험:</span>
                    {label(id)}
                  </Chip>
                </li>
              ))}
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

  /* 로드맵에 실을 것. 고른 순서가 아니라 화면 순서입니다. 묶음은 `near` 다음
     `wide` 이고, 묶음 안은 다 펼친 화면과 같습니다 — 펼친 4장 다음에 접혀 있던
     카드(`unfoldedOrder`, 창과 같은 `first`). `grouped` 순서를 그대로 쓰면 같은
     영역이라 접힌 카드가 글에서만 앞으로 올라옵니다(#325 리뷰).

     주소에 담긴 id 중 이 화면에 없는 것은 여기서 빠집니다. 출처 줄의 주소도
     이 목록으로 다시 만들어, 글에 적힌 것과 주소가 여는 것이 같습니다. */
  const roadmapItems = GROUP_ORDER.flatMap((group) =>
    unfoldedOrder(grouped[group], { first: firstOf[group] })
      .filter((row) => picks.has(row.id))
      .map((row) => ({
        id: row.id,
        title: row.title,
        from: row.from,
        steps: row.steps,
        group,
        ready: isReady(row) ? READY_NOTE : undefined,
        gained: isReady(row)
          ? undefined
          : gainedLabel(row.gainedIds) || undefined,
      })),
  );

  return (
    <div className="flex flex-col gap-11">
      {/* 무엇을 기준으로 나눴는지 먼저 보여 줍니다. 바로 앞 화면(역매칭 결과)의
          `내 경험` 과 같은 부품이라, 거기서 본 것이 여기서도 이어집니다.
          고치러 가면 이 화면으로 돌아오게 적어 둡니다(빈 화면의
          `경험 고르러 가기` 와 같습니다).

          칩 읽는 법은 카드마다 적지 않고 여기 한 번만 둡니다 — 카드마다 적으면
          카드가 무거워지고, 기호만으로는 뜻을 모릅니다(경험 입력 화면의 강조선
          범례와 같은 방식, #218). */}
      <div className="flex flex-col gap-3.5">
        <ExperienceSummary
          done={done}
          editHref={experienceHref}
          onEdit={() =>
            beginMatchFlow(
              role,
              window.location.pathname + window.location.search,
            )
          }
        />
        {/* 기호와 뒤 조사를 한 덩어리로 묶습니다. 따로 두면 좁은 화면에서
            `+` 만 윗줄 끝에 남고 `는 …` 이 아랫줄로 내려갑니다. */}
        <p className="text-body-sm break-keep text-ink-soft">
          카드의{" "}
          <span className="whitespace-nowrap">
            <CheckIcon
              size={13}
              className="inline-block align-[-0.125em] text-accent"
            />
            는
          </span>{" "}
          해 본 경험,{" "}
          <span className="whitespace-nowrap">
            <PlusIcon size={13} className="inline-block align-[-0.125em]" />는
          </span>{" "}
          그 프로젝트로 얻을 수 있는 경험이에요
        </p>
      </div>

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

      {/* 연결 지도(#255)로 가는 입구. 아래 프로젝트가 어떤 회사 문제에서
          나왔고 내 경험과 어디서 만나는지를 보여 주는 화면이라, 프로젝트 창
          바로 위에 둡니다. 눌러서 다른 화면으로 가는 카드(`action`)입니다.

          임시 자리입니다. #328 이 이 화면을 답 두 칸 · 경험별 탭으로 바꾸면
          그쪽 `프로젝트` 제목 옆 링크로 옮기고 이 카드는 지웁니다. */}
      <CardLink
        href={routes.companyResultForMeMap(analysis.company.slug, role)}
        className="group flex items-center justify-between gap-4 px-5 py-4 sm:px-6"
      >
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="text-body font-semibold text-pretty">
            회사 문제에서 내 다음 프로젝트까지, 연결 지도로 보기
          </span>
          <span className="text-body-sm break-keep text-pretty text-ink-soft">
            이 프로젝트들이 어떤 회사 문제에서 나왔고, 내 경험과 어디서
            만나는지 한눈에 볼 수 있어요
          </span>
        </span>
        <ArrowRightIcon
          size={18}
          className="shrink-0 text-ink-soft transition-colors group-hover:text-accent"
        />
      </CardLink>

      {/* 원본 결과 화면의 두 무리 창과 같은 자리 · 같은 모양입니다. 설명
          자리에는 프로젝트 수를 둡니다 — 두 묶음 모두 프로젝트를 세므로
          무엇을 센 수인지 붙입니다(#221). 묶음이 비면 수 없이 `아직 없어요`
          한 줄만 남깁니다 — 제목이 이미 없다고 말하는데 `프로젝트 0개`까지
          두면 같은 말이 두 번입니다. 세는 이름은 고딕, 수는 고정폭입니다. */}
      {GROUP_ORDER.map((group) => {
        const rows = grouped[group];
        return (
          <SuggestionWindow
            key={group}
            command={GROUP_COMMAND[group]}
            title={
              rows.length > 0 ? GROUP_NOTE[group] : GROUP_NOTE_EMPTY[group]
            }
            caption={
              rows.length > 0 ? (
                <>
                  프로젝트{" "}
                  <span className="font-mono tabular-nums">{rows.length}</span>
                  개
                </>
              ) : undefined
            }
          >
            {rows.length > 0 && (
              <FoldedGrid
                items={rows}
                isPicked={picks.has}
                first={firstOf[group]}
                renderCard={renderCard}
              />
            )}
          </SuggestionWindow>
        );
      })}

      <RoadmapExport
        heading={`${analysis.company.name} · ${analysis.job.name} — 내 경험 기준 로드맵`}
        fileName={roadmapFileName(analysis.company.slug, role)}
        sourceHref={pickedHref(
          selfHref,
          roadmapItems.map((item) => item.id),
          dataVersion,
        )}
        /* 화면에 쓴 문장 그대로 내보냅니다. 붙여 넣은 글을 나중에 화면과 맞춰
           볼 사람이 있어서, 여기만 짧은 이름을 따로 두지 않습니다. */
        groupTitles={GROUP_NOTE}
        groupOrder={GROUP_ORDER}
        picked={roadmapItems}
      />
    </div>
  );
}
