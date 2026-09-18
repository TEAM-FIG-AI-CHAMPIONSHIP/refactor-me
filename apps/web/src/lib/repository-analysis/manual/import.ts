import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { loadLabels } from "@/lib/evidence-benchmark/samples";
import type { SampleLabels } from "@/lib/evidence-benchmark/benchmark";
import { reviewCandidates, type RejectedCandidate } from "../candidates";
import type { ManualPromptEntry, ManualPromptManifest } from "./manifest";

/**
 * 붙여넣어 받은 응답을 **라우트와 같은 검증기로** 거르고, 무엇이 남고
 * 무엇이 버려졌는지 셉니다.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 이 자가 답하려는 질문은 셋입니다.
 *
 *   1. 검증에서 무엇이 얼마나 버려지는가 — 이유별 건수
 *   2. 실제로 인용된 파일은 무엇인가 — 정답지와 대조
 *   3. **한 번도 인용되지 않는 종류가 있는가** — 있으면 그 종류의 할당량은
 *      그냥 낭비된 토큰입니다 (#98 1번의 재조정 근거)
 *
 * 3번이 이 실험의 값어치입니다. `npm run bench:evidence` 는 "사람이 보기에
 * 봐야 할 파일이 뽑혔나" 까지만 재고, 그 파일을 **모델이 실제로 쓰는지**는
 * 돌려 봐야만 알 수 있습니다. `docs/repository-evidence.md` 가 "이 자가 재는
 * 것은 두 단계 중 첫 번째뿐" 이라고 적어 둔 그 두 번째입니다.
 *
 * GitHub 도 Claude 도 부르지 않습니다. manifest 가 보낸 것을 통째로 들고
 * 있어서, 며칠 뒤에 돌려도 같은 답이 나옵니다.
 * ─────────────────────────────────────────────────────────────────────────
 */

/** 인용된 파일이 정답지에서 어느 자리였는지. */
export type CitationClass = "requirement" | "alsoFine" | "unlisted";

export type FileOutcome = {
  path: string;
  kind: string;
  chars: number;
  /** 이 파일을 인용한 후보 수. 0 이면 보내 놓고 안 쓴 것입니다. */
  citedBy: number;
  labelClass: CitationClass;
};

export type ComboReport = {
  key: string;
  slug: string;
  roleId: string;
  why: string;
  /** 응답 파일이 아직 없으면 false — 붙여넣기가 안 끝난 것입니다. */
  answered: boolean;
  parseError?: string;
  keptCount: number;
  rejected: RejectedCandidate[];
  downgraded: string[];
  /** 보낸 파일 하나하나가 실제로 쓰였는지. */
  files: FileOutcome[];
  /** 보낸 파일 중 한 번도 인용되지 않은 비율. */
  uncitedRatio: number;
  /**
   * 정답지 요구사항이 두 단계를 어떻게 통과했는지.
   *
   * 셋을 같이 봐야 원인이 갈립니다. `sent` 가 `total` 보다 한참 작으면 선별기
   * 문제이고, `cited` 가 `sent` 보다 한참 작으면 보낸 형태나 프롬프트 문제입니다.
   * 손으로 세면 회차마다 세는 방식이 달라지므로 여기서 한 번만 셉니다.
   */
  requirements: {
    /** 이 저장소의 요구사항 수. */
    total: number;
    /** 그중 예산 안에 들어와 실제로 보내진 것. */
    sent: number;
    /** 그중 모델이 실제로 인용한 것. */
    cited: number;
  };
};

export type KindRollup = {
  kind: string;
  sent: number;
  cited: number;
  /** 보낸 것 중 인용된 비율. 낮을수록 그 종류의 할당량이 의심스럽습니다. */
  citedRatio: number;
  chars: number;
};

export type ImportReport = {
  labelVersion: number;
  combos: ComboReport[];
  /** 종류별 합계 — #98 1번의 할당량을 다시 볼 때 보는 표입니다. */
  byKind: KindRollup[];
  rejectionsByReason: Array<{ reason: string; count: number }>;
  totals: {
    answered: number;
    expected: number;
    kept: number;
    rejected: number;
    downgraded: number;
    /** 조합별 `requirements` 를 합친 것. 회차 기록의 "판정 재현율" 이 이 값입니다. */
    requirements: { total: number; sent: number; cited: number };
  };
};

function classify(path: string, label: SampleLabels | undefined): CitationClass {
  if (!label) return "unlisted";
  for (const requirement of label.requirements) {
    if (requirement.anyOf.includes(path)) return "requirement";
  }
  return label.alsoFine?.includes(path) ? "alsoFine" : "unlisted";
}

/**
 * 요구사항 묶음(`anyOf`) 하나를 한 건으로 셉니다 — 그 묶음의 파일 중 하나만
 * 있으면 충족입니다. `evidence-benchmark` 가 선별 재현율을 세는 방식과 같습니다.
 */
function countRequirements(
  label: SampleLabels | undefined,
  sent: ReadonlySet<string>,
  cited: ReadonlySet<string>,
): ComboReport["requirements"] {
  const groups = label?.requirements ?? [];
  return {
    total: groups.length,
    sent: groups.filter((group) => group.anyOf.some((path) => sent.has(path)))
      .length,
    cited: groups.filter((group) => group.anyOf.some((path) => cited.has(path)))
      .length,
  };
}

