import "server-only";

import { parseGithubUrl } from "@/lib/repo-keywords";
import {
  DEFAULT_CONTENT_LIMITS,
  EXTRA_FILE_CONTENT_LIMITS,
  DEFAULT_SELECTION_LIMITS,
  evidenceExclusionReason,
  prepareEvidenceFiles,
  prepareRepositoryDescription,
  rankEvidenceFile,
  selectRepositoryDescriptionFile,
  listRoleFileCandidates,
  selectRepositoryEvidenceFiles,
  type EvidenceExclusionReason,
  type EvidenceContentLimits,
  type EvidenceSelectionLimits,
  EVIDENCE_SELECTION_VERSION,
  type PreparedEvidenceFile,
  type RepositoryDescription,
  type RepositoryTreeFile,
  type SelectedEvidenceFile,
} from "@/lib/repository-evidence";

const GITHUB_API = "https://api.github.com";
const DEFAULT_TIMEOUT_MS = 8_000;

/**
 * 사용자가 짠 파일을 가려낼 때 blame 으로 물어보는 상위 후보 수 (#372).
 *
 * 12/1 측정에서 20개와 40개를 재 봤습니다. 고를 8칸보다 넉넉해야 본인 파일이
 * 적은 팀 저장소에서도 칸이 차는데, refactor-me 처럼 다섯 명이 짠 저장소는 40개
 * 중 본인 파일이 5개뿐인 사람도 있었습니다.
 */
const AUTHORSHIP_CANDIDATE_FILES = 40;

/**
 * 상위 후보와 따로, 직무 칸마다 blame 으로 더 물어보는 파일 수 (#410).
 *
 * 상위 후보에는 직무 칸 파일이 목록마다 점수 1등 하나만 들어갑니다. 그 파일이 팀원
 * 것이면 본인이 짠 직무 칸 파일이 있어도 묻지 않아 칸이 비었습니다
 * (`listRoleFileCandidates`).
 *
 * 12/22 에 표본 47개와 점검 저장소 2곳의 팀 저장소 작성자 72명으로 쟀습니다. 직무 칸
 * 파일을 모두 물었을 때와 고른 결과가 다른 사람이 0개(지금)일 때 23명, 3개 17명,
 * 5개 13명, 10개 8명, 20개 0명이었습니다. 그때(모바일 칸이 하나이던 #409 전)는 20개까지
 * 물어도 파일 수가 가장 많은 저장소가 59개라 blame 요청이 3번을 넘지 않았습니다.
 * 모바일 칸이 둘이 된 뒤에는 #411 리뷰에서 센 값으로 73개, 4번인 저장소가 하나 있습니다.
 */
const ROLE_FILE_BLAME_CANDIDATES = 20;

/**
 * blame 요청 하나에 묻는 파일 수. 40개를 한 번에 물으면 4.1~5.6초가 걸려 요청
 * 상한(`DEFAULT_TIMEOUT_MS`, 8초)에 가까웠고, 20개씩은 2.6~3.0초였습니다. 그래서
 * 나눠서 동시에 부릅니다.
 */
const BLAME_BATCH_SIZE = 20;

/** 줄의 이 비율 이상을 쓴 파일을 "사용자가 짠 파일" 로 봅니다. 측정에 쓴 시작값입니다. */
const AUTHORED_LINE_SHARE = 0.5;

export type GithubRepositoryFailure =
  | "invalid_url"
  | "not_found_or_private"
  /**
   * GitHub 이 **우리 토큰을** 거절했습니다(401). `GITHUB_TOKEN` 이 만료됐거나
   * 지워졌거나 권한이 바뀐 것입니다. 토큰이 끊겨도 익명으로 넘어가지 않아서
   * 어떤 저장소를 넣어도 이 실패가 납니다 — 저장소 탓이 아니라 우리 탓입니다.
   */
  | "unauthorized"
  | "rate_limited"
  | "timeout"
  | "unknown";

export class GithubRepositoryError extends Error {
  constructor(
    readonly reason: GithubRepositoryFailure,
    message: string,
  ) {
    super(message);
    this.name = "GithubRepositoryError";
  }
}

export type GithubRepositorySnapshot = {
  owner: string;
  repo: string;
  url: string;
  defaultBranch: string;
  commitSha: string;
  treeSha: string;
  treeTruncated: boolean;
  languages: Record<string, number>;
  files: RepositoryTreeFile[];
};

