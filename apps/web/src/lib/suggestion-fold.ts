/**
 * 제안 묶음에서 처음부터 펼쳐 둘 카드를 고릅니다 (#286).
 *
 * 묶음마다 4장(2열 × 2줄)만 보이고 나머지는 접습니다. 원래 상한 6장은
 * "2열이라 일곱 장을 넘으면 끝까지 안 읽는다" 는 읽기 기준이었습니다
 * (`analysis_validation.py`). 갱신 루프(#274)가 기존 카드를 빼지 않고 6장을
 * 넘어 더하기로 하면서, 읽기 기준은 데이터 대신 화면이 지킵니다.
 *
 * 4장은 **영역(`domainId`)이 겹치지 않게** 고릅니다. 같은 영역 카드가 앞에
 * 몰려 있으면 첫 화면이 한 주제로 채워져, 이 회사가 다루는 다른 일이 접힌
 * 쪽에 숨습니다. 영역을 처음 나온 순서대로 돌며 **한 장씩 번갈아** 고릅니다
 * — 영역이 둘이면 2장 · 2장, 넷 이상이면 영역마다 한 장입니다. 영역 안에서는
 * 넘겨받은 순서대로입니다. 같은 입력이면 늘 같은 4장입니다.
 *
 * `first` 를 주면 **두 층으로** 고릅니다 — 그 카드들 안에서 먼저 번갈아 고르고,
 * 남는 자리를 나머지로 채웁니다. 심화 묶음은 경험과 맞는 카드(`groundedFirst`)를
 * 넘깁니다. 한 층으로 번갈아 고르면 맞는 카드가 접히고 안 맞는 카드가 펼쳐질
 * 수 있습니다 — 경험을 넣은 사람이 처음 보는 4장이라 그쪽이 먼저입니다.
 *
 * `first` 는 여러 층으로도 줄 수 있습니다. 앞 층 안에서 먼저 번갈아 고르고,
 * 남는 자리를 다음 층이, 그다음 층이 채웁니다. `/me` 는 얻을 경험 수마다 한
 * 층을 넘깁니다 — 한 층으로 넘기면 영역을 번갈아 고르다 경험이 하나 모자란
 * 카드를 접고 셋 모자란 카드를 펼칠 수 있습니다.
 *
 * 고른 카드는 원래 순서대로 둡니다. 영역 순서로 다시 늘어놓으면 심화 묶음의
 * "성립하는 것 먼저" 순서가 깨집니다.
 */
export const VISIBLE_BY_DEFAULT = 4;

type Card = { id: string; domainId: string };

/** 먼저 고를 카드. 한 층이거나, 앞 층부터 고르는 여러 층입니다. */
export type FoldFirst = ReadonlySet<string> | readonly ReadonlySet<string>[];

/** `pool` 에서 영역을 번갈아 `chosen` 이 `limit` 이 될 때까지 고릅니다. */
function pickAlternating<T extends Card>(
  pool: T[],
  chosen: Set<string>,
  limit: number,
): void {
  const byDomain = new Map<string, T[]>();
  for (const item of pool) {
    const group = byDomain.get(item.domainId) ?? [];
    group.push(item);
    byDomain.set(item.domainId, group);
  }
  /* 반복은 가장 긴 영역 길이에서 끝냅니다. `chosen.size` 만 보면 같은 id 가 둘
     들어왔을 때 한 칸으로 세져 끝나지 않습니다 — 게시 검증이 중복 id 를 막지만
     실패하는 모양이 "화면 멈춤" 이라 여기서도 막습니다. */
  const rounds = Math.max(0, ...[...byDomain.values()].map((g) => g.length));
  for (let round = 0; round < rounds && chosen.size < limit; round++) {
    for (const group of byDomain.values()) {
      if (chosen.size >= limit) break;
      if (round < group.length) chosen.add(group[round].id);
    }
  }
}

export function splitFolded<T extends Card>(
  items: T[],
  {
    first,
    limit = VISIBLE_BY_DEFAULT,
  }: {
    /** 먼저 고를 카드(층 나눠 고르기). 없으면 한 층입니다. */
    first?: FoldFirst;
    limit?: number;
  } = {},
): { shown: T[]; folded: T[] } {
  const chosen = new Set<string>();
  const layers = first === undefined ? [] : "has" in first ? [first] : first;
  for (const layer of layers) {
    pickAlternating(
      items.filter((item) => layer.has(item.id) && !chosen.has(item.id)),
      chosen,
      limit,
    );
  }
  pickAlternating(
    items.filter((item) => !chosen.has(item.id)),
    chosen,
    limit,
  );
  return {
    shown: items.filter((item) => chosen.has(item.id)),
    folded: items.filter((item) => !chosen.has(item.id)),
  };
}

/**
 * 다 펼쳤을 때 화면에 놓이는 순서 — 고른 4장 다음에 접혀 있던 카드.
 *
 * 내보내기가 씁니다. 글의 순서가 화면과 같아야 붙여 넣은 뒤에도 맞춰 볼 수
 * 있는데, 4장은 영역을 번갈아 고르므로 넘겨받은 순서와 다를 수 있습니다 —
 * 앞에 있던 카드가 같은 영역이라 접히고, 뒤에 있던 카드가 펼쳐집니다. 접힌
 * 카드를 담았을 때 글에서만 앞으로 올라오면 화면과 어긋납니다.
 */
export function unfoldedOrder<T extends Card>(
  items: T[],
  { first }: { first?: FoldFirst } = {},
): T[] {
  const { shown, folded } = splitFolded(items, { first });
  return [...shown, ...folded];
}

/**
 * 화면에 그릴 카드와 토글 — `FoldedGrid` 가 그대로 씁니다.
 *
 * **펼친 순서는 체크와 상관없이** 정합니다. 체크한 카드를 남기는 `keep` 을
 * 펼친 순서에까지 반영하면, 펼쳐 둔 채 아래쪽 카드를 체크하는 순간 그 카드가
 * 앞으로 건너뛰어 2열에서 칸을 옮깁니다.
 *
 * 접은 화면은 **펼친 화면의 앞부분**입니다 — 고른 4장 뒤에, 접힌 쪽에서 남길
 * 카드만 원래 순서로 붙입니다. 그래서 "더 보기" · "접기" 를 눌러도 아래에만
 * 붙고 빠지며, 위 카드는 칸을 옮기지 않습니다.
 */
export function foldView<T extends Card>(
  items: T[],
  {
    open,
    keep,
    first,
  }: { open: boolean; keep: ReadonlySet<string>; first?: FoldFirst },
): { visible: T[]; hiddenCount: number; showToggle: boolean } {
  const { shown, folded } = splitFolded(items, { first });
  if (open) {
    return {
      visible: [...shown, ...folded],
      hiddenCount: 0,
      showToggle: folded.length > 0,
    };
  }
  const kept = folded.filter((item) => keep.has(item.id));
  const hiddenCount = folded.length - kept.length;
  return {
    visible: [...shown, ...kept],
    hiddenCount,
    showToggle: hiddenCount > 0,
  };
}
