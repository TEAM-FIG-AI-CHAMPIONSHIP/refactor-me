import type { ExperienceCandidate, AnalysisVersions } from "./types";
import { cacheKey, type CacheKeyInput } from "./cache";
import pinnedFile from "./pinned-results.json";

/**
 * 미리 받아 둔 판정 결과입니다. 메모리 캐시(`cache.ts`)가 비었을 때 봅니다.
 *
 * 시연 때문에 있습니다. 메모리 캐시는 서버가 새로 뜨면 비고, 배포판에서는
 * 요청마다 다른 인스턴스가 받을 수 있어 시연 직전에 한 번 돌려 둬도 그
 * 결과가 남는다는 보장이 없습니다. 그러면 시연 중에 모델을 다시 부르고,
 * 같은 저장소인데 후보가 매번 조금씩 달라집니다.
 *
 * **키가 메모리 캐시와 같습니다** — 저장소 · 트리 · 직무 · 네 버전이 모두
 * 같을 때만 씁니다. §11.5 대로 그 조합이면 같은 내용이 나가므로, 여기 든 것은
 * 지금 제품이 그 저장소에 실제로 낸 답과 같은 종류입니다. 파일이 하나라도
 * 바뀌거나 버전이 하나 오르면 맞지 않아 평소처럼 모델을 부릅니다. 파일이
 * 그대로인 머지 커밋은 트리가 같아서 계속 맞습니다(`cache.ts`).
 *
 * 사용자 결과를 저장하는 자리가 아닙니다(`cache.ts` 의 §13 메모). 저장소
 * 주인이 시연에 쓰기로 한 공개 저장소만, 사람이 후보를 확인한 뒤 넣습니다.
 * 넣는 법은 `manual/README.md` 의 "시연 결과 고정".
 */

export type PinnedResult = {
  repositoryUrl: string;
  /** 사람이 후보를 확인한 커밋. 키가 아니라 기록입니다. */
  commitSha: string;
  /** 그 커밋의 트리. 이것이 키입니다. */
  treeSha: string;
  roleId: string;
  versions: AnalysisVersions;
  /** 어떤 실행에서 왔는지. 결과를 다시 확인할 때 따라갈 자리입니다. */
  source: { runId: string; model: string; reviewedBy: string; note: string };
  candidates: ExperienceCandidate[];
};

const PINNED: readonly PinnedResult[] = (pinnedFile as { results: PinnedResult[] }).results;

const byKey = new Map(PINNED.map((result) => [cacheKey(result), result]));

export function readPinned(input: CacheKeyInput): ExperienceCandidate[] | null {
  return byKey.get(cacheKey(input))?.candidates ?? null;
}

export function pinnedResults(): readonly PinnedResult[] {
  return PINNED;
}
