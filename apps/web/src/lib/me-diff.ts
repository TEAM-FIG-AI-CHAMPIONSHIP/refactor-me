import { mePlacement, type Stage } from "@/lib/personalize";
import type { ExperienceInput } from "@/types/data";

/**
 * `/me` 가 그리는 것을 한 번에 셉니다 — 내 경험과 제안된 프로젝트의 차이.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 이 화면이 답하는 질문은 하나입니다.
 *
 *   "이 회사 기준으로 나는 지금 어디쯤이고, 다음에 뭘 하면 되나?"
 *
 * 위는 내가 고른 경험(`chosen`)과, 그것을 프로젝트에 필요한 경험과 diff 처럼
 * 맞댄 줄들입니다.
 *
 *   used       양쪽에 다 있음   — 프로젝트에서 쓰이는 내 경험
 *   wanted     프로젝트에만 있음 — 새로 얻을 수 있는 경험, 많이 나오는 순
 *
 * 내 쪽에만 있는 경험(프로젝트에 안 나오는 것)은 따로 세지 않습니다. 전에는
 * `−` 줄로 길게 늘어놨는데, 맞지 않는 경험을 diff 에서 길게 보여 주는 게
 * 어색하다는 의견이 있어 `chosen` 칩 줄에 섞어 둡니다.
 *
 * 아래는 프로젝트를 두 묶음으로 나눕니다. 가르는 선은 하나, **필요한 경험 중
 * 안 해 본 게 있나** 입니다.
 *
 *   ready      필요한 경험을 다 해 봄 — 새로 얻을 건 없고, 해 본 것을 이 회사
 *              문제에 맞춰 보여 줄 때 쓰는 프로젝트
 *   grow       안 해 본 경험이 있음 — 하면 그 경험을 새로 얻는 프로젝트.
 *              새로 얻는 경험이 적은 것부터
 *
 * 전에는 하나 모자란 카드를 다 갖춘 카드와 같은 위 묶음에 넣어 가르는 기준이
 * 둘로 읽혔습니다.
 * ─────────────────────────────────────────────────────────────────────────
 *
 * 모두 게시본에 적힌 사실(카드의 경험 항목)만 셉니다. 추측이나 생성이 들어가지
 * 않습니다.
 *
 * 경험 이름은 이 직무에서 고를 수 있는 것만 셉니다(`candidateItemIds`). 다른
 * 직무 항목을 "얻을 경험" 으로 적으면 경험 입력 화면에서 찾을 수조차 없습니다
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
  /**
   * 이 경험이 들어간 프로젝트의 영역(`domainId`), 많이 나오는 순. "내 경험이
   * 이 회사의 어떤 일과 맞닿나" 를 적는 데 씁니다.
   */
  domainIds: string[];
};

export type Placed<T extends DiffCard> = T & {
  bucket: Stage | "unnamed";
  /** 이 직무에서 고를 수 있는 것 중 이 프로젝트로 얻을 경험. */
  gainedIds: string[];
  /** 이 프로젝트에 이어지는 내 경험. */
  doneIds: string[];
};

export type MeDiff<T extends DiffCard> = {
  /** 고른 경험 중 이 직무에서 보이는 것, 경험 입력 화면 순서. */
  chosen: string[];
  used: Counted[];
  wanted: Counted[];
  ready: Placed<T>[];
  grow: Placed<T>[];
};

export function meDiff<T extends DiffCard>(
  cards: T[],
  input: ExperienceInput,
  /** 이 직무에서 고를 수 있는 항목, 경험 입력 화면 순서(`roleItemIds()`). */
  candidateItemIds: string[],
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
  const domains = new Map<string, Map<string, number>>();
  for (const card of cards) {
    for (const id of new Set(card.itemIds)) {
      if (!visible.has(id)) continue;
      counts.set(id, (counts.get(id) ?? 0) + 1);
      const byDomain = domains.get(id) ?? new Map<string, number>();
      byDomain.set(card.domainId, (byDomain.get(card.domainId) ?? 0) + 1);
      domains.set(id, byDomain);
    }
  }
  const byCount = (a: Counted, b: Counted) =>
    b.count - a.count || byOrder(a.itemId, b.itemId);
  const counted = ([itemId, count]: [string, number]): Counted => ({
    itemId,
    count,
    /* 같은 수면 처음 나온 영역이 먼저입니다(Map 은 넣은 순서를 지킵니다). */
    domainIds: [...(domains.get(itemId) ?? [])]
      .sort((a, b) => b[1] - a[1])
      .map(([domainId]) => domainId),
  });

  const used = [...counts]
    .filter(([id]) => chosen.has(id))
    .map(counted)
    .sort(byCount);
  const wanted = [...counts]
    .filter(([id]) => !chosen.has(id))
    .map(counted)
    .sort(byCount);
  /* 새로 얻는 경험이 적은 것부터 — 하나만 더하면 되는 프로젝트가 맨 앞입니다.
     같으면 원래 순서입니다. 얻을 경험을 이 직무 이름으로 적을 수 없는
     카드(`unnamed`)는 맨 뒤입니다 — 앞에 오면 경험 줄이 빈 카드가 머리에
     섭니다. */
  const gains = (card: Placed<T>) =>
    card.gainedIds.length || Number.MAX_SAFE_INTEGER;
  const grow = placed
    .filter((card) => card.bucket !== "fit")
    .sort((a, b) => gains(a) - gains(b));

  return {
    chosen: [...chosen].sort(byOrder),
    used,
    wanted,
    ready: placed.filter((card) => card.bucket === "fit"),
    grow,
  };
}
