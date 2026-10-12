import type { Analysis, ExperienceInput } from "@/types/data";
import { stageForSuggestion, type Stage } from "@/lib/personalize";

/**
 * 경험 입력이 모자랄 때 더 물어볼 항목을 고릅니다(#256).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * "모자라다" 는 고른 개수가 아니라 **결과**로 봅니다. `/me` 의 카드 중
 * `far`(화면의 아래 묶음)가 절반 이상이고 **`fit`(카드의 `지금 바로 시작할
 * 수 있어요`)이 하나도 없으면** 모자란 것입니다 — 아래 묶음만 채워지고 바로
 * 시작할 카드가 없는 상태가 이 이슈가 풀려는 문제라서입니다. 바로 시작할
 * 프로젝트가 하나라도 있으면 사용자는 이미 할 일을 받은 것이라 묻지
 * 않습니다(리뷰에서 경험 8개를 골라도 69% 에서 질문이 떠서 더한 조건입니다).
 *
 * 무엇을 물을지도 결과로 정합니다. "해 봤다" 고 답하면 카드의 판정을 가장
 * 많이 올리는 항목부터, 하나 고를 때마다 그 항목을 고른 것으로 가정하고
 * 다시 셉니다. `far` 에서 `step` 으로 오르면 아래 묶음에서 위로 가고,
 * `step` 에서 `fit` 으로 오르면 같은 위 묶음 안에서 바로 시작 표시만 붙습니다.
 *
 * 후보는 **혼자서도** 카드를 옮기는 항목만 남깁니다. 순서는 앞 질문을 "해
 * 봤다" 로 가정해 정하지만, 사용자는 앞 질문에 "아니요" 라고 할 수 있습니다.
 * 그때도 "해 봤다고 답하면 결과에 바로 반영돼요" 가 거짓이 되지 않아야
 * 합니다. 혼자서 옮기는 항목은 다른 답으로 고른 것이 늘어도 계속 옮깁니다 —
 * 모자란 수는 줄기만 하고 이 항목은 그대로 남아 있습니다.
 *
 * 단계 판정은 `stageForSuggestion()` 을 그대로 씁니다. 여기서 규칙을 따로
 * 두면 질문이 약속한 변화와 결과 화면이 어긋날 수 있습니다.
 * ─────────────────────────────────────────────────────────────────────────
 */

export const MAX_FOLLOW_UP = 3;

/** `far` 가 이 비율 이상이면 묻습니다. */
const FAR_SHARE = 0.5;

const RANK: Record<Stage, number> = { far: 0, step: 1, fit: 2 };

/**
 * `/me` 의 카드마다 전제하는 경험 항목. 화면이 단계를 나눌 때 쓰는 것과 같은
 * 필드입니다 — new 는 `coversItemIds`, deepen 은 `fromItemIds`.
 */
export function cardsOf(analysis: Analysis): string[][] {
  return [
    ...analysis.suggestions.new.map((s) => s.coversItemIds),
    ...analysis.suggestions.deepen.map((s) => s.fromItemIds),
  ];
}

/** `stageForSuggestion()` 은 itemIds 만 봅니다. 버전은 판정과 상관없습니다. */
const asInput = (itemIds: string[]): ExperienceInput => ({
  catalogVersion: 0,
  itemIds,
});

const rank = (ids: string[], input: ExperienceInput) =>
  RANK[stageForSuggestion(ids, input).stage];

function movedCount(cards: string[][], chosen: string[], extra: string) {
  const before = asInput(chosen);
  const after = asInput([...chosen, extra]);
  return cards.filter((ids) => rank(ids, after) > rank(ids, before)).length;
}

export function pickFollowUpQuestions({
  cards,
  chosen,
  askableItemIds,
  alreadyAskedIds,
  max = MAX_FOLLOW_UP,
}: {
  /** `/me` 의 카드마다 전제하는 경험 항목(`cardsOf()`). */
  cards: string[][];
  /** 지금 고른 항목. */
  chosen: string[];
  /** 이 직무에서 고를 수 있는 항목, 카탈로그 순서. 동점이면 이 순서를 따릅니다. */
  askableItemIds: string[];
  /** 저장소 확인 칸에서 이미 물어본 항목. 다시 묻지 않습니다. */
  alreadyAskedIds: string[];
  max?: number;
}): string[] {
  if (cards.length === 0) return [];

  const now = asInput(chosen);
  if (cards.some((ids) => rank(ids, now) === RANK.fit)) return [];
  const far = cards.filter((ids) => rank(ids, now) === RANK.far).length;
  if (far / cards.length < FAR_SHARE) return [];

  const skip = new Set([...chosen, ...alreadyAskedIds]);
  const pool = askableItemIds.filter(
    (id) => !skip.has(id) && movedCount(cards, chosen, id) > 0,
  );

  const assumed = [...chosen];
  const picked: string[] = [];
  while (picked.length < max) {
    let best: string | null = null;
    let bestMoved = 0;
    for (const id of pool) {
      if (picked.includes(id)) continue;
      const moved = movedCount(cards, assumed, id);
      if (moved > bestMoved) {
        best = id;
        bestMoved = moved;
      }
    }
    if (best === null) break;
    picked.push(best);
    assumed.push(best);
  }
  return picked;
}

export type FollowUpAnswer = "yes" | "no";

/**
 * 질문 하나에 답했을 때 답 목록과 고른 항목이 어떻게 바뀌는지.
 *
 * "해 봤어요" 는 항목을 넣습니다. "아니요" 는 저장하지 않지만, 앞서
 * "해 봤어요" 로 넣은 것을 되돌리는 것이면 뺍니다. 이미 눌린 답을 다시 누르면
 * 답을 지웁니다 — 버튼이 `aria-pressed` 라 켜고 끄는 것으로 읽히기
 * 때문입니다.
 *
 * 항목이 그대로면 같은 배열을 돌려줍니다. 부르는 쪽이 저장할지 말지를
 * 참조 비교로 정합니다.
 */
export function applyAnswer(
  state: { answers: Record<string, FollowUpAnswer>; itemIds: string[] },
  id: string,
  value: FollowUpAnswer,
): { answers: Record<string, FollowUpAnswer>; itemIds: string[] } {
  const next = state.answers[id] === value ? undefined : value;
  const answers = { ...state.answers };
  if (next) answers[id] = next;
  else delete answers[id];

  const has = state.itemIds.includes(id);
  let itemIds = state.itemIds;
  if (next === "yes" && !has) itemIds = [...itemIds, id];
  if (next !== "yes" && has) itemIds = itemIds.filter((x) => x !== id);
  return { answers, itemIds };
}
