import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { collectRepositoryEvidence } from "@/lib/github-repository";
import { getExperienceCatalog } from "@/lib/data";
import { selectableExperienceIds } from "@/lib/experience-prompt";
import { buildRequest } from "../client";
import { ANALYSIS_VERSION, PROMPT_VERSION } from "../types";
import type { AnalysisVersions } from "../types";
import { loadLabels, loadSamples } from "@/lib/evidence-benchmark/samples";
import { MANUAL_SAMPLES, type ManualSample } from "./samples";
import type { ManualPromptEntry, ManualPromptManifest } from "./manifest";

/**
 * 붙여넣을 프롬프트를 만듭니다. **Claude 는 부르지 않습니다.**
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 우회가 성립하는 이유는 `buildRequest()` 가 아무것도 부르지 않고
 * `{ system, message }` 문자열만 뱉기 때문입니다. 그 사이의 호출만 사람이
 * claude.ai 에서 대신하면, 앞뒤(프롬프트 조립·응답 검증)는 라우트가 쓰는
 * 것과 **같은 코드**가 그대로 돕니다.
 *
 * 그래서 이 스크립트는 프롬프트를 새로 짜지 않습니다. 새로 짜면 실험이
 * 재는 것이 제품이 쓰는 것과 달라져, 나온 숫자를 제품에 못 씁니다.
 *
 * GitHub 는 부릅니다(무료). 벤치마크 표본은 파일 트리만 받아 두고 **본문이
 * 없어서**(`fetch-samples.sh` 가 `git ls-tree` 로 메타데이터만 저장합니다)
 * 프롬프트를 만들 수 없습니다. 본문은 받아 와야 합니다.
 * ─────────────────────────────────────────────────────────────────────────
 */

export type ExportOptions = {
  /** `data/work/repository_analysis/manual_prompts` 의 절대 경로. */
  outputDir: string;
  /** 비우면 `MANUAL_SAMPLES` 전부. 슬러그로 좁힐 수 있습니다. */
  only?: readonly string[];
  /** 표본 목록. 비우면 `MANUAL_SAMPLES`. */
  samples?: readonly ManualSample[];
};

export type ExportResult = {
  manifest: ManualPromptManifest;
  /** 돌리지 못한 표본. 하나가 막혀도 나머지는 계속 만듭니다. */
  failures: Array<{ slug: string; message: string }>;
};

function entryKey(sample: ManualSample): string {
  return `${sample.slug}__${sample.roleId}`;
}

/**
 * 표본 슬러그를 실제 저장소 URL 로 바꿉니다.
 *
 * `labels.json` 은 URL 을 들고 있지 않고 트리 파일을 가리키기만 하므로,
 * 트리 쪽에서 가져옵니다. 같은 모노레포를 직무별로 여러 번 재는 표본이
 * 있어서(`chongchong-backend`·`chongchong-frontend` 는 트리가 하나입니다)
 * 슬러그와 트리 이름이 다를 수 있습니다.
 */
function repositoryUrlFor(sample: ManualSample): string {
  if (sample.url) return sample.url;
  const slug = sample.slug;
  const labels = loadLabels();
  const label = labels.samples[slug];
  if (!label) throw new Error(`정답지에 없는 표본입니다: ${slug}`);
  const trees = loadSamples();
  const tree = trees[label.tree ?? slug];
  if (!tree) throw new Error(`트리 파일이 없습니다: ${label.tree ?? slug}`);
  return tree.url;
}

