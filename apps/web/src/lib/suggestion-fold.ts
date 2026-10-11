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
 * 고른 카드는 원래 순서대로 둡니다. 영역 순서로 다시 늘어놓으면 심화 묶음의
 * "성립하는 것 먼저"(`groundedFirst`) 순서가 깨집니다.
 */
export const VISIBLE_BY_DEFAULT = 4;

export function splitFolded<T extends { id: string; domainId: string }>(
  items: T[],
  /** 접혀 있어도 보여야 하는 카드 — 체크한 카드가 접힌 쪽으로 사라지면 안 됩니다. */
  keep: ReadonlySet<string> = new Set(),
  limit: number = VISIBLE_BY_DEFAULT,
): { shown: T[]; folded: T[] } {
  const byDomain = new Map<string, T[]>();
  for (const item of items) {
    const group = byDomain.get(item.domainId) ?? [];
    group.push(item);
    byDomain.set(item.domainId, group);
  }
  const chosen = new Set<string>();
  for (let round = 0; chosen.size < Math.min(limit, items.length); round++) {
    for (const group of byDomain.values()) {
      if (chosen.size >= limit) break;
      if (round < group.length) chosen.add(group[round].id);
    }
  }
  for (const item of items) {
    if (keep.has(item.id)) chosen.add(item.id);
  }
  return {
    shown: items.filter((item) => chosen.has(item.id)),
    folded: items.filter((item) => !chosen.has(item.id)),
  };
}
