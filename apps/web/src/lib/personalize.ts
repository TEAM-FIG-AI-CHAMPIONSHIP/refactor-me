import type {
  Analysis,
  ExperienceInput,
  ExperienceCatalog,
} from "@/types/data";

/**
 * 고른 경험으로 화면을 조금 다르게 그리는 판단 부분입니다.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 점수도 퍼센트도 만들지 않습니다.
 *
 * 판단은 하나뿐입니다 — 이 제안이 사용자가 고른 경험에 닿아 있는가. 데이터에
 * 적힌 `coversItemIds` / `fromItemIds` 와 고른 항목이 겹치는지만 봅니다.
 * 키워드를 추측해 맞추거나, 없는 근거를 만들어 순위를 매기지 않습니다.
 *
 * 역매칭(3단계로 회사를 나누는 일)은 아직 비어 있습니다. 그쪽은 규칙이
 * 정해지지 않았고, 임시 규칙을 넣으면 근거 없는 배정이 사용자에게 나갑니다.
 * ─────────────────────────────────────────────────────────────────────────
 */

/** 판단 없이 표시만 하면 되는 부분. 사용자가 고른 것을 그대로 보여줍니다. */
export type AlreadyDone = {
  label: string;
  /** 어디서 온 값인지 — 체크 항목인지 저장소인지 */
  origin: string;
};

/** 3단계는 `components/ui/StageBadge.tsx` 가 배지로 그립니다. */
export type Stage = "fit" | "step" | "far";

/**
 * 회사 한 곳을 어느 칸에 넣을지와, 왜 거기인지.
 *
 * 화면(`components/match/ReverseStages.tsx`)이 그대로 그릴 수 있는 만큼만
 * 담습니다. 점수·퍼센트·순위는 없습니다 — 칸 안의 순서는 이 배열의 순서이고,
 * 그 순서에 의미를 두지 않습니다.
 */
export type ReverseMatch = {
  company: {
    slug: string;
    name: string;
    /** 로고가 없을 때 쓸 한 글자. */
    mark?: string;
    /**
     * `index.json` 의 회사 로고 경로. 회사 선택 화면과 같은 표식을 그리려면
     * 여기까지 와야 합니다 — 빠뜨리면 고르는 화면에선 로고가, 결과 화면에선
     * 첫 글자가 보입니다.
     */
    logoSrc?: string;
    /**
     * 이 회사의 결과 페이지가 게시됐는지. `index.json` 의 값을 그대로 씁니다.
     *
     * 미게시 회사로 보내면 막다른 길입니다 — 지금은 빈 결과 화면이고,
     * 파이프라인 산출물로 넘어가면 404 입니다. 화면이 이 값을 보고 링크를
     * 뺍니다(`ReverseStages.tsx`).
     */
    status: "published" | "collecting";
  };
  /**
   * 대조한 직무. 화면 URL 의 직무와 같은 값이지만 카드가 스스로 링크를
   * 만들 수 있도록 함께 싣습니다.
   */
  jobSlug: string;
  stage: Stage;
  /** 왜 이 칸인지 한 줄. */
  body: string;
  /** "한 걸음 필요해요" 일 때 그 한 걸음 */
  step?: string;
};

/**
 * 사용자가 고른 것을 사람이 읽을 수 있는 문장으로 바꿉니다.
 * 판단이 들어가지 않아 지금도 정확합니다 — 고른 것을 그대로 되읽어 줄 뿐입니다.
 */
function visibleGroups(catalog: ExperienceCatalog, role?: string) {
  return catalog.groups.filter(
    (group) => !group.appliesTo || !role || group.appliesTo.includes(role),
  );
}

export function describeExperience(
  input: ExperienceInput,
  catalog: ExperienceCatalog,
  role?: string,
): AlreadyDone[] {
  const out: AlreadyDone[] = [];
  const chosen = new Set(input.itemIds);

  for (const group of visibleGroups(catalog, role)) {
    for (const item of group.items) {
      if (chosen.has(item.id))
        out.push({ label: item.label, origin: group.title });
    }
  }

  for (const repo of input.repos ?? []) {
    out.push({ label: repo, origin: "GitHub 저장소" });
  }
  return out;
}

