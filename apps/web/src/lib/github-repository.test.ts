import { afterEach, describe, expect, it, vi } from "vitest";
import {
  collectRepositoryEvidence,
  fetchPublicRepositorySnapshot,
  GithubRepositoryError,
  previewRepositoryEvidence,
} from "./github-repository";

type MockFile = {
  path: string;
  sha: string;
  size: number;
  type: "blob";
  content: string;
};

function githubFixture(files: MockFile[]) {
  return vi.fn(async (input: string | URL | Request): Promise<Response> => {
    const url = String(input);
    if (url.endsWith("/repos/acme/demo")) {
      return Response.json({ default_branch: "main", private: false });
    }
    if (url.endsWith("/repos/acme/demo/languages")) {
      return Response.json({ TypeScript: 1_000, CSS: 100 });
    }
    if (url.endsWith("/repos/acme/demo/commits/main")) {
      return Response.json({
        sha: "commit-sha",
        commit: { tree: { sha: "tree-sha" } },
      });
    }
    if (url.endsWith("/repos/acme/demo/git/trees/tree-sha?recursive=1")) {
      return Response.json({
        sha: "tree-sha",
        truncated: false,
        tree: files.map(({ content: _content, ...file }) => file),
      });
    }

    const file = files.find((candidate) =>
      url.endsWith(`/git/blobs/${candidate.sha}`),
    );
    if (file) {
      return Response.json({
        content: Buffer.from(file.content).toString("base64"),
        encoding: "base64",
      });
    }
    return Response.json({}, { status: 404 });
  });
}

/** 파일마다 [GitHub 아이디, 줄 수] 묶음. 아이디가 null 이면 계정과 연결되지 않은 줄입니다. */
type LineAuthors = Array<[login: string | null, lines: number]>;

/**
 * 통합 브랜치(`develop` 등) 흉내. 없으면 저장소에 통합 브랜치가 없는 것입니다.
 * `authorsByPath` 는 그 브랜치에서 blame 했을 때의 작성자이고, `fails` 면 그 브랜치
 * 쪽 요청이 실패합니다.
 */
type IntegrationFixture = {
  name: string;
  oid: string;
  /** 그 브랜치에서 기본 브랜치로 합친 PR 수 */
  merged: number;
  authorsByPath: Record<string, LineAuthors>;
  fails?: "lookup" | "blame";
};

/**
 * `githubFixture` 에 GraphQL blame 응답을 더합니다. 요청마다 물어본 경로 목록을
 * `blameBatches` 에 남겨, 몇 번에 나눠 물었는지 확인할 수 있게 합니다. 통합 브랜치를
 * 찾는 질의는 blame 이 아니라서 `blameBatches` 에 넣지 않고 `lookups` 로 셉니다.
 */