export type RepositoryEvidenceBundle = {
  repository: Omit<GithubRepositorySnapshot, "files" | "languages">;
  selectionVersion: number;
  languages: Record<string, number>;
  files: Array<
    PreparedEvidenceFile & {
      startLine: number;
      endLine: number;
      sourceUrl: string;
    }
  >;
  selectedFileCount: number;
  omittedFileCount: number;
  omittedFiles: Array<
    SelectedEvidenceFile & {
      sourceUrl: string;
    }
  >;
  /**
   * README 앞부분. 무엇을 만든 저장소인지 알려 주는 설명으로만 보내고, 근거 파일
   * (`files`)에는 넣지 않습니다. README 가 없거나 받지 못했으면 null 입니다 (#340).
   */
  description: (RepositoryDescription & { sourceUrl: string }) | null;
  /** 사용자가 짠 파일만 골랐는지 (#372). */
  authorship: AuthorshipFilter;
};

/**
 * 사용자가 짠 파일만 고르기(#372)를 이번 수집에 어떻게 적용했는지.
 *
 * `unavailable` 과 "짠 파일이 0개" 를 섞지 않습니다. 0개는 `applied` 에
 * `authoredFileCount: 0` 이고 아무것도 고르지 않습니다. 가려내지 못한 것은
 * GitHub 쪽 사정이라, 짠 파일이 없다고 단정하지 않고 거르지 않은 채로 고릅니다.
 */
export type AuthorshipFilter =
  /** 아이디를 받지 않았습니다. 지금처럼 거르지 않고 고릅니다. */
  | { status: "not_requested" }
  /** 상위 후보를 blame 으로 가려내, 사용자가 짠 파일 안에서만 골랐습니다. */
  | {
      status: "applied";
      login: string;
      /** blame 으로 물어본 상위 후보 수 */
      checkedFileCount: number;
      /** 그 가운데 사용자가 줄의 절반 이상을 쓴 파일 수 */
      authoredFileCount: number;
      /**
       * blame 을 받지 못해 사용자가 짠 파일로 치지 않은 파일 수. 물어본 파일의
       * 절반을 넘으면 `applied` 가 아니라 `unavailable` 이 됩니다.
       */
      unreadableFileCount: number;
      /**
       * 받은 줄 가운데 커밋 작성자가 GitHub 계정과 연결되지 않은 줄의 비율(0~1).
       * 커밋 이메일을 계정에 등록하지 않은 사람은 자기 줄이 여기로 빠져서, 본인
       * 저장소인데도 짠 파일이 0개로 나올 수 있습니다. 화면이 그때 커밋 이메일을
       * 확인하라고 안내할 자리입니다.
       */
      unlinkedLineShare: number;
      /**
       * 기본 브랜치 대신 blame 결과를 쓴 통합 브랜치 이름(`develop` 등). 그런 브랜치가
       * 없거나 쓰지 못했으면 없습니다. 선택 칸으로 둔 것은 이 칸이 생기기 전에 만든
       * 값(화면 세션, 테스트)이 그대로 맞게 하려는 것입니다.
       */
      integrationBranch?: string;
    }
  /** blame 을 받지 못해 거르지 않고 골랐습니다. */
  | {
      status: "unavailable";
      login: string;
      /**
       * 요청이 실패한 이유이거나, 요청은 됐지만 물어본 파일의 절반 넘게 blame 을
       * 받지 못한 `blame_incomplete` 입니다.
       */
      reason: GithubRepositoryFailure | "blame_incomplete";
    };

export type EvidenceDiagnosticReason = EvidenceExclusionReason | "selection_limit";

export type RepositoryEvidenceDiagnostics = {
  totalTreeEntries: number;
  eligibleFileCount: number;
  exclusions: Array<{
    reason: EvidenceDiagnosticReason;
    count: number;
    examplePaths: string[];
  }>;
};

export type RepositoryEvidencePreview = RepositoryEvidenceBundle & {
  diagnostics: RepositoryEvidenceDiagnostics;
};

type Fetcher = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

type GithubOptions = {
  fetcher?: Fetcher;
  timeoutMs?: number;
};

type CollectOptions = GithubOptions & {
  selectionLimits?: EvidenceSelectionLimits;
  contentLimits?: EvidenceContentLimits;
  /**
   * 사용자의 GitHub 아이디 (#372). 넘기면 이 사람이 짠 파일 안에서만 고릅니다.
   * 모양은 부르는 쪽이 `isGithubLogin`(`github-login.ts`)으로 먼저 확인합니다.
   */
  githubLogin?: string;
};

