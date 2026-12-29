import Anthropic from "@anthropic-ai/sdk";
import type { ExperienceCatalog } from "@/types/data";
import type {
  PreparedEvidenceFile,
  RepositoryDescription,
} from "@/lib/repository-evidence";
import { buildSystemPrompt, buildEvidenceMessage } from "./prompt";
import type { AnalysisUsage, RepositoryAnalysisFailure } from "./types";

/**
 * Claude 를 한 번 부르고, 돌아온 JSON 을 파싱해 **검증 전 상태**로 넘깁니다.
 *
 * 여기서는 모양만 봅니다. 내용이 말이 되는지 — 고를 수 있는 id 인지, 인용한
 * 파일을 우리가 실제로 보냈는지 — 는 `candidates.ts` 가 봅니다. 두 일을 한
 * 함수에 두면 "모델이 이상한 걸 줬다" 와 "우리가 그걸 걸렀다" 가 같은 자리에서
 * 섞여 어느 쪽이 문제인지 구분이 안 됩니다.
 */

/**
 * §11.4 는 같은 표본을 Haiku 와 Sonnet 에 돌려 **기준을 만족하는** 가장 싼
 * 쪽을 고르라고 합니다. Haiku 4.5 로 시작했다가 #406 에서 바꿨습니다. 읽는
 * 규칙의 `이것만으로는 아님` 에 적은 경우를 Haiku 는 21번 중 10번 다시 골랐고
 * (문구를 고쳐도 9번), Sonnet 5.6 은 0번이었습니다. 호출당 비용은 약 2.5배
 * ($0.027 → $0.068), 걸린 시간은 비슷합니다(둘 다 14~23초).
 *
 * 바꾸면 `ANALYSIS_VERSION` 도 올립니다 — 캐시 키와 세션 가드에 모델이 없어서,
 * 그대로 두면 옛 모델의 결과가 지금 것으로 남습니다. `ANTHROPIC_MODEL` 로
 * 바꿀 때는 버전이 오르지 않습니다.
 *
 * Sonnet 5.6 은 thinking 을 끌 수 없고 `effort` 기본값이 `medium` 입니다. #406
 * 측정이 이 기본값으로 잰 것이라 따로 보내지 않습니다. `effort` 를 보내면
 * `ANTHROPIC_MODEL` 로 Haiku 4.5 에 되돌렸을 때 400 이 납니다.
 */
export const DEFAULT_MODEL = "claude-sonnet-5-6";

/**
 * §11.4 는 출력 800~1,500 토큰을 가정했는데 실측이 그보다 큽니다. 표본 셋을
 * 재 보니 후보 7개짜리가 2,745 토큰이었고, 2,000 에서는 셋 중 둘이 상한에
 * 걸려 `invalid_llm_response` 로 끝났습니다 — 입력을 다 태우고 출력도 상한까지
 * 쓴 뒤 통째로 버리는, 가장 비싼 실패입니다.
 *
 * 상한일 뿐 청구는 실제로 쓴 만큼이라 올려도 평소 비용은 그대로입니다. 다만
 * 무한정 올리지는 않습니다 — **출력이 길어지면 사람이 기다리는 시간도 같이
 * 늘기 때문입니다.** 7회차 실측에서 출력 871 토큰이 10초, 2,626 토큰이 21초였고
 * (GitHub 수집 포함) §18 이 화면에 건 목표는 20~30초입니다. 8,000 토큰을
 * 다 쓰는 답이면 그 목표를 명백히 넘깁니다.
 *
 * 막는 것은 아래 60초가 아닙니다. 그 값은 우리가 정했고 올릴 수도 있습니다 —
 * 이 상한을 다시 볼 때 같이 정해야 하는 것은 타임아웃이 아니라 **사람이
 * 기다려 줄 시간**입니다.
 *
 * 분량을 실제로 누르는 일은 프롬프트(후보 8개·근거 1~2개)가 맡고, 이 값은
 * 그 위의 여유폭입니다.
 *
 * 4,000 에서 6,000 으로 올렸습니다(#406). Sonnet 5.6 은 thinking 도 이 상한
 * 안에서 쓰고, 24회 측정에서 출력이 2,286~3,381 토큰이라 4,000 에는 여유가
 * 15% 뿐이었습니다. 그때 속도(초당 약 165 토큰)로 6,000 을 다 써도 36초쯤이라
 * 라우트의 60초 안에 들어옵니다.
 */
