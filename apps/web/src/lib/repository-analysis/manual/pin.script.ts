import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { it } from "vitest";
import { getExperienceCatalog } from "@/lib/data";
import { selectableExperienceIds } from "@/lib/experience-prompt";
import { EVIDENCE_SELECTION_VERSION } from "@/lib/repository-evidence";
import { reviewCandidates } from "../candidates";
import type { PinnedResult } from "../pinned";
import { ANALYSIS_VERSION, PROMPT_VERSION } from "../types";
import { loadManifest } from "./import";
import { REPO_ROOT } from "./paths";

/**
 * `RUN_ID=baseline-1 KEY=sejong-life-be__backend REVIEWED_BY=... npm run analysis:pin`
 *
 * 아무것도 부르지 않습니다. `analysis:measure` 가 남긴 응답 하나를 라우트와
 * 같은 검증(`reviewCandidates`)에 통과시켜 `pinned-results.json` 에 넣습니다.
 * 같은 키가 이미 있으면 바꿉니다.
 *
 * 그 실행의 버전이 지금 코드와 다르면 멈춥니다. 넣어 봐야 키가 맞지 않아
 * 라우트가 쓰지 않습니다.
 */

const PINNED_FILE = join(REPO_ROOT, "apps", "web", "src", "lib", "repository-analysis", "pinned-results.json");

it("측정 응답 하나를 검증해 고정 결과로 넣는다", () => {
  const runId = process.env.RUN_ID;
  const key = process.env.KEY;
  const reviewedBy = process.env.REVIEWED_BY;
  if (!runId || !key || !reviewedBy) {
    throw new Error("RUN_ID · KEY · REVIEWED_BY 가 필요합니다.");
  }

  const runDir = join(REPO_ROOT, "data", "work", "repository_analysis", "api_runs", runId);
  const manifest = loadManifest(runDir);
  const entry = manifest.entries.find((candidate) => candidate.key === key);
  if (!entry) throw new Error(`${runId} 에 ${key} 가 없습니다.`);
  const treeSha = entry.repository.treeSha;
  if (!treeSha) {
    throw new Error(`${runId} 은 트리 sha 를 남기기 전 실행입니다. 다시 뽑고 재서 넣으세요.`);
  }

  const catalog = getExperienceCatalog();
  const current = {
    analysisVersion: ANALYSIS_VERSION,
    promptVersion: PROMPT_VERSION,
    catalogVersion: catalog.version,
    selectionVersion: EVIDENCE_SELECTION_VERSION,
  };
  if (JSON.stringify(entry.versions) !== JSON.stringify(current)) {
    throw new Error(
      `버전이 다릅니다 — 실행 ${JSON.stringify(entry.versions)} · 지금 ${JSON.stringify(current)}. 다시 재고 넣으세요.`,
    );
  }

  const report = JSON.parse(readFileSync(join(runDir, "measure_report.json"), "utf8")) as {
    calls: { key: string; model?: string }[];
  };
  const model = report.calls.find((call) => call.key === key)?.model ?? "unknown";

  const raw: unknown = JSON.parse(readFileSync(join(runDir, entry.expectedResponseFile), "utf8"));
  const review = reviewCandidates(raw, {
    repositoryUrl: entry.repository.url,
    commitSha: entry.repository.commitSha,
    files: entry.files,
    selectableIds: selectableExperienceIds(catalog, entry.roleId),
  });
  if (review.candidates.length === 0) throw new Error("검증을 통과한 후보가 없습니다.");

  const pinned: PinnedResult = {
    repositoryUrl: entry.repository.url,
    commitSha: entry.repository.commitSha,
    treeSha,
    roleId: entry.roleId,
    versions: current,
    source: { runId, model, reviewedBy, note: process.env.NOTE ?? "" },
    candidates: review.candidates,
  };

  const file = JSON.parse(readFileSync(PINNED_FILE, "utf8")) as { results: PinnedResult[] };
  const sameKey = (result: PinnedResult) =>
    result.repositoryUrl === pinned.repositoryUrl && result.roleId === pinned.roleId;
  file.results = [...file.results.filter((result) => !sameKey(result)), pinned];
  writeFileSync(PINNED_FILE, `${JSON.stringify(file, null, 2)}\n`, "utf8");

  console.log(
    `${key}: 후보 ${review.candidates.length}개 고정 · 버림 ${review.rejected.length} · 강등 ${review.downgraded.length} · ${model}`,
  );
});
