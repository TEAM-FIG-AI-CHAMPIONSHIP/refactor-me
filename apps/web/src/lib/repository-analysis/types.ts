/**
 * 설계 §11.1 출력 계약과 §12 응답을 그대로 옮긴 타입입니다.
 *
 * 이 모양은 Claude 가 돌려주기를 **바라는** 것이지 보장이 아닙니다. 검증은
 * `candidates.ts` 가 하고, 여기 맞지 않는 응답은 버립니다.
 */

export type EvidenceLevel = "strong_signal" | "needs_confirmation";

export type CandidateEvidence = {
  repositoryUrl: string;
  commitSha: string;
  path: string;
  startLine: number;
  endLine: number;
  summary: string;
};

export type ExperienceCandidate = {
  /** `data/experience.json` 의 item id. 이 직무에서 고를 수 있는 것만 허용합니다. */
  experienceId: string;
  statement: string;
  evidenceLevel: EvidenceLevel;
  evidence: CandidateEvidence[];
  /** §5.1 — 모든 후보는 사용자의 확인을 거칩니다. 그때 물을 문장입니다. */
  confirmationQuestion: string;
};

/** §12 실패 이유. 화면이 이 값으로 문구를 고릅니다. */
export type RepositoryAnalysisFailure =
  | "invalid_url"
  | "not_found_or_private"
  | "github_rate_limited"
  | "analysis_timeout"
  | "analysis_budget_exceeded"
  | "llm_unavailable"
  | "invalid_llm_response"
  | "no_usable_evidence";

export type RepositoryAnalysisResponse =
  | {
      ok: true;
      /** §12 계약의 자리. 아래 `versions.analysisVersion` 과 같은 값입니다. */
      analysisVersion: number;
      repository: { url: string; commitSha: string; keywords: string[] };
      candidates: ExperienceCandidate[];
      /**
       * §11.5 — 결과에 함께 기록하는 버전들.
       *
       * §12 는 `analysisVersion` 하나만 적었지만 §11.5 는 셋을, §13.1 의
       * `RepositoryAnalysis` 는 넷을 보관하라고 합니다. 응답이 하나만
       * 주면 브라우저가 나머지를 다른 데서 주워 맞춰야 하고, 그러면
       * 같은 세션 안에서 결과와 버전이 어긋날 수 있습니다. 넷을 같이
       * 보냅니다.
       */
      versions: AnalysisVersions;
    }
  | { ok: false; reason: RepositoryAnalysisFailure };

/**
 * §11.5 — 결과에 함께 기록하는 버전들.
 *
 * 이 넷과 저장소의 커밋 sha 가 같으면 결과가 반드시 같습니다. 선별기는
 * 순수 함수이고 sha 가 내용을 고정하기 때문입니다. 그래서 이 조합이 곧
 * **결과 캐시의 키**입니다 — 같은 저장소를 두 번 분석할 이유가 없습니다.
 */
export type AnalysisVersions = {
  analysisVersion: number;
  promptVersion: number;
  catalogVersion: number;
  selectionVersion: number;
};

/** 프롬프트를 고치면 올립니다. 이전 결과와 섞이지 않게 하는 값입니다. */
export const PROMPT_VERSION = 1;
export const ANALYSIS_VERSION = 1;