export async function exportManualPrompts(
  options: ExportOptions,
): Promise<ExportResult> {
  const pool = options.samples ?? MANUAL_SAMPLES;
  const wanted = options.only?.length
    ? pool.filter((sample) => options.only!.includes(sample.slug))
    : pool;

  const catalog = getExperienceCatalog();
  const entries: ManualPromptEntry[] = [];
  const failures: ExportResult["failures"] = [];

  for (const sample of wanted) {
    try {
      const url = repositoryUrlFor(sample);
      const bundle = await collectRepositoryEvidence(url, sample.roleId);
      if (bundle.files.length === 0) {
        throw new Error("선별된 파일이 없습니다 (no_usable_evidence)");
      }

      const selectableIds = selectableExperienceIds(catalog, sample.roleId);
      if (selectableIds.size === 0) {
        throw new Error(`고를 수 있는 경험이 없는 직무입니다: ${sample.roleId}`);
      }

      const repository = {
        url: bundle.repository.url,
        commitSha: bundle.repository.commitSha,
        treeSha: bundle.repository.treeSha,
      };
      const versions: AnalysisVersions = {
        analysisVersion: ANALYSIS_VERSION,
        promptVersion: PROMPT_VERSION,
        catalogVersion: catalog.version,
        selectionVersion: bundle.selectionVersion,
      };

      /* 라우트와 같은 함수입니다. 실험이 제품과 다른 프롬프트를 재면
         나온 숫자를 제품에 쓸 수 없습니다. */
      const { system, message } = buildRequest({
        catalog,
        roleId: sample.roleId,
        repository,
        files: bundle.files,
        description: bundle.description,
      });

      const key = entryKey(sample);
      const promptFile = join("prompts", `${key}.txt`);
      const responseFile = join("responses", `${key}.json`);

      writeFileSync(
        join(options.outputDir, promptFile),
        renderPromptFile(key, system, message),
        "utf8",
      );

      entries.push({
        key,
        slug: sample.slug,
        roleId: sample.roleId,
        why: sample.why,
        repository,
        versions,
        promptFile,
        expectedResponseFile: responseFile,
        selectableIds: [...selectableIds].sort(),
        files: bundle.files,
        chars: { system: system.length, message: message.length },
      });
    } catch (error) {
      failures.push({
        slug: sample.slug,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  const manifest: ManualPromptManifest = {
    generatedAt: new Date().toISOString(),
    labelVersion: loadLabels().labelVersion,
    entries,
  };
  writeFileSync(
    join(options.outputDir, "prompt_manifest.json"),
    `${JSON.stringify(manifest, null, 2)}\n`,
    "utf8",
  );

  return { manifest, failures };
}

/**
 * 붙여넣을 한 덩어리로 만듭니다.
 *
 * API 는 system 과 message 를 갈라 보내지만 채팅 UI 에는 그 자리가 없습니다.
 * 이어 붙이되 **경계를 눈에 보이게** 둡니다 — 캐시가 먹는 고정부가 어디까지인지
 * 사람이 확인할 수 있어야 하고, 나중에 실제 호출과 결과가 다를 때 "붙이는
 * 방식이 달라서인지" 를 먼저 지울 수 있어야 합니다.
 */
export function renderPromptFile(
  key: string,
  system: string,
  message: string,
): string {
  return [
    `# ${key}`,
    "#",
    "# 아래 전체를 claude.ai 새 대화 하나에 그대로 붙여넣습니다.",
    "# 한 대화에 두 개를 이어서 묻지 않습니다 — 앞의 답을 보고 패턴을",
    "# 재생산하는 일이 실제로 있었습니다 (#144).",
    "#",
    "# 나온 JSON 객체만 responses/ 아래 같은 이름 .json 으로 저장합니다.",
    "",
    "----- 여기부터 붙여넣기 -----",
    "",
    system,
    "",
    "---",
    "",
    message,
    "",
    "----- 여기까지 -----",
    "",
  ].join("\n");
}

/** 프롬프트와 응답이 들어갈 자리를 미리 만듭니다. */
export function prepareOutputDir(outputDir: string): void {
  for (const sub of ["prompts", "responses"]) {
    mkdirSync(join(outputDir, sub), { recursive: true });
  }
  mkdirSync(dirname(join(outputDir, "prompt_manifest.json")), {
    recursive: true,
  });
}
