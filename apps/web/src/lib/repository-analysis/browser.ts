import type {
  AnalysisVersions,
  ExperienceCandidate,
  RepositoryAnalysisFailure,
  RepositoryAnalysisResponse,
} from "./types";

/**
 * 브라우저에서 `/api/repository-analysis` 를 부르는 쪽.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 저장소 하나에 요청 하나입니다(§12). 여러 개는 부르는 쪽에서 나란히 던지고,
 * **하나가 실패해도 나머지는 그대로 둡니다**(§12.3). 자동 재시도는 하지
 * 않습니다 — 결정 로그 8·§12.3 이 비용 예측을 이유로 MVP 에서 뺐습니다.
 *
 * 실패 문구는 §12 가 정한 대로 **구현 상세 대신 복구 방법**을 말합니다.
 * 결정 로그 11 이 "분석 실패 시 직접 입력으로 진행" 이라 정했으므로, 어떤
 * 실패든 흐름을 막지 않고 다음 단계로 갈 수 있어야 합니다.
 * ─────────────────────────────────────────────────────────────────────────
 */

/** §13.1 `RepositoryAnalysis` — 세션 동안 보관하는 저장소 하나의 분석 결과. */
export type RepositoryAnalysis = {
  url: string;
  commitSha: string;
  roleId: string;
  keywords: string[];
  versions: AnalysisVersions;
  candidates: ExperienceCandidate[];
};

export type AnalysisOutcome =
  | { ok: true; analysis: RepositoryAnalysis }
  | { ok: false; reason: RepositoryAnalysisFailure; message: string };

/**
 * 사용자가 읽을 문구.
 *
 * "502" 나 "invalid_llm_response" 를 보여 주면 사용자가 할 수 있는 일이
 * 없습니다. 무엇을 하면 되는지만 적습니다.
 */
const FAILURE_MESSAGES: Record<RepositoryAnalysisFailure, string> = {
  invalid_url: "GitHub 저장소 주소를 다시 확인해 주세요.",
  not_found_or_private:
    "비공개 저장소이거나 찾을 수 없어요 — 이 저장소는 건너뛸게요.",
  github_rate_limited:
    "지금은 GitHub 확인이 지연되고 있어요. 잠시 뒤 다시 시도해 주세요.",
  /* 창이 한 시간이라 "잠시 뒤" 를 쓰지 않습니다 — 바로 아래
     `analysis_credit_exhausted` 와 같은 이유입니다. 얼마나 남았는지는 서버가
     `Retry-After` 로 알려 주고 `retryPhrase()` 가 그 값으로 덧붙입니다. */
  analysis_rate_limited:
    "짧은 시간에 너무 여러 번 분석했어요. 경험을 직접 골라 주세요.",
  analysis_timeout: "분석이 오래 걸려 멈췄어요. 다시 시도해 주세요.",
  analysis_budget_exceeded:
    "저장소가 너무 커서 한 번에 못 봤어요. 다른 저장소로 해 보거나 경험을 직접 골라 주세요.",
  /* 기다려도 풀리지 않는 상태라 "잠시 뒤" 를 적지 않습니다 — 적으면 사용자가
     계속 재시도하면서 GitHub 예산만 태웁니다. 갈 길을 알려 줍니다. */
  analysis_credit_exhausted:
    "지금은 저장소 분석을 쓸 수 없어요 — 경험을 직접 골라 주세요.",
  llm_unavailable: "지금은 분석을 할 수 없어요. 잠시 뒤 다시 시도해 주세요.",
  invalid_llm_response: "분석 결과를 읽지 못했어요. 다시 시도해 주세요.",
  no_usable_evidence:
    "이 저장소에서는 볼 만한 코드를 찾지 못했어요 — 경험을 직접 골라 주세요.",
};

function isFailureReason(value: unknown): value is RepositoryAnalysisFailure {
  return typeof value === "string" && value in FAILURE_MESSAGES;
}

function failed(
  reason: RepositoryAnalysisFailure,
  extra?: string,
): AnalysisOutcome {
  const message = FAILURE_MESSAGES[reason];
  return { ok: false, reason, message: extra ? `${message} ${extra}` : message };
}

/**
 * `Retry-After`(초) 를 사람이 읽을 말로 바꿉니다.
 *
 * 값이 없거나 이상하면 **아무 말도 하지 않습니다.** 모르면서 "잠시 뒤" 를
 * 붙이면 문구가 거짓말을 하고, 사용자는 안 풀린 것을 계속 두드립니다.
 */
function retryPhrase(seconds: string | null): string | undefined {
  const value = Number(seconds);
  if (!Number.isFinite(value) || value <= 0) return undefined;

  const minutes = Math.ceil(value / 60);
  return minutes >= 60
    ? "한 시간쯤 뒤에 다시 할 수 있어요."
    : `${minutes}분쯤 뒤에 다시 할 수 있어요.`;
}

/**
 * 저장소 하나를 분석합니다.
 *
 * 던지지 않습니다 — 네트워크가 끊겨도 `ok: false` 로 돌아옵니다. 저장소 셋을
 * `Promise.all` 로 던졌을 때 하나가 던지면 나머지 결과까지 잃기 때문입니다.
 */
export async function analyzeRepository(
  url: string,
  roleId: string,
): Promise<AnalysisOutcome> {
  let data: RepositoryAnalysisResponse;
  let retryAfter: string | null = null;
  try {
    const response = await fetch("/api/repository-analysis", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url, roleId }),
    });
    retryAfter = response.headers.get("Retry-After");
    data = (await response.json()) as RepositoryAnalysisResponse;
  } catch {
    return failed("llm_unavailable");
  }

  if (!data.ok) {
    /* 서버가 모르는 이유를 주면 그대로 화면에 내보내지 않습니다. */
    const reason = isFailureReason(data.reason) ? data.reason : "llm_unavailable";
    return failed(
      reason,
      reason === "analysis_rate_limited" ? retryPhrase(retryAfter) : undefined,
    );
  }

  return {
    ok: true,
    analysis: {
      url: data.repository.url,
      commitSha: data.repository.commitSha,
      roleId,
      keywords: data.repository.keywords,
      versions: data.versions,
      candidates: data.candidates,
    },
  };
}
