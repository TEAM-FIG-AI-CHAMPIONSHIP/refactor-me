import { mePlacement, type Stage } from "@/lib/personalize";
import type { ExperienceInput } from "@/types/data";

/**
 * `/me` 가 그리는 것을 한 번에 셉니다 — 내 경험과 이 회사 프로젝트의 차이.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 이 화면이 답하는 질문은 하나입니다.
 *
 *   "이 회사 기준으로 나는 지금 어디쯤이고, 다음에 뭘 하면 되나?"
 *
 * 전에는 제안을 "바로 이어지는 것 / 새 영역" 두 묶음에 나눠 놓기만 했습니다.
 * 하나 모자란 카드(`step`)가 다 갖춘 카드(`fit`)와 같은 묶음에 들어가 가르는
 * 기준이 하나로 읽히지 않았고, 다 갖춘 카드에도 "만들어 보세요" 라고만 해서
 * 이미 해 본 경험을 왜 또 만드는지가 설명되지 않았습니다.
 *
 * 그래서 내 경험과 이 회사 프로젝트에 나오는 경험을 diff 처럼 맞댑니다.
 *
 *   shared     양쪽에 다 있음   — 이 회사에서 통하는 내 경험
 *   mineOnly   내 쪽에만 있음   — 이 회사 프로젝트에는 안 나옴
 *   wanted     회사 쪽에만 있음 — 채울 경험. 많이 나오는 것부터
 *
 * 통하는 경험은 **보여 주기**(어느 문제에 닿는지 · 회사가 쓴 글)로, 채울
 * 경험은 **채우기**(그 경험을 얻는 프로젝트)로 이어집니다.
 * ─────────────────────────────────────────────────────────────────────────
 *
 * 모두 게시본에 적힌 사실(카드의 경험 항목 · 영역 · 근거 글)만 셉니다. 추측이나
 * 생성이 들어가지 않습니다.
 *
 * 경험 이름은 이 직무에서 고를 수 있는 것만 셉니다(`candidateItemIds`). 다른
 * 직무 항목을 "채울 경험" 으로 적으면 경험 입력 화면에서 찾을 수조차 없습니다
 * (`mePlacement` 와 같은 이유).
 */

export type DiffCard = {
  id: string;
  domainId: string;
  /** 카드에 적힌 경험 항목(`coversItemIds` · `fromItemIds`). */
  itemIds: string[];
};

export type Counted = {
  itemId: string;
  /** 이 경험이 들어간 이 회사 프로젝트 수. */
  count: number;
};

export type Wanted = Counted & {
  /** 이 경험 하나만 채우면 바로 시작할 수 있게 되는 프로젝트 수. */
  unlocks: number;
};

export type Placed<T extends DiffCard> = T & {
  bucket: Stage | "unnamed";
  /** 이 직무에서 고를 수 있는 것 중 이 프로젝트로 얻을 경험. */
  gainedIds: string[];
  /** 이 프로젝트에 이어지는 내 경험. */
  doneIds: string[];
};

export type FillGroup<T extends DiffCard> = {
  /**
   * 묶음 이름이 되는 채울 경험. 맨 뒤 "그 밖의 채울 경험"(카드 한 장뿐인
   * 경험 · 이름을 붙일 수 없는 카드)은 `null`.
   */
  itemId: string | null;
  cards: Placed<T>[];
  /** 이 경험 하나만 채우면 바로 시작할 수 있는 카드 수. */
  unlocks: number;
};

export type ShowDomain = {
  domainId: string;
  /** 이 영역 프로젝트에 들어간 내 경험, 많이 쓰인 순. */
  mine: Counted[];
  /** 이 영역의 프로젝트 수. */
  total: number;
  /** 그중 내 경험이 하나라도 들어간 수. */
  touched: number;
};

export type MeDiff<T extends DiffCard> = {
  shared: Counted[];
  mineOnly: string[];
  wanted: Wanted[];
  /** 내 경험만으로 시작할 수 있는 프로젝트. 보여 주기 쪽에 둡니다. */
  ready: Placed<T>[];
  fill: FillGroup<T>[];
  show: ShowDomain[];
};

