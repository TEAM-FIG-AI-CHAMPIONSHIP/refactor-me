import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ExperienceCatalog } from "@/types/data";
import type { PreparedEvidenceFile } from "@/lib/repository-evidence";

/**
 * 여기서 재는 것은 **막힌 이유를 제 이름으로 돌려주는가**입니다(#172).
 *
 * "저쪽이 잠깐 안 된다" 와 "우리 잔액이 말랐다" 는 사용자가 할 일이 다릅니다.
 * 앞은 기다리면 풀리고 뒤는 안 풀립니다. 뭉쳐 두면 화면이 "잠시 뒤 다시
 * 시도해 주세요" 를 내보내고, 사용자는 안 풀리는 것을 계속 두드리면서
 * GitHub 예산만 태웁니다.
 */

const mocks = vi.hoisted(() => {
  class APIError extends Error {
    status?: number;
  }
  return { countTokens: vi.fn(), create: vi.fn(), APIError };
});

vi.mock("@anthropic-ai/sdk", () => {
  class APIConnectionTimeoutError extends mocks.APIError {}
  class Anthropic {
    messages = { countTokens: mocks.countTokens, create: mocks.create };
    static APIError = mocks.APIError;
    static APIConnectionTimeoutError = APIConnectionTimeoutError;
  }
  return { default: Anthropic };
});

const { callAnalysis, DEFAULT_MODEL } = await import("./client");

const catalog = JSON.parse(
  readFileSync(
    new URL("../../../../../data/experience.json", import.meta.url),
    "utf8",
  ),
) as ExperienceCatalog;

const file: PreparedEvidenceFile = {
  path: "src/order/service.ts",
  kind: "source",
  type: "blob",
  sha: "sha-1",
  size: 600,
  score: 100,
  content: "line 1\nline 2",
  lineCount: 2,
  truncated: false,
  outlined: false,
};

const input = {
  catalog,
  roleId: "backend",
  repository: { url: "https://github.com/a/b", commitSha: "abc123" },
  files: [file],
};

function apiError(message: string, status: number): Error {
  const error = new mocks.APIError(message);
  error.status = status;
  return error;
}

beforeEach(() => {
  vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
  mocks.countTokens.mockReset();
  mocks.create.mockReset();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("callAnalysis — 막힌 이유", () => {
  it("잔액이 마르면 제 이름으로 돌려주고, 유료 호출은 하지 않는다", async () => {
    /* 잔액 부족은 400 으로 옵니다 — 상태 코드만 보면 "요청이 잘못됐다" 와
       구분이 안 되고, 본문의 `credit balance` 를 봐야 갈립니다. */
    mocks.countTokens.mockRejectedValue(
      apiError("Your credit balance is too low to access the API", 400),
    );

    const result = await callAnalysis(input);

    expect(result).toEqual({ ok: false, reason: "analysis_credit_exhausted" });
    /* 세기(무료)에서 이미 막힌 것을 알았으므로 본 호출로 넘어가지 않습니다. */
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("저쪽 사정으로 못 센 것은 잔액 소진으로 만들지 않는다", async () => {
    /* 여기서 갈리지 않으면 한 번의 5xx 가 "잔액이 말랐다" 로 보고됩니다.
       세기가 실패해도 본 호출은 그대로 갑니다 — 무료 호출의 실패로 유료
       경로를 막을 이유가 없습니다. */
    mocks.countTokens.mockRejectedValue(apiError("Overloaded", 529));
    mocks.create.mockResolvedValue({
      usage: { input_tokens: 10, output_tokens: 5 },
      stop_reason: "end_turn",
      content: [{ type: "text", text: '{"candidates":[]}' }],
    });

    const result = await callAnalysis(input);

    expect(result.ok).toBe(true);
    expect(mocks.create).toHaveBeenCalledOnce();
  });

  it("키가 없으면 부르기 전에 끝낸다", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");

    const result = await callAnalysis(input);

    expect(result).toEqual({
      ok: false,
      reason: "llm_unavailable",
      cause: "key_missing",
    });
    expect(mocks.countTokens).not.toHaveBeenCalled();
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("키가 거절되면 키 문제라고 남기고, 유료 호출은 하지 않는다", async () => {
    /* 2026-11 에 프로덕션 키가 만료됐을 때의 모양입니다(#339). 만료된 키는
       401 로 옵니다. 전에는 이것이 "저쪽이 잠깐 안 된다" 와 같은 값으로
       나와서 원인을 찾으려면 키를 직접 불러 봐야 했습니다. */
    mocks.countTokens.mockRejectedValue(apiError("invalid x-api-key", 401));

    const result = await callAnalysis(input);

    expect(result).toEqual({
      ok: false,
      reason: "llm_unavailable",
      cause: "key_invalid",
    });
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("모델이 없으면 모델 문제라고 남긴다", async () => {
    /* 모델이 지원 종료되면 404 로 옵니다. 키 문제와 고치는 법이 다릅니다. */
    mocks.countTokens.mockRejectedValue(apiError("model: not found", 404));

    const result = await callAnalysis(input);

    expect(result).toEqual({
      ok: false,
      reason: "llm_unavailable",
      cause: "model_not_found",
    });
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("세기는 됐는데 본 호출에서 키가 거절돼도 키 문제로 남긴다", async () => {
    mocks.countTokens.mockResolvedValue({ input_tokens: 10 });
    mocks.create.mockRejectedValue(apiError("invalid x-api-key", 401));

    const result = await callAnalysis(input);

    expect(result).toEqual({
      ok: false,
      reason: "llm_unavailable",
      cause: "key_invalid",
    });
  });
});

describe("callAnalysis — 보내는 요청", () => {
  beforeEach(() => {
    mocks.countTokens.mockResolvedValue({ input_tokens: 10 });
    mocks.create.mockResolvedValue({
      usage: { input_tokens: 10, output_tokens: 5 },
      stop_reason: "end_turn",
      content: [
        { type: "thinking", thinking: "", signature: "sig" },
        { type: "text", text: '{"candidates":[]}' },
      ],
    });
  });

  it("기본 모델로 세고 부르며, thinking 블록은 건너뛰고 답만 읽는다", async () => {
    vi.stubEnv("ANTHROPIC_MODEL", "");

    const result = await callAnalysis(input);

    expect(DEFAULT_MODEL).toBe("claude-sonnet-5-6");
    expect(mocks.countTokens.mock.calls[0][0].model).toBe(DEFAULT_MODEL);
    expect(mocks.create.mock.calls[0][0].model).toBe(DEFAULT_MODEL);
    expect(result).toMatchObject({
      ok: true,
      raw: { candidates: [] },
      usage: { model: DEFAULT_MODEL },
    });
  });

  it("ANTHROPIC_MODEL 로 되돌릴 수 있고, 모델을 가리는 설정은 보내지 않는다", async () => {
    /* `effort` 는 Haiku 4.5 에서, thinking 끄기와 `temperature` 는 Sonnet 5.6
       에서 400 입니다. 하나라도 보내면 환경 변수만으로 되돌릴 수 없습니다. */
    vi.stubEnv("ANTHROPIC_MODEL", "claude-haiku-4-5-20251001");

    await callAnalysis(input);

    const request = mocks.create.mock.calls[0][0];
    expect(request.model).toBe("claude-haiku-4-5-20251001");
    expect(request).not.toHaveProperty("output_config");
    expect(request).not.toHaveProperty("thinking");
    expect(request).not.toHaveProperty("temperature");
  });
});