const MAX_OUTPUT_TOKENS = 6_000;

/**
 * §18 은 화면 기준 20~30초를 목표로 둡니다. 그 안에는 GitHub 수집도 들어가
 * 있어서, 모델 호출에는 그보다 짧은 상한을 줍니다.
 */
const REQUEST_TIMEOUT_MS = 60_000;

/**
 * 계량(`count_tokens`) 전용 상한. 생성이 없는 호출이라 같은 60초를 쓸 이유가
 * 없습니다.
 *
 * 이쪽은 재시도를 살려 두는데(`countInputTokens` 주석), **SDK 는 타임아웃을
 * 시도마다 새로 겁니다**(0.126.0 `client.js:806` 의 `buildRequest`). 60초를
 * 그대로 두면 최악이 60×3 + 백오프 ≈ 192초이고, 뒤이을 유료 호출까지 더하면
 * 사람이 4분을 기다립니다 — §18 이 건 20~30초와 비교가 안 됩니다.
 *
 * 10초는 실측 위에서 고른 값입니다. 7회차에서 **GitHub 수집까지 합쳐** 2.1 ·
 * 2.1 · 3.8초였고, 계량만 떼면 그보다 훨씬 짧습니다. 3~5배 여유라 정상 호출이
 * 여기 걸릴 일은 없습니다. 더 짧게 잡지는 않습니다 — 세기가 실패하면 부르는
 * 쪽이 `MAX_INPUT_TOKENS` 검사를 건너뛴 채 유료 호출로 넘어가기 때문입니다.
 */
const COUNT_TIMEOUT_MS = 10_000;

/**
 * 한 번의 분석이 태울 수 있는 입력 토큰 상한.
 *
 * 근거 묶음은 이미 글자 수로 잘라서 오지만, 글자와 토큰의 비율은 언어와
 * 내용에 따라 달라집니다. 값을 실제로 보내기 전에 세어 보고 넘으면
 * 부릅니다 — §12 의 `analysis_budget_exceeded` 가 이 자리입니다.
 */
const MAX_INPUT_TOKENS = 60_000;

export type { AnalysisUsage };

/**
 * `llm_unavailable` 의 속사정. **화면이 아니라 운영하는 사람이 보는 값입니다.**
 *
 * 사용자에게는 셋 다 "지금은 할 수 없어요" 로 같습니다. 하지만 고치는 사람이
 * 할 일은 전혀 다릅니다 — 키를 다시 발급할지, 모델 이름을 바꿀지, 기다릴지.
 * 2026-11 에 프로덕션 키가 만료됐을 때 이 구분이 없어서, 12일 동안 아무도
 * 몰랐고 원인을 찾는 데도 키를 직접 불러 봐야 했습니다(#339).
 */
export type AnalysisFailureCause =
  | "key_missing"
  | "key_invalid"
  | "model_not_found"
  | "upstream_error";

export type AnalysisCallResult =
  | { ok: true; raw: unknown; usage: AnalysisUsage }
  | {
      ok: false;
      reason: RepositoryAnalysisFailure;
      usage?: AnalysisUsage;
      cause?: AnalysisFailureCause;
    };

/**
 * Anthropic 이 돌려준 상태 코드에서 원인을 고릅니다.
 *
 * 401 은 키가 틀렸거나 만료 · 폐기된 것이고, 403 은 키는 맞지만 그 일을 할
 * 권한이 없는 것입니다. 둘 다 **키를 손봐야 풀려서** 한 이름으로 묶습니다.
 * 404 는 모델 이름이 없는 것입니다 — 모델이 지원 종료되면 이쪽으로 옵니다.
 */
function causeFromStatus(status: number | undefined): AnalysisFailureCause {
  if (status === 401 || status === 403) return "key_invalid";
  if (status === 404) return "model_not_found";
  return "upstream_error";
}

function statusOf(error: unknown): number | undefined {
  const status = (error as { status?: unknown }).status;
  return typeof status === "number" ? status : undefined;
}

