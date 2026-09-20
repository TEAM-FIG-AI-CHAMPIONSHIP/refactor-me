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
  /**
   * 이 근거가 **개요로 줄인 파일**에서 나왔는가.
   *
   * 개요 파일은 앞부분과 정의 줄만 추려 보내면서 줄 번호를 지웁니다. 그래서
   * 모델이 돌려준 번호를 믿을 수 없고, `candidates.ts` 가 `1 ~ 파일 전체 줄 수`
   * 로 덮어씁니다. 뜻은 "이 파일 어딘가" 입니다.
   *
   * 이 표시가 없으면 화면은 그 사실을 알 길이 없습니다 — `1-158` 은 158줄을
   * 콕 집은 것과 모양이 같아서, 정밀해 보이는 딱지를 달게 됩니다.
   */
  outlined?: boolean;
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

/**
 * 한 번의 호출이 실제로 태운 양. **모델이 돌려준 청구 근거입니다.**
 *
 * §11.4 는 추정치를 표로 적어 두고 "모든 응답의 실제 `input_tokens` 와
 * `output_tokens` 로 비용을 계산한다" 고 정했습니다. 그러려면 이 값이
 * 응답 밖으로 나와야 합니다 — 서버 로그에만 남기면 모델 비교표를 만들
 * 때 사람이 로그를 뒤져야 하고, 그러면 아무도 안 만듭니다.
 */
export type AnalysisUsage = {
  inputTokens: number;
  outputTokens: number;
  /** 프롬프트 캐시가 먹은 양. 0 이면 캐시가 안 걸린 것입니다. */
  cacheReadTokens: number;
  cacheWriteTokens: number;
  model: string;
};

/** §12 실패 이유. 화면이 이 값으로 문구를 고릅니다. */
export type RepositoryAnalysisFailure =
  | "invalid_url"
  | "not_found_or_private"
  | "github_rate_limited"
  /**
   * **우리가** 막았습니다(#172). `github_rate_limited` 와 갈라 둡니다.
   *
   * 재사용하면 우리가 건 한도인데 GitHub 탓으로 안내가 나가고, 로그에서도
   * 둘이 구분이 안 됩니다 — 심사 중에 호출이 튀었을 때 원인을 못 가립니다.
   */
  | "analysis_rate_limited"
  | "analysis_timeout"
  | "analysis_budget_exceeded"
  /**
   * 계정 잔액이 없습니다. `llm_unavailable` 에서 갈라 나왔습니다(#172).
   *
   * 뭉쳐 두면 화면이 "잠시 뒤 다시 시도해 주세요" 를 내보내는데, 이건
   * **기다려도 풀리지 않는 상태**입니다. 사용자는 계속 재시도하면서 GitHub
   * 예산만 태웁니다. 선불 잔액이라 실제로 일어날 수 있는 일입니다.
   */
  | "analysis_credit_exhausted"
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
      /**
       * 이번 응답을 만드는 데 실제로 태운 양. **캐시에서 꺼냈으면
       * `null` 입니다** — 캐시 적중에 토큰을 매기면 비교표가 부풀고,
       * 0 으로 적으면 "공짜로 불렀다" 와 "안 불렀다" 가 같아집니다.
       */
      usage: AnalysisUsage | null;
      /** `usage` 가 `null` 인 이유를 말합니다. */
      cached: boolean;
    }
  | {
      ok: false;
      reason: RepositoryAnalysisFailure;
      /**
       * 실패해도 토큰은 나갔을 수 있습니다 — 출력 상한에 걸려 잘린 응답이
       * 그렇습니다. 입력을 다 태우고 출력도 상한까지 쓰고 버려집니다.
       * 실패한 호출을 비용에서 빼면 비교표가 실제보다 싸 보입니다.
       *
       * 부르기 전에 막힌 실패(URL 이 틀렸다·수집이 비었다·예산을 넘겼다)
       * 에는 없습니다.
       */
      usage?: AnalysisUsage;
    };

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
export const PROMPT_VERSION = 5;
export const ANALYSIS_VERSION = 1;
