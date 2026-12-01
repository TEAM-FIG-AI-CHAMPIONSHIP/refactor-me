import type { ExperienceCandidate, AnalysisVersions } from "./types";
import { ANALYSIS_VERSION_FIELDS } from "./versions";

/**
 * 같은 저장소를 두 번 태우지 않기 위한 결과 캐시입니다.
 *
 * §11.5: 내용과 네 버전이 같으면 결과가 반드시 같습니다. 선별기가 순수
 * 함수이기 때문입니다. 그래서 그 조합이 곧 키입니다.
 *
 * 내용은 **커밋이 아니라 트리 sha** 로 잡습니다. 커밋 sha 는 파일이 하나도
 * 안 바뀐 머지 커밋에도 새로 생깁니다 — 시연 저장소에 `Merge branch 'main'
 * into develop` 하나가 쌓이자 고정 결과가 맞지 않게 되어, 시연 저장소마저
 * 모델을 다시 부르다 실패했습니다. 트리 sha 는 파일 내용이 같으면 같습니다.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * **프로세스 메모리에만 둡니다. 서버가 새로 뜨면 비어 있습니다.**
 *
 * 이게 약해 보이지만 실제로 막고 싶은 것을 막습니다 — 같은 사람이 저장소
 * 셋을 넣고 하나가 실패해 다시 누르는 경우, 뒤로 갔다 돌아오는 경우,
 * 개발 중 같은 저장소로 반복해서 확인하는 경우. 전부 짧은 시간 안에
 * 같은 프로세스로 들어옵니다.
 *
 * 영구 저장은 지금 하지 않습니다. 분석 결과는 그 사람이 무엇을 만들었는지에
 * 대한 판정이라, 서버에 오래 두려면 §13(브라우저 저장)과 동의 범위를 먼저
 * 정해야 합니다. 캐시를 만드는 김에 슬쩍 넘어갈 문제가 아닙니다.
 * ─────────────────────────────────────────────────────────────────────────
 */

export type CacheKeyInput = {
  repositoryUrl: string;
  treeSha: string;
  roleId: string;
  versions: AnalysisVersions;
  /**
   * 사용자가 짠 파일만 골랐을 때의 GitHub 아이디 (#372). **실제로 걸렀을 때만**
   * 넣습니다. 같은 저장소라도 사람마다 고른 파일이 달라서, 빼 두면 한 사람의 결과가
   * 30분 동안 다른 사람에게 나갑니다. 가려내지 못해 거르지 않은 결과는 아이디 없이
   * 고른 결과와 같으므로 넣지 않습니다.
   */
  githubLogin?: string;
};

type Entry = {
  candidates: ExperienceCandidate[];
  storedAt: number;
};

/** 오래 두면 버전 조합이 바뀌었는데도 남아 있는 값을 볼 위험만 늘어납니다. */
const TTL_MS = 30 * 60 * 1000;

/** 상한이 없으면 오래 뜬 서버에서 메모리가 계속 늡니다. */
const MAX_ENTRIES = 200;

const store = new Map<string, Entry>();

export function cacheKey(input: CacheKeyInput): string {
  /* 세션에 남은 후보를 거르는 자(`isCurrentAnalysis`)와 **같은 목록**을
     봅니다. 두 장치가 기준을 따로 들고 있으면 한쪽만 늘어납니다 — 실제로
     그래서 세션 후보가 `catalogVersion` 하나만 보고 있었습니다. */
  return [
    input.repositoryUrl,
    input.treeSha,
    input.roleId,
    ...ANALYSIS_VERSION_FIELDS.map((field) => input.versions[field]),
    /* 아이디가 없으면 키가 이 PR 전과 같습니다. 그래야 이미 저장된 결과와 시연용
       고정 결과(`pinned.ts`, 거르지 않고 낸 결과)가 계속 맞습니다. GitHub 아이디는
       대소문자를 가리지 않아 소문자로 맞춥니다. */
    ...(input.githubLogin ? [`login:${input.githubLogin.toLowerCase()}`] : []),
  ].join("|");
}

export function readCache(input: CacheKeyInput): ExperienceCandidate[] | null {
  const key = cacheKey(input);
  const hit = store.get(key);
  if (!hit) return null;

  if (Date.now() - hit.storedAt > TTL_MS) {
    store.delete(key);
    return null;
  }

  /* 읽을 때마다 뒤로 옮겨, 아래에서 가장 오래 안 쓴 것부터 버립니다. */
  store.delete(key);
  store.set(key, hit);
  return hit.candidates;
}

export function writeCache(
  input: CacheKeyInput,
  candidates: ExperienceCandidate[],
): void {
  if (store.size >= MAX_ENTRIES) {
    const oldest = store.keys().next();
    if (!oldest.done) store.delete(oldest.value);
  }
  store.set(cacheKey(input), { candidates, storedAt: Date.now() });
}

/**
 * 저장해 둔 후보의 근거를 지금 커밋으로 옮겨 답니다.
 *
 * 키가 트리라서, 맞은 결과가 **다른 커밋**에서 나온 것일 수 있습니다. 내용이
 * 같으니 경로와 줄 번호는 그대로 맞지만, 근거의 `commitSha` 는 옛 커밋을
 * 가리킵니다. 응답의 `repository.commitSha` 와 어긋나면 근거 링크와 합치기
 * (`merge.ts` 의 `evidenceKey`) 가 같은 근거를 다른 것으로 봅니다.
 */
export function atCommit(
  candidates: ExperienceCandidate[],
  commitSha: string,
): ExperienceCandidate[] {
  return candidates.map((candidate) => ({
    ...candidate,
    evidence: candidate.evidence.map((evidence) => ({ ...evidence, commitSha })),
  }));
}

/** 테스트에서 씁니다. */
export function clearCache(): void {
  store.clear();
}
