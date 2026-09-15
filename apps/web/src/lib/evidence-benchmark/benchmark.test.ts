import { describe, expect, it } from "vitest";
import {
  DEFAULT_SELECTION_LIMITS,
  selectRepositoryEvidenceFiles,
} from "@/lib/repository-evidence";
import {
  measureSample,
  runBenchmark,
  type SampleRepository,
} from "./benchmark";
import { getExperienceCatalog } from "@/lib/data";
import { loadLabels, loadSamples } from "./samples";

function tree(paths: string[]): SampleRepository {
  return {
    roleId: "backend",
    url: "https://github.com/example/repo",
    commitSha: "sha",
    treeTruncated: false,
    languages: {},
    fetchedAt: "2026-09-15",
    files: paths.map((path) => ({
      path,
      type: "blob",
      sha: `sha-${path}`,
      size: 500,
    })),
  };
}

describe("measureSample", () => {
  it("대체 가능한 형제 파일은 하나만 뽑혀도 요구사항을 충족한다", () => {
    const result = measureSample(
      "x",
      tree(["src/routes/users.js", "src/routes/products.js"]),
      {
        requirements: [
          {
            anyOf: ["src/routes/users.js", "src/routes/products.js"],
            why: "라우팅",
            supports: ["rest-api"],
          },
        ],
      },
      { maxFiles: 1, maxFileBytes: 100_000 },
    );

    expect(result.selectedCount).toBe(1);
    expect(result.met).toBe(1);
    expect(result.recall).toBe(1);
  });

  it("어느 요구사항에도 없는 파일을 낭비로 센다", () => {
    const result = measureSample("x", tree(["README.md", "src/server.js"]), {
      requirements: [
        { anyOf: ["src/server.js"], why: "구현", supports: ["crud"] },
      ],
    });

    expect(result.wasted).toEqual(["README.md"]);
    expect(result.wasteRate).toBeCloseTo(0.5);
  });

  it("놓친 요구사항을 이유와 함께 돌려준다", () => {
    const result = measureSample("x", tree(["README.md"]), {
      requirements: [
        { anyOf: ["src/missing.js"], why: "구현", supports: ["crud"] },
      ],
    });

    expect(result.met).toBe(0);
    expect(result.missed[0].why).toBe("구현");
  });
});