export function meDiff<T extends DiffCard>(
  cards: T[],
  input: ExperienceInput,
  /** 이 직무에서 고를 수 있는 항목, 경험 입력 화면 순서(`roleItemIds()`). */
  candidateItemIds: string[],
  /** 영역 순서(`analysis.domains`). 같은 수일 때 이 순서를 따릅니다. */
  domainOrder: string[] = [],
): MeDiff<T> {
  const order = new Map(candidateItemIds.map((id, index) => [id, index]));
  const visible = new Set(candidateItemIds);
  const chosen = new Set(input.itemIds.filter((id) => visible.has(id)));
  const byOrder = (a: string, b: string) =>
    (order.get(a) ?? 0) - (order.get(b) ?? 0);

  const placed: Placed<T>[] = cards.map((card) => ({
    ...card,
    ...mePlacement(card.itemIds, input, candidateItemIds),
    doneIds: card.itemIds.filter((id) => chosen.has(id)),
  }));

  /* 경험마다 몇 장에 나오는지. 한 카드에 같은 항목이 두 번 적혀도 한 번만
     셉니다. */
  const counts = new Map<string, number>();
  for (const card of cards) {
    for (const id of new Set(card.itemIds)) {
      if (visible.has(id)) counts.set(id, (counts.get(id) ?? 0) + 1);
    }
  }
  const unlockCounts = new Map<string, number>();
  for (const card of placed) {
    if (card.bucket === "step") {
      const [only] = card.gainedIds;
      unlockCounts.set(only, (unlockCounts.get(only) ?? 0) + 1);
    }
  }

  const shared = [...counts]
    .filter(([id]) => chosen.has(id))
    .map(([itemId, count]) => ({ itemId, count }))
    .sort((a, b) => b.count - a.count || byOrder(a.itemId, b.itemId));
  const mineOnly = [...chosen].filter((id) => !counts.has(id)).sort(byOrder);
  /* 많이 나오는 것이 먼저입니다. 같으면 하나만 채워 바로 열리는 카드가 많은
     쪽이 먼저 — "다음 한 걸음" 은 이 목록의 첫 줄입니다. */
  const wanted = [...counts]
    .filter(([id]) => !chosen.has(id))
    .map(([itemId, count]) => ({
      itemId,
      count,
      unlocks: unlockCounts.get(itemId) ?? 0,
    }))
    .sort(
      (a, b) =>
        b.count - a.count ||
        b.unlocks - a.unlocks ||
        byOrder(a.itemId, b.itemId),
    );
  const rank = new Map(wanted.map((w, index) => [w.itemId, index]));

  /* 채울 카드는 **얻을 경험 중 가장 앞 순위인 것 하나**에만 둡니다. 둘 이상
     모자란 카드를 모든 묶음에 넣으면 같은 카드가 화면에 여러 번 나오고, 담기와
     로드맵 순서가 갈립니다. 나머지 얻을 경험은 카드 안에 "같이 채워져요" 로
     적습니다. */
  const groups = new Map<string | null, Placed<T>[]>();
  for (const card of placed) {
    if (card.bucket === "fit") continue;
    const primary =
      [...card.gainedIds].sort(
        (a, b) => (rank.get(a) ?? Infinity) - (rank.get(b) ?? Infinity),
      )[0] ?? null;
    groups.set(primary, [...(groups.get(primary) ?? []), card]);
  }
  /* 카드 한 장뿐인 묶음은 따로 세우지 않고 맨 뒤 "그 밖의 채울 경험" 하나로
     모읍니다. 경험이 고르게 흩어진 조합(토스 서버·백엔드는 경험 19개가 카드
     10장에 1~3번씩 나옵니다)에서 묶음마다 카드 한 장이 놓여, 묶음 제목이 카드
     수만큼 늘어났습니다. 여러 프로젝트에 나오는 경험만 묶음 제목이 됩니다. */
  const sortStepFirst = (list: Placed<T>[]) =>
    [...list].sort(
      (a, b) => Number(a.bucket !== "step") - Number(b.bucket !== "step"),
    );
  const named: FillGroup<T>[] = [];
  const rest: Placed<T>[] = [...(groups.get(null) ?? [])];
  for (const { itemId } of wanted) {
    const list = groups.get(itemId);
    if (!list) continue;
    if (list.length < 2) {
      rest.push(...list);
      continue;
    }
    named.push({ itemId, cards: sortStepFirst(list), unlocks: 0 });
  }
  const fill: FillGroup<T>[] = [
    ...named,
    ...(rest.length > 0
      ? [{ itemId: null, cards: sortStepFirst(rest), unlocks: 0 }]
      : []),
  ].map((group) => ({
    ...group,
    /* 묶음 안에서 얻을 경험이 하나뿐인 카드 — 그 하나만 채우면 바로 시작. */
    unlocks: group.cards.filter((card) => card.bucket === "step").length,
  }));

  /* 보여 주기는 **영역 단위**입니다. 다 갖춘 카드(`fit`)는 경험이 적을 때
     대부분 없어서, 카드 단위로 그리면 이 절이 거의 늘 빕니다. 영역은 내 경험이
     카드 하나에만 닿아도 그릴 수 있습니다. */
  const domainIds = [
    ...new Set([...domainOrder, ...cards.map((card) => card.domainId)]),
  ];
  const show = domainIds.flatMap((domainId) => {
    const inDomain = placed.filter((card) => card.domainId === domainId);
    const mineCounts = new Map<string, number>();
    for (const card of inDomain) {
      for (const id of new Set(card.doneIds)) {
        mineCounts.set(id, (mineCounts.get(id) ?? 0) + 1);
      }
    }
    if (mineCounts.size === 0) return [];
    return [
      {
        domainId,
        mine: [...mineCounts]
          .map(([itemId, count]) => ({ itemId, count }))
          .sort((a, b) => b.count - a.count || byOrder(a.itemId, b.itemId)),
        total: inDomain.length,
        touched: inDomain.filter((card) => card.doneIds.length > 0).length,
      },
    ];
  });
  /* 내 경험이 많이 닿은 영역이 먼저. 같으면 분석 파일의 영역 순서입니다. */
  show.sort(
    (a, b) =>
      b.touched - a.touched ||
      domainIds.indexOf(a.domainId) - domainIds.indexOf(b.domainId),
  );

  return {
    shared,
    mineOnly,
    wanted,
    ready: placed.filter((card) => card.bucket === "fit"),
    fill,
    show,
  };
}