function githubFixtureWithBlame(
  files: MockFile[],
  authorsByPath: Record<string, LineAuthors>,
  blameResponse?: () => Response,
  integration?: IntegrationFixture,
) {
  const base = githubFixture(files);
  const blameBatches: string[][] = [];
  const blameBodies: Array<{ query: string; variables: Record<string, string> }> = [];
  const lookups: Array<Record<string, string>> = [];
  const fetcher = vi.fn(
    async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
      if (!String(input).endsWith("/graphql")) return base(input);
      const body = JSON.parse(String(init?.body)) as {
        query: string;
        variables: Record<string, string>;
      };
      if (body.query.includes("pullRequests(")) {
        lookups.push(body.variables);
        if (blameResponse) return blameResponse();
        if (integration?.fails === "lookup") return Response.json({}, { status: 502 });
        /* 질의 글자에서 별칭마다 어느 브랜치를 묻는지 읽어, 흉내 낸 브랜치만 답합니다. */
        const repository: Record<string, unknown> = {};
        for (const [, alias, branch] of body.query.matchAll(/(b\d+): ref\(qualifiedName: "refs\/heads\/([^"]+)"\)/g)) {
          const hit = integration?.name === branch;
          repository[alias] = hit ? { target: { oid: integration.oid } } : null;
          repository[`p${alias.slice(1)}`] = { totalCount: hit ? integration.merged : 0 };
        }
        return Response.json({ data: { repository } });
      }
      const onIntegration = integration !== undefined && body.variables.oid === integration.oid;
      if (onIntegration && integration.fails === "blame") return Response.json({}, { status: 502 });
      const byPath = onIntegration ? integration.authorsByPath : authorsByPath;
      const paths = Object.keys(body.variables)
        .filter((key) => /^p\d+$/.test(key))
        .sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)))
        .map((key) => body.variables[key]);
      if (!onIntegration) {
        blameBodies.push(body);
        blameBatches.push(paths);
      }
      if (blameResponse) return blameResponse();
      const object = Object.fromEntries(
        paths.map((path, index) => {
          let line = 1;
          const ranges = (byPath[path] ?? []).map(([login, lines]) => {
            const range = {
              startingLine: line,
              endingLine: line + lines - 1,
              commit: { author: { user: login ? { login } : null } },
            };
            line += lines;
            return range;
          });
          return [`f${index}`, byPath[path] ? { ranges } : null];
        }),
      );
      return Response.json({ data: { repository: { object } } });
    },
  );
  return { fetcher, blameBatches, blameBodies, lookups };
}