type BlobOptions = GithubOptions & {
  maxBlobBytes?: number;
};

type GithubRepoResponse = { private?: boolean; default_branch?: string };
type GithubCommitResponse = { sha?: string; commit?: { tree?: { sha?: string } } };
type GithubTreeResponse = {
  sha?: string;
  truncated?: boolean;
  tree?: RepositoryTreeFile[];
};
type GithubBlobResponse = { content?: string; encoding?: string };

function githubHeaders(): HeadersInit {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  return headers;
}

async function fetchGithub(
  path: string,
  { fetcher = fetch, timeoutMs = DEFAULT_TIMEOUT_MS }: GithubOptions = {},
  init: { method: "POST"; body: string } | undefined = undefined,
): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetcher(`${GITHUB_API}${path}`, {
      ...init,
      headers: init
        ? { ...githubHeaders(), "Content-Type": "application/json" }
        : githubHeaders(),
      signal: controller.signal,
      cache: "no-store",
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new GithubRepositoryError("timeout", "GitHub request timed out");
    }
    throw new GithubRepositoryError("unknown", "GitHub request failed");
  } finally {
    clearTimeout(timeout);
  }
}

function failureFromResponse(response: Response): GithubRepositoryError {
  if (response.status === 404) {
    return new GithubRepositoryError("not_found_or_private", "Repository was not found");
  }
  if (response.status === 401) {
    return new GithubRepositoryError("unauthorized", "GitHub rejected the token");
  }
  if (response.status === 403 || response.status === 429) {
    return new GithubRepositoryError("rate_limited", "GitHub request was rate limited");
  }
  return new GithubRepositoryError("unknown", `GitHub returned ${response.status}`);
}

async function fetchRequiredJson<T>(path: string, options: GithubOptions): Promise<T> {
  const response = await fetchGithub(path, options);
  if (!response.ok) throw failureFromResponse(response);
  try {
    return (await response.json()) as T;
  } catch {
    throw new GithubRepositoryError("unknown", "GitHub returned invalid JSON");
  }
}

async function fetchOptionalJson<T>(
  path: string,
  fallback: T,
  options: GithubOptions,
): Promise<T> {
  try {
    return await fetchRequiredJson<T>(path, options);
  } catch {
    return fallback;
  }
}

function encodeSegment(value: string): string {
  return encodeURIComponent(value);
}

/** 공개 저장소의 현재 커밋, 언어와 재귀 파일 트리를 한 번만 조회한다. */
export async function fetchPublicRepositorySnapshot(
  repositoryUrl: string,
  options: GithubOptions = {},
): Promise<GithubRepositorySnapshot> {
  const parsed = parseGithubUrl(repositoryUrl);
  if (!parsed) throw new GithubRepositoryError("invalid_url", "Invalid GitHub repository URL");

  const owner = encodeSegment(parsed.owner);
  const repo = encodeSegment(parsed.repo);
  const basePath = `/repos/${owner}/${repo}`;
  const repository = await fetchRequiredJson<GithubRepoResponse>(basePath, options);
  if (repository.private) {
    throw new GithubRepositoryError("not_found_or_private", "Private repositories are unsupported");
  }

  const defaultBranch = repository.default_branch ?? "main";
  const [languages, commit] = await Promise.all([
    fetchOptionalJson<Record<string, number>>(`${basePath}/languages`, {}, options),
    fetchRequiredJson<GithubCommitResponse>(
      `${basePath}/commits/${encodeSegment(defaultBranch)}`,
      options,
    ),
  ]);
  const commitSha = commit.sha;
  const treeSha = commit.commit?.tree?.sha;
  if (!commitSha || !treeSha) {
    throw new GithubRepositoryError("unknown", "GitHub commit metadata was incomplete");
  }

  const tree = await fetchRequiredJson<GithubTreeResponse>(
    `${basePath}/git/trees/${encodeSegment(treeSha)}?recursive=1`,
    options,
  );

  return {
    owner: parsed.owner,
    repo: parsed.repo,
    url: `https://github.com/${parsed.owner}/${parsed.repo}`,
    defaultBranch,
    commitSha,
    treeSha: tree.sha ?? treeSha,
    treeTruncated: tree.truncated ?? false,
    languages,
    files: (tree.tree ?? []).filter(
      (entry): entry is RepositoryTreeFile =>
        typeof entry.path === "string" &&
        typeof entry.type === "string" &&
        typeof entry.sha === "string" &&
        (entry.size === undefined ||
          (typeof entry.size === "number" && Number.isFinite(entry.size) && entry.size >= 0)),
    ),
  };
}

