import type { ExperienceInput, ExperienceCatalog } from "@/types/data";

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
 * 역매칭(3단계로 회사를 나누는 일)도 같은 규칙 위에 있습니다 — 회사가 내건
 * 제안을 하나씩 `stageForSuggestion()` 으로 나눈 뒤, 그 결과를 회사 한 칸으로
 * 접습니다(`reverseMatch()`). 새로 세는 것도, 가중치를 주는 것도 없습니다.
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

/**
 * 이 직무에서 고를 수 있는 항목 id. `unlockNext()` 의 후보 범위입니다.
 *
 * 직무 밖 항목을 후보에 넣으면 "이것만 익히면 열려요" 가 그 사람이 이 화면에서
 * 고를 수조차 없는 것을 가리키게 됩니다.
 */
export function roleItemIds(
  catalog: ExperienceCatalog,
  role?: string,
): string[] {
  return visibleGroups(catalog, role).flatMap((group) =>
    group.items.map((item) => item.id),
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
 * 항목 하나를 더 익히면 무엇이 열리는지.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 왜 필요한가
 *
 * `이미 한 것`(`fit`) 칸은 대부분의 사용자에게 비어 있습니다 — 게시본 79조합에
 * 경험 5개를 넣어 재면 **77.9%** 가 빈 칸입니다. 제안이 요구하는 항목이 2~3개인데
 * 고를 수 있는 항목은 직무당 30여 개라 전부 맞는 일이 드뭅니다.
 *
 * 그런데 같은 조건에서 **항목 하나만 더 있으면 `fit` 이 생기는 경우가 85.6%** 입니다.
 * 화면이 "겹치는 게 없어요" 라고 말하는 자리의 대부분은, 사실 "이거 하나만 하면
 * 열려요" 라고 말할 수 있는 상태입니다.
 * ─────────────────────────────────────────────────────────────────────────
 *
 * 새 규칙을 만들지 않습니다. `stageForSuggestion()` 이 이미 돌려주는 `missing`
 * 을 셀 뿐입니다 — 항목마다 판정을 다시 돌릴 필요가 없습니다.
 *
 *   모자란 것이 1개  →  그 하나를 채우면 `fit`   (`opens`)
 *   모자란 것이 2개  →  둘 중 아무거나 채우면 `step` (`nears`)
 *   모자란 것이 3개+ →  하나로는 칸이 안 바뀝니다
 *
 * **`far` 는 항목 하나로 `fit` 이 되지 않습니다.** `far` 는 모자란 것이 2개
 * 이상이라, 하나를 더해도 최선이 `step` 입니다. 그래서 `opens` 는 `step` 인
 * 제안에서만 나옵니다.
 */
export type Unlock = {
  itemId: string;
  /** 이 항목을 더하면 `step` → `fit` 으로 오는 제안 수. */
  opens: number;
  /** 이 항목을 더하면 `far` → `step` 으로 오는 제안 수. */
  nears: number;
};

/**
 * 후보 항목을 열리는 제안이 많은 순으로 돌려줍니다. 하나도 못 여는 항목은
 * 빼고 줍니다.
 *
 * ── 줄을 세우는 것과 점수를 만드는 것은 다릅니다 ──────────────────────
 *
 * 이 파일은 "점수도 퍼센트도 만들지 않는다" 고 적어 두었습니다. 여기서 하는
 * 일은 그것과 다릅니다 — **센 개수를 큰 것부터 보여 줄 뿐**이고, 그 수가
 * 화면에 그대로 나갑니다("제안 2개가 열려요"). 사용자가 카드를 세어 검산할 수
 * 있는 수라, 근거 없는 가중치로 순위를 지어내는 것과는 다릅니다.
 *
 * 규칙을 숨기지 않고 적어 둡니다 — **`opens` 내림차순 → `nears` 내림차순 →
 * 카탈로그 순서.** 마지막 갈래는 `candidateItemIds` 가 온 순서이고, 거기에
 * 의미를 두지 않습니다. 동점을 가를 근거가 없을 때 순서를 정하는 것뿐입니다.
 * ──────────────────────────────────────────────────────────────────────
 */
export function unlockNext(
  /** 제안마다 요구하는 항목 id. 신규(`coversItemIds`)와 심화(`fromItemIds`)를 구분하지 않습니다. */
  suggestionItemIds: string[][],
  input: ExperienceInput | null,
  /** 이 직무에서 고를 수 있는 항목만(`roleItemIds()`). 직무 밖 id 는 문장에 나가면 안 됩니다. */
  candidateItemIds: string[],
): Unlock[] {
  if (!input) return [];

  const chosen = new Set(input.itemIds);
  /* 이미 고른 것은 후보가 아닙니다 — "더 익히면" 이 성립하지 않습니다. */
  const candidates = candidateItemIds.filter((id) => !chosen.has(id));
  const order = new Map(candidates.map((id, index) => [id, index]));

  const opens = new Map<string, number>();
  const nears = new Map<string, number>();

  for (const itemIds of suggestionItemIds) {
    /* 적힌 항목이 없는 제안은 `stageForSuggestion()` 이 `far` 로 두고, 어떤
       항목을 더해도 그대로입니다. `missing` 이 빈 배열이라 아래 셈에 끼면
       `fit` 인 제안과 구분되지 않으므로 여기서 걸러냅니다. */
    if (itemIds.length === 0) continue;

    const missing = itemIds.filter((id) => !chosen.has(id));

    /* 세는 것은 모자란 **전체** 개수이고, 올려 주는 것은 그중 후보인 항목뿐
       입니다. 둘을 섞으면 안 됩니다 — 후보 밖 항목을 빼고 세면 "하나만
       모자라다" 가 거짓이 되고, 후보 밖 항목까지 올려 주면 이 화면에서 고를
       수 없는 것을 권하게 됩니다.

       지금 게시본에는 직무 범위 밖 항목을 요구하는 제안이 0건이라 이 갈림이
       드러나지 않습니다. 데이터가 바뀌어도 맞게 두려고 이렇게 씁니다. */
    if (missing.length === 1) {
      const [id] = missing;
      if (order.has(id)) opens.set(id, (opens.get(id) ?? 0) + 1);
    } else if (missing.length === 2) {
      for (const id of missing) {
        if (order.has(id)) nears.set(id, (nears.get(id) ?? 0) + 1);
      }
    }
    /* 3개 이상은 하나로 칸이 안 바뀝니다. */
  }

  return candidates
    .map((itemId) => ({
      itemId,
      opens: opens.get(itemId) ?? 0,
      nears: nears.get(itemId) ?? 0,
    }))
    .filter(({ opens: o, nears: n }) => o > 0 || n > 0)
    .sort(
      (a, b) =>
        b.opens - a.opens ||
        b.nears - a.nears ||
        (order.get(a.itemId) ?? 0) - (order.get(b.itemId) ?? 0),
    );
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
 * 역매칭 판정에 필요한 최소 재료. 서버가 만들어 클라이언트로 넘깁니다.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 왜 `Analysis` 를 그대로 쓰지 않나
 *
 * 경험은 브라우저에만 있어서(`experience-store.ts` 의 `getServerSnapshot()`
 * 이 늘 `null`) 판정은 클라이언트에서 돌아야 합니다. 그런데 `Analysis[]` 를
 * 그대로 넘기면 이 화면이 **한 번도 읽지 않는** `evidence` · `steps` · `body`
 * 까지 통째로 번들에 실립니다. 게시본으로 재어 보면 이만큼 차이가 납니다.
 *
 *   backend  28곳   457.9KB → 20.1KB
 *   data-ai  30곳   465.5KB → 21.6KB
 *
 * 그래서 서버가 판정에 쓰는 것만 골라 이 형태로 줄여서 보냅니다.
 * ─────────────────────────────────────────────────────────────────────────
 */
export type ReverseCandidate = {
  company: ReverseMatch["company"];
  /** 대조한 직무. 카드가 스스로 링크를 만들 수 있도록 함께 싣습니다. */
  jobSlug: string;
  /**
   * 이 조직이 다루는 영역. 근거가 많은 순으로 서버가 정렬해 보냅니다.
   * `far` 칸 문장에 첫 번째 것만 씁니다 — 거리가 있는 회사에 대해 할 수 있는
   * 가장 쓸모 있는 말이 "그럼 이 회사는 무엇을 하는 곳인가" 라서입니다.
   */
  domains: { label: string }[];
  /**
   * 제안마다 요구하는 경험 항목 id.
   *
   * 신규(`coversItemIds`)와 심화(`fromItemIds`)를 구분하지 않고 한 배열에
   * 담습니다 — 회사를 어느 칸에 넣을지 정하는 데 둘의 차이가 쓰이지
   * 않습니다. 제안 본문을 보여 주는 화면이 아니라서 제목도 필요 없습니다.
   */
  suggestionItemIds: string[][];
};

/**
 * `step` 칸 문장에 쓸 "한 걸음". 걸린 제안이 가장 많은 항목 하나를 고릅니다.
 *
 * 모자란 것을 전부 늘어놓지 않습니다. `step` 인 제안은 저마다 하나씩
 * 모자란데, 그걸 다 적으면 할 일 목록이 되어 "한 걸음" 이라는 말과 어긋납니다.
 * 동점이면 먼저 나온 것을 씁니다 — `Map` 이 넣은 순서를 지킵니다.
 */
function topMissingLabel(
  steps: { missing: string[] }[],
  itemLabels: Record<string, string>,
): string | undefined {
  const counts = new Map<string, number>();
  for (const { missing } of steps) {
    const id = missing[0];
    if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
  }

  let bestId: string | undefined;
  let best = 0;
  for (const [id, n] of counts) {
    if (n > best) {
      best = n;
      bestId = id;
    }
  }
  /* 이름을 못 찾으면 id 를 그대로 둡니다. 화면이 비는 것보다는 낫고,
     비어 있으면 카탈로그가 어긋났다는 것을 우리가 바로 알아챕니다. */
  return bestId === undefined ? undefined : (itemLabels[bestId] ?? bestId);
}

/**
 * 회사 하나를 어느 칸에 넣을지 정하고, 왜 거기인지를 한 줄로 적습니다.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 접는 규칙 — "가장 가까운 제안 하나" (#165 결정 1 의 A안)
 *
 *   fit  제안이 하나라도 있으면          → 회사도 fit
 *   step 없고 step 제안이 하나라도 있으면 → 회사는 step
 *   그 밖                                 → far
 *
 * 비율(제안 절반이 fit 이면…)로 접지 않습니다. 절반이라는 임계값에 근거가
 * 없고, 그건 우리가 계속 피해 온 "점수 만들기" 에 가깝습니다. 회사 단위로
 * 다시 세는 방법도 안 씁니다 — 제안 8~11개가 요구하는 항목의 합집합이 너무
 * 커서 사실상 전 회사가 far 로 몰립니다.
 *
 * 이 규칙은 "지금 바로 시작할 수 있는 제안이 있는 회사" 로 읽힙니다. 제안이
 * 많은 회사가 fit 이 되기 쉽다는 편향은 남지만, 게시본으로 재어 보면 세 칸이
 * 실제로 갈립니다. 순위는 매기지 않으므로 그 편향이 줄 세우기로 이어지지는
 * 않습니다.
 * ─────────────────────────────────────────────────────────────────────────
 */
function foldCompany(
  candidate: ReverseCandidate,
  input: ExperienceInput,
  itemLabels: Record<string, string>,
): ReverseMatch {
  const { company, jobSlug, domains, suggestionItemIds } = candidate;
  const stages = suggestionItemIds.map((itemIds) =>
    stageForSuggestion(itemIds, input),
  );

  const fitCount = stages.filter(({ stage }) => stage === "fit").length;
  if (fitCount > 0) {
    return {
      company,
      jobSlug,
      stage: "fit",
      body: `지금 경험으로 시작할 수 있는 제안이 ${fitCount}개 있어요`,
    };
  }

  const stepStages = stages.filter(({ stage }) => stage === "step");
  if (stepStages.length > 0) {
    const label = topMissingLabel(stepStages, itemLabels);
    return {
      company,
      jobSlug,
      stage: "step",
      body: `한 가지만 더 하면 제안 ${stepStages.length}개가 열려요`,
      ...(label ? { step: `한 걸음 — ${label}` } : {}),
    };
  }

  /* far 에는 "무엇이 모자란지" 를 적지 않습니다. 모자란 것이 여럿이라
     늘어놓으면 할 일 목록이 되고, 이 칸의 뜻은 "못 간다" 가 아니라 "지금은
     순서가 아니다" 입니다. 대신 이 조직이 무엇을 하는 곳인지를 적습니다.

     "쪽을" 로 받는 것은 조사 때문입니다. 영역 라벨은 받침이 있을 수도 없을
     수도 있어서 "…이에요/예요" 를 쓰면 둘 중 하나가 틀립니다. */
  const topDomain = domains[0]?.label;
  return {
    company,
    jobSlug,
    stage: "far",
    body: topDomain
      ? `${topDomain} 쪽을 자주 다뤄요`
      : "지금 고른 경험과 겹치는 제안이 아직 없어요",
  };
}

/**
 * 한 직무의 회사들을 3단계로 나눕니다.
 *
 * 화면(`components/match/ReverseStages.tsx`)이 이 배열을 그대로 그립니다.
 *
 * 지킬 것 — 회사를 걸러내지 않습니다. 받은 만큼 전부 돌려주므로 화면이 세
 * 칸을 모두 그립니다. 순위를 매기지 않습니다. 받은 순서를 그대로 돌려주고,
 * 칸 안의 순서에 의미를 두지 않습니다.
 *
 * ── "거리가 있어요" 가 비는 것은 정상입니다 ────────────────────────────
 *
 * 걸러내지 않는다는 것은 **칸을 없애지 않는다**는 뜻이지 **칸이 찬다**는
 * 뜻이 아닙니다. 고른 경험이 늘면 먼 회사가 실제로 사라집니다 — 그게 맞는
 * 동작입니다. 게시본 79조합에 무작위 경험을 넣어 재면 이만큼입니다.
 *
 *   경험 3개   frontend 19% · mobile 35%          ← far 가 비는 비율
 *   경험 5개   frontend 42% · mobile 49% · backend 17%
 *   경험 12개  frontend 95% · mobile 90% · backend 81%
 *
 * 그래서 빈 칸을 메우려고 규칙을 비틀지 않습니다. `step` 중 모자란 항목이
 * 많은 것을 `far` 로 내리는 식은 우리가 계속 피해 온 "점수 만들기" 입니다.
 * 대신 화면이 칸마다 다른 빈 문장을 갖습니다 — `far` 가 비었다는 것은
 * 좋은 소식이고, 칸이 사라지면 그 소식을 전할 자리가 없습니다
 * (`ReverseStages` 의 `STAGE_EMPTY`).
 * ──────────────────────────────────────────────────────────────────────
 *
 * `null` 은 "아직 나눌 수 없다" 입니다 — 경험이 없거나 하나도 고르지 않은
 * 경우입니다. 이때 억지로 나누면 **전 회사가 far 로 몰려**, 나눠 준 것처럼
 * 보이지만 실은 아무것도 나누지 못한 화면이 됩니다. 화면은 그 전에 경험을
 * 받는 안내를 먼저 보여 줍니다(`ReverseResult.tsx`).
 */
export function reverseMatch(
  candidates: ReverseCandidate[],
  input: ExperienceInput | null,
  itemLabels: Record<string, string> = {},
): ReverseMatch[] | null {
  if (!input || input.itemIds.length === 0) return null;
  return candidates.map((candidate) =>
    foldCompany(candidate, input, itemLabels),
  );
}
