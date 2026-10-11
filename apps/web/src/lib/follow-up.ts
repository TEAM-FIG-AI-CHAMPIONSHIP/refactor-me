import type { Analysis, ExperienceInput } from "@/types/data";
import { stageForSuggestion, type Stage } from "@/lib/personalize";

/**
 * 경험 입력이 모자랄 때 더 물어볼 항목을 고릅니다(#256).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * "모자라다" 는 고른 개수가 아니라 **결과**로 봅니다. 지금 입력으로 나눈 카드
 * 중 `far` 가 절반 이상이면 모자란 것입니다. 세는 단위는 결과 화면이 한 칸에
 * 놓는 것 — 회사 흐름은 카드, 역매칭은 회사입니다 — 결과 화면이 거의 "나중에
 * 만들기" 로만 채워지는 상태가 이 이슈가 풀려는 문제라서입니다.
 *
 * 무엇을 물을지도 결과로 정합니다. "해 봤다" 고 답하면 카드를 가장 많이 앞
 * 칸으로 옮기는 항목부터, 하나 고를 때마다 그 항목을 고른 것으로 가정하고
 * 다시 셉니다. 카드를 한 장도 못 옮기는 질문은 답해도 화면이 그대로라 내지
 * 않습니다.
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
 * 회사 흐름의 결과 단위. `/me` 는 카드를 한 장씩 세 칸에 나누므로 카드 한 장이
 * 한 단위입니다. 필드는 화면이 단계를 나눌 때 쓰는 것과 같습니다 — new 는
 * `coversItemIds`, deepen 은 `fromItemIds`.
 *
 * 역매칭은 회사 하나가 한 단위라 `listReverseCandidates()` 의
 * `suggestionItemIds` 를 그대로 단위로 씁니다.
 *
 * 서버 페이지에서 이 목록만 만들어 클라이언트로 넘깁니다. 본문·근거까지
 * 넘기면 경험 입력 화면이 읽지도 않는 글이 번들에 실립니다.
 */
export function cardUnits(analysis: Analysis): string[][][] {
  return [
    ...analysis.suggestions.new.map((s) => [s.coversItemIds]),
    ...analysis.suggestions.deepen.map((s) => [s.fromItemIds]),
  ];
}

/** `stageForSuggestion()` 은 itemIds 만 봅니다. 버전은 판정과 상관없습니다. */
const asInput = (itemIds: string[]): ExperienceInput => ({
  catalogVersion: 0,
  itemIds,
});

/**
 * 단위 하나가 놓일 칸. 안에 든 카드 중 가장 앞 칸을 따릅니다 — 역매칭이
 * 회사를 접는 규칙(`foldCompany()`: fit 이 하나라도 있으면 fit, 아니면 step
 * 이 하나라도 있으면 step)과 같습니다. 카드가 없으면 `far` 입니다.
 */
function unitRank(unit: string[][], input: ExperienceInput): number {
  return Math.max(
    RANK.far,
    ...unit.map((ids) => RANK[stageForSuggestion(ids, input).stage]),
  );
}

function movedCount(units: string[][][], chosen: string[], extra: string) {
  const before = asInput(chosen);
  const after = asInput([...chosen, extra]);
  return units.filter((unit) => unitRank(unit, after) > unitRank(unit, before))
    .length;
}

export function pickFollowUpQuestions({
  units,
  chosen,
  askableItemIds,
  alreadyAskedIds,
  max = MAX_FOLLOW_UP,
}: {
  /**
   * 결과 화면에 한 칸씩 놓이는 단위. 단위마다 카드들의 전제 항목입니다.
   * 회사 흐름은 `cardUnits()`, 역매칭은 회사별 `suggestionItemIds`.
   */
  units: string[][][];
  /** 지금 고른 항목. */
  chosen: string[];
  /** 이 직무에서 고를 수 있는 항목, 카탈로그 순서. 동점이면 이 순서를 따릅니다. */
  askableItemIds: string[];
  /** 저장소 확인 칸에서 이미 물어본 항목. 다시 묻지 않습니다. */
  alreadyAskedIds: string[];
  max?: number;
}): string[] {
  if (units.length === 0) return [];

  const now = asInput(chosen);
  const far = units.filter((unit) => unitRank(unit, now) === RANK.far).length;
  if (far / units.length < FAR_SHARE) return [];

  const skip = new Set([...chosen, ...alreadyAskedIds]);
  const pool = askableItemIds.filter((id) => !skip.has(id));

  const assumed = [...chosen];
  const picked: string[] = [];
  while (picked.length < max) {
    let best: string | null = null;
    let bestMoved = 0;
    for (const id of pool) {
      if (picked.includes(id)) continue;
      const moved = movedCount(units, assumed, id);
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
 * 때문입니다. 경험 입력 화면과 `/me` 가 같은 규칙을 씁니다.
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
