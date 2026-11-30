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
  /** 어디서 온 값인지 — 체크 항목이면 그룹 이름, 저장소면 `GitHub 저장소` */
  origin: string;
  /**
   * 고른 경험인지, 넣은 저장소인지. 회사를 나누는 데는 경험만 쓰이고
   * 저장소는 어디서 찾았는지를 되읽어 줄 뿐이라, `내 경험` 이 둘을 따로
   * 그립니다.
   */
  kind: "item" | "repository";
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
  /**
   * 이 회사가 무엇을 하는 곳인지 한 줄 — 기술 블로그 글이 가장 많이 모인
   * 영역 이름입니다. 칸과 상관없이 같은 종류의 말입니다. 영역이 없으면 빈
   * 문자열이고, 화면은 그 줄을 그리지 않습니다.
   *
   * 전에는 칸마다 "왜 이 칸인지" 를 요약했습니다(`지금 만들 프로젝트 2개`,
   * `부하 테스트를 새로 다뤄 볼 프로젝트 1개`, `… 쪽을 자주 다뤄요`, #221).
   * 칸 배지와 같은 말을 되풀이했고 세 칸의 문장 결이 달라, 모든 카드를
   * 회사 소개 한 줄로 맞췄습니다.
   */
  body: string;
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
        out.push({ label: item.label, origin: group.title, kind: "item" });
    }
  }

  for (const repo of input.repos ?? []) {
    out.push({ label: repo, origin: "GitHub 저장소", kind: "repository" });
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
 * 안 적은 제안이 `fit` 으로 몰리고, 화면이 "이미 다 해봤다" 고 말하게 됩니다.
 *
 * 지금 게시본에는 빈 배열이 **0건**입니다(`1개 115 · 2개 272 · 3개 237`).
 * 전에 여기에 "대부분이 빈 배열" 이라고 적혀 있었는데 사실과 반대였습니다.
 * 그래도 이 분기는 둡니다 — `experience_linker.py:89` 가 카탈로그 버전이
 * 오를 때 항목이 털려 0개가 되는 경우를 명시하고 있고, 그때 제안을 버리지
 * 않는 이유가 **화면이 빈 배열을 `far` 로 읽기 때문**입니다.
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
 * `/me` 가 프로젝트를 어느 칸에 놓을지.
 *
 * `stageForSuggestion()` 은 직무 밖 항목까지 세어 회사를 나눕니다. 이 화면의
 * 카드는 직무 안에서 고를 수 있는 이름만 적으므로, 칸도 그 집합으로
 * 나눕니다. 안 그러면 "경험을 여러 개 얻을 수 있어요" 아래에 이름이 하나도
 * 없거나 하나만 붙습니다.
 *
 * `unnamed` 는 아직 시작은 못 하는데 적을 이름이 없는 프로젝트입니다.
 * 요구 경험이 비었거나, 모자란 것이 전부 직무 밖일 때입니다. 화면은 이
 * 카드를 아래 묶음 맨 뒤에 둡니다. 이름 붙은 카드 사이에 끼면 얻을 경험
 * 줄만 빠진 카드로 보입니다.
 */
export function mePlacement(
  itemIds: string[],
  input: ExperienceInput | null,
  /** 이 직무에서 고를 수 있는 항목만(`roleItemIds()`). */
  candidateItemIds: string[],
): { bucket: Stage | "unnamed"; gainedIds: string[] } {
  const { stage, missing } = stageForSuggestion(itemIds, input);
  const missingSet = new Set(missing);
  const gainedIds = input
    ? candidateItemIds.filter((id) => missingSet.has(id))
    : [];
  if (stage === "fit") return { bucket: "fit", gainedIds };
  if (gainedIds.length === 0) return { bucket: "unnamed", gainedIds };
  if (gainedIds.length === 1) return { bucket: "step", gainedIds };
  return { bucket: "far", gainedIds };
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
 * 회사 하나를 어느 칸에 넣을지 정하고, 그 회사가 무엇을 하는지 한 줄을 붙입니다.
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
): ReverseMatch {
  const { company, jobSlug, domains, suggestionItemIds } = candidate;
  const stages = suggestionItemIds.map(
    (itemIds) => stageForSuggestion(itemIds, input).stage,
  );
  const stage: Stage = stages.includes("fit")
    ? "fit"
    : stages.includes("step")
      ? "step"
      : "far";

  /* 카드 한 줄은 칸과 상관없이 **이 회사가 무엇을 하는 곳인지** 입니다 —
     기술 블로그 글이 가장 많이 모인 영역 이름(서버가 근거 글 수로 정렬해
     보냅니다). 전에는 칸마다 다른 문장("지금 만들 프로젝트 2개", "부하
     테스트를 새로 다뤄 볼 프로젝트 1개", "… 쪽을 자주 다뤄요")이었는데,
     칸 배지가 이미 얼마나 맞는지를 말해 같은 말을 되풀이했고 세 칸의
     문장 결이 달라 견주기 어려웠습니다. 회사별 자세한 이유는 카드를 누른
     회사 화면이 프로젝트마다 보여 줍니다.

     "자주 다뤄요" 는 붙이지 않습니다. 영역 하나당 근거 글이 1~2편인 회사가
     많아서(게시본 28% 가 1편) 사실이 아니게 됩니다. 영역이 없으면 지어내지
     않고 비워 둡니다. */
  return { company, jobSlug, stage, body: domains[0]?.label ?? "" };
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
 *
 * 칸 안의 순서는 받은 순서 그대로입니다 — `listReverseCandidates()` 가 게시본
 * 회사 목록(`data/published/index.json`) 순서로 보냅니다. 전에는 카드 한 줄의
 * 숫자(`지금 만들 프로젝트 2개`)가 순서처럼 보이기도 했는데, 그 숫자로 줄을
 * 세운 적은 없습니다(#312 리뷰).
 */
export function reverseMatch(
  candidates: ReverseCandidate[],
  input: ExperienceInput | null,
): ReverseMatch[] | null {
  if (!input || input.itemIds.length === 0) return null;
  return candidates.map((candidate) => foldCompany(candidate, input));
}