export async function fetchRepositoryTextFiles<T extends RepositoryTreeFile>(
  snapshot: GithubRepositorySnapshot,
  files: readonly T[],
  options: BlobOptions = {},
): Promise<Array<T & { content: string }>> {
  const maximumBlobBytes = options.maxBlobBytes ?? DEFAULT_SELECTION_LIMITS.maxFileBytes;
  const owner = encodeSegment(snapshot.owner);
  const repo = encodeSegment(snapshot.repo);
  const fetched: Array<(T & { content: string }) | null> = await Promise.all(
    files.map(async (file): Promise<(T & { content: string }) | null> => {
      try {
        const blob = await fetchRequiredJson<GithubBlobResponse>(
          `/repos/${owner}/${repo}/git/blobs/${encodeSegment(file.sha)}`,
          options,
        );
        if (blob.encoding !== "base64" || typeof blob.content !== "string") return null;
        const decoded = Buffer.from(blob.content.replace(/\s/g, ""), "base64");
        if (maximumBlobBytes <= 0 || decoded.byteLength > maximumBlobBytes) {
          return null;
        }
        const content = decoded.toString("utf-8");
        return { ...file, content };
      } catch {
        return null;
      }
    }),
  );
  return fetched.filter((file): file is T & { content: string } => file !== null);
}

function encodeGithubPath(path: string): string {
  return path.split("/").map(encodeURIComponent).join("/");
}

function githubBlobUrl(snapshot: GithubRepositorySnapshot, path: string): string {
  return `${snapshot.url}/blob/${encodeURIComponent(snapshot.commitSha)}/${encodeGithubPath(path)}`;
}

function sourceUrl(snapshot: GithubRepositorySnapshot, file: PreparedEvidenceFile): string {
  const base = githubBlobUrl(snapshot, file.path);
  // 개요로 줄인 내용은 이어진 한 토막이 아니라 앞부분과 정의 줄을 모은 것이라,
  // 가리킬 수 있는 줄 구간이 없습니다. 파일 전체를 가리킵니다.
  if (file.outlined) return base;
  return file.lineCount > 1 ? `${base}#L1-L${file.lineCount}` : `${base}#L1`;
}

/**
 * README 앞부분을 "저장소 설명" 으로 받습니다 (#340).
 *
 * 근거 파일 고르기와 따로 둡니다. 설명은 근거가 아니라서 근거 파일에 거는 조건
 * (직무, 사용자가 짠 파일인지)을 받지 않습니다 — 팀원이 쓴 README 여도 무엇을 만든
 * 저장소인지는 알려 줍니다. README 가 없거나 받지 못하면 null 이고, 분석은 근거
 * 파일만으로 이어집니다.
 */
async function collectRepositoryDescription(
  snapshot: GithubRepositorySnapshot,
  selectionLimits: EvidenceSelectionLimits,
  options: CollectOptions,
): Promise<RepositoryEvidenceBundle["description"]> {
  const file = selectRepositoryDescriptionFile(snapshot.files, selectionLimits);
  if (!file) return null;
  const [fetched] = await fetchRepositoryTextFiles(snapshot, [file], {
    ...options,
    maxBlobBytes: selectionLimits.maxFileBytes,
  });
  if (!fetched) return null;
  const prepared = prepareRepositoryDescription(fetched.path, fetched.content);
  return prepared
    ? { ...prepared, sourceUrl: githubBlobUrl(snapshot, prepared.path) }
    : null;
}

type BlameRange = {
  startingLine?: number;
  endingLine?: number;
  commit?: { author?: { user?: { login?: string } | null } | null } | null;
};

type BlameResponse = {
  data?: {
    repository?: {
      object?: Record<string, { ranges?: BlameRange[] } | null> | null;
    } | null;
  } | null;
};

const BLAME_FIELDS = "ranges { startingLine endingLine commit { author { user { login } } } }";

/** 파일 하나의 줄 수. `mine` 은 사용자가, `unlinked` 는 계정과 연결되지 않은 작성자가 쓴 줄입니다. */
type BlameLineCount = { total: number; mine: number; unlinked: number };