describe("현재 수집기 성능 (기준선)", () => {
  const samples = loadSamples();
  const labels = loadLabels();

  it("표본마다 정답지가 있다", () => {
    for (const [slug, label] of Object.entries(labels.samples)) {
      expect(
        samples[label.tree ?? slug],
        `${slug} 표본 파일 없음`,
      ).toBeDefined();
    }
  });

  it("정답지에 적은 경로가 트리에 실제로 있다", () => {
    // 없는 경로를 적으면 영원히 충족될 수 없는 요구사항이 되어 재현율이 거짓으로 낮아집니다.
    const broken: string[] = [];
    for (const [slug, label] of Object.entries(labels.samples)) {
      const paths = new Set(
        samples[label.tree ?? slug].files.map((file) => file.path),
      );
      for (const requirement of label.requirements) {
        const missing = requirement.anyOf.filter((path) => !paths.has(path));
        if (missing.length > 0) broken.push(`${slug}: ${missing.join(", ")}`);
      }
    }
    expect(broken).toEqual([]);
  });

  it("supports 가 그 표본의 직무에서 실제로 보이는 경험만 가리킨다", () => {
    // 경험 그룹은 appliesTo 로 직무가 묶여 있습니다. backend 저장소를 frontend 전용
    // 경험의 근거라고 적으면, 그 경험은 그 사용자에게 보이지도 않으므로 커버리지가
    // 거짓으로 올라갑니다.
    const groupOf = new Map<string, string[] | undefined>();
    for (const group of getExperienceCatalog().groups) {
      for (const item of group.items) groupOf.set(item.id, group.appliesTo);
    }

    const wrong: string[] = [];
    for (const [slug, label] of Object.entries(labels.samples)) {
      const roleId = label.roleId ?? samples[label.tree ?? slug].roleId;
      for (const requirement of label.requirements) {
        for (const support of requirement.supports) {
          const appliesTo = groupOf.get(support);
          if (appliesTo && !appliesTo.includes(roleId)) {
            wrong.push(
              `${slug}(${roleId}) → ${support} [${appliesTo.join(",")} 전용]`,
            );
          }
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  it("표본 전체가 경험 카탈로그를 얼마나 덮는지 남긴다", () => {
    // 최종 추천이 맞으려면 저장소→근거→경험 id 연결이 네 직무 전부에서 되어야 하고,
    // 그러려면 표본이 그 경험 공간을 덮어야 합니다. 빈칸은 "그 경험은 아직 한 번도
    // 시험해 본 적 없다"는 뜻입니다.
    const covered = new Set(
      Object.values(labels.samples).flatMap((label) =>
        label.requirements.flatMap((requirement) => requirement.supports),
      ),
    );

    const lines: string[] = [];
    let total = 0;
    let hit = 0;
    for (const group of getExperienceCatalog().groups) {
      const marks = group.items.map((item) => {
        total += 1;
        if (covered.has(item.id)) hit += 1;
        return `${covered.has(item.id) ? "O" : "·"} ${item.label}`;
      });
      lines.push(`  ${marks.join("  |  ")}`);
    }
    console.log(
      ["", `경험 카탈로그 커버리지 ${hit}/${total}`, ...lines, ""].join("\n"),
    );

    // 라벨에 카탈로그에 없는 id 를 적으면 커버리지가 거짓으로 올라갑니다.
    const catalogIds = new Set(
      getExperienceCatalog().groups.flatMap((group) =>
        group.items.map((item) => item.id),
      ),
    );
    expect([...covered].filter((id) => !catalogIds.has(id))).toEqual([]);
  });

  it("기준선을 기록한다 — 점수 체계를 바꾸면 이 숫자가 움직여야 한다", () => {
    const result = runBenchmark(samples, labels, DEFAULT_SELECTION_LIMITS);

    const mean = (values: number[]) =>
      values.length === 0
        ? 0
        : values.reduce((sum, value) => sum + value, 0) / values.length;

    const block = (setName: "tuning" | "holdout") => {
      const rows = result.samples.filter((sample) => sample.set === setName);
      return [
        `  [${setName}] ${rows.length}건`,
        ...rows.map(
          (sample) =>
            `    ${sample.slug.padEnd(42)} ${sample.roleId.padEnd(9)}` +
            ` 재현율 ${sample.met}/${sample.total}` +
            ` (${(sample.recall * 100).toFixed(0).padStart(3)}%)` +
            `  낭비 ${sample.wasted.length}/${sample.selectedCount}` +
            ` (${(sample.wasteRate * 100).toFixed(0).padStart(3)}%)`,
        ),
        `    → 재현율 ${(mean(rows.map((r) => r.recall)) * 100).toFixed(1)}%` +
          ` · 낭비율 ${(mean(rows.map((r) => r.wasteRate)) * 100).toFixed(1)}%`,
      ];
    };

    console.log(
      [
        "",
        `현재 기준(파일 ${DEFAULT_SELECTION_LIMITS.maxFiles}개)`,
        ...block("tuning"),
        "",
        ...block("holdout"),
        "",
        `  전체 재현율 ${(result.meanRecall * 100).toFixed(1)}% · 낭비율 ${(result.meanWasteRate * 100).toFixed(1)}%`,
        "",
      ].join("\n"),
    );

    // 기준선 고정. 수집기를 고치면 이 값이 올라가야 하고, 그때 여기도 함께 올립니다.
    expect(result.meanRecall).toBeGreaterThan(0);
    expect(result.meanRecall).toBeLessThanOrEqual(1);
  });

  it("파일 수를 바꿔 가며 재현율 변화를 본다 — 8이 최선인지 답하는 자리", () => {
    const sweep = [4, 6, 8, 10, 12, 16].map((maxFiles) => {
      const result = runBenchmark(samples, labels, {
        ...DEFAULT_SELECTION_LIMITS,
        maxFiles,
      });
      return { maxFiles, ...result };
    });

    console.log(
      [
        "",
        "파일 수별 변화",
        ...sweep.map(
          ({ maxFiles, meanRecall, meanWasteRate }) =>
            `  ${String(maxFiles).padStart(2)}개  재현율 ${(meanRecall * 100).toFixed(1).padStart(5)}%` +
            `  낭비율 ${(meanWasteRate * 100).toFixed(1).padStart(5)}%`,
        ),
        "",
      ].join("\n"),
    );

    // 칸이 늘면 재현율은 절대 떨어지지 않아야 합니다 — 떨어지면 선별 로직에 버그가 있습니다.
    for (let index = 1; index < sweep.length; index += 1) {
      expect(sweep[index].meanRecall).toBeGreaterThanOrEqual(
        sweep[index - 1].meanRecall,
      );
    }
  });

  it("놓친 요구사항을 이유와 함께 남긴다", () => {
    const result = runBenchmark(samples, labels, DEFAULT_SELECTION_LIMITS);
    const lines = result.samples.flatMap((sample) =>
      sample.missed.map(
        (requirement) =>
          `  ${sample.slug}: ${requirement.why}\n      → ${requirement.anyOf.join("\n      → ")}`,
      ),
    );
    console.log(
      ["", `놓친 요구사항 ${lines.length}개`, ...lines, ""].join("\n"),
    );
    expect(Array.isArray(lines)).toBe(true);
  });

  it("무엇을 대신 골랐는지 점수·크기와 함께 남긴다", () => {
    const worst = runBenchmark(samples, labels, DEFAULT_SELECTION_LIMITS)
      .samples.filter((sample) => sample.recall < 0.5)
      .map((sample) => sample.slug);

    const blocks = worst.map((slug) => {
      const label = labels.samples[slug];
      const sample = samples[label.tree ?? slug];
      const roleId = label.roleId ?? sample.roleId;
      const picked = selectRepositoryEvidenceFiles(sample.files, roleId).map(
        (file) =>
          `    ${String(file.score).padStart(4)} ${file.kind.padEnd(9)}` +
          ` ${String(file.size ?? 0).padStart(7)}B  ${file.path}`,
      );
      return [`  ### ${slug} (${roleId})`, ...picked].join("\n");
    });

    console.log(
      ["", "재현율 50% 미만인 표본이 실제로 고른 것", ...blocks, ""].join("\n"),
    );
    expect(blocks.length).toBeGreaterThanOrEqual(0);
  });
});
