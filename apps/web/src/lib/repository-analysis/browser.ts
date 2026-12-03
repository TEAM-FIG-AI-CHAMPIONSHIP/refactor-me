import type { AuthorshipFilter } from "@/lib/github-repository";
import { cleanGithubLogin } from "@/lib/github-login";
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
  /**
   * 이 분석을 요청할 때 넣은 GitHub 아이디(#372). 넣지 않았으면 null 입니다.
   *
   * 세션에 남은 분석을 다시 쓸지 가르는 데 씁니다. 같은 저장소라도 아이디가
   * 다르면 고른 파일이 달라서, 아이디를 바꾸면 다시 분석해야 합니다
   * (`carriedFromFlow`). 이 칸이 생기기 전에 세션에 담긴 분석에는 없고, 없으면
   * 아이디 없이 낸 것으로 봅니다.
   */
  githubLogin?: string | null;
  /**
   * 사용자가 짠 파일만 골랐는지(#372). 화면이 "가려내지 못했어요" 를 알릴 때
   * 씁니다. 없으면 `not_requested` 로 봅니다.
   */
  authorship?: AuthorshipFilter;
};

export type AnalysisOutcome =
  | { ok: true; analysis: RepositoryAnalysis }
  | { ok: false; reason: RepositoryAnalysisFailure; message: string };

/**
 * 아이디 칸이 틀렸을 때의 문구(#372). 화면이 보내기 전에 막을 때와 서버가
 * `invalid_github_login` 으로 답할 때 같은 말을 쓰도록 한곳에 둡니다.
 */
export const INVALID_GITHUB_LOGIN_MESSAGE =
  "GitHub 아이디를 다시 확인해 주세요. 영문, 숫자, 하이픈으로 39자까지예요.";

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
  /* 우리 토큰이 거절된 것이라 기다려도, 다른 저장소를 넣어도 풀리지 않습니다.
     "찾을 수 없어요" 라고 하면 사용자가 자기 저장소 탓으로 압니다(#339). */
  github_auth_failed:
    "지금은 GitHub 저장소를 읽을 수 없어요 — 경험을 직접 골라 주세요.",
  /* 창이 한 시간이라 "잠시 뒤" 를 쓰지 않습니다 — 바로 아래
     `analysis_credit_exhausted` 와 같은 이유입니다. 얼마나 남았는지는 서버가
     `Retry-After` 로 알려 주고 `retryPhrase()` 가 그 값으로 덧붙입니다. */
  analysis_rate_limited:
    "짧은 시간에 너무 여러 번 분석했어요. 경험을 직접 골라 주세요.",
  analysis_timeout: "분석이 오래 걸려 멈췄어요. 다시 시도해 주세요.",
  /* 같은 저장소면 다시 눌러도 같은 자리에서 또 잘립니다. 재시도를 권하지
     않고 갈 길을 적습니다(#219). */
  analysis_cut_short:
    "이 저장소는 분석이 너무 오래 걸려 끝까지 못 봤어요. 다른 저장소로 해 보거나 경험을 직접 골라 주세요.",
  /* 일시적인지 모르니 한 번은 권하되, 계속 두드리게 두지 않습니다. 기다린다고
     풀린다는 근거가 없어 "잠시 뒤" 도 쓰지 않습니다.

     "서버가 멈췄어요" 라고 하지 않습니다 — 사이트가 다운된 것으로 읽히는데,
     실제로는 이 저장소의 분석 한 번이 끊긴 것이고 옆 칸은 멀쩡할 수
     있습니다(#228 리뷰). */
  analysis_interrupted:
    "분석이 중간에 끊겼어요. 한 번 더 해 보고, 또 끊기면 경험을 직접 골라 주세요.",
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
  /* 아래 셋은 GitHub 아이디를 넣었을 때만 나옵니다(#372). 저장소 탓이 아니라서
     "건너뛸게요" 대신 아이디 칸을 어떻게 하면 되는지 적습니다.

     "아이디를 비우고 다시" 는 `unlinked_commit_email` 에서만 권합니다(#379 리뷰).
     본인 저장소인데 커밋이 계정과 이어지지 않은 경우라, 비우고 저장소 전체를
     보는 것이 등록 말고 분석을 이어 갈 유일한 길입니다. `no_authored_files` 는
     아이디가 틀렸거나 남이 짠 저장소인 경우라, 비우라고 하면 남의 코드를 내
     경험으로 보게 됩니다. */
  invalid_github_login: INVALID_GITHUB_LOGIN_MESSAGE,
  no_authored_files:
    "넣은 아이디가 짠 파일을 이 저장소에서 찾지 못했어요. 아이디를 확인하거나, 내가 짠 저장소가 아니면 지우고 경험을 직접 골라 주세요.",
  unlinked_commit_email:
    "커밋이 GitHub 계정과 연결돼 있지 않아 짠 파일을 가려내지 못했어요. 커밋 이메일을 GitHub 계정에 등록한 뒤 다시 살펴보거나, 아이디를 비우고 저장소 전체를 살펴봐 주세요.",
};

