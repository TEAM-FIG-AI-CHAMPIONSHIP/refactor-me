import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { it } from "vitest";
import { getExperienceCatalog } from "@/lib/data";
import { callAnalysis } from "../client";
import type { AnalysisUsage } from "../types";
import { exportManualPrompts, prepareOutputDir } from "./export";
import { importManualResponses } from "./import";
import { loadEnvLocal } from "./load-env";
import { REPO_ROOT } from "./paths";
import { renderImportReport } from "./report";
import { MEASURE_SAMPLES } from "./samples";

/**
 * `npm run analysis:measure`
 *
 * **Claude API 를 실제로 부릅니다 — 표본 하나에 한 번, 과금됩니다.**
 *
 * 수동 경로(`analysis:export` → claude.ai → `analysis:import`)와 앞뒤가
 * 같고, 가운데 사람이 붙여넣던 자리만 라우트가 쓰는 `callAnalysis()` 로
 * 바꿨습니다. 그래서 모델 · 시스템 프롬프트 · 출력 상한 · 응답 파싱이 제품과
 * 같고, 채팅으로는 보이지 않던 `max_tokens` 잘림도 그대로 드러납니다.
 *
 * 표본을 좁히려면: `ONLY=notification-system npm run analysis:measure`
 * 결과 위치를 정하려면: `RUN_ID=sonnet56-1 npm run analysis:measure`
 * 모델을 바꾸려면: `ANTHROPIC_MODEL=... npm run analysis:measure`
 */

/**
 * 100만 토큰당 달러 (docs.claude.com 가격표, 2026-10-10). 모르는 모델은 비용을
 * 비워 둡니다. 캐시 쓰기 · 읽기는 `input_tokens` 에 들어가지 않고 따로 와서
 * 단가도 따로 둡니다 — Haiku 4.5 에서는 0 이었지만 모델이 바뀌면 걸릴 수 있습니다.
 */
type Price = { input: number; output: number; cacheWrite: number; cacheRead: number };
const PRICES: Record<string, Price> = {
  "claude-haiku-4-5-20251001": { input: 1, output: 5, cacheWrite: 1.25, cacheRead: 0.1 },
  /* 입력 100,000 토큰 이하 단가. 라우트 상한(60,000)이 그 아래입니다. */
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheWrite: 0.125, cacheRead: 0.01 },
  "claude-sonnet-5-6": { input: 2, output: 10, cacheWrite: 2.5, cacheRead: 0.1 },
  "claude-sonnet-5-5": { input: 2, output: 10, cacheWrite: 2.5, cacheRead: 0.1 },
  "claude-opus-5-5": { input: 4, output: 20, cacheWrite: 5, cacheRead: 0.2 },
};

function costOf(usage: AnalysisUsage, price: Price): number {
  return (
    (usage.inputTokens * price.input +
      usage.outputTokens * price.output +
      usage.cacheWriteTokens * price.cacheWrite +
      usage.cacheReadTokens * price.cacheRead) /
    1e6
  );
}

type CallRecord = {
  key: string;
  ok: boolean;
  reason?: string;
  model?: string;
  inputTokens?: number;
  outputTokens?: number;
  cacheWriteTokens?: number;
  cacheReadTokens?: number;
  costUsd?: number | null;
  /** 모델 호출만. GitHub 수집은 들어가지 않습니다. */
  seconds: number;
};

it(
  "실제 API 로 판정하고 정답지와 대조한다",
  async () => {
    loadEnvLocal();
    if (!process.env.ANTHROPIC_API_KEY) {
      throw new Error("ANTHROPIC_API_KEY 가 없습니다 — apps/web/.env.local 을 확인하세요.");
    }

    const only = process.env.ONLY?.split(",")
      .map((value) => value.trim())
      .filter(Boolean);
    const runId =
      process.env.RUN_ID || new Date().toISOString().replace(/[:.]/g, "-");
    const outputDir = join(REPO_ROOT, "data", "work", "repository_analysis", "api_runs", runId);

    prepareOutputDir(outputDir);
    const { manifest, failures } = await exportManualPrompts({
      outputDir,
      only,
      samples: MEASURE_SAMPLES,
    });
    for (const failure of failures) {
      console.log(`수집 실패 ${failure.slug}: ${failure.message}`);
    }

    const catalog = getExperienceCatalog();
    const calls: CallRecord[] = [];

    for (const entry of manifest.entries) {
      const started = Date.now();
      const result = await callAnalysis({
        catalog,
        roleId: entry.roleId,
        repository: entry.repository,
        files: entry.files,
      });
      const seconds = (Date.now() - started) / 1000;

      const usage = result.usage;
      const price = usage ? PRICES[usage.model] : undefined;
      calls.push({
        key: entry.key,
        ok: result.ok,
        reason: result.ok ? undefined : result.reason,
        model: usage?.model,
        inputTokens: usage?.inputTokens,
        outputTokens: usage?.outputTokens,
        cacheWriteTokens: usage?.cacheWriteTokens,
        cacheReadTokens: usage?.cacheReadTokens,
        costUsd: usage && price ? costOf(usage, price) : null,
        seconds,
      });

      if (result.ok) {
        writeFileSync(
          join(outputDir, entry.expectedResponseFile),
          `${JSON.stringify(result.raw, null, 2)}\n`,
          "utf8",
        );
      }
    }

    const report = importManualResponses(manifest, outputDir);
    console.log(renderImportReport(report));

    console.log("## 호출");
    console.log("");
    for (const call of calls) {
      const tokens =
        call.inputTokens === undefined
          ? "-"
          : `입력 ${call.inputTokens.toLocaleString()} · 출력 ${call.outputTokens?.toLocaleString()}` +
            (call.cacheWriteTokens || call.cacheReadTokens
              ? ` · 캐시 쓰기 ${call.cacheWriteTokens ?? 0} · 읽기 ${call.cacheReadTokens ?? 0}`
              : "");
      const cost = call.costUsd == null ? "-" : `$${call.costUsd.toFixed(4)}`;
      console.log(
        `  ${call.key.padEnd(40)} ${call.ok ? "성공" : `실패(${call.reason})`} · ${tokens} · ${cost} · ${call.seconds.toFixed(1)}초`,
      );
    }
    const total = calls.reduce((sum, call) => sum + (call.costUsd ?? 0), 0);
    console.log("");
    console.log(`  합계 $${total.toFixed(4)} (단가를 아는 모델만)`);
    console.log("");

    writeFileSync(
      join(outputDir, "measure_report.json"),
      `${JSON.stringify({ runId, calls, report }, null, 2)}\n`,
      "utf8",
    );
    console.log(`결과: ${outputDir}`);
  },
  /* 표본마다 GitHub 수집과 최대 60초 판정이 이어집니다. */
  1_200_000,
);