/**
 * 파일마다 `login` 이 쓴 줄 수를 GraphQL blame 요청 한 번으로 받습니다.
 *
 * 경로는 질의 글자에 넣지 않고 변수로 넘깁니다. 파일 이름에 따옴표나 중괄호가
 * 있어도 질의가 깨지지 않습니다.
 *
 * blame 을 받지 못한 파일은 null 입니다. GraphQL 은 일부 필드만 실패하면 그 필드를
 * null 로 주고, 경로를 찾지 못하면 오류 없이 빈 `ranges` 를 줍니다. 물어본 경로는
 * 모두 그 커밋에 있는 빈 파일이 아닌 파일이라, 둘 다 받지 못한 것으로 봅니다.
 *
 * squash 머지 커밋의 작성자는 PR 을 올린 사람이라 blame 을 그대로 씁니다(#372 측정
 * 댓글). 작성자가 GitHub 계정과 연결되지 않은 줄은 누구의 줄로도 세지 않고
 * `unlinked` 로 따로 셉니다.
 */
async function fetchBlameLineCounts(
  snapshot: GithubRepositorySnapshot,
  /** blame 할 커밋. 보통 분석하는 커밋이고, 통합 브랜치에서 다시 볼 때는 그 브랜치 끝 커밋입니다. */
  oid: string,
  paths: readonly string[],
  login: string,
  options: GithubOptions,
): Promise<Map<string, BlameLineCount | null>> {
  const variables: Record<string, string> = {
    owner: snapshot.owner,
    name: snapshot.repo,
    oid,
  };
  const declarations = ["$owner: String!", "$name: String!", "$oid: GitObjectID!"];
  const fields = paths.map((path, index) => {
    variables[`p${index}`] = path;
    declarations.push(`$p${index}: String!`);
    return `f${index}: blame(path: $p${index}) { ${BLAME_FIELDS} }`;
  });
  const query = `query(${declarations.join(", ")}) { repository(owner: $owner, name: $name) { object(oid: $oid) { ... on Commit { ${fields.join(" ")} } } } }`;

  const response = await fetchGithub("/graphql", options, {
    method: "POST",
    body: JSON.stringify({ query, variables }),
  });
  if (!response.ok) throw failureFromResponse(response);
  let json: BlameResponse;
  try {
    json = (await response.json()) as BlameResponse;
  } catch {
    throw new GithubRepositoryError("unknown", "GitHub returned invalid JSON");
  }
  const commit = json.data?.repository?.object;
  if (!commit) throw new GithubRepositoryError("unknown", "GitHub blame returned no commit");

  const wanted = login.toLowerCase();
  return new Map(
    paths.map((path, index): [string, BlameLineCount | null] => {
      const ranges = commit[`f${index}`]?.ranges;
      if (!ranges) return [path, null];
      const count: BlameLineCount = { total: 0, mine: 0, unlinked: 0 };
      for (const range of ranges) {
        const lines = (range.endingLine ?? 0) - (range.startingLine ?? 0) + 1;
        if (!Number.isFinite(lines) || lines <= 0) continue;
        count.total += lines;
        const author = range.commit?.author?.user?.login;
        if (!author) count.unlinked += lines;
        else if (author.toLowerCase() === wanted) count.mine += lines;
      }
      return [path, count.total > 0 ? count : null];
    }),
  );
}

/**
 * 통합 브랜치로 볼 이름. 팀 프로젝트에서 기능 브랜치를 먼저 모으고, 모은 것을 기본
 * 브랜치로 합칠 때 쓰는 브랜치입니다.
 */
const INTEGRATION_BRANCHES = ["develop", "dev", "development"] as const;

type IntegrationResponse = {
  data?: {
    repository?: Record<
      string,
      { target?: { oid?: string } | null; totalCount?: number } | null
    > | null;
  } | null;
};

/**
 * 기본 브랜치로 통째로 합쳐 온 통합 브랜치를 찾습니다(#376 다음, 예령님 점검).
 *
 * `develop` 을 기본 브랜치로 squash 해서 합치는 저장소에서는, 그 PR 을 올린 사람이
 * 안에 든 모든 줄의 작성자가 됩니다. 기본 브랜치 blame 으로는 나머지 팀원의 코드가
 * 그 사람 것으로 잡힙니다(meetlink-fe 의 `src/lib/firebase.ts` 99줄이 `Develop (#38)`
 * 로 잡힘). 통합 브랜치에는 기능 브랜치를 합친 커밋이 그대로 있어 원래 작성자가
 * 남습니다.
 *
 * 브랜치가 있는 것만으로는 쓰지 않습니다. 그 브랜치에서 기본 브랜치로 PR 을 합친
 * 적이 있어야 합니다. 이름만 같은 개인 브랜치나 버려진 브랜치를 잘못 믿지 않으려는
 * 것입니다. 줄마다 어느 PR 에서 왔는지 물으면 이 경우를 더 정확히 가릴 수 있지만,
 * 측정해 보니 blame 요청이 7~9.6초로 늘어 요청 하나의 상한(8초)을 넘었습니다.
 * 이 질의는 비용 1점, 0.5~0.8초입니다.
 */
