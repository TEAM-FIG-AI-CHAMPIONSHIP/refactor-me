import { EVIDENCE_SELECTION_VERSION } from "@/lib/repository-evidence";
import { ANALYSIS_VERSION, PROMPT_VERSION, type AnalysisVersions } from "./types";

/**
 * "이 판정이 지금 것인가" 를 **한 기준으로** 묻는 곳입니다.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 왜 한곳으로 모으는가 — 두 장치가 서로 다른 기준으로 같은 판단을 했습니다.
 *
 *   서버 캐시   cacheKey()                네 버전을 다 봄
 *   세션 후보   candidatesForCatalog()    catalogVersion 하나만 봄
 *
 * 세션 쪽은 이름부터 그랬습니다. 넷을 보게 되면서 `currentCandidates` 로
 * 바꿨습니다 — 이름이 기준을 좁게 말하고 있으면 다음 사람도 좁게 고칩니다.
 *
 * `#198` 이 이 틈으로 들어옵니다. 그 PR 은 프롬프트에서 항목 8개를 빼면서
 * `PROMPT_VERSION` 만 올리고 `data/experience.json` 은 안 건드립니다 —
 * `catalogVersion` 은 그대로입니다. 서버 캐시는 옛 결과를 버리는데 **세션에
 * 담긴 후보는 살아남습니다.** 그 후보는 옛 프롬프트로 낸 것이라, 서버 검증이
 * 방금 거부하기로 한 id 를 들고 있을 수 있습니다.
 *
 * 그래서 빠진 값을 하나 더 보는 것으로 막지 않고 **목록을 하나만 두었습니다.**
 * 다음에 버전이 하나 더 늘어도 두 장치가 같이 움직입니다. 한쪽만 늘어나는
 * 것이 이 구멍의 뿌리였습니다.
 * ─────────────────────────────────────────────────────────────────────────
 */

/**
 * 결과를 가르는 값 전부. **캐시 키와 세션 가드가 이 목록 하나를 같이 봅니다.**
 *
 * 여기에 빠진 필드는 "달라도 같은 결과로 친다" 는 뜻이 됩니다. 새 버전을
 * 더하면서 이 줄을 잊지 않게, `versions.test.ts` 가 `AnalysisVersions` 의
 * 키와 대조합니다.
 */
export const ANALYSIS_VERSION_FIELDS = [
  "analysisVersion",
  "promptVersion",
  "catalogVersion",
  "selectionVersion",
] as const satisfies readonly (keyof AnalysisVersions)[];

/**
 * 지금 이 코드가 내는 판정에 붙는 버전들.
 *
 * `catalogVersion` 만 인자로 받습니다 — 나머지 셋은 코드에 박힌 상수라
 * 브라우저에서도 그대로 읽을 수 있지만, 카탈로그 판은 데이터에서 옵니다.
 *
 * `selectionVersion` 을 서버는 `bundle.selectionVersion` 에서 꺼내 씁니다.
 * 그 값도 결국 `EVIDENCE_SELECTION_VERSION` 이라 여기와 같습니다 — 다른
 * 자리에서 오는 같은 값이므로, 한쪽만 바뀌면 세션 후보가 통째로 버려지는
 * 쪽으로 틀립니다(남기는 쪽으로 틀리지 않습니다).
 *
 * ── `selectionVersion` 은 필요 이상으로 엄격합니다. 알고 넣었습니다 ──────
 * 근거는 커밋 sha 로 고정돼 있어서, 파일 선별 규칙이 바뀌어도 **이미 나온
 * 후보가 틀려지지는 않습니다.** 그러니 이 값이 올랐다고 세션을 버리는 것은
 * 엄격한 쪽입니다.
 *
 * 그래도 넣습니다. 빼 두면 다음 사람에게는 **누락으로 보이고**, "왜 셋인가"
 * 를 다시 판단해야 합니다. 규칙을 둘로 두지 않는 값이 그 엄격함보다 큽니다
 * (#197 리뷰). 버려진 저장소는 "아직 안 살펴본" 상태로 보이고 `저장소
 * 분석하기` 가 살아 있어서, 다시 누르면 됩니다.
 * ─────────────────────────────────────────────────────────────────────────
 */
export function currentAnalysisVersions(catalogVersion: number): AnalysisVersions {
  return {
    analysisVersion: ANALYSIS_VERSION,
    promptVersion: PROMPT_VERSION,
    catalogVersion,
    selectionVersion: EVIDENCE_SELECTION_VERSION,
  };
}

/**
 * 세션에 남은 판정이 지금 기준으로 낸 것인지.
 *
 * 버전이 없는 값(예전 판이 쓴 것)은 버립니다. 언제 것인지 모르는 판정을
 * 남겨 두면 지금 것인 척합니다.
 */
export function isCurrentAnalysis(
  versions: AnalysisVersions | undefined,
  catalogVersion: number,
): boolean {
  if (!versions) return false;
  const now = currentAnalysisVersions(catalogVersion);
  return ANALYSIS_VERSION_FIELDS.every(
    (field) => versions[field] === now[field],
  );
}