function sourceFile(path: string): MockFile {
  /* sha 는 주소에 그대로 들어가는 값이라 `/` 없이 만듭니다. */
  return { path, sha: `sha-${path.replace(/[^a-z0-9]/gi, "-")}`, size: 20, type: "blob", content: "code" };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("fetchPublicRepositorySnapshot", () => {
  it("pins the recursive tree to the current commit and canonicalizes the URL", async () => {
    const fetcher = githubFixture([
      {
        path: "src/server.ts",
        sha: "source-sha",
        size: 20,
        type: "blob",
        content: "code",
      },
    ]);

    const snapshot = await fetchPublicRepositorySnapshot(
      "github.com/acme/demo.git/",
      { fetcher },
    );

    expect(snapshot).toMatchObject({
      commitSha: "commit-sha",
      defaultBranch: "main",
      languages: { TypeScript: 1_000, CSS: 100 },
      owner: "acme",
      repo: "demo",
      treeSha: "tree-sha",
      treeTruncated: false,
      url: "https://github.com/acme/demo",
    });
    expect(fetcher.mock.calls.map(([url]) => String(url))).toContain(
      "https://api.github.com/repos/acme/demo/git/trees/tree-sha?recursive=1",
    );
  });

  it("rejects invalid URLs before performing a network request", async () => {
    const fetcher = vi.fn();

    await expect(
      fetchPublicRepositorySnapshot("https://example.com/acme/demo", {
        fetcher,
      }),
    ).rejects.toMatchObject({ reason: "invalid_url" });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it.each([
    [404, "not_found_or_private"],
    [401, "unauthorized"],
    [403, "rate_limited"],
    [429, "rate_limited"],
    [500, "unknown"],
  ])("maps GitHub status %i to %s", async (status, reason) => {
    const fetcher = vi.fn(async () => Response.json({}, { status }));

    await expect(
      fetchPublicRepositorySnapshot("https://github.com/acme/demo", {
        fetcher,
      }),
    ).rejects.toMatchObject({ reason });
  });

  it("maps aborted requests to a timeout without leaking the original error", async () => {
    const fetcher = vi.fn(async () => {
      throw Object.assign(new Error("aborted"), { name: "AbortError" });
    });

    await expect(
      fetchPublicRepositorySnapshot("https://github.com/acme/demo", {
        fetcher,
      }),
    ).rejects.toEqual(
      expect.objectContaining<Partial<GithubRepositoryError>>({
        reason: "timeout",
      }),
    );
  });
});

describe("collectRepositoryEvidence", () => {
  it("sends the extra delivery file with its own content budget (#340)", async () => {
    const source = (index: number): MockFile => ({
      // 폴더를 나눠 형제 감쇠가 걸리지 않게 합니다.
      path: `src/feature${index}/service.ts`,
      sha: `source-sha-${index}`,
      size: 20_000 + index,
      type: "blob",
      content: `export const value${index} = ${index};\n`.repeat(40),
    });
    // 근거 파일 하나의 한도(100자)보다 훨씬 깁니다.
    const workflow = `name: deploy\non: push\n${"      - run: ./deploy.sh\n".repeat(100)}`;
    const files: MockFile[] = [
      ...Array.from({ length: 9 }, (_, index) => source(index)),
      {
        path: ".github/workflows/deploy.yml",
        sha: "workflow-sha",
        size: 900,
        type: "blob",
        content: workflow,
      },
    ];

    const evidence = await collectRepositoryEvidence(
      "https://github.com/acme/demo",
      "backend",
      {
        fetcher: githubFixture(files),
        // 근거 파일 8개가 한도를 다 써도 배포 설정은 따로 갑니다.
        contentLimits: { maxTotalCharacters: 800, maxCharactersPerFile: 100 },
      },
    );

    expect(evidence.selectedFileCount).toBe(9);
    expect(evidence.files).toHaveLength(9);
    expect(evidence.files.at(-1)).toMatchObject({
      path: ".github/workflows/deploy.yml",
      content: workflow,
      truncated: false,
    });
  });

  it("returns bounded, masked evidence with commit-pinned line links", async () => {
    const files: MockFile[] = [
      {
        path: "README.md",
        sha: "readme-sha",
        size: 80,
        type: "blob",
        content: "Project overview\nSecond line\n",
      },
      {
        path: "src/server.ts",
        sha: "source-sha",
        size: 80,
        type: "blob",
        content:
          'const password = "super-secret-value";\nexport const app = true;\n',
      },
      {
        path: "package.json",
        sha: "manifest-sha",
        size: 500,
        type: "blob",
        content: "x".repeat(500),
      },
    ];

    const evidence = await collectRepositoryEvidence(
      "https://github.com/acme/demo",
      "backend",
      {
        fetcher: githubFixture(files),
        selectionLimits: { maxFiles: 8, maxFileBytes: 100 },
        contentLimits: { maxTotalCharacters: 200, maxCharactersPerFile: 100 },
      },
    );

    expect(evidence.selectionVersion).toBe(25);
    expect(evidence.repository.commitSha).toBe("commit-sha");
    expect(evidence.selectedFileCount).toBe(1);
    expect(evidence.omittedFileCount).toBe(0);
    // 선별 버전 15부터 README 는 근거 파일에 들지 않고 저장소 설명으로 따로 갑니다 (#340).
    expect(evidence.files.map((file) => file.path)).toEqual(["src/server.ts"]);
    expect(evidence.files[0]).toMatchObject({ startLine: 1, endLine: 2 });
    expect(evidence.description).toEqual({
      path: "README.md",
      content: "Project overview\nSecond line",
      truncated: false,
      sourceUrl: "https://github.com/acme/demo/blob/commit-sha/README.md",
    });
    expect(evidence.files[0].sourceUrl).toBe(
      "https://github.com/acme/demo/blob/commit-sha/src/server.ts#L1-L2",
    );
    expect(evidence.files[0].content).toContain("[REDACTED_SECRET]");
    expect(evidence.files[0].content).not.toContain("super-secret-value");
  });

  it("keeps partial results when one selected blob cannot be read", async () => {
    const files: MockFile[] = [
      {
        path: "README.md",
        sha: "readme-sha",
        size: 20,
        type: "blob",
        content: "overview",
      },
      {
        path: "src/server.ts",
        sha: "missing",
        size: 20,
        type: "blob",
        content: "code",
      },
      {
        path: "src/routes.ts",
        sha: "routes-sha",
        size: 20,
        type: "blob",
        content: "routes",
      },
    ];
    const fetcher = githubFixture(files);
    fetcher.mockImplementation(async (input: string | URL | Request) => {
      if (String(input).endsWith("/git/blobs/missing")) {
        return Response.json({}, { status: 500 });
      }
      return githubFixture(files)(input);
    });

    const evidence = await collectRepositoryEvidence(
      "https://github.com/acme/demo",
      "backend",
      {
        fetcher,
      },
    );

    expect(evidence.selectedFileCount).toBe(2);
    expect(evidence.omittedFileCount).toBe(1);
    expect(evidence.files.map((file) => file.path)).toEqual(["src/routes.ts"]);
    expect(evidence.description?.path).toBe("README.md");
    expect(evidence.omittedFiles).toEqual([
      expect.objectContaining({
        path: "src/server.ts",
        sourceUrl: "https://github.com/acme/demo/blob/commit-sha/src/server.ts",
      }),
    ]);
  });

  it("keeps the evidence files when the README cannot be read", async () => {
    const files: MockFile[] = [
      {
        path: "README.md",
        sha: "missing",
        size: 20,
        type: "blob",
        content: "overview",
      },
      {
        path: "src/server.ts",
        sha: "source-sha",
        size: 20,
        type: "blob",
        content: "code",
      },
    ];
    const fetcher = githubFixture(files);
    fetcher.mockImplementation(async (input: string | URL | Request) => {
      if (String(input).endsWith("/git/blobs/missing")) {
        return Response.json({}, { status: 500 });
      }
      return githubFixture(files)(input);
    });

    const evidence = await collectRepositoryEvidence(
      "https://github.com/acme/demo",
      "backend",
      { fetcher },
    );

    expect(evidence.files.map((file) => file.path)).toEqual(["src/server.ts"]);
    expect(evidence.omittedFileCount).toBe(0);
    expect(evidence.description).toBeNull();
  });

  it("drops a blob whose decoded content exceeds the declared collection limit", async () => {
    const files: MockFile[] = [
      {
        path: "src/server.ts",
        sha: "source-sha",
        size: 20,
        type: "blob",
        content: "x".repeat(200),
      },
    ];

    const evidence = await collectRepositoryEvidence(
      "https://github.com/acme/demo",
      "backend",
      {
        fetcher: githubFixture(files),
        selectionLimits: { maxFiles: 8, maxFileBytes: 100 },
      },
    );

    expect(evidence.selectedFileCount).toBe(1);
    expect(evidence.omittedFileCount).toBe(1);
    expect(evidence.files).toEqual([]);
    expect(evidence.omittedFiles.map((file) => file.path)).toEqual([
      "src/server.ts",
    ]);
  });
});

describe("collectRepositoryEvidence: 사용자가 짠 파일만 고르기 (#372)", () => {
  const files: MockFile[] = [
    {
      path: "README.md",
      sha: "readme-sha",
      size: 20,
      type: "blob",
      content: "overview",
    },
    sourceFile("src/mine.ts"),
    sourceFile("src/half.ts"),
    sourceFile("src/theirs.ts"),
    sourceFile("src/unlinked.ts"),
  ];
  const authors: Record<string, LineAuthors> = {
    "src/mine.ts": [["me", 10]],
    "src/half.ts": [["me", 5], ["teammate", 5]],
    "src/theirs.ts": [["teammate", 9], ["me", 1]],
    /* 작성자가 GitHub 계정과 연결되지 않은 줄은 누구의 줄로도 세지 않습니다. */
    "src/unlinked.ts": [[null, 10]],
  };
  const selectedPaths = (evidence: { files: Array<{ path: string }> }) =>
    evidence.files.map((file) => file.path).sort();

  it("아이디가 없으면 blame 을 부르지 않고 지금처럼 고른다", async () => {
    const { fetcher, blameBatches } = githubFixtureWithBlame(files, authors);

    const evidence = await collectRepositoryEvidence(
      "https://github.com/acme/demo",
      "backend",
      { fetcher },
    );

    expect(blameBatches).toEqual([]);
    expect(evidence.authorship).toEqual({ status: "not_requested" });
    expect(selectedPaths(evidence)).toEqual([
      "src/half.ts",
      "src/mine.ts",
      "src/theirs.ts",
      "src/unlinked.ts",
    ]);
  });

  it("아이디를 넘기면 줄의 절반 이상을 쓴 파일만 고르고, README 는 그대로 보낸다", async () => {
    const { fetcher, blameBodies } = githubFixtureWithBlame(files, authors);

    const evidence = await collectRepositoryEvidence(
      "https://github.com/acme/demo",
      "backend",
      /* GitHub 아이디는 대소문자를 가리지 않습니다. */
      { fetcher, githubLogin: "ME" },
    );

    expect(selectedPaths(evidence)).toEqual(["src/half.ts", "src/mine.ts"]);
    expect(evidence.authorship).toEqual({
      status: "applied",
      login: "ME",
      checkedFileCount: 4,
      authoredFileCount: 2,
      unreadableFileCount: 0,
      /* 받은 40줄 가운데 `src/unlinked.ts` 의 10줄 */
      unlinkedLineShare: 0.25,
    });
    expect(evidence.description?.path).toBe("README.md");
    /* 분석하는 커밋 그대로 묻고, 경로는 질의 글자가 아니라 변수로 넘깁니다. */
    expect(blameBodies[0].variables).toMatchObject({
      owner: "acme",
      name: "demo",
      oid: "commit-sha",
    });
    expect(blameBodies[0].query).not.toContain("src/mine.ts");
  });

  it("사용자가 짠 파일이 없으면 아무것도 고르지 않는다", async () => {
    const { fetcher } = githubFixtureWithBlame(files, authors);

    const evidence = await collectRepositoryEvidence(
      "https://github.com/acme/demo",
      "backend",
      { fetcher, githubLogin: "stranger" },
    );

    expect(evidence.files).toEqual([]);
    expect(evidence.authorship).toMatchObject({ status: "applied", authoredFileCount: 0 });
  });

  it("커밋 이메일이 계정과 연결되지 않아 짠 파일이 0개면, 연결되지 않은 줄 비율로 알린다 (#376 리뷰)", async () => {
    /* 본인 저장소인데 커밋 이메일을 GitHub 계정에 등록하지 않은 사람입니다. 화면이
       "커밋 이메일을 확인해 보세요" 를 고를 수 있게 비율을 싣습니다. */
    const { fetcher } = githubFixtureWithBlame(
      files,
      Object.fromEntries(Object.keys(authors).map((path) => [path, [[null, 10]] as LineAuthors])),
    );

    const evidence = await collectRepositoryEvidence(
      "https://github.com/acme/demo",
      "backend",
      { fetcher, githubLogin: "me" },
    );

    expect(evidence.files).toEqual([]);
    expect(evidence.authorship).toMatchObject({
      status: "applied",
      authoredFileCount: 0,
      unlinkedLineShare: 1,
    });
  });

  it("blame 을 받지 못한 파일이 절반 이하면 그 파일만 사용자가 짠 파일로 치지 않는다", async () => {
    const { "src/half.ts": _missing, ...withoutHalf } = authors;
    const { fetcher } = githubFixtureWithBlame(files, withoutHalf);

    const evidence = await collectRepositoryEvidence(
      "https://github.com/acme/demo",
      "backend",
      { fetcher, githubLogin: "me" },
    );

    expect(selectedPaths(evidence)).toEqual(["src/mine.ts"]);
    expect(evidence.authorship).toMatchObject({ status: "applied", unreadableFileCount: 1 });
  });

  it("오류 없이 빈 결과로 온 파일도 받지 못한 것으로 센다 (#376 리뷰)", async () => {
    /* GitHub 은 경로를 찾지 못하면 오류 대신 빈 `ranges` 를 줍니다. 물어본 파일은 모두
       빈 파일이 아니라서, 빈 결과는 받지 못한 것입니다. */
    const { fetcher } = githubFixtureWithBlame(files, { ...authors, "src/half.ts": [] });

    const evidence = await collectRepositoryEvidence(
      "https://github.com/acme/demo",
      "backend",
      { fetcher, githubLogin: "me" },
    );

    expect(selectedPaths(evidence)).toEqual(["src/mine.ts"]);
    expect(evidence.authorship).toMatchObject({ status: "applied", unreadableFileCount: 1 });
  });

  it("절반 넘게 받지 못하면 짠 파일이 없다고 보지 않고 거르지 않는다 (#376 리뷰)", async () => {
    /* 4개 중 2개는 절반이라 그대로 거르고, 3개부터 거르지 않습니다. */
    const two = githubFixtureWithBlame(files, {
      "src/mine.ts": authors["src/mine.ts"],
      "src/theirs.ts": authors["src/theirs.ts"],
    });
    const three = githubFixtureWithBlame(files, { "src/mine.ts": authors["src/mine.ts"] });

    const halfMissing = await collectRepositoryEvidence(
      "https://github.com/acme/demo",
      "backend",
      { fetcher: two.fetcher, githubLogin: "me" },
    );
    const mostMissing = await collectRepositoryEvidence(
      "https://github.com/acme/demo",
      "backend",
      { fetcher: three.fetcher, githubLogin: "me" },
    );

    expect(halfMissing.authorship).toMatchObject({ status: "applied", unreadableFileCount: 2 });
    expect(selectedPaths(halfMissing)).toEqual(["src/mine.ts"]);
    expect(mostMissing.authorship).toEqual({
      status: "unavailable",
      login: "me",
      reason: "blame_incomplete",
    });
    expect(selectedPaths(mostMissing)).toHaveLength(4);
  });

  it.each([
    [502, "unknown"],
    [401, "unauthorized"],
    [403, "rate_limited"],
  ] as const)(
    "blame 요청이 %i 로 실패하면 짠 파일이 없다고 보지 않고 거르지 않는다",
    async (status, reason) => {
      const { fetcher } = githubFixtureWithBlame(files, authors, () =>
        Response.json({ message: "nope" }, { status }),
      );

      const evidence = await collectRepositoryEvidence(
        "https://github.com/acme/demo",
        "backend",
        { fetcher, githubLogin: "me" },
      );

      expect(evidence.authorship).toEqual({ status: "unavailable", login: "me", reason });
      expect(selectedPaths(evidence)).toHaveLength(4);
    },
  );

  it("GraphQL 이 오류만 돌려주면 거르지 않는다", async () => {
    const { fetcher } = githubFixtureWithBlame(files, authors, () =>
      Response.json({ data: null, errors: [{ message: "Something went wrong" }] }),
    );

    const evidence = await collectRepositoryEvidence(
      "https://github.com/acme/demo",
      "backend",
      { fetcher, githubLogin: "me" },
    );

    expect(evidence.authorship).toMatchObject({ status: "unavailable", reason: "unknown" });
    expect(selectedPaths(evidence)).toHaveLength(4);
  });

  it("상위 후보 40개까지만 20개씩 나눠 묻는다", async () => {
    const many = Array.from({ length: 45 }, (_, index) => sourceFile(`src/m${index}/handler.ts`));
    const { fetcher, blameBatches } = githubFixtureWithBlame(
      many,
      Object.fromEntries(many.map((file) => [file.path, [["me", 10]] as LineAuthors])),
    );

    const evidence = await collectRepositoryEvidence(
      "https://github.com/acme/demo",
      "backend",
      { fetcher, githubLogin: "me" },
    );

    expect(blameBatches.map((batch) => batch.length)).toEqual([20, 20]);
    expect(evidence.authorship).toMatchObject({ checkedFileCount: 40, authoredFileCount: 40 });
    expect(evidence.files).toHaveLength(8);
  });

  it("팀원 파일이 직무 칸 1등이어도, 상위 후보 밖에 있는 본인의 직무 칸 파일을 묻고 고른다 (#410)", async () => {
    /* 큰 화면 파일 45개가 상위 후보 40개를 채우는 모바일 팀 저장소입니다. 직무 칸
       목록(`repositoryimpl`)에 맞는 파일은 둘인데, 점수 1등은 팀원이 짠 큰 파일이고
       본인이 짠 것은 작아서 점수로는 40위 안에 들지 못합니다. */
    const sized = (path: string, size: number) => ({ ...sourceFile(path), size });
    const screens = Array.from({ length: 45 }, (_, index) =>
      sized(`src/s${index}/Screen.kt`, 20_000),
    );
    const theirs = sized("src/data/FeedRepositoryImpl.kt", 9_000);
    const mine = sized("src/data/AuthRepositoryImpl.kt", 600);
    const { fetcher, blameBatches } = githubFixtureWithBlame(
      [...screens, theirs, mine],
      {
        ...Object.fromEntries(screens.map((file) => [file.path, [["me", 10]] as LineAuthors])),
        [theirs.path]: [["teammate", 10]],
        [mine.path]: [["me", 10]],
      },
    );

    const evidence = await collectRepositoryEvidence(
      "https://github.com/acme/demo",
      "mobile",
      { fetcher, githubLogin: "me" },
    );

    expect(blameBatches.flat()).toContain(mine.path);
    /* 상위 후보 40개(팀원의 직무 칸 파일 포함)에 본인의 직무 칸 파일 하나를 더 물었습니다. */
    expect(evidence.authorship).toMatchObject({ checkedFileCount: 41, authoredFileCount: 40 });
    expect(selectedPaths(evidence)).toContain(mine.path);
    expect(selectedPaths(evidence)).not.toContain(theirs.path);
    expect(evidence.files).toHaveLength(8);
  });
});

/**
 * `develop` 을 기본 브랜치로 squash 해서 합치는 저장소에서는 합친 사람이 그 안의 모든
 * 줄의 작성자가 됩니다(예령님 점검, meetlink-fe). 통합 브랜치에서 다시 blame 해 원래
 * 작성자를 찾는지 봅니다.
 */
describe("collectRepositoryEvidence: 통합 브랜치에서 다시 blame (#372)", () => {
  const files: MockFile[] = [
    sourceFile("src/mine.ts"),
    sourceFile("src/theirs.ts"),
    sourceFile("src/only-on-main.ts"),
  ];
  /* 기본 브랜치: `develop` 을 합친 팀원이 `src/mine.ts` 까지 가져갑니다. */
  const onMain: Record<string, LineAuthors> = {
    "src/mine.ts": [["merger", 10]],
    "src/theirs.ts": [["merger", 10]],
    "src/only-on-main.ts": [["me", 10]],
  };
  /* 통합 브랜치: 원래 작성자가 남아 있습니다. `src/only-on-main.ts` 는 없습니다. */
  const develop = (overrides: Partial<IntegrationFixture> = {}): IntegrationFixture => ({
    name: "develop",
    oid: "develop-sha",
    merged: 4,
    authorsByPath: { "src/mine.ts": [["me", 10]], "src/theirs.ts": [["merger", 10]] },
    ...overrides,
  });
  const collect = (integration?: IntegrationFixture, githubLogin = "me") => {
    const fixture = githubFixtureWithBlame(files, onMain, undefined, integration);
    return {
      fixture,
      evidence: collectRepositoryEvidence("https://github.com/acme/demo", "backend", {
        fetcher: fixture.fetcher,
        ...(githubLogin ? { githubLogin } : {}),
      }),
    };
  };
  const selectedPaths = (evidence: { files: Array<{ path: string }> }) =>
    evidence.files.map((file) => file.path).sort();

  it("기본 브랜치로 합쳐 온 develop 이 있으면 거기서 원래 작성자를 찾는다", async () => {
    const { fixture, evidence } = collect(develop());

    expect(selectedPaths(await evidence)).toEqual(["src/mine.ts", "src/only-on-main.ts"]);
    expect((await evidence).authorship).toMatchObject({
      status: "applied",
      integrationBranch: "develop",
      authoredFileCount: 2,
    });
    /* 기본 브랜치로 합친 PR 이 있는지를 기본 브랜치 이름으로 묻습니다. */
    expect(fixture.lookups[0]).toMatchObject({ owner: "acme", name: "demo", base: "main" });
  });

  it("develop 이 있어도 기본 브랜치로 합친 PR 이 없으면 쓰지 않는다", async () => {
    /* 이름만 같은 개인 브랜치나 버려진 브랜치일 수 있습니다. */
    const { evidence } = collect(develop({ merged: 0 }));

    expect(selectedPaths(await evidence)).toEqual(["src/only-on-main.ts"]);
    expect((await evidence).authorship).not.toHaveProperty("integrationBranch");
  });

  it("dev 라는 이름도 통합 브랜치로 본다", async () => {
    const { evidence } = collect(develop({ name: "dev" }));

    expect((await evidence).authorship).toMatchObject({ integrationBranch: "dev" });
  });

  it.each(["lookup", "blame"] as const)(
    "통합 브랜치 쪽 %s 이 실패하면 기본 브랜치 결과로 거른다",
    async (fails) => {
      const { evidence } = collect(develop({ fails }));

      expect(selectedPaths(await evidence)).toEqual(["src/only-on-main.ts"]);
      expect((await evidence).authorship).toMatchObject({ status: "applied" });
      expect((await evidence).authorship).not.toHaveProperty("integrationBranch");
    },
  );

  it("아이디가 없으면 통합 브랜치도 찾지 않는다", async () => {
    const { fixture, evidence } = collect(develop(), "");

    await evidence;
    expect(fixture.lookups).toEqual([]);
  });
});

describe("previewRepositoryEvidence", () => {
  it("진단도 사용자가 짠 파일만 고른 결과와 같은 목록을 본다 (#372)", async () => {
    const { fetcher } = githubFixtureWithBlame(
      [sourceFile("src/mine.ts"), sourceFile("src/theirs.ts")],
      { "src/mine.ts": [["me", 10]], "src/theirs.ts": [["teammate", 10]] },
    );

    const preview = await previewRepositoryEvidence(
      "https://github.com/acme/demo",
      "backend",
      { fetcher, githubLogin: "me" },
    );

    expect(preview.files.map((file) => file.path)).toEqual(["src/mine.ts"]);
    expect(preview.diagnostics.exclusions).toEqual([
      { reason: "selection_limit", count: 1, examplePaths: ["src/theirs.ts"] },
    ]);
  });

  it("summarizes exact exclusion reasons and files left out by the selection limit", async () => {
    const files: MockFile[] = [
      {
        path: "README.md",
        sha: "readme",
        size: 20,
        type: "blob",
        content: "overview",
      },
      {
        path: "src/server.ts",
        sha: "source",
        size: 20,
        type: "blob",
        content: "code",
      },
      {
        path: "docs/notes.md",
        sha: "notes",
        size: 20,
        type: "blob",
        content: "notes",
      },
      {
        path: "src/large.ts",
        sha: "large",
        size: 200,
        type: "blob",
        content: "large",
      },
    ];

    const preview = await previewRepositoryEvidence(
      "https://github.com/acme/demo",
      "backend",
      {
        fetcher: githubFixture(files),
        selectionLimits: { maxFiles: 1, maxFileBytes: 100 },
      },
    );

    expect(preview.files.map((file) => file.path)).toEqual(["src/server.ts"]);
    expect(preview.diagnostics).toEqual({
      totalTreeEntries: 4,
      eligibleFileCount: 2,
      exclusions: [
        { reason: "oversized", count: 1, examplePaths: ["src/large.ts"] },
        {
          reason: "unsupported_file_type",
          count: 1,
          examplePaths: ["docs/notes.md"],
        },
        { reason: "selection_limit", count: 1, examplePaths: ["README.md"] },
      ],
    });
  });
});
