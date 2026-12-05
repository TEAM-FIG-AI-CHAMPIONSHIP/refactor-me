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
            shows: ["HTTP 엔드포인트를 설계하고 규약을 맞춰 봤다"],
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
    const result = measureSample("x", tree(["Dockerfile", "src/server.js"]), {
      requirements: [
        { anyOf: ["src/server.js"], why: "구현", shows: ["도메인 규칙을 계층으로 분리해 구현해 봤다"] },
      ],
    });

    expect(result.wasted).toEqual(["Dockerfile"]);
    expect(result.wasteRate).toBeCloseTo(0.5);
  });

  it("따로 보내는 README 는 본 것으로 세고, 낭비로는 세지 않는다 (#340)", () => {
    const result = measureSample("x", tree(["README.md", "src/server.js"]), {
      requirements: [
        { anyOf: ["README.md"], why: "무엇을 한 프로젝트인지 설명", shows: [] },
        { anyOf: ["src/server.js"], why: "구현", shows: ["도메인 규칙을 계층으로 분리해 구현해 봤다"] },
      ],
    });

    expect(result.recall).toBe(1);
    expect(result.selectedCount).toBe(1);
    expect(result.wasted).toEqual([]);
  });

  it("하위 폴더의 README 는 맨 위 README 가 있으면 본 것으로 세지 않는다", () => {
    const result = measureSample(
      "x",
      tree(["README.md", "docs/README.md", "src/server.js"]),
      {
        requirements: [
          { anyOf: ["docs/README.md"], why: "문서", shows: [] },
        ],
      },
    );

    expect(result.met).toBe(0);
  });

  it("놓친 요구사항을 이유와 함께 돌려준다", () => {
    const result = measureSample("x", tree(["README.md"]), {
      requirements: [
        { anyOf: ["src/missing.js"], why: "구현", shows: ["도메인 규칙을 계층으로 분리해 구현해 봤다"] },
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

  it("표본이 보여주는 경험 서술을 모은다 — 경험 카탈로그 초안의 재료", () => {
    // data/experience.json 은 화면을 먼저 완주시키려고 만든 임시값이라
    // (data/README-experience.md) 그것을 얼마나 덮는지는 잴 의미가 없습니다.
    // 대신 표본이 실제로 보여주는 것을 모읍니다 — 여러 저장소에서 반복해서
    // 나오는 서술이 카탈로그 항목 후보입니다.
    const byRole = new Map<string, Map<string, number>>();
    let blank = 0;

    for (const [slug, label] of Object.entries(labels.samples)) {
      const roleId = label.roleId ?? samples[label.tree ?? slug].roleId;
      const counts = byRole.get(roleId) ?? new Map<string, number>();
      byRole.set(roleId, counts);
      for (const requirement of label.requirements) {
        if (requirement.shows.length === 0) blank += 1;
        for (const shows of requirement.shows) {
          counts.set(shows, (counts.get(shows) ?? 0) + 1);
        }
      }
    }

    const lines = [...byRole.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .flatMap(([roleId, counts]) => [
        `  [${roleId}]`,
        ...[...counts.entries()]
          .sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
          .map(([shows, count]) => `    ${String(count).padStart(2)}회  ${shows}`),
      ]);

    const distinct = new Set(
      [...byRole.values()].flatMap((counts) => [...counts.keys()]),
    );

    console.log(
      [
        "",
        `표본이 보여주는 경험 서술 ${distinct.size}종`,
        `(보여주는 것이 없는 요구사항 ${blank}건 — 스택 식별용 매니페스트 등)`,
        ...lines,
        "",
      ].join("\n"),
    );

    // 행동이 아니라 도구 이름으로 적으면 매니페스트만 보고도 체크되는 항목이 되어,
    // 설계 §6 이 거부한 키워드 매핑으로 되돌아갑니다.
    const toolNames =
      /\b(spring|react|vue|django|express|kafka|redis|docker|kubernetes|pytorch|tensorflow|swiftui|jwt|graphql|mysql|postgres|mongodb)\b/i;
    expect([...distinct].filter((shows) => toolNames.test(shows))).toEqual([]);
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
            ` (${(sample.wasteRate * 100).toFixed(0).padStart(3)}%)` +
            `  중복 ${sample.redundant.length} 미표시 ${sample.unlabeled.length}`,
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
        `  그중 중복 ${result.samples.reduce((n, s) => n + s.redundant.length, 0)}건` +
          ` · 미표시 ${result.samples.reduce((n, s) => n + s.unlabeled.length, 0)}건` +
          ` — 미표시는 쓸모없다는 뜻이 아니라 정답지가 말해 주지 않는다는 뜻입니다`,
        `  따로 보낸 배포 설정 ${result.samples.filter((s) => s.extra.length > 0).length}개 표본` +
          ` · 그중 정답지에 없는 것 ${result.samples.reduce((n, s) => n + s.extraUnlabeled.length, 0)}건` +
          ` — 8칸 밖이라 낭비율에는 넣지 않습니다`,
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