async function findIntegrationBranch(
  snapshot: GithubRepositorySnapshot,
  options: GithubOptions,
): Promise<{ name: string; oid: string } | null> {
  /* 브랜치 이름은 위 상수라 질의 글자에 바로 넣어도 됩니다. */
  const fields = INTEGRATION_BRANCHES.flatMap((branch, index) => [
    `b${index}: ref(qualifiedName: "refs/heads/${branch}") { target { oid } }`,
    `p${index}: pullRequests(baseRefName: $base, headRefName: "${branch}", states: MERGED, first: 1) { totalCount }`,
  ]);
  const query = `query($owner: String!, $name: String!, $base: String!) { repository(owner: $owner, name: $name) { ${fields.join(" ")} } }`;
  const response = await fetchGithub("/graphql", options, {
    method: "POST",
    body: JSON.stringify({
      query,
      variables: { owner: snapshot.owner, name: snapshot.repo, base: snapshot.defaultBranch },
    }),
  });
  if (!response.ok) throw failureFromResponse(response);
  const json = (await response.json()) as IntegrationResponse;
  const repository = json.data?.repository;
  if (!repository) return null;

  for (const [index, name] of INTEGRATION_BRANCHES.entries()) {
    if (name === snapshot.defaultBranch) continue;
    const oid = repository[`b${index}`]?.target?.oid;
    const merged = repository[`p${index}`]?.totalCount ?? 0;
    /* 기본 브랜치와 같은 커밋이면 다시 볼 것이 없습니다. */
    if (oid && merged > 0 && oid !== snapshot.commitSha) return { name, oid };
  }
  return null;
}

/**
 * 사용자가 짠 파일 경로를 구합니다 (#372).
 *
 * 저장소 전체가 아니라 파일 고르기가 매긴 상위 후보만 blame 으로 묻습니다. 고를
 * 8칸은 어차피 상위 후보에서 나오고, 전체를 물으면 큰 저장소에서 호출이 수십 번으로
 * 늘어납니다. 상위 후보 밖의 파일은 사용자가 짰어도 고르지 않습니다. 직무 칸 파일만
 * 칸마다 몇 개 더 묻습니다(`ROLE_FILE_BLAME_CANDIDATES`).
 *
 * 받지 못한 파일이 몇 개뿐이면 그 파일만 사용자가 짠 파일로 치지 않습니다. 팀원
 * 코드가 내 경험으로 나오는 쪽을 막는 장치라서, 모를 때는 빼는 쪽으로 틀립니다.
 * 요청 자체가 실패하거나 물어본 파일의 절반 넘게 받지 못하면 반대로 거르지
 * 않습니다. 그때는 짠 파일이 없다고 단정할 근거가 없습니다(#376 리뷰).
 *
 * 통합 브랜치(`findIntegrationBranch`)가 있으면 같은 파일을 그 브랜치에서도 blame 하고,
 * 거기서 받은 파일은 그 결과를 씁니다. 기본 브랜치 blame 과 나란히 불러서 기다리는
 * 시간은 거의 늘지 않습니다. 통합 브랜치 쪽이 실패하거나 그 브랜치에 없는 파일은
 * 기본 브랜치 결과를 씁니다. 보완하는 장치라서 분석을 막지 않습니다.
 */
