import { describe, expect, it } from "vitest";
import {
  detectSubProjects,
  evidenceExclusionReason,
  outlineContent,
  maskPotentialSecrets,
  prepareEvidenceFiles,
  rankEvidenceFile,
  selectRepositoryEvidenceFiles,
  type RepositoryTextFile,
  type RepositoryTreeFile,
  type SelectedEvidenceFile,
} from "./repository-evidence";

function treeFile(path: string, size = 100): RepositoryTreeFile {
  return { path, size, sha: `sha-${path}`, type: "blob" };
}

function textFile(
  path: string,
  content: string,
  kind: SelectedEvidenceFile["kind"],
): RepositoryTextFile {
  return {
    ...treeFile(path, Buffer.byteLength(content)),
    content,
    kind,
    score: 50,
  };
}

describe("rankEvidenceFile", () => {
  it.each([
    "node_modules/lib/index.ts",
    "dist/server.js",
    "coverage/report.json",
    "package-lock.json",
    "public/logo.png",
    ".env.production",
    "certificates/server.pem",
    "../outside.ts",
    "/absolute.ts",
  ])(
    "excludes unsafe, generated, binary, dependency, and sensitive path %s",
    (path) => {
      expect(rankEvidenceFile(treeFile(path), "backend")).toBeNull();
    },
  );

  it("excludes non-files, unsupported formats, and oversized files", () => {
    expect(
      rankEvidenceFile({ ...treeFile("src"), type: "tree" }, "backend"),
    ).toBeNull();
    expect(rankEvidenceFile(treeFile("notes.txt"), "backend")).toBeNull();
    expect(
      rankEvidenceFile(treeFile("src/server.ts", 101), "backend", {
        maxFiles: 8,
        maxFileBytes: 100,
      }),
    ).toBeNull();
  });

  it("직무는 파일 이름이 아니라 하위 프로젝트 소유로 가린다", () => {
    // 선별 v6 에서 이름 신호(ProfilePage 는 프론트, UserController 는 백엔드)를
    // 걷어냈습니다. 이름은 그 파일이 무엇을 하는지가 아니라 어떤 종류인지만 말해서,
    // PageLayout 같은 껍데기가 세 배 큰 구현을 밀어냈습니다. 직무를 실제로 가리는
    // 것은 자기 매니페스트를 가진 디렉터리입니다.
    const subProjects = detectSubProjects([
      treeFile("web/package.json"),
      treeFile("api/build.gradle"),
    ]);
    const webFile = treeFile("web/src/Profile.tsx", 4_000);

    expect(
      rankEvidenceFile(webFile, "frontend", undefined, subProjects)!.score,
    ).toBeGreaterThan(
      rankEvidenceFile(webFile, "backend", undefined, subProjects)!.score,
    );
  });

  it("backend 폴더의 파일을 data-ai 사용자에게 깎지 않는다", () => {
    // RAG 서비스의 검색·임베딩 코드는 대개 backend/ 아래 삽니다. 폴더 이름만 보고
    // 깎으면 그 저장소의 본론이 통째로 뒤로 밀립니다.
    const subProjects = detectSubProjects([
      treeFile("backend/requirements.txt"),
      treeFile("frontend/package.json"),
    ]);
    const service = treeFile("backend/services/retrieval.py", 4_000);

    expect(
      rankEvidenceFile(service, "data-ai", undefined, subProjects)!.score,
    ).toBe(rankEvidenceFile(service, "backend", undefined, subProjects)!.score);
    expect(
      rankEvidenceFile(service, "data-ai", undefined, subProjects)!.score,
    ).toBeGreaterThan(
      rankEvidenceFile(service, "frontend", undefined, subProjects)!.score,
    );
  });

  it("같은 종류라면 두꺼운 구현이 껍데기를 앞선다", () => {
    const thin = treeFile("src/app/HomePageLayout.tsx", 1_100);
    const thick = treeFile("src/core/SurveyFunnel.tsx", 5_500);

    expect(rankEvidenceFile(thick, "frontend")!.score).toBeGreaterThan(
      rankEvidenceFile(thin, "frontend")!.score,
    );
  });

  it("reports the exact reason used to exclude each file", () => {
    expect(evidenceExclusionReason({ ...treeFile("src"), type: "tree" })).toBe(
      "not_a_file",
    );
    expect(evidenceExclusionReason(treeFile("../outside.ts"))).toBe(
      "unsafe_path",
    );
    expect(
      evidenceExclusionReason(treeFile("src/server.ts", 101), {
        maxFiles: 8,
        maxFileBytes: 100,
      }),
    ).toBe("oversized");
    expect(evidenceExclusionReason(treeFile(".env.local"))).toBe(
      "sensitive_path",
    );
    expect(evidenceExclusionReason(treeFile("dist/server.js"))).toBe(
      "generated_or_binary",
    );
    expect(evidenceExclusionReason(treeFile("docs/notes.md"))).toBe(
      "unsupported_file_type",
    );
  });
});

