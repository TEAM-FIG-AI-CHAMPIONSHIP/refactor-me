import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { importManualResponses } from "./import";
import type { ManualPromptEntry, ManualPromptManifest } from "./manifest";

/**
 * 붙여넣기 없이 도는 부분만 잽니다.
 *
 * export 쪽은 GitHub 를 타서 테스트에 두지 않습니다. 여기서 재는 것은
 * "받은 응답을 어떻게 세는가" 이고, 그건 네트워크와 무관합니다.
 *
 * 정답지 대조는 `django-board` 의 실제 라벨을 씁니다 — 대조 대상이 진짜여야
 * 분류가 맞는지 알 수 있습니다.
 */

function file(
  path: string,
  kind: string,
  lineCount: number,
  outlined = false,
): ManualPromptEntry["files"][number] {
  return {
    path,
    kind,
    lineCount,
    outlined,
    truncated: false,
    content: "x\n".repeat(lineCount),
    sha: `sha-${path}`,
    size: lineCount * 2,
    type: "blob",
  } as ManualPromptEntry["files"][number];
}

function manifestWith(
  files: ManualPromptEntry["files"],
  selectableIds: string[],
): ManualPromptManifest {
  return {
    generatedAt: "2026-09-17T00:00:00.000Z",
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
          promptVersion: 1,
          catalogVersion: 3,
          selectionVersion: 11,
        },
        promptFile: "prompts/django-board__backend.txt",
        expectedResponseFile: "responses/django-board__backend.json",
        selectableIds,
        files,
        chars: { system: 2829, message: 10213 },
      },
    ],
  };
}

function writeResponse(dir: string, body: unknown): void {
  mkdirSync(join(dir, "responses"), { recursive: true });
  writeFileSync(
    join(dir, "responses", "django-board__backend.json"),
    JSON.stringify(body),
    "utf8",
  );
}

