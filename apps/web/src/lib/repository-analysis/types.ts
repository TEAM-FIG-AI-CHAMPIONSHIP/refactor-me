import type { AuthorshipFilter } from "@/lib/github-repository";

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
   * GitHub 이 우리 `GITHUB_TOKEN` 을 거절했습니다(401 — 만료 · 폐기 · 권한 변경).
   *
   * `not_found_or_private` 에서 갈라 나왔습니다(#339). 뭉쳐 두면 어떤 저장소를
   * 넣어도 "찾을 수 없어요" 가 나가서 사용자는 자기 저장소 탓으로 알고, 우리는
   * 주소를 잘못 넣은 404 와 섞여 토큰이 끊긴 줄 모릅니다. **기다려도 풀리지
   * 않는 상태**라 화면은 직접 고르는 길을 권합니다.
   */
  | "github_auth_failed"
  /**
   * **우리가** 막았습니다(#172). `github_rate_limited` 와 갈라 둡니다.
   *
   * 재사용하면 우리가 건 한도인데 GitHub 탓으로 안내가 나가고, 로그에서도
   * 둘이 구분이 안 됩니다 — 심사 중에 호출이 튀었을 때 원인을 못 가립니다.
   */
  | "analysis_rate_limited"
  /**
   * GitHub 수집이나 모델 호출이 **제 시계**를 넘겼습니다. 다시 누르면 풀리는
   * 쪽이라 화면이 재시도를 권합니다.
   */
  | "analysis_timeout"
  /**
   * 플랫폼이 `maxDuration` 에서 함수를 잘랐습니다(504·408). `analysis_timeout`
   * 에서 갈라 나왔습니다(#219).
   *
   * 저 쪽은 다시 누르면 풀리지만 이 쪽은 **같은 저장소면 같은 자리에서 또
   * 잘립니다.** 한 문구로 두면 재시도가 한도 자리와 GitHub 호출을 태웁니다.
   *
   * 우리 라우트는 이 값을 보내지 않습니다 — 잘린 함수는 답을 못 합니다.
   * 본문이 우리 것이 아닐 때 `browser.ts` 가 상태 코드로 고릅니다.
   */
  | "analysis_cut_short"
  /**
   * 함수가 답하기 전에 죽었습니다(플랫폼 500 · 502, #219).
   *
   * 앞단에서는 일시적인지 그 저장소 탓인지 모릅니다. 그래서 한 번은 다시
   * 권하되, 또 끊기면 직접 고르는 길을 같이 줍니다. `analysis_cut_short` 와
   * 같이 라우트는 보내지 않습니다.
   */
  | "analysis_interrupted"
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
  | "no_usable_evidence"
  /**
   * GitHub 아이디 모양이 틀렸습니다(#372). `invalid_url` 과 갈라 둡니다. 뭉쳐
   * 두면 화면이 저장소 주소를 고치라고 합니다.
   */
  | "invalid_github_login"
  /**
   * 넣은 아이디로 걸렀더니 사용자가 짠 파일이 하나도 없습니다(#372).
   * `no_usable_evidence` 와 갈라 둡니다. 저장소 탓이 아니라 아이디가 다르거나
   * 그 사람이 짜지 않은 저장소라서, 아이디를 고치거나 비우면 됩니다.
   */
  | "no_authored_files"
  /**
   * 짠 파일이 없는데 받은 줄 대부분의 커밋 작성자가 GitHub 계정과 연결되지
   * 않았습니다(#376 리뷰). 커밋 이메일을 계정에 등록하지 않은 사람이 본인
   * 저장소를 넣으면 이렇게 됩니다.
   */
  | "unlinked_commit_email";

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
      /**
       * 사용자가 짠 파일만 골랐는지 (#372). `unavailable` 이면 가려내지 못해
       * 팀원이 짠 파일도 섞여 있을 수 있습니다. 화면이 그 사실을 알릴 자리입니다.
       */
      authorship: AuthorshipFilter;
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
export const PROMPT_VERSION = 14;
/**
 * 서버가 모델 응답을 거르고 등급을 정하는 규칙(`candidates.ts`)을 고치면 올립니다.
 * 같은 응답이어도 등급이 달라지므로, 옛 규칙으로 낸 결과가 캐시와 세션에 남지
 * 않게 합니다. 기본 모델(`client.ts` 의 `DEFAULT_MODEL`)을 바꿀 때도 올립니다.
 * 캐시 키에 모델이 따로 없습니다.
 *
 * 2: 개요로 줄인 파일만 인용한 `strong_signal` 을 낮춤(#340)
 * 3: 기본 모델을 Haiku 4.5 에서 Sonnet 5.6 으로 바꿈(#406)
 */
export const ANALYSIS_VERSION = 3;