/**
 * 고른 경험에 닿아 있는 제안을 가려냅니다.
 *
 * 제안마다 데이터에 적힌 경험 항목(`coversItemIds` 또는 `fromItemIds`)이
 * 있고, 그중 하나라도 고른 항목과 겹치면 "닿아 있다" 고 봅니다. 겹침은
 * 데이터에 적힌 사실이라 추측이 들어가지 않습니다.
 *
 * 경험을 넣지 않았거나 아무것도 고르지 않았으면 빈 집합입니다 — 화면은 아무
 * 표시 없이 원래 순서를 그립니다.
 */
export function groundedSuggestionIds(
  suggestions: { id: string; itemIds: string[] }[],
  input: ExperienceInput | null,
): Set<string> {
  if (!input || input.itemIds.length === 0) return new Set();
  const chosen = new Set(input.itemIds);
  return new Set(
    suggestions
      .filter(({ itemIds }) => itemIds.some((id) => chosen.has(id)))
      .map(({ id }) => id),
  );
}

/**
 * 제안 하나를 3단계 중 어디에 둘지.
 *
 * 규칙은 회사를 나누는 `reverseMatch()` 와 같습니다 — 제안에 적힌 경험 항목과
 * 고른 항목이 **전부 겹치면** `fit`, **하나만 모자라면** `step`, 그 밖은 `far`.
 * 데이터에 적힌 사실만 쓰므로 추측이 들어가지 않습니다.
 *
 * 적힌 항목이 없으면 `far` 입니다. 빈 배열을 "전부 겹친다" 로 읽으면 항목을
 * 안 적은 제안이 전부 `fit` 으로 몰립니다 — 실제로 지금 게시본의 제안 대부분이
 * 빈 배열이라, 그렇게 두면 화면이 "당신은 이미 다 해봤다" 고 말하게 됩니다.
 */
export function stageForSuggestion(
  itemIds: string[],
  input: ExperienceInput | null,
): { stage: Stage; missing: string[] } {
  if (itemIds.length === 0 || !input) return { stage: "far", missing: itemIds };
  const chosen = new Set(input.itemIds);
  const missing = itemIds.filter((id) => !chosen.has(id));
  if (missing.length === 0) return { stage: "fit", missing };
  if (missing.length === 1) return { stage: "step", missing };
  return { stage: "far", missing };
}

/**
 * 전제가 있는 제안을 앞으로 보냅니다.
 *
 * "이미 만든 것을 발전시킬 것" 에만 씁니다. 출발점이 없는 사람에게는 제안
 * 자체가 성립하지 않아서, 성립하는 것부터 보는 편이 낫습니다. 같은 무리
 * 안에서는 데이터가 준 순서를 그대로 둡니다 — 무리 안에서 다시 줄을 세울
 * 근거가 없습니다.
 */
export function groundedFirst<T extends { id: string }>(
  suggestions: T[],
  grounded: Set<string>,
): T[] {
  if (grounded.size === 0) return suggestions;
  return [
    ...suggestions.filter((s) => grounded.has(s.id)),
    ...suggestions.filter((s) => !grounded.has(s.id)),
  ];
}

/**
 * 한 직무의 회사들을 3단계로 나눕니다. 미구현 — 규칙이 정해지면 여기를 채웁니다.
 *
 * 화면은 이미 있습니다. 여기서 배열을 돌려주면
 * `components/match/ReverseStages.tsx` 가 그대로 그립니다 — 그릴 자리를
 * 만드는 일은 남아 있지 않고, 어디에 넣을지 정하는 일만 남았습니다.
 * `null` 인 동안 화면은 세 칸을 모두 열어 둔 채 비워 둡니다.
 *
 * 채울 때 지킬 것:
 *  - 3단계를 모두 노출합니다. "지금은 거리가 있어요" 를 비우지 않습니다.
 *  - 순위를 매기지 않습니다. 회사를 줄 세우는 화면이 아닙니다.
 */
export function reverseMatch(
  _analyses: Analysis[],
  _input: ExperienceInput,
): ReverseMatch[] | null {
  return null;
}