describe("selectRepositoryEvidenceFiles", () => {
  it("구현 후보가 넉넉하면 예산을 구현이 가져간다", () => {
    // 선별 v7 에서 README 와 배포 설정의 예약석을 없앴습니다. 저장소가 무엇이든
    // 두 칸이 거기 나가던 것을 멈추고, 구현 코드가 자리를 가져갑니다.
    const files = [
      treeFile("README.md"),
      treeFile("package.json"),
      treeFile("Dockerfile"),
      treeFile("src/server.ts", 6_000),
      treeFile("src/routes/users.ts", 5_000),
      treeFile("src/services/users.ts", 5_500),
      treeFile("src/repositories/users.ts", 4_500),
      treeFile("src/services/orders.ts", 5_200),
      treeFile("src/services/payments.ts", 4_800),
      treeFile("src/services/refunds.ts", 4_400),
      treeFile("tests/users.test.ts", 3_000),
    ];

    const selected = selectRepositoryEvidenceFiles(files, "backend");
    const counts = selected.reduce<Record<string, number>>((result, file) => {
      result[file.kind] = (result[file.kind] ?? 0) + 1;
      return result;
    }, {});

    expect(selected).toHaveLength(8);
    expect(counts).toEqual({ source: 6, manifest: 1, test: 1 });
  });

  it("구현 후보가 모자라면 README 와 배포 설정이 남은 자리를 채운다", () => {
    // 예약석을 없앤 것이지 금지한 것이 아닙니다. 파일이 몇 개 없는 저장소에서는
    // 여전히 들어와야 합니다 — 거기서는 README 가 프로젝트 설명의 대부분입니다.
    const files = [
      treeFile("README.md"),
      treeFile("package.json"),
      treeFile("Dockerfile"),
      treeFile("src/server.ts", 6_000),
      treeFile("tests/users.test.ts", 3_000),
    ];

    const selected = selectRepositoryEvidenceFiles(files, "backend");

    expect(selected.map((file) => file.path)).toContain("README.md");
    expect(selected.map((file) => file.path)).toContain("Dockerfile");
  });

  it("is deterministic when scores tie", () => {
    const files = [
      treeFile("src/z.ts"),
      treeFile("src/a.ts"),
      treeFile("src/m.ts"),
    ];
    const first = selectRepositoryEvidenceFiles(files, "unknown", {
      maxFiles: 2,
      maxFileBytes: 1_000,
    });
    const second = selectRepositoryEvidenceFiles(
      [...files].reverse(),
      "unknown",
      {
        maxFiles: 2,
        maxFileBytes: 1_000,
      },
    );

    expect(first.map((file) => file.path)).toEqual(["src/a.ts", "src/m.ts"]);
    expect(second).toEqual(first);
  });

  it("fills a missing category with source evidence before a second README", () => {
    const selected = selectRepositoryEvidenceFiles(
      [
        treeFile("README.md"),
        treeFile("examples/README.md"),
        treeFile("src/server.ts"),
        treeFile("src/routes.ts"),
        treeFile("src/service.ts"),
        treeFile("src/repository.ts"),
      ],
      "backend",
      { maxFiles: 5, maxFileBytes: 1_000 },
    );

    expect(selected.map((file) => file.path)).toContain("src/repository.ts");
    expect(selected.map((file) => file.path)).not.toContain(
      "examples/README.md",
    );
    expect(
      rankEvidenceFile(treeFile("examples/router.ts"), "backend")!.score,
    ).toBeLessThan(
      rankEvidenceFile(treeFile("lib/router.ts"), "backend")!.score,
    );
  });
});

