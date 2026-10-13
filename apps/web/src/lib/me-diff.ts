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
 * 위는 내 경험과 이 회사 프로젝트에 나오는 경험을 diff 처럼 맞댄 세 줄입니다.
 *
 *   used       양쪽에 다 있음   — 이 회사 프로젝트에 쓰이는 내 경험
 *   unused     내 쪽에만 있음   — 이 회사 프로젝트엔 안 나오는 내 경험
 *   often      회사 쪽에만 있음 — 아직 안 해 봤는데 자주 나오는 경험(위 몇 개)
 *
 * 아래는 프로젝트를 **얻을 수 있는 경험**으로 묶습니다(#327 · #328 의 구성).
 *
 *   ready      지금 바로 시작할 수 있는 프로젝트 — 필요한 경험을 다 해 봄
 *   often 마다 그 경험을 얻는 프로젝트
 *   rest       그 밖의 프로젝트 — 위 묶음 어디에도 안 든 것
 *
 * 묶음 이름이 위 `often` 칩과 같고 칩의 수와 묶음의 카드 수가 같아, 칩을 누르면
 * 그 묶음으로 내려갑니다. 한 프로젝트에서 `often` 경험을 둘 얻으면 두 묶음에
 * 다 나옵니다 — 한 번만 두면 칩은 `2개` 인데 묶음에는 1장만 보입니다.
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
};

export type Placed<T extends DiffCard> = T & {
  bucket: Stage | "unnamed";
  /** 이 직무에서 고를 수 있는 것 중 이 프로젝트로 얻을 경험. */
  gainedIds: string[];
  /** 이 프로젝트에 이어지는 내 경험. */
  doneIds: string[];
};

export type GainGroup<T extends DiffCard> = {
  /** 이 묶음의 프로젝트로 얻는 경험. */
  itemId: string;
  cards: Placed<T>[];
};

export type MeDiff<T extends DiffCard> = {
  /** 고른 경험 중 이 직무에서 보이는 것의 수. */
  chosenCount: number;
  used: Counted[];
  unused: string[];
  /** 아직 안 해 봤는데 이 회사 프로젝트에 자주 나오는 경험, 위 `limit` 개. */
  often: Counted[];
  /** `often` 밖의 안 해 본 경험 수. 칩 줄 끝에 "외 N개" 로 적습니다. */
  moreWanted: number;
  ready: Placed<T>[];
  gains: GainGroup<T>[];
  rest: Placed<T>[];
};

export function meDiff<T extends DiffCard>(
  cards: T[],
  input: ExperienceInput,
  /** 이 직무에서 고를 수 있는 항목, 경험 입력 화면 순서(`roleItemIds()`). */
  candidateItemIds: string[],
  /** 위에 칩으로 올리고 묶음을 세울 경험 수. */
  limit = 3,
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
  const byCount = (a: Counted, b: Counted) =>
    b.count - a.count || byOrder(a.itemId, b.itemId);

  const used = [...counts]
    .filter(([id]) => chosen.has(id))
    .map(([itemId, count]) => ({ itemId, count }))
    .sort(byCount);
  const unused = [...chosen].filter((id) => !counts.has(id)).sort(byOrder);
  const wanted = [...counts]
    .filter(([id]) => !chosen.has(id))
    .map(([itemId, count]) => ({ itemId, count }))
    .sort(byCount);
  /* 두 번 이상 나오는 것만 "자주 나온다" 고 올립니다. 경험이 카드마다 흩어진
     조합(토스 서버·백엔드)에서 한 번 나오는 경험까지 올리면 카드 한 장짜리
     묶음이 생깁니다. 두 번 이상 나오는 게 하나도 없을 때만 많이 나오는 순으로
     올립니다 — 위 `+` 줄이 아예 비면 "다음에 뭘 하면 되나" 에 답이 없습니다. */
  const repeated = wanted.filter((w) => w.count >= 2);
  const often = (repeated.length > 0 ? repeated : wanted).slice(0, limit);

  const ready = placed.filter((card) => card.bucket === "fit");
  const open = placed.filter((card) => card.bucket !== "fit");
  /* 묶음 안은 얻을 경험이 적은 카드가 먼저입니다 — 그 경험 하나만 더하면 되는
     프로젝트가 맨 앞에 옵니다. 같으면 원래 순서입니다. */
  const fewerFirst = (list: Placed<T>[]) =>
    [...list].sort((a, b) => a.gainedIds.length - b.gainedIds.length);
  const gains = often.map(({ itemId }) => ({
    itemId,
    cards: fewerFirst(open.filter((card) => card.gainedIds.includes(itemId))),
  }));
  const grouped = new Set(
    gains.flatMap((group) => group.cards.map((card) => card.id)),
  );

  return {
    chosenCount: chosen.size,
    used,
    unused,
    often,
    moreWanted: wanted.length - often.length,
    ready,
    gains,
    rest: fewerFirst(open.filter((card) => !grouped.has(card.id))),
  };
}