async function findAuthoredPaths(
  snapshot: GithubRepositorySnapshot,
  roleId: string,
  limits: EvidenceSelectionLimits,
  options: CollectOptions,
): Promise<{ authorship: AuthorshipFilter; authoredPaths?: ReadonlySet<string> }> {
  const login = options.githubLogin;
  if (!login) return { authorship: { status: "not_requested" } };

  const candidates = [
    ...new Set([
      ...selectRepositoryEvidenceFiles(snapshot.files, roleId, {
        ...limits,
        maxFiles: Math.max(limits.maxFiles, AUTHORSHIP_CANDIDATE_FILES),
      }).map((file) => file.path),
      ...listRoleFileCandidates(snapshot.files, roleId, ROLE_FILE_BLAME_CANDIDATES, limits),
    ]),
  ];
  const batches: string[][] = [];
  for (let start = 0; start < candidates.length; start += BLAME_BATCH_SIZE) {
    batches.push(candidates.slice(start, start + BLAME_BATCH_SIZE));
  }

  const blameAt = async (oid: string) =>
    new Map(
      (
        await Promise.all(
          batches.map((batch) => fetchBlameLineCounts(snapshot, oid, batch, login, options)),
        )
      ).flatMap((byPath) => [...byPath]),
    );

  /* 통합 브랜치 쪽은 던지지 않습니다. 실패하면 null 이고 기본 브랜치 결과만 씁니다. */
  const onIntegration = findIntegrationBranch(snapshot, options)
    .then(async (branch) =>
      branch ? { name: branch.name, counts: await blameAt(branch.oid) } : null,
    )
    .catch(() => null);

  let onDefault: Map<string, BlameLineCount | null>;
  try {
    onDefault = await blameAt(snapshot.commitSha);
  } catch (error) {
    const reason = error instanceof GithubRepositoryError ? error.reason : "unknown";
    return { authorship: { status: "unavailable", login, reason } };
  }
  const integration = await onIntegration;
  const counts: Array<[string, BlameLineCount | null]> = candidates.map((path) => [
    path,
    integration?.counts.get(path) ?? onDefault.get(path) ?? null,
  ]);

  const unreadableFileCount = counts.filter(([, count]) => count === null).length;
  if (unreadableFileCount * 2 > candidates.length) {
    return { authorship: { status: "unavailable", login, reason: "blame_incomplete" } };
  }

  const authoredPaths = new Set<string>();
  let totalLines = 0;
  let unlinkedLines = 0;
  for (const [path, count] of counts) {
    if (!count) continue;
    totalLines += count.total;
    unlinkedLines += count.unlinked;
    if (count.mine / count.total >= AUTHORED_LINE_SHARE) authoredPaths.add(path);
  }
  return {
    authorship: {
      status: "applied",
      login,
      checkedFileCount: candidates.length,
      authoredFileCount: authoredPaths.size,
      unreadableFileCount,
      unlinkedLineShare: totalLines > 0 ? Math.round((unlinkedLines / totalLines) * 100) / 100 : 0,
      ...(integration ? { integrationBranch: integration.name } : {}),
    },
    authoredPaths,
  };
}

async function collectFromSnapshot(
  snapshot: GithubRepositorySnapshot,
  roleId: string,
  options: CollectOptions,
): Promise<RepositoryEvidenceBundle> {
  const selectionLimits = options.selectionLimits ?? DEFAULT_SELECTION_LIMITS;
  // README 는 사용자가 짠 파일인지와 상관없이 보내서, blame 을 기다리지 않고 먼저
  // 받기 시작합니다. 이 함수는 실패해도 null 을 돌려주고 던지지 않습니다.
  const descriptionPromise = collectRepositoryDescription(snapshot, selectionLimits, options);
  const { authorship, authoredPaths } = await findAuthoredPaths(
    snapshot,
    roleId,
    selectionLimits,
    options,
  );
  const selected = selectRepositoryEvidenceFiles(
    snapshot.files,
    roleId,
    selectionLimits,
    authoredPaths ? { authoredPaths } : {},
  );
  // 근거 파일과 함께 받습니다. 호출 하나가 늘지만 기다리는 시간은 늘지 않습니다.
  const [fetched, description] = await Promise.all([
    fetchRepositoryTextFiles(snapshot, selected, {
      ...options,
      maxBlobBytes: selectionLimits.maxFileBytes,
    }),
    descriptionPromise,
  ]);
  // 따로 보내는 파일(배포 설정)은 내용 한도도 따로 씁니다. 같은 한도에 넣으면 파일이
  // 하나 늘어난 만큼 근거 파일 8개가 더 잘려 갑니다.
  const prepared = [
    ...prepareEvidenceFiles(
      fetched.filter((file) => !file.extra),
      options.contentLimits ?? DEFAULT_CONTENT_LIMITS,
    ),
    ...prepareEvidenceFiles(
      fetched.filter((file) => file.extra),
      EXTRA_FILE_CONTENT_LIMITS,
    ),
  ];
  const files = prepared.map((file) => ({
    ...file,
    // 개요일 때 이 구간은 "원문의 1~N 번째 줄" 이 아니라 "보낸 내용의 길이" 입니다.
    // outlined 를 같이 보내 화면과 프롬프트가 구분할 수 있게 합니다.
    startLine: 1,
    endLine: Math.max(1, file.lineCount),
    sourceUrl: sourceUrl(snapshot, file),
  }));
  const collectedPaths = new Set(files.map((file) => file.path));
  const omittedFiles = selected
    .filter((file) => !collectedPaths.has(file.path))
    .map((file) => ({ ...file, sourceUrl: githubBlobUrl(snapshot, file.path) }));

  return {
    repository: {
      owner: snapshot.owner,
      repo: snapshot.repo,
      url: snapshot.url,
      defaultBranch: snapshot.defaultBranch,
      commitSha: snapshot.commitSha,
      treeSha: snapshot.treeSha,
      treeTruncated: snapshot.treeTruncated,
    },
    selectionVersion: EVIDENCE_SELECTION_VERSION,
    languages: snapshot.languages,
    files,
    selectedFileCount: selected.length,
    omittedFileCount: omittedFiles.length,
    omittedFiles,
    description,
    authorship,
  };
}