export type AnalysisCallInput = {
  catalog: ExperienceCatalog;
  roleId: string;
  repository: { url: string; commitSha: string };
  files: PreparedEvidenceFile[];
  /** README 앞부분. 근거 파일이 아니라 저장소 설명으로만 보냅니다 (#340). */
  description?: RepositoryDescription | null;
};

/** 환경 변수는 서버에서만 읽습니다. `NEXT_PUBLIC_` 를 붙이면 브라우저로 나갑니다. */
function apiKey(): string | undefined {
  return process.env.ANTHROPIC_API_KEY;
}

function model(): string {
  return process.env.ANTHROPIC_MODEL || DEFAULT_MODEL;
}

/**
 * 부르지 않고 무엇을 보낼지만 돌려줍니다.
 *
 * 첫 유료 호출 전에 실제로 몇 토큰이 나가는지 세기 위한 자리입니다. 프롬프트
 * 조립을 두 번 쓰지 않도록 호출 경로와 같은 함수를 씁니다 — 재 보는 것과
 * 보내는 것이 갈라지면 센 값을 믿을 수 없습니다.
 */
export function buildRequest(input: AnalysisCallInput): {
  system: string;
  message: string;
} {
  return {
    system: buildSystemPrompt(input.catalog, input.roleId),
    message: buildEvidenceMessage(
      input.repository,
      input.files,
      input.description ?? null,
    ),
  };
}

/**
 * 세어 본 결과. **왜 못 셌는지까지 말합니다.**
 *
 * 처음에는 실패를 전부 `null` 로 돌려줬는데, 그러면 "키를 안 넣었다" 와
 * "결제가 막혔다" 가 화면에서 똑같이 보입니다. 실제로 그것 때문에 잔액이
 * 0 인 것을 키가 없는 것으로 한참 오해했습니다. 셋을 갈라 둡니다.
 */
export type TokenCount =
  | { ok: true; tokens: number }
  | {
      ok: false;
      reason:
        | "no_key"
        | "billing"
        /* 키가 거절됐습니다(401 · 403). 만료 · 폐기 · 권한 없음. */
        | "invalid_key"
        /* 모델 이름이 없습니다(404). 지원 종료됐거나 `ANTHROPIC_MODEL` 이 틀렸습니다. */
        | "model_not_found"
        | "unavailable";
      detail?: string;
    };

/**
 * 토큰을 세되 과금하지 않습니다.
 *
 * `count_tokens` 는 무료입니다. 글자 수로 어림하지 않고 이걸 쓰는 이유는,
 * 한글과 코드가 섞인 입력에서 어림값이 크게 빗나가기 때문입니다 —
 * 예산 상한을 어림값으로 걸면 상한이 상한 노릇을 못 합니다.
 */
export async function countInputTokens(
  input: AnalysisCallInput,
): Promise<TokenCount> {
  const key = apiKey();
  if (!key) return { ok: false, reason: "no_key" };

  const { system, message } = buildRequest(input);
  /* 여기는 재시도를 끄지 않습니다. `count_tokens` 는 무료라 껐을 때 아끼는
     돈이 0원인 반면, 잃는 것은 있습니다 — 세기가 한 번 삐끗하면
     (`reason: "unavailable"`) 부르는 쪽이 `MAX_INPUT_TOKENS` 검사를 건너뛴
     채 유료 호출로 넘어갑니다. 무료 호출의 재시도가 그 상한을 떠받치고
     있습니다. */
  const client = new Anthropic({ apiKey: key, timeout: COUNT_TIMEOUT_MS });

  try {
    const counted = await client.messages.countTokens({
      model: model(),
      system,
      messages: [{ role: "user", content: message }],
    });
    return { ok: true, tokens: counted.input_tokens };
  } catch (error) {
    if (error instanceof Anthropic.APIError) {
      const detail = String((error as { message?: unknown }).message ?? "");
      /* 잔액 부족은 400 으로 옵니다 — 요청이 잘못된 게 아니라 계정
         문제인데 상태 코드만 보면 구분이 안 됩니다. 본문을 봐야 합니다. */
      if (detail.includes("credit balance")) {
        return { ok: false, reason: "billing", detail };
      }
      /* 전에는 여기서 전부 `unavailable` 이었습니다. 그러면 "키가 만료됐다" 와
         "저쪽이 잠깐 안 된다" 가 `dryRun` 에서 똑같이 보입니다. */
      const cause = causeFromStatus(statusOf(error));
      if (cause === "key_invalid") {
        return { ok: false, reason: "invalid_key", detail };
      }
      if (cause === "model_not_found") {
        return { ok: false, reason: "model_not_found", detail };
      }
      return { ok: false, reason: "unavailable", detail };
    }
    return { ok: false, reason: "unavailable" };
  }
}