describe("importManualResponses", () => {
  const files = [
    file("polls/views.py", "source", 62),
    file("board/urls.py", "source", 36),
    file("polls/admin.py", "source", 4),
  ];
  const selectable = ["http-contract", "domain-layer", "write-tests"];

  it("응답이 아직 없으면 answered=false 로 두고 세지 않는다", () => {
    const dir = mkdtempSync(join(tmpdir(), "manual-import-"));
    const report = importManualResponses(manifestWith(files, selectable), dir);

    expect(report.totals.answered).toBe(0);
    expect(report.totals.expected).toBe(1);
    expect(report.combos[0].answered).toBe(false);
    /* 안 받은 조합이 종류별 표를 흐리면 안 됩니다. */
    expect(report.byKind).toHaveLength(0);
  });

  it("인용된 파일과 안 쓰인 파일을 갈라 센다", () => {
    const dir = mkdtempSync(join(tmpdir(), "manual-import-"));
    writeResponse(dir, {
      candidates: [
        {
          experienceId: "http-contract",
          statement: "라우팅을 짜 봤다",
          evidenceLevel: "strong_signal",
          evidence: [
            { path: "polls/views.py", startLine: 1, endLine: 40, summary: "뷰" },
          ],
          confirmationQuestion: "직접 만드셨나요?",
        },
      ],
    });

    const report = importManualResponses(manifestWith(files, selectable), dir);
    const combo = report.combos[0];

    expect(combo.keptCount).toBe(1);
    expect(combo.files.find((f) => f.path === "polls/views.py")?.citedBy).toBe(1);
    expect(combo.files.find((f) => f.path === "board/urls.py")?.citedBy).toBe(0);
    /* 셋 중 둘이 안 쓰였습니다. */
    expect(combo.uncitedRatio).toBeCloseTo(2 / 3);
    expect(report.byKind).toEqual([
      { kind: "source", sent: 3, cited: 1, citedRatio: 1 / 3, chars: expect.any(Number) },
    ]);
  });

  it("검증이 버린 이유를 이유별로 모은다", () => {
    const dir = mkdtempSync(join(tmpdir(), "manual-import-"));
    writeResponse(dir, {
      candidates: [
        {
          experienceId: "made-up",
          statement: "목록에 없는 id",
          evidenceLevel: "needs_confirmation",
          evidence: [
            { path: "polls/views.py", startLine: 1, endLine: 5, summary: "x" },
          ],
          confirmationQuestion: "?",
        },
        {
          experienceId: "domain-layer",
          statement: "없는 파일",
          evidenceLevel: "needs_confirmation",
          evidence: [
            { path: "nope.py", startLine: 1, endLine: 5, summary: "x" },
          ],
          confirmationQuestion: "?",
        },
        {
          experienceId: "write-tests",
          statement: "줄이 파일 밖",
          evidenceLevel: "needs_confirmation",
          evidence: [
            { path: "polls/admin.py", startLine: 1, endLine: 999, summary: "x" },
          ],
          confirmationQuestion: "?",
        },
      ],
    });

    const report = importManualResponses(manifestWith(files, selectable), dir);

    expect(report.rejectionsByReason).toEqual(
      expect.arrayContaining([
        { reason: "unknown_experience_id", count: 1 },
        { reason: "unknown_path", count: 1 },
        { reason: "line_out_of_range", count: 1 },
      ]),
    );
    expect(report.totals.kept).toBe(0);
    expect(report.totals.rejected).toBe(3);
  });

  it("실제 정답지로 요구사항·허용·미표시를 가른다", () => {
    const dir = mkdtempSync(join(tmpdir(), "manual-import-"));
    writeResponse(dir, { candidates: [] });

    const report = importManualResponses(
      manifestWith(
        [
          /* labels.json 의 django-board 요구사항에 실제로 적힌 파일 */
          file("polls/views.py", "source", 62),
          /* 어디에도 안 적힌 파일 */
          file("board/asgi.py", "source", 16),
        ],
        selectable,
      ),
      dir,
    );

    const classes = Object.fromEntries(
      report.combos[0].files.map((f) => [f.path, f.labelClass]),
    );
    expect(classes["polls/views.py"]).toBe("requirement");
    expect(classes["board/asgi.py"]).toBe("unlisted");
  });

  it("요구사항을 전체·보냄·인용 셋으로 나눠 센다", () => {
    // 셋을 같이 봐야 원인이 갈립니다. django-board 의 요구사항 넷 중
    // views.py 와 board/urls.py 둘만 보내고, 그중 하나만 인용합니다.
    const dir = mkdtempSync(join(tmpdir(), "manual-import-"));
    writeResponse(dir, {
      candidates: [
        {
          experienceId: "http-contract",
          statement: "라우팅을 짜 봤다",
          evidenceLevel: "strong_signal",
          evidence: [
            { path: "board/urls.py", startLine: 1, endLine: 30, summary: "url" },
          ],
          confirmationQuestion: "직접 만드셨나요?",
        },
      ],
    });

    const report = importManualResponses(manifestWith(files, selectable), dir);

    expect(report.combos[0].requirements).toEqual({
      total: 4,
      sent: 2,
      cited: 1,
    });
    expect(report.totals.requirements).toEqual({ total: 4, sent: 2, cited: 1 });
  });

  it("응답이 없어도 보낸 요구사항 수는 센다", () => {
    // 선별기는 응답과 무관하게 이미 일을 끝냈습니다. 붙여넣기가 안 끝났다고
    // 선별 성적까지 0 으로 보이면 안 됩니다.
    const dir = mkdtempSync(join(tmpdir(), "manual-import-"));
    const report = importManualResponses(manifestWith(files, selectable), dir);

    expect(report.combos[0].requirements).toEqual({
      total: 4,
      sent: 2,
      cited: 0,
    });
  });

  it("깨진 JSON 은 조합 하나만 실패로 두고 나머지를 막지 않는다", () => {
    const dir = mkdtempSync(join(tmpdir(), "manual-import-"));
    mkdirSync(join(dir, "responses"), { recursive: true });
    writeFileSync(
      join(dir, "responses", "django-board__backend.json"),
      "{ 이건 JSON 이 아닙니다",
      "utf8",
    );

    const report = importManualResponses(manifestWith(files, selectable), dir);

    expect(report.combos[0].answered).toBe(true);
    expect(report.combos[0].parseError).toBeTruthy();
    expect(report.totals.kept).toBe(0);
  });
});