const DIAGNOSTIC_REASON_ORDER: readonly EvidenceDiagnosticReason[] = [
  "not_a_file",
  "unsafe_path",
  "oversized",
  "sensitive_path",
  "generated_or_binary",
  "unsupported_file_type",
  "selection_limit",
];

function buildDiagnostics(
  snapshot: GithubRepositorySnapshot,
  roleId: string,
  selectedPaths: ReadonlySet<string>,
  limits: EvidenceSelectionLimits,
): RepositoryEvidenceDiagnostics {
  const pathsByReason = new Map<EvidenceDiagnosticReason, string[]>();
  let eligibleFileCount = 0;

  for (const file of snapshot.files) {
    const exclusion = evidenceExclusionReason(file, limits);
    if (exclusion) {
      const paths = pathsByReason.get(exclusion) ?? [];
      paths.push(file.path);
      pathsByReason.set(exclusion, paths);
      continue;
    }

    if (rankEvidenceFile(file, roleId, limits)) eligibleFileCount += 1;
    if (!selectedPaths.has(file.path)) {
      const paths = pathsByReason.get("selection_limit") ?? [];
      paths.push(file.path);
      pathsByReason.set("selection_limit", paths);
    }
  }

  return {
    totalTreeEntries: snapshot.files.length,
    eligibleFileCount,
    exclusions: DIAGNOSTIC_REASON_ORDER.flatMap((reason) => {
      const paths = pathsByReason.get(reason);
      if (!paths?.length) return [];
      return [{ reason, count: paths.length, examplePaths: paths.sort().slice(0, 5) }];
    }),
  };
}

/** 직무에 맞는 최대 8개 파일을 가져와 마스킹과 글자 예산을 적용한다. */
export async function collectRepositoryEvidence(
  repositoryUrl: string,
  roleId: string,
  options: CollectOptions = {},
): Promise<RepositoryEvidenceBundle> {
  const snapshot = await fetchPublicRepositorySnapshot(repositoryUrl, options);
  return collectFromSnapshot(snapshot, roleId, options);
}

/** 개발 환경에서 선별 결과와 제외 이유를 사람이 검증할 수 있게 만든 진단 묶음. */
export async function previewRepositoryEvidence(
  repositoryUrl: string,
  roleId: string,
  options: CollectOptions = {},
): Promise<RepositoryEvidencePreview> {
  const snapshot = await fetchPublicRepositorySnapshot(repositoryUrl, options);
  const evidence = await collectFromSnapshot(snapshot, roleId, options);
  const limits = options.selectionLimits ?? DEFAULT_SELECTION_LIMITS;
  // 고른 파일은 받은 것과 못 받은 것으로 나뉘어 담겨 있습니다. 여기서 다시 고르면
  // 사용자가 짠 파일만 고른 결과(#372)와 진단이 서로 다른 목록을 보게 됩니다.
  const selectedPaths = new Set(
    [...evidence.files, ...evidence.omittedFiles].map((file) => file.path),
  );

  return {
    ...evidence,
    diagnostics: buildDiagnostics(snapshot, roleId, selectedPaths, limits),
  };
}