/**
 * 모델이 JSON 밖에 설명을 덧붙여도 **객체 하나**만 끄집어냅니다.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 여기서 돌려주는 모양이 그대로 `reviewCandidates()` 로 들어갑니다. 그래서
 * 프롬프트가 내라고 한 모양과 **글자 하나까지 같아야** 합니다.
 *
 * 프롬프트(`buildSystemPrompt`)는 `{ "candidates": [...] }` 를 내라고 하고,
 * 검증기는 `raw.candidates` 를 읽습니다. 전에는 여기서 첫 `[` 부터 마지막
 * `]` 까지를 잘라 **안쪽 배열만** 돌려줬는데, 그러면 검증기가 받는 것이
 * 객체가 아니라 배열이라 `isRecord()` 에서 걸려 **후보가 전부 버려집니다.**
 * 모델이 완벽하게 답해도 라우트가 `invalid_llm_response` 를 냈습니다.
 *
 * 두 조각은 각각 맞았고 이어붙인 적이 없어서 났던 일입니다 — 실제 호출을
 * 한 번도 못 해 봐서 드러나지 않았습니다. 이음매를 테스트로 못 박았습니다
 * (`analysis.test.ts` 의 "client → candidates 이음매").
 * ─────────────────────────────────────────────────────────────────────────
 */