function reviewOne(
  entry: ManualPromptEntry,
  outputDir: string,
  labels: Record<string, SampleLabels>,
): ComboReport {
  const label = labels[entry.slug];
  const sentPaths = new Set(entry.files.map((file) => file.path));
  const base = {
    key: entry.key,
    slug: entry.slug,
    roleId: entry.roleId,
    why: entry.why,
    downgraded: [] as string[],
    rejected: [] as RejectedCandidate[],
    keptCount: 0,
  };

  const emptyFiles = (): FileOutcome[] =>
    entry.files.map((file) => ({
      path: file.path,
      kind: file.kind,
      chars: file.content.length,
      citedBy: 0,
      labelClass: classify(file.path, label),
    }));

  const noCitations = () =>
    countRequirements(label, sentPaths, new Set<string>());

  const responsePath = join(outputDir, entry.expectedResponseFile);
  if (!existsSync(responsePath)) {
    return {
      ...base,
      answered: false,
      files: emptyFiles(),
      uncitedRatio: 1,
      requirements: noCitations(),
    };
  }

  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(responsePath, "utf8"));
  } catch (error) {
    return {
      ...base,
      answered: true,
      parseError: error instanceof Error ? error.message : String(error),
      files: emptyFiles(),
      uncitedRatio: 1,
      requirements: noCitations(),
    };
  }

  /* 라우트가 쓰는 검증기 그대로입니다. 여기서만 무르게 굴면 실험이
     제품보다 관대해져, 통과한 후보가 제품에서 또 걸립니다. */
  const review = reviewCandidates(raw, {
    repositoryUrl: entry.repository.url,
    commitSha: entry.repository.commitSha,
    files: entry.files,
    selectableIds: new Set(entry.selectableIds),
  });

  const citations = new Map<string, number>();
  for (const candidate of review.candidates) {
    for (const evidence of candidate.evidence) {
      citations.set(evidence.path, (citations.get(evidence.path) ?? 0) + 1);
    }
  }

  const files: FileOutcome[] = entry.files.map((file) => ({
    path: file.path,
    kind: file.kind,
    chars: file.content.length,
    citedBy: citations.get(file.path) ?? 0,
    labelClass: classify(file.path, label),
  }));

  const uncited = files.filter((file) => file.citedBy === 0).length;

  return {
    ...base,
    answered: true,
    keptCount: review.candidates.length,
    rejected: review.rejected,
    downgraded: review.downgraded,
    files,
    uncitedRatio: files.length === 0 ? 1 : uncited / files.length,
    requirements: countRequirements(label, sentPaths, new Set(citations.keys())),
  };
}

export function importManualResponses(
  manifest: ManualPromptManifest,
  outputDir: string,
): ImportReport {
  const labels = loadLabels();
  const combos = manifest.entries.map((entry) =>
    reviewOne(entry, outputDir, labels.samples),
  );

  const kinds = new Map<string, KindRollup>();
  for (const combo of combos) {
    if (!combo.answered) continue;
    for (const file of combo.files) {
      const row = kinds.get(file.kind) ?? {
        kind: file.kind,
        sent: 0,
        cited: 0,
        citedRatio: 0,
        chars: 0,
      };
      row.sent += 1;
      row.chars += file.chars;
      if (file.citedBy > 0) row.cited += 1;
      kinds.set(file.kind, row);
    }
  }
  const byKind = [...kinds.values()]
    .map((row) => ({
      ...row,
      citedRatio: row.sent === 0 ? 0 : row.cited / row.sent,
    }))
    .sort((a, b) => a.citedRatio - b.citedRatio);

  const reasons = new Map<string, number>();
  for (const combo of combos) {
    for (const rejection of combo.rejected) {
      reasons.set(rejection.reason, (reasons.get(rejection.reason) ?? 0) + 1);
    }
  }

  return {
    labelVersion: labels.labelVersion,
    combos,
    byKind,
    rejectionsByReason: [...reasons.entries()]
      .map(([reason, count]) => ({ reason, count }))
      .sort((a, b) => b.count - a.count),
    totals: {
      answered: combos.filter((combo) => combo.answered).length,
      expected: combos.length,
      kept: combos.reduce((sum, combo) => sum + combo.keptCount, 0),
      rejected: combos.reduce((sum, combo) => sum + combo.rejected.length, 0),
      downgraded: combos.reduce((sum, combo) => sum + combo.downgraded.length, 0),
      requirements: {
        total: combos.reduce((sum, combo) => sum + combo.requirements.total, 0),
        sent: combos.reduce((sum, combo) => sum + combo.requirements.sent, 0),
        cited: combos.reduce((sum, combo) => sum + combo.requirements.cited, 0),
      },
    },
  };
}

export function loadManifest(outputDir: string): ManualPromptManifest {
  const path = join(outputDir, "prompt_manifest.json");
  if (!existsSync(path)) {
    throw new Error(
      `manifest 가 없습니다: ${path}\n먼저 npm run analysis:export 를 돌리세요.`,
    );
  }
  return JSON.parse(readFileSync(path, "utf8")) as ManualPromptManifest;
}