describe("maskPotentialSecrets", () => {
  it("masks common credentials without retaining their values", () => {
    const source = [
      "AWS=AKIA1234567890ABCDEF",
      "GITHUB=ghp_abcdefghijklmnopqrstuvwxyz123456",
      "Authorization: Bearer abcdefghijklmnopqrstuvwxyz",
      'client_secret = "super-secret-value"',
      "PASSWORD=long-password-value",
      "-----BEGIN PRIVATE KEY-----",
      "private-key-material",
      "-----END PRIVATE KEY-----",
    ].join("\n");

    const masked = maskPotentialSecrets(source);

    expect(masked).toContain("[REDACTED_AWS_KEY]");
    expect(masked).toContain("[REDACTED_GITHUB_TOKEN]");
    expect(masked).toContain("Bearer [REDACTED_TOKEN]");
    expect(masked).toContain('[REDACTED_SECRET]"');
    expect(masked).toContain("PASSWORD=[REDACTED_SECRET]");
    expect(masked).toContain("[REDACTED_PRIVATE_KEY]");
    expect(masked).not.toContain("super-secret-value");
    expect(masked).not.toContain("private-key-material");
    expect(masked.match(/\n/g)).toHaveLength(source.match(/\n/g)!.length);
  });
});

describe("prepareEvidenceFiles", () => {
  it("normalizes, masks, drops binary text, and enforces both character limits", () => {
    const prepared = prepareEvidenceFiles(
      [
        textFile(
          "README.md",
          "first\r\nsecond\r\nPASSWORD=long-password-value\r\nfourth",
          "readme",
        ),
        textFile("src/server.ts", "a".repeat(50), "source"),
        textFile("src/binary.ts", "valid\0binary", "source"),
      ],
      { maxTotalCharacters: 30, maxCharactersPerFile: 20 },
    );

    expect(prepared).toHaveLength(2);
    expect(
      prepared.reduce((sum, file) => sum + file.content.length, 0),
    ).toBeLessThanOrEqual(30);
    expect(prepared.every((file) => file.content.length <= 20)).toBe(true);
    expect(prepared[0].content).not.toContain("\r");
    expect(prepared[0].content).not.toContain("long-password-value");
    expect(prepared.every((file) => file.truncated)).toBe(true);
    expect(prepared.every((file) => file.lineCount >= 1)).toBe(true);
  });
});

describe("outlineContent", () => {
  const python = [
    "import os",
    "",
    "def first():",
    "    return 1",
    "",
    ...Array.from({ length: 200 }, (_, index) => `    filler_${index} = ${index}`),
    "def last():",
    "    return 2",
    "class Late:",
    "    pass",
  ].join("\n");

  it("앞부분이 삼킨 뒤에 남은 정의를 끌어온다", () => {
    const { content, outlined } = outlineContent("a.py", python, 1_200);

    expect(outlined).toBe(true);
    // 앞부분만 잘랐다면 filler 에 묻혀 보이지 않을 정의들입니다.
    expect(content).toContain("def last():");
    expect(content).toContain("class Late:");
    expect(content).toContain("def first():");
    expect(content.length).toBeLessThanOrEqual(1_200);
  });

  it("건너뛴 구간을 표시해 이어진 코드로 오해하지 않게 한다", () => {
    const { content } = outlineContent("a.py", python, 1_200);

    expect(content).toContain("…");
  });

  it("정의를 알아보지 못하는 언어는 개요를 만들지 않는다", () => {
    expect(outlineContent("notes.conf", "a\n".repeat(5_000), 100)).toEqual({
      content: "",
      outlined: false,
    });
  });

  it("앞부분 뒤에 더 넣을 정의가 없으면 개요를 만들지 않는다", () => {
    // 이때는 앞부분 자르기와 결과가 같으므로, 굳이 불연속으로 만들 이유가 없습니다.
    const flat = ["def only():", ...Array(500).fill("    x = 1")].join("\n");

    expect(outlineContent("a.py", flat, 400).outlined).toBe(false);
  });
});