export function parseCandidatePayload(
  text: string,
): Record<string, unknown> | null {
  const trimmed = text.trim();
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start === -1 || end === -1 || end < start) return null;

  try {
    const parsed: unknown = JSON.parse(trimmed.slice(start, end + 1));
    return typeof parsed === "object" &&
      parsed !== null &&
      !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/** 모델이 준 것 중 후보 목록의 길이. "뭔가 주긴 했는가" 를 가릅니다. */
export function candidateCount(raw: unknown): number {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return 0;
  const list = (raw as Record<string, unknown>).candidates;
  return Array.isArray(list) ? list.length : 0;
}

export async function callAnalysis(
  input: AnalysisCallInput,
): Promise<AnalysisCallResult> {
  const key = apiKey();
  if (!key) return { ok: false, reason: "llm_unavailable", cause: "key_missing" };

  const { system, message } = buildRequest(input);
  const client = new Anthropic({
    apiKey: key,
    timeout: REQUEST_TIMEOUT_MS,
    /* SDK 기본값은 2회 재시도이고 **타임아웃도 재시도 대상**입니다. 그대로
       두면 60초짜리 생성을 최대 세 번 태웁니다 — 요청을 끊어도 저쪽은 생성을
       마치고 청구하므로 그 세 번이 전부 돈입니다. 게다가 이 경로는 예외로
       던져지는 자리라 `usage` 를 실을 수 없어, 가장 비싼 실패가 장부에 0원으로
       남습니다.

       429·529 는 요청이 거절된 것이라 생성도 청구도 없어서 재시도가 공짜인데,
       그것까지 같이 꺼집니다. **알고 끕니다** — 백오프를 기다리면 §18 의
       20~30초를 어차피 넘겨서, 기다리게 하느니 실패를 돌려주고 사람이 다시
       누르게 하는 편이 낫습니다. 무료인 `countInputTokens` 는 이 판단이
       반대라 거기서는 기본값을 씁니다. */
    maxRetries: 0,
  });
  const chosenModel = model();

  /* 보내기 전에 셉니다. 넘치면 부르지 않습니다 — 상한을 넘겼다는 것을
     청구서로 알게 되면 상한이 아무 일도 안 한 것입니다. */
  const counted = await countInputTokens(input);
  if (counted.ok && counted.tokens > MAX_INPUT_TOKENS) {
    return { ok: false, reason: "analysis_budget_exceeded" };
  }
  /* 잔액이 없으면 본 호출도 같은 이유로 막힙니다. 한 번 더 부르지
     않고 여기서 끝냅니다.

     `llm_unavailable` 이 아니라 제 이름으로 돌려줍니다 — 저쪽이 잠깐 안 되는
     것과 우리 잔액이 마른 것은 사용자가 할 일이 다릅니다(#172). */
  if (!counted.ok && counted.reason === "billing") {
    return { ok: false, reason: "analysis_credit_exhausted" };
  }
  /* 키가 거절됐거나 모델이 없으면 본 호출도 같은 이유로 막힙니다. 잔액과
     같은 판단입니다 — 한 번 더 불러 봐야 같은 답이 옵니다. */
  if (!counted.ok && counted.reason === "invalid_key") {
    return { ok: false, reason: "llm_unavailable", cause: "key_invalid" };
  }
  if (!counted.ok && counted.reason === "model_not_found") {
    return { ok: false, reason: "llm_unavailable", cause: "model_not_found" };
  }

  let response;
  try {
    response = await client.messages.create({
      model: chosenModel,
      max_tokens: MAX_OUTPUT_TOKENS,
      /* 고정 접두어에 캐시를 걸어 둡니다 — 같은 직무면 저장소가 바뀌어도 이
         블록은 한 글자도 안 바뀝니다. 근거 묶음은 매번 달라 걸지 않습니다.

         7회차(프롬프트 4)에서는 시스템 블록이 최소 길이에 못 미쳐 걸리지
         않았습니다. 읽는 규칙이 들어가 블록이 길어진 뒤로는 걸립니다 — #406
         측정에서 Sonnet 5.6 이 6,640~7,755 토큰을 캐시에서 읽었습니다.
         다만 5분 안에 같은 직무를 다시 부를 때만입니다. 드문드문 들어오는
         요청은 매번 캐시 쓰기 단가(입력의 1.25배)를 냅니다. */
      system: [
        { type: "text", text: system, cache_control: { type: "ephemeral" } },
      ],
      messages: [{ role: "user", content: message }],
    });
  } catch (error) {
    if (error instanceof Anthropic.APIError) {
      /* 408·504 는 시간이 모자란 것이고 429·5xx 는 저쪽 사정입니다.
         화면이 "다시 해 보세요" 와 "지금은 안 됩니다" 를 갈라 말해야
         해서 이유를 나눕니다. */
      /* 클라이언트 타임아웃은 `APIConnectionTimeoutError` 로 오고 **status 가
         `undefined`** 입니다(SDK 0.126.0 에서 확인). status 만 보면 아래
         `llm_unavailable` 로 떨어져서, 1분을 기다린 사람이 "다시 시도해
         주세요" 가 아니라 "지금은 할 수 없어요" 를 봅니다. */
      if (
        error instanceof Anthropic.APIConnectionTimeoutError ||
        error.status === 408 ||
        error.status === 504
      ) {
        return { ok: false, reason: "analysis_timeout" };
      }
      return {
        ok: false,
        reason: "llm_unavailable",
        cause: causeFromStatus(error.status),
      };
    }
    return { ok: false, reason: "llm_unavailable", cause: "upstream_error" };
  }

  const usage: AnalysisUsage = {
    inputTokens: response.usage.input_tokens,
    outputTokens: response.usage.output_tokens,
    cacheReadTokens: response.usage.cache_read_input_tokens ?? 0,
    cacheWriteTokens: response.usage.cache_creation_input_tokens ?? 0,
    model: chosenModel,
  };

  /* 길이로 끊긴 응답은 JSON 이 닫히지 않아 파싱이 실패합니다. 파싱 실패로
     묶어 버리면 "모델이 이상하게 답했다" 와 "출력 상한이 낮다" 가 같은
     이유로 보고돼, 상한을 올려야 할 때를 놓칩니다. */
  if (response.stop_reason === "max_tokens") {
    return { ok: false, reason: "invalid_llm_response", usage };
  }

  const text = response.content
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("");

  const raw = parseCandidatePayload(text);
  if (raw === null) return { ok: false, reason: "invalid_llm_response", usage };

  return { ok: true, raw, usage };
}
