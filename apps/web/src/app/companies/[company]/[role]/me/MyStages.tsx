"use client";

import { useEffect, useState } from "react";
import type { Analysis, ExperienceCatalog, ExperienceItem } from "@/types/data";
import {
  describeExperience,
  experienceAtCompany,
  mePlacement,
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
import { pickedHref, useRoadmapPicks } from "@/lib/roadmap-picks";
import { roadmapFileName } from "@/lib/roadmap-markdown";
import { objectParticle } from "@/lib/hangul";
import { ButtonLink } from "@/components/ui/Button";
import { Empty } from "@/components/ui/state/Empty";
import {
  ArrowRightIcon,
  CheckIcon,
  PencilIcon,
  PlusIcon,
} from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import {
  CardHead,
  FoldedGrid,
  ProjectCard,
} from "@/components/result/SuggestionCards";
import { SuggestionWindow } from "@/components/result/SuggestionWindow";
import { unfoldedOrder } from "@/lib/suggestion-fold";
import { ExperienceAtCompany } from "./ExperienceAtCompany";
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
 * 맨 위 두 줄이 이 회사 기준으로 내가 어디쯤인지(쓰이는 경험), 다음에 무엇을
 * 하면 되는지(많이 들어가는 안 해 본 경험)를 말하고(`experienceAtCompany()`),
 * 아래 창은 **그 경험별로** 프로젝트를 모읍니다.
 *
 * 카드에는 그 프로젝트를 하면 얻을 수 있는 경험 이름을 붙입니다. 경험을 앞에
 * 세워 "이걸 배워야 프로젝트를 할 수 있다"고 읽히지 않게 합니다.
 * ─────────────────────────────────────────────────────────────────────────
 *
 * ── 모양은 원본 결과 화면과 같습니다 ────────────────────────────────────
 *
 * 창(`SuggestionWindow`) 하나, 그 안의 칸마다 원본과 같은 카드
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
 * ── 왜 경험별 칸인가(#327) ──────────────────────────────────────────────
 *
 * 세 칸(얻을 경험 0 / 1 / 2개 이상)에서 두 묶음(0~1 / 2개 이상)으로 줄였다가
 * (#321), 얻을 경험 **수**로 나누는 것을 걷었습니다.
 *
 *   0~1 / 2+     위 묶음에 바로 시작할 카드와 경험이 하나 모자란 카드가 섞여,
 *                둘 다에 맞는 제목이 없습니다. `지금 경험에서 바로 이어지는`
 *                아래 카드는 경험 5개 기준 평균 2.6장 중 2.3장이 하나 모자란
 *                카드였습니다
 *   0 / 나머지   제목은 정직해지지만 위 묶음이 경험 3·5·8개에서 87% · 77% ·
 *                61% 확률로 빕니다
 *   수로 구분 줄  0 / 1 / 2개 이상으로 줄을 그어도 "거의 다 멀다" 만 말했습니다.
 *                경험 5개 기준 63% 의 경우 `여러 개` 줄이 절반을 넘었습니다
 *
 * 맨 위에 이 회사에서 많이 들어가는 안 해 본 경험을 두고 나니, 아래가 수로
 * 나뉘어 있으면 한 화면에 나누는 기준이 둘이었습니다. 그래서 아래도 **그
 * 경험 이름**으로 나눕니다 — 위 + 칩의 경험 하나마다 칸 하나입니다.
 *
 *   지금 바로 시작할 수 있어요    얻을 경험 0개
 *   {경험}을 얻는 프로젝트 × 최대 3  그 경험이 + 칩에 있는 카드
 *   그 밖의 프로젝트              어느 칸에도 안 든 카드
 *
 * 카드에 위 경험이 둘 들어 있으면 **두 칸에 다 나옵니다.** 한 번만 두면 위
 * 칩의 `프로젝트 2개` 아래 칸에 한 장만 보일 수 있습니다 — 다른 한 장이 앞
 * 칸에 먼저 들어가서입니다. 담기는 카드 id 로 하므로 어느 칸에서 별을 눌러도
 * 같이 켜지고, 내보내는 글에는 처음 나온 칸에만 적습니다.
 *
 * 비는 칸은 그리지 않습니다. 칸이 창이 아니라 줄이라, 없어도 화면 구조가
 * 무너지지 않습니다.
 *
 * "앞 칸을 하면 다음 칸이 열린다" 는 단계로는 만들지 않았습니다. 바로 시작할
 * 카드는 이미 가진 경험만 써서 해도 새 경험이 생기지 않습니다. 하나 모자란
 * 카드부터 실제로 열리는 순서를 따라가 보면 경험 5개 기준 2.5 → 1.1 → 0.4장
 * 으로 끝나고 3.8장이 어느 단계에도 들지 않았습니다.
 * ──────────────────────────────────────────────────────────────────────
 */

/**
 * 칸 이름. 내보내는 로드맵의 절 제목도 이 말을 그대로 씁니다. 경험 칸은
 * `{경험}을 얻는 프로젝트` 로 그때그때 만듭니다.
 *
 * 가제입니다 — 문구는 #327 에서 다시 정합니다.
 */
const READY_TITLE = "지금 바로 시작할 수 있어요";
const OTHER_TITLE = "그 밖의 프로젝트";

/** 위 `다음에 해 볼 경험` 줄을 누르면 내려갈 프로젝트 창의 `id`. */
const PROJECTS_ID = "me-projects";

/**
 * 창 제목줄의 명령. 원본 결과 화면이 무리마다 `refactor suggest --new` ·
 * `--deepen` 을 쓰듯, 이 화면의 주소(`/me`)를 옵션으로 씁니다.
 */
const WINDOW_COMMAND = "refactor suggest --me";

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

/** 카드 하나와 그 카드를 몇 번째에, 어떤 경험 줄로 놓을지. */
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
  /**
   * 이 직무에서 고를 수 있는 항목 id(`roleItemIds()`). 카드에 적을 경험
   * 이름의 범위입니다.
   */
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
     바로 시작할 카드가 없고 경험을 둘 이상 얻는 카드가 절반 이상이면 여기서
     묻습니다. 조건은 `follow-up.ts` 가 `fit`·`far` 로 셉니다. "해 봤어요" 로
     답한 경험은 위 두 줄과 아래 칸에서 함께 빠지고, 모자란 것이 하나도 안
     남은 카드는 맨 앞 `바로 시작` 칸으로 올라갑니다. 묻는 곳을 이 화면 하나로 둔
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
  /* 아래 창에서 연 탭. 고르기 전에는 `다음에 해 볼 경험` 1순위 탭입니다
     (`activeKey`). 답에 따라 탭이 사라지면 다시 기본으로 돌아갑니다. */
  const [tab, setTab] = useState<string | null>(null);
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
  /* 맨 위 `내 경험` 한 줄. 역매칭 결과 화면의 요약과 같은 값입니다. */
  const done = describeExperience(input, catalog, role);
  const mine = done.filter((entry) => entry.kind === "item");
  const repositoryCount = done.length - mine.length;
  /* 그 바로 아래 두 줄 — 고른 경험 중 이 회사에서 쓰이는 것, 아직 안 해 본
     경험 중 이 회사 프로젝트에 많이 들어가는 것. */
  const atCompany = experienceAtCompany(
    items.map((item) => item.itemIds),
    input,
    candidateItemIds,
  );

  /* 순서와 카드에 적을 이름을 한 번에 정합니다. 직무 안에서 보이는 경험
     개수로 줄 세우므로, 순서와 카드의 + 칩이 같은 수를 말합니다. */
  const placed: Row[] = items.map((item) => ({
    ...item,
    ...mePlacement(item.itemIds, input, candidateItemIds),
  }));
  const gainedLabel = (ids: string[]) => ids.map(label).join(" · ");

  /* 칸 안의 순서. **얻을 경험이 적은 것부터**입니다 — 같은 경험을 얻는 카드
     중에서도 그것 하나만 더하면 되는 카드가 먼저입니다. 같은 수끼리는 원래
     순서를 지킵니다 — 다시 줄 세울 기준이 없습니다.

     **이름 없는 것(`unnamed`)은 맨 뒤**입니다. 모자란 전제가 전부 직무 밖이거나
     요구 경험이 비어 있어 + 칩을 적을 수 없는 카드라 늘 `그 밖` 칸에 듭니다.
     얻을 경험 0개로 세면 그 칸 맨 앞에 오는데, 이름 붙은 카드 사이에 끼면 칩
     줄만 빠진 깨진 카드로 보입니다. 게시본 624장에 해당하는 제안이 0장이라
     생겼을 때 섞이지 않게만 합니다. */
  const rows = [...placed].sort(
    (a, b) =>
      Number(a.bucket === "unnamed") - Number(b.bucket === "unnamed") ||
      a.gainedIds.length - b.gainedIds.length,
  );

  /* 칸. 위 `다음에 해 볼 경험` 하나마다 칸 하나이고, 그 앞뒤에 바로 시작 · 그
     밖을 둡니다. 경험 칸의 카드 수는 위 줄의 `프로젝트 N개` 와 같습니다 — 둘 다
     "그 경험을 얻는 카드" 를 셉니다. 화면은 이 칸을 탭으로 하나씩 보여 주고
     (`tabs`), 내보내는 로드맵은 이 칸 차례대로 적습니다. */
  const gainSections = atCompany.often.map(({ id }) => ({
    key: `gain-${id}`,
    title: `${label(id)}${objectParticle(label(id))} 얻는 프로젝트`,
    rows: rows.filter((row) => row.gainedIds.includes(id)),
  }));
  const inGain = new Set(
    gainSections.flatMap((section) => section.rows.map((row) => row.id)),
  );
  const sections = [
    {
      key: "ready",
      title: READY_TITLE,
      rows: rows.filter((row) => row.bucket === "fit"),
    },
    ...gainSections,
    {
      key: "other",
      title: OTHER_TITLE,
      rows: rows.filter((row) => row.bucket !== "fit" && !inGain.has(row.id)),
    },
  ].filter((section) => section.rows.length > 0);

  /* 아래 창의 탭. 칸을 세로로 다 쌓으면 카드가 여러 칸에 겹쳐 나와 "왜 같은
     카드가 또 있지" 로 읽히고 화면이 길어서, 한 번에 한 칸만 보여 줍니다.
     `그 밖` 은 탭으로 두지 않고 `전체` 에서만 보입니다 — 할 일을 말하지 않는
     묶음이라 탭 줄에 있으면 선택지만 늘어납니다.

     처음 열리는 탭은 `다음에 해 볼 경험` 1순위입니다. 위에서 읽은 답을 아래에서
     바로 확인할 수 있게요. 그런 경험이 없으면 바로 시작, 그것도 없으면 전체. */
  const tabs = [
    ...gainSections.map((section, index) => ({
      key: section.key,
      label: label(atCompany.often[index].id),
      gain: true,
      caption: `${section.title}예요`,
      rows: section.rows,
    })),
    ...sections
      .filter((section) => section.key === "ready")
      .map((section) => ({
        key: section.key,
        label: "바로 시작",
        gain: false,
        caption: "지금 가진 경험만으로 시작할 수 있는 프로젝트예요",
        rows: section.rows,
      })),
    {
      key: "all",
      label: "전체",
      gain: false,
      caption: "이 회사 기준으로 제안한 프로젝트 전부예요",
      rows,
    },
  ];
  const active = tabs.find((t) => t.key === tab) ?? tabs[0];
  const pickExperience = (id: string) => {
    setTab(`gain-${id}`);
    const reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    document.getElementById(PROJECTS_ID)?.scrollIntoView({
      block: "start",
      behavior: reduce ? "auto" : "smooth",
    });
  };

  /* 접을 때도 칸 안 순서를 지킵니다. 원본 결과 화면처럼 칸마다 4장만 펼치는데,
     4장은 영역을 번갈아 고르므로(`FoldedGrid`) 한 번에 넘기면 경험이 하나
     모자란 카드가 같은 영역이라는 이유로 접히고 셋 모자란 카드가 펼쳐질 수
     있습니다. 그래서 얻을 경험 수마다 한 층으로 나눠, 적은 층부터 고르게
     넘깁니다(`first`). 이름 없는 카드는 어느 층에도 넣지 않아 맨 마지막에
     고릅니다. 비어 있는 수는 `filter` 가 건너뜁니다. */
  const layersOf = (list: Row[]) => {
    const layers: Set<string>[] = [];
    for (const row of list) {
      if (row.bucket === "unnamed") continue;
      (layers[row.gainedIds.length] ??= new Set()).add(row.id);
    }
    return layers.filter(Boolean);
  };

  /* 원본 결과 화면과 같은 카드에, 머리만 이 화면의 말을 더합니다.

     전에는 전제를 다 갖춘 카드 제목 위에 `지금 바로 시작할 수 있어요` 를
     강조색으로 달았습니다. 담은 카드의 별과 같은 색이라 담은 카드처럼 보였고,
     그 카드만 제목이 한 줄 내려가 옆 카드와 어긋났습니다. 이제 맨 앞 구분
     줄이 같은 말을 하므로 카드에서는 뺍니다.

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
    return (
      <ProjectCard
        steps={row.steps}
        evidenceIds={row.evidenceIds}
        evidence={evidence}
        picked={picks.has(row.id)}
        onPick={(next) => (next ? picks.add([row.id]) : picks.remove([row.id]))}
        onExpandChange={onExpandChange}
      >
        <div className="flex flex-col gap-2">
          <CardHead from={row.from} title={row.title} />
          {row.gainedIds.length > 0 ? (
            <p className="flex gap-1.5 text-body-sm break-keep text-ink-soft">
              <PlusIcon size={14} className="mt-[0.3em] shrink-0" />
              <span>
                얻는 경험{" "}
                <span className="font-medium text-ink">
                  {gainedLabel(row.gainedIds)}
                </span>
              </span>
            </p>
          ) : (
            row.bucket === "fit" && (
              <p className="flex gap-1.5 text-body-sm break-keep text-ink-soft">
                <CheckIcon
                  size={14}
                  className="mt-[0.3em] shrink-0 text-accent"
                />
                지금 경험으로 바로 시작할 수 있어요
              </p>
            )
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

  /* 로드맵에 실을 것. 고른 순서가 아니라 화면 순서입니다. 칸 차례대로, 칸
     안은 다 펼친 화면과 같습니다 — 펼친 4장 다음에 접혀 있던 카드
     (`unfoldedOrder`, 칸과 같은 `first`). 칸의 `rows` 순서를 그대로 쓰면 같은
     영역이라 접힌 카드가 글에서만 앞으로 올라옵니다(#325 리뷰).

     두 칸에 나오는 카드는 **처음 나온 칸에만** 적습니다. 화면에서는 위 칩과
     칸의 수를 맞추려고 겹쳐 두지만, 할 일 목록에 같은 프로젝트가 두 번 있으면
     두 번 해야 하는 것처럼 읽힙니다.

     주소에 담긴 id 중 이 화면에 없는 것은 여기서 빠집니다. 출처 줄의 주소도
     이 목록으로 다시 만들어, 글에 적힌 것과 주소가 여는 것이 같습니다. */
  const written = new Set<string>();
  const roadmapItems = sections.flatMap((section) =>
    unfoldedOrder(section.rows, { first: layersOf(section.rows) })
      .filter((row) => picks.has(row.id) && !written.has(row.id))
      .map((row) => {
        written.add(row.id);
        return {
          id: row.id,
          title: row.title,
          from: row.from,
          steps: row.steps,
          group: section.key,
          gained: gainedLabel(row.gainedIds) || undefined,
        };
      }),
  );

  return (
    <div className="flex flex-col gap-11">
      {/* 맨 위는 답 두 칸입니다. 무엇을 기준으로 봤는지(`내 경험`)는 그 위에
          한 줄로 줄였습니다. 전에는 `내 경험` 칩 줄 바로 아래 같은 모양의 ✓ 칩
          줄이 또 있어 둘이 무엇이 다른지 읽히지 않았고, 답보다 기준이 더 크게
          보였습니다. 고른 경험 목록은 왼쪽 칸 `지금 통하는 경험` 이 보여 줍니다.

          고치러 가면 이 화면으로 돌아오게 적어 둡니다(빈 화면의
          `경험 고르러 가기` 와 같습니다). */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-body-sm text-ink-soft">
          <span>
            내 경험{" "}
            <span className="font-mono tabular-nums">{mine.length}</span>개
            {repositoryCount > 0 && (
              <>
                {" "}
                · 저장소{" "}
                <span className="font-mono tabular-nums">
                  {repositoryCount}
                </span>
                개
              </>
            )}{" "}
            기준
          </span>
          <ButtonLink
            variant="ghost"
            className="min-h-9 px-2"
            href={experienceHref}
            onClick={() =>
              beginMatchFlow(
                role,
                window.location.pathname + window.location.search,
              )
            }
          >
            <PencilIcon size={14} />
            고치기
          </ButtonLink>
        </div>

        <ExperienceAtCompany
          chosen={[
            ...atCompany.usedIds.map((id) => ({
              label: label(id),
              used: true,
            })),
            ...atCompany.chosenIds
              .filter((id) => !atCompany.usedIds.includes(id))
              .map((id) => ({ label: label(id), used: false })),
          ]}
          often={atCompany.often.map(({ id, count }) => ({
            id,
            label: label(id),
            count,
          }))}
          activeId={
            active.key.startsWith("gain-") ? active.key.slice(5) : undefined
          }
          onPick={pickExperience}
        />
      </div>

      {/* 창보다 위에 둡니다. 답하면 아래 카드의 순서나 표시가 바뀌어야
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

      {/* 프로젝트는 원본 결과 화면과 같은 창 하나에 탭으로 나눠 담습니다. 탭
          줄이 무엇으로 나눴는지 말하므로 창 위의 설명 줄과 카드의 ✓ · + 범례는
          두지 않습니다. 탭을 바꾸면 접기 상태를 처음으로 돌립니다(`key`). */}
      <section
        id={PROJECTS_ID}
        aria-labelledby="me-projects-title"
        className="flex scroll-mt-6 flex-col gap-4"
      >
        <h2 id="me-projects-title" className="text-h2 font-semibold text-ink">
          프로젝트
        </h2>
        <SuggestionWindow command={WINDOW_COMMAND}>
          <div className="flex flex-col gap-5">
            <div
              role="group"
              aria-label="프로젝트 묶음"
              className="flex flex-wrap gap-2"
            >
              {tabs.map((t) => {
                const on = t.key === active.key;
                return (
                  <button
                    key={t.key}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setTab(t.key)}
                    className={cn(
                      "inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-btn border px-3 text-body-sm transition-colors",
                      "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                      on
                        ? "border-accent bg-accent-tint font-medium text-ink"
                        : "border-line-strong bg-surface text-ink-soft hover:border-accent hover:text-ink",
                    )}
                  >
                    {t.gain && <PlusIcon size={12} />}
                    {t.label}
                    <span className="font-mono text-caption tabular-nums text-ink-soft">
                      {t.rows.length}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="-mt-1 text-body-sm break-keep text-ink-soft">
              {active.caption}
            </p>
            <FoldedGrid
              key={active.key}
              items={active.rows}
              isPicked={picks.has}
              first={layersOf(active.rows)}
              renderCard={renderCard}
            />
          </div>
        </SuggestionWindow>
      </section>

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
        groupTitles={Object.fromEntries(
          sections.map((section) => [section.key, section.title]),
        )}
        groupOrder={sections.map((section) => section.key)}
        picked={roadmapItems}
      />
    </div>
  );
}