/**
 * 실패 이유 전부.
 *
 * 타입은 런타임에 없어서 위 문구표의 키로 셉니다. `Record` 라 이유를 하나
 * 더하면 문구를 안 단 순간 `tsc` 가 막으므로, 이 목록은 늘 타입과 같습니다.
 * 설계 문서의 이유 표를 대조하는 데 씁니다(#229).
 */
export const FAILURE_REASONS = Object.keys(
  FAILURE_MESSAGES,
) as RepositoryAnalysisFailure[];

/* `in` 을 쓰지 않습니다. 프로토타입까지 봐서 본문의 `reason: "constructor"`
   가 통과하고, 문구 자리에 함수가 들어갑니다 — 칸이 빈 채로 실패하거나
   (`"constructor"`) React 가 던집니다(`"__proto__"`). 이 함수는 본문이 우리
   것이 아닐 수 있다는 전제로 쓰입니다(#228 리뷰). */
function isFailureReason(value: unknown): value is RepositoryAnalysisFailure {
  return typeof value === "string" && Object.hasOwn(FAILURE_MESSAGES, value);
}

function failed(
  reason: RepositoryAnalysisFailure,
  extra?: string,
): AnalysisOutcome {
  const message = FAILURE_MESSAGES[reason];
  return { ok: false, reason, message: extra ? `${message} ${extra}` : message };
}

/**
 * 본문이 이유를 말해 주지 않을 때, **상태 코드로** 이유를 고릅니다.
 *
 * 우리 라우트는 실패해도 늘 JSON 을 줍니다(`route.ts` 의 `fail()`). 그러니
 * 파싱이 실패했다는 것은 **이 응답을 만든 것이 우리가 아니라는 뜻**입니다 —
 * 함수가 답하기 전에 플랫폼이 끼어들어 제 에러 페이지를 보냈습니다.
 *
 * **504·408 → `analysis_cut_short`.** `maxDuration` 에 걸려 함수가 잘리면
 * 플랫폼이 504 를 줍니다. 처음에는 이것이 `llm_unavailable`("잠시 뒤 다시
 * 시도해 주세요") 로 나갔고(#215), 그다음에는 `analysis_timeout`("다시 시도해
 * 주세요") 으로 나갔습니다. 둘 다 재시도를 부르는데, 느린 저장소는 다시
 * 눌러도 같은 자리에서 또 잘리고 그 한 번이 한도 한 자리와 GitHub 호출 최대
 * 12회를 태웁니다(#219).
 *
 * `client.ts` 도 모델 쪽 408·504 를 읽지만 그쪽은 `analysis_timeout` 입니다.
 * 코드는 같아도 **보낸 쪽이 다릅니다** — 거기는 Anthropic 앞단이 말한
 * 것이라 다시 하면 풀리는 쪽이고, 여기는 우리 함수가 잘린 것입니다.
 *
 * **500 · 502 → `analysis_interrupted`.** 플랫폼에서 둘은 "함수가 죽었다"
 * 이지 "오래 걸렸다" 가 아니라서 시간 탓으로 돌리지 않습니다.
 *
 * ```
 * FUNCTION_INVOCATION_FAILED   500   런타임이 죽었거나 잡히지 않은 예외
 * NO_RESPONSE_FROM_FUNCTION    502   응답 없이 끝남
 * ```
 *
 * **주된 경로는 500 입니다.** 라우트의 `try` 는 본문 파싱과 GitHub 수집만
 * 감싸서, 그 뒤 모델 출력을 다루는 `reviewCandidates` 에서 던지면 Next 가
 * 500 으로 내보냅니다 — "그 저장소에서 나는 예외" 가 가장 날 법한 자리입니다.
 * 그리고 우리 라우트는 500 을 **보내지 않습니다**(`statusFor()` 에 없음). 500 은
 * 늘 우리가 답하지 못했다는 뜻입니다(#228 리뷰).
 *
 * `llm_unavailable` 에 두면 "잠시 뒤" 가 나가는데, 그 저장소 탓이면 다시
 * 눌러도 또 죽습니다 — 504 에서 고친 것이 한 칸 옆에서 되풀이됩니다. 일시적일
 * 수도 있어 한 번은 권하고, 그다음 길을 같이 적습니다.
 *
 * 우리 라우트의 기본 실패 코드는 502 입니다(`statusFor()` default). 우리가
 * 보낸 `llm_unavailable` 의 본문을 못 읽으면 여기로 오는데, "한 번 더, 안
 * 되면 직접" 은 그 경우에도 틀린 말이 아닙니다.
 */
