import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { ManualPromptEntry, ManualPromptManifest } from "./manifest";
import {
  findRepDirectories,
  measureVariance,
  renderVarianceReport,
} from "./variance";

/**
 * 재려는 것은 모델의 성적이 아니라 **자의 눈금**입니다. 그래서 여기서 확인할 것은
 * "회차마다 다른 답이 들어왔을 때 그 폭을 제대로 세는가" 하나입니다.
 */

function file(path: string, lineCount: number): ManualPromptEntry["files"][number] {
  return {
    path,
    kind: "source",
    lineCount,
    outlined: false,
    truncated: false,
    content: "x\n".repeat(lineCount),
    sha: `sha-${path}`,
    size: lineCount * 2,
    type: "blob",
  } as ManualPromptEntry["files"][number];
}

const manifest: ManualPromptManifest = {
  generatedAt: "2026-09-18T00:00:00.000Z",
  labelVersion: 5,
  entries: [
    {
      key: "django-board__backend",
      slug: "django-board",
      roleId: "backend",
      why: "테스트",
      repository: {
        url: "https://github.com/example/django-board",
        commitSha: "abc123",
      },
      versions: {
        analysisVersion: 1,
        promptVersion: 2,
        catalogVersion: 3,
        selectionVersion: 12,
      },
      promptFile: "prompts/django-board__backend.txt",
      expectedResponseFile: "responses/django-board__backend.json",
      selectableIds: ["http-contract", "data-model"],
      files: [file("polls/views.py", 62), file("polls/models.py", 20)],
      chars: { system: 3634, message: 9694 },
    },
  ],
} as ManualPromptManifest;

function writeRep(root: string, rep: string, citedPaths: string[]): void {
  mkdirSync(join(root, rep, "responses"), { recursive: true });
  writeFileSync(
    join(root, rep, "responses", "django-board__backend.json"),
    JSON.stringify({
      candidates: citedPaths.map((path, index) => ({
        experienceId: index === 0 ? "http-contract" : "data-model",
        statement: "무언가를 만들어 봤다",
        evidenceLevel: "strong_signal",
        evidence: [{ path, startLine: 1, endLine: 5, summary: "근거" }],
        confirmationQuestion: "직접 만드셨나요?",
      })),
    }),
    "utf8",
  );
}

describe("measureVariance", () => {
  it("회차마다 인용이 달라지면 그 폭을 센다", () => {
    const root = mkdtempSync(join(tmpdir(), "manual-variance-"));
    writeRep(root, "rep1", ["polls/views.py"]);
    writeRep(root, "rep2", ["polls/views.py", "polls/models.py"]);
    writeRep(root, "rep3", []);

    const report = measureVariance(manifest, root, ["rep1", "rep2", "rep3"]);

    expect(report.combos[0].cited).toEqual([1, 2, 0]);
    expect(report.combos[0].citedSpread).toBe(2);
    expect(report.totals.citedSpread).toBe(2);
  });

  it("보낸 요구사항 수는 회차와 무관하다", () => {
    // 선별기는 결정적입니다. 여기가 회차마다 달라지면 프롬프트를 다시 만든
    // 것이라 비교 자체가 성립하지 않습니다.
    const root = mkdtempSync(join(tmpdir(), "manual-variance-"));
    writeRep(root, "rep1", ["polls/views.py"]);
    writeRep(root, "rep2", []);

    const report = measureVariance(manifest, root, ["rep1", "rep2"]);

    expect(report.combos[0].sent).toBe(2);
    expect(report.combos[0].total).toBe(4);
  });

  it("조합끼리 상쇄돼 합계 폭이 0 이어도 흔들림을 숨기지 않는다", () => {
    // 5회차에서 실제로 나온 모양입니다. 한 조합이 올라간 만큼 다른 조합이
    // 내려가 합계가 그대로였습니다. 그걸 "안 흔들린다" 로 읽으면 다음 회차에서
    // 2~3건 차이를 효과라고 쓰게 됩니다.
    const two: ManualPromptManifest = {
      ...manifest,
      entries: [
        manifest.entries[0],
        { ...manifest.entries[0], key: "other__backend" },
      ],
    } as ManualPromptManifest;
    const root = mkdtempSync(join(tmpdir(), "manual-variance-"));
    for (const rep of ["rep1", "rep2"]) mkdirSync(join(root, rep, "responses"), { recursive: true });
    // 첫 조합은 1 → 2, 둘째는 2 → 1. 합계는 3 으로 같습니다.
    writeRep(root, "rep1", ["polls/views.py"]);
    writeRep(root, "rep2", ["polls/views.py", "polls/models.py"]);
    writeFileSync(
      join(root, "rep1", "responses", "django-board__backend.json"),
      readFileSync(join(root, "rep2", "responses", "django-board__backend.json"), "utf8"),
      "utf8",
    );

    const report = measureVariance(two, root, ["rep1", "rep2"]);

    expect(report.totals.comboSpreadSum).toBeGreaterThanOrEqual(
      report.totals.citedSpread,
    );
    expect(renderVarianceReport(report)).toContain("조합별 폭을 더하면");
  });

  it("전부 같으면 폭이 0 이다", () => {
    const root = mkdtempSync(join(tmpdir(), "manual-variance-"));
    writeRep(root, "rep1", ["polls/views.py"]);
    writeRep(root, "rep2", ["polls/views.py"]);

    const report = measureVariance(manifest, root, ["rep1", "rep2"]);

    expect(report.totals.citedSpread).toBe(0);
    expect(renderVarianceReport(report)).toContain("더하면 0건입니다");
  });
});

describe("findRepDirectories", () => {
  it("없는 폴더는 빈 목록으로 둔다", () => {
    expect(findRepDirectories(join(tmpdir(), "없는-폴더-12345"))).toEqual([]);
  });

  it("폴더만 이름순으로 모은다", () => {
    const root = mkdtempSync(join(tmpdir(), "manual-variance-"));
    mkdirSync(join(root, "rep2"));
    mkdirSync(join(root, "rep1"));
    writeFileSync(join(root, "메모.txt"), "폴더가 아닙니다", "utf8");

    expect(findRepDirectories(root)).toEqual(["rep1", "rep2"]);
  });
});