function failureReasonFromStatus(status: number): RepositoryAnalysisFailure {
  if (status === 504 || status === 408) return "analysis_cut_short";
  if (status === 500 || status === 502) return "analysis_interrupted";
  return "llm_unavailable";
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
  /** 넣으면 이 사람이 짠 파일만 봅니다(#372). 비어 있으면 보내지 않습니다. */
  githubLogin = "",
): Promise<AnalysisOutcome> {
  const login = cleanGithubLogin(githubLogin);
  /* 보내기와 본문 읽기를 **따로** 감쌉니다.

     하나로 묶으면 네트워크 단절과 플랫폼이 끊은 것이 같은 `catch` 로 들어와,
     **상태 코드를 볼 기회 자체가 사라집니다**(#215). 단절 쪽은 응답이 아예
     없어서 볼 코드도 없고, 끊긴 쪽은 코드가 유일한 단서입니다. */
  let response: Response;
  try {
    response = await fetch("/api/repository-analysis", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(login ? { url, roleId, githubLogin: login } : { url, roleId }),
    });
  } catch {
    return failed("llm_unavailable");
  }

  const retryAfter = response.headers.get("Retry-After");

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    return failed(failureReasonFromStatus(response.status));
  }

  /* 위 `catch` 를 지나왔다고 우리 본문인 것은 아닙니다 — `JSON.parse("null")`
     은 **성공해서** `null` 을 돌려줍니다. 그대로 두면 바로 아래에서 `data.ok`
     를 읽다 `TypeError` 로 던지는데, 이 함수는 던지면 안 됩니다.

     원시값(`"gateway error"` · `123`)이 지금 안 던지는 것은 맞아서가 아니라
     원시값 속성 접근이 안 던질 뿐입니다. 모양을 여기서 한 번 보고, 아니면
     본문을 못 읽은 것과 같이 상태 코드로 이유를 고릅니다. 모양을 본 **뒤에**
     이름을 붙이는 것이라 아래 `data` 는 읽어도 되는 값입니다. */
  if (typeof payload !== "object" || payload === null) {
    return failed(failureReasonFromStatus(response.status));
  }
  const data = payload as RepositoryAnalysisResponse;

  /* 성공 모양은 **우리 라우트만** 보냅니다 — 200 에, `satisfies
     RepositoryAnalysisResponse` 가 모양을 붙들고 있는 본문으로. 그래서
     `data.ok` 만 보지 않고 상태 코드와 **함께** 봅니다.

     `data.ok` 만 보면, 상태 코드가 실패를 말하는데 본문이 어쩌다 `ok: true`
     로 읽히는 응답이 성공 갈래로 들어옵니다. 거기서 `data.repository.url` 을
     읽다 `TypeError` 로 **던집니다.** 이 함수는 던지면 안 됩니다 — 부르는
     쪽이 저장소 셋을 `Promise.all` 로 묶어서, 하나가 던지면 성공한 나머지
     결과까지 같이 버려집니다(§12.3·결정 로그 11). */
  if (!response.ok || !data.ok) {
    /* 서버가 모르는 이유를 주면 그대로 화면에 내보내지 않습니다. 다만 대신
       내놓을 값을 `llm_unavailable` 로 **못 박지는 않습니다** — 상태 코드로
       되돌아갑니다.

       못 박으면 본문이 우연히 JSON 으로 읽히는 플랫폼 응답이 504 를 달고도
       "잠시 뒤 다시 시도해 주세요" 로 떨어집니다. 위에서 고친 것과 같은
       자리를 뒷문으로 다시 여는 셈입니다(#215). 우리 라우트가 나중에 새 이유를
       추가해도, 그 이유에 붙은 상태 코드가 낡은 화면을 옳은 쪽으로 이끕니다. */
    const declared = data.ok ? undefined : data.reason;
    const reason = isFailureReason(declared)
      ? declared
      : failureReasonFromStatus(response.status);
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
      githubLogin: login || null,
      authorship: readAuthorship(data.authorship),
    },
  };
}

const AUTHORSHIP_STATUSES = new Set(["not_requested", "applied", "unavailable"]);

/**
 * 응답의 `authorship` 을 읽습니다. 모양이 이상하면 `not_requested` 로 둡니다.
 *
 * 성공 응답은 우리 라우트만 보내지만, 이 칸이 생기기 전 판이 배포된 사이에 받은
 * 응답에는 없습니다. 모르는 상태를 "걸렀다" 로 읽으면 팀원 코드가 섞인 결과를 내
 * 것만 본 결과로 보여 주게 되므로, 모를 때는 거르지 않은 쪽으로 읽습니다.
 */
export function readAuthorship(value: unknown): AuthorshipFilter {
  if (
    typeof value === "object" &&
    value !== null &&
    AUTHORSHIP_STATUSES.has((value as { status?: unknown }).status as string)
  ) {
    return value as AuthorshipFilter;
  }
  return { status: "not_requested" };
}

/** 저장소 하나의 분석이 끝난 모양 — 화면 칸 하나가 그대로 그립니다. */
export type SettledAnalysis =
  | { kind: "done"; analysis: RepositoryAnalysis }
  | { kind: "error"; message: string };

/**
 * 분석이 **던졌을 때** 칸에 적을 문구.
 *
 * 서버가 준 이유가 아니라서 `FAILURE_MESSAGES` 에 두지 않습니다 — 거기는
 * 라우트의 실패 이유와 1:1 입니다(#172). 무엇이 던졌는지 모르니 "잠시 뒤" 를
 * 약속하지 않고, 결정 로그 11 대로 직접 고르는 길을 같이 적습니다.
 */
export const UNEXPECTED_FAILURE_MESSAGE =
  "분석하다 예상하지 못한 문제가 생겼어요. 다시 시도하거나 경험을 직접 골라 주세요.";

/**
 * 저장소 여럿을 나란히 분석해, **저장소마다 끝난 모양 하나씩** 돌려줍니다.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 던지지 않습니다. `analyzeRepository` 도 던지지 않기로 했지만 그것은 그
 * 함수 하나의 약속이고, #217 이 그 약속의 뒷문을 두 번 막았습니다. 다음
 * 뒷문이 열려도 `Promise.all` 이 성공한 나머지 결과까지 버리지 않게, 저장소
 * 하나씩 따로 받아 그 자리에서 실패로 바꿉니다(§12.3 · #220).
 *
 * `analyze` 를 받는 것은 이 바닥을 `fetch` 없이 재기 위해서입니다.
 * ─────────────────────────────────────────────────────────────────────────
 */
export async function settleAnalyses(
  urls: string[],
  analyze: (url: string) => Promise<AnalysisOutcome>,
): Promise<Record<string, SettledAnalysis>> {
  const entries = await Promise.all(
    urls.map(async (url): Promise<[string, SettledAnalysis]> => {
      try {
        const outcome = await analyze(url);
        return [
          url,
          outcome.ok
            ? { kind: "done", analysis: outcome.analysis }
            : { kind: "error", message: outcome.message },
        ];
      } catch (error) {
        /* 여기 오는 것은 **우리가 모르는 문제**입니다. 이 흐름에는 실패를
           기록하는 곳이 따로 없어서, 남기지 않으면 문구가 떠도 원인을 알 길이
           없습니다. 화면은 그대로 두고 개발자 도구에만 남깁니다(#226 리뷰). */
        console.error("[repository-analysis] 분석이 던졌습니다", url, error);
        return [url, { kind: "error", message: UNEXPECTED_FAILURE_MESSAGE }];
      }
    }),
  );
  return Object.fromEntries(entries);
}
