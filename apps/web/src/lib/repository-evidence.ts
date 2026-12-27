/**
 * GitHub 파일 트리에서 LLM에 전달할 근거 후보를 고르는 순수 함수 모음.
 *
 * 이 모듈은 네트워크와 Node 전용 API에 의존하지 않는다. 저장소 내용은 신뢰할 수
 * 없는 입력이므로 경로, 크기와 파일 종류를 허용 목록 중심으로 판단한다.
 */

import {
  matchesRoleFile,
  roleFileSlotsFor,
  type RoleFileRule,
} from "./role-files";

export type RepositoryTreeFile = {
  path: string;
  type: string;
  sha: string;
  size?: number;
};

export type EvidenceFileKind =
  "readme" | "manifest" | "delivery" | "test" | "source";

export type EvidenceExclusionReason =
  | "not_a_file"
  | "unsafe_path"
  | "oversized"
  | "empty"
  | "sensitive_path"
  | "generated_or_binary"
  | "unsupported_file_type";

export type SelectedEvidenceFile = RepositoryTreeFile & {
  kind: EvidenceFileKind;
  score: number;
  /**
   * `maxFiles` 밖에서 따로 보내는 파일이면 true (#340). 지금은 배포 설정 파일 하나입니다
   * (`pickExtraDeliveryFile`). 내용 한도도 따로 씁니다(`EXTRA_FILE_CONTENT_LIMITS`).
   */
  extra?: true;
};

export type RepositoryTextFile = SelectedEvidenceFile & {
  content: string;
};

export type PreparedEvidenceFile = Omit<RepositoryTextFile, "content"> & {
  content: string;
  lineCount: number;
  truncated: boolean;
  /**
   * 내용이 이어진 한 토막이 아니라 앞부분 + 정의 줄 모음일 때 true. 이때는 줄 번호
   * 구간으로 가리킬 수 있는 자리가 없으므로 근거 링크에 `#L` 을 붙이지 않습니다.
   */
  outlined: boolean;
};

export type EvidenceSelectionLimits = {
  maxFiles: number;
  maxFileBytes: number;
};

export type EvidenceContentLimits = {
  maxTotalCharacters: number;
  maxCharactersPerFile: number;
};

export const DEFAULT_SELECTION_LIMITS: EvidenceSelectionLimits = {
  maxFiles: 8,
  maxFileBytes: 100_000,
};

export const DEFAULT_CONTENT_LIMITS: EvidenceContentLimits = {
  maxTotalCharacters: 40_000,
  maxCharactersPerFile: 12_000,
};

/**
 * 따로 보내는 파일(`extra`)의 내용 한도 (#340).
 *
 * 근거 파일 8개의 한도(`DEFAULT_CONTENT_LIMITS`, 합쳐 40,000자)에서 덜어 내지 않습니다.
 * 같은 한도에 넣으면 파일이 하나 늘어난 만큼 나머지 8개가 더 잘려 갑니다.
 */
export const EXTRA_FILE_CONTENT_LIMITS: EvidenceContentLimits = {
  maxTotalCharacters: 6_000,
  maxCharactersPerFile: 6_000,
};

/** 파일 선별 규칙이 바뀌면 분석 결과와 함께 올려 이전 결과와 구분한다. */
export const EVIDENCE_SELECTION_VERSION = 27;

/**
 * "저장소 설명" 으로 보내는 README 앞부분의 글자 수 상한 (#340).
 *
 * 근거 파일 예산(`DEFAULT_CONTENT_LIMITS`, 4만 자)과 따로 셉니다. README 는 무엇을
 * 만든 저장소인지 알려 줄 뿐 근거가 되지 못하므로, 근거 파일의 몫을 덜어 주지 않습니다.
 */
export const REPOSITORY_DESCRIPTION_MAX_CHARACTERS = 3_000;

const MANIFEST_NAMES = new Set([
  "package.json",
  "requirements.txt",
  "pyproject.toml",
  "pipfile",
  "pom.xml",
  "build.gradle",
  "build.gradle.kts",
  "go.mod",
  "cargo.toml",
  "gemfile",
  "composer.json",
  "pubspec.yaml",
  // Swift Package Manager 와 Tuist 의 의존성 선언입니다(#340). 없으면 iOS 저장소는
  // 설정 칸이 늘 비었습니다. Tuist 의 모듈별 `Project.swift` 는 넣지 않았습니다 —
  // iOS 표본 두 곳 모두 `Tuist/Package.swift` 가 더 위에 있어 넣어도 결과가 같습니다.
  "package.swift",
]);

const LOCKFILE_NAMES = new Set([
  "package-lock.json",
  "npm-shrinkwrap.json",
  "yarn.lock",
  "pnpm-lock.yaml",
  "bun.lock",
  "bun.lockb",
  "pipfile.lock",
  "poetry.lock",
  "uv.lock",
  "cargo.lock",
  "gemfile.lock",
  "composer.lock",
  "go.sum",
  "pubspec.lock",
]);

const EXCLUDED_SEGMENTS = new Set([
  "node_modules",
  "vendor",
  "dist",
  "build",
  "out",
  "coverage",
  ".next",
  "target",
  ".venv",
  "venv",
  "__pycache__",
  ".git",
  ".idea",
  ".vscode",
]);

const BINARY_EXTENSIONS = new Set([
  ".7z",
  ".a",
  ".avi",
  ".bin",
  ".class",
  ".db",
  ".dmg",
  ".doc",
  ".docx",
  ".eot",
  ".exe",
  ".gif",
  ".gz",
  ".ico",
  ".jar",
  ".jpeg",
  ".jpg",
  ".lockb",
  ".mov",
  ".mp3",
  ".mp4",
  ".o",
  ".otf",
  ".pdf",
  ".png",
  ".pyc",
  ".sqlite",
  ".tar",
  ".tif",
  ".tiff",
  ".ttf",
  ".wav",
  ".webm",
  ".webp",
  ".woff",
  ".woff2",
  ".xls",
  ".xlsx",
  ".zip",
]);

const SOURCE_EXTENSIONS = new Set([
  ".c",
  ".cc",
  ".cpp",
  ".cs",
  ".dart",
  ".ex",
  ".exs",
  ".go",
  ".graphql",
  ".gql",
  ".h",
  ".hpp",
  ".ipynb",
  ".java",
  ".js",
  ".jsx",
  ".kt",
  ".kts",
  ".mjs",
  ".php",
  ".proto",
  ".py",
  ".rb",
  ".rs",
  ".scala",
  ".sh",
  ".sql",
  ".svelte",
  ".swift",
  ".ts",
  ".tsx",
  ".vue",
]);


/**
 * 설계 §11.2 는 README·설정 파일만 인용한 `strong_signal` 을 서버가 자동으로
 * `needs_confirmation` 으로 낮춘다고 정해 뒀다. 즉 강한 근거를 만들 수 있는 것은
 * 구현 코드와 테스트뿐이다. 그런데 전에는 readme 100 · manifest 88 이 source 35 를
 * 크게 앞서서, 강한 근거를 만들 수 없는 파일이 예산을 먼저 가져갔다.
 */
const KIND_BASE_SCORE: Record<EvidenceFileKind, number> = {
  source: 70,
  test: 58,
  readme: 62,
  manifest: 52,
  delivery: 50,
};

/**
 * 종류별로 미리 떼어 두는 자리. 전에는 source 4 · readme 1 · manifest 1 ·
 * delivery 1 · test 1 로 예산 8칸을 정확히 채워서, 무엇이 들어갈지가 점수가 아니라
 * 이 표로 정해졌다 — 저장소가 무엇이든 README 한 개와 Dockerfile 한 개가 두 칸을
 * 가져갔다.
 *
 * README 와 배포 설정의 자리를 뺐다. 표본 36개에서 재현율이 59.8% → 66.3% 로 오르고
 * 낭비율이 55.0% → 50.1% 로 내려간다. 금지가 아니라 예약 해제다 — 구현 후보가 모자란
 * 작은 저장소에서는 FALLBACK_KIND_ORDER 를 타고 여전히 들어온다. (README 는 #340
 * 에서 근거 파일 자리를 아예 쓰지 않게 됐다 — `selectRepositoryDescriptionFile`.)
 *
 * 남은 둘은 빼 보고 남겼다. 매니페스트를 빼면 64.8%, 테스트를 빼면 62.2% 로 떨어진다.
 */
/**
 * 같은 폴더에서 이미 뽑은 파일 하나당 깎는 점수.
 *
 * 중복으로 버려진 파일을 전수로 보니 거의 전부 같은 폴더의 형제였습니다 —
 * `routes/v1` 아래 라우터 셋, `db/models` 아래 모델 여섯, `service` 폴더 아래 서비스 셋.
 * 형제는 대개 같은 방식으로 짜여 있어 하나만 봐도 판단이 끝납니다.
 *
 * 0·5·8·12·16·20·30 을 재 보고 8 을 골랐습니다. 재현율 67.8% → 69.8%, 중복 33건 →
 * 22건. 더 세게 깎으면 형제가 아닌 좋은 파일까지 밀려나 재현율이 도로 떨어집니다.
 */
const SIBLING_DECAY = 8;

/**
 * 직무 파일 목록 하나에 떼어 두는 자리 수. `role-files/` 의 목록에 맞는 파일이 씁니다.
 * 목록이 둘인 직무(서버·백엔드, 모바일)는 목록마다 한 칸씩 씁니다(`roleFileSlotsFor`).
 */
const ROLE_FILE_SLOTS = 1;

const KIND_QUOTAS: readonly [EvidenceFileKind, number][] = [
  ["source", 6],
  ["manifest", 1],
  ["test", 1],
];

/**
 * 예약된 자리를 이만큼도 안 되는 파일에 쓰지 않습니다.
 *
 * 예약 자리는 **그 종류를 한 칸 보장하는** 장치인데, 보장이 곧 낭비가 되는 경우가
 * 있었습니다 — 45바이트짜리 `Gemfile`(fastlane 한 줄), 350바이트짜리
 * `ExampleUnitTest.kt`(안드로이드가 만들어 준 빈 테스트)가 예약 자리를 가져가고
 * 정작 볼 것은 8칸 밖으로 밀렸습니다. 이만한 파일은 그 종류의 근거가 되지 못합니다.
 *
 * 100·150·200·250·300·400 을 재 보고 200~300 이 평평해서 가운데인 250 을
 * 골랐습니다(재현율 69.9% → 70.9%). 400 에서는 진짜 작은 매니페스트까지 밀려나
 * 70.8% 로 도로 떨어집니다.
 *
 * **금지가 아니라 예약 해제입니다.** 예약 자리를 못 쓸 뿐, 남은 자리는
 * FALLBACK_KIND_ORDER 를 타고 여전히 채울 수 있습니다.
 *
 * 도구가 만들어 준 파일도 같은 이유로 예약 자리를 쓰지 못합니다. **`isFrameworkBoilerplate`
 * 가 잡는 것 전부입니다** — `FRAMEWORK_BOILERPLATE`(`manage.py` `wsgi.py` `asgi.py`
 * `apps.py` `mockServiceWorker.js`), `ExampleUnitTest.kt` 꼴의 예제, 템플릿 크기의
 * `widget_test.dart` 와 Expo 템플릿 파일, shadcn/ui 가 만든 부품. 감점만으로는 모자랐습니다 — 테스트를 따로 쓰지 않은 Flutter
 * 저장소에서 `widget_test.dart` 가 유일한 테스트 후보라, 점수와 상관없이 테스트
 * 자리를 가져갔습니다(#258). 표본 43개는 이 해제 전후로 결과가 같습니다.
 */
const QUOTA_MIN_BYTES = 250;

const FALLBACK_KIND_ORDER: readonly EvidenceFileKind[] = [
  "source",
  "test",
  "delivery",
  "manifest",
];

function basename(path: string): string {
  const index = path.lastIndexOf("/");
  return index === -1 ? path : path.slice(index + 1);
}

function extension(path: string): string {
  const name = basename(path);
  const index = name.lastIndexOf(".");
  return index <= 0 ? "" : name.slice(index).toLowerCase();
}

function pathSegments(path: string): string[] {
  return path.toLowerCase().split("/");
}

function isSafePath(path: string): boolean {
  if (
    !path ||
    path.startsWith("/") ||
    path.includes("\\") ||
    path.includes("\0")
  )
    return false;
  return !path
    .split("/")
    .some((segment) => segment === "" || segment === "." || segment === "..");
}

function isSensitivePath(path: string): boolean {
  const lower = path.toLowerCase();
  const name = basename(lower);
  if (name === ".env" || name.startsWith(".env.")) return true;
  if (/^id_(?:rsa|dsa|ecdsa|ed25519)(?:\.pub)?$/.test(name)) return true;
  if (/\.(?:pem|key|p12|pfx)$/.test(name)) return true;
  return /^(?:credentials?|secrets?)(?:\..+)?$/.test(name);
}

function isGeneratedOrBinaryPath(path: string): boolean {
  const lower = path.toLowerCase();
  const name = basename(lower);
  const segments = pathSegments(lower);
  if (segments.some((segment) => EXCLUDED_SEGMENTS.has(segment))) return true;
  if (LOCKFILE_NAMES.has(name) || BINARY_EXTENSIONS.has(extension(name)))
    return true;
  if (
    name.endsWith(".min.js") ||
    name.endsWith(".min.css") ||
    name.endsWith(".map")
  )
    return true;
  if (name.endsWith(".generated.ts") || name.endsWith(".generated.js"))
    return true;
  return isDartCodegen(name, segments);
}

/**
 * Dart 코드 생성기가 만든 파일 (#340).
 *
 * `build_runner` 가 만드는 `*.g.dart` · `*.freezed.dart` 와, 번역 도구가 `generated/`
 * 아래 만드는 `l10n.dart` · `intl/messages_ko.dart` 입니다. 첫 줄이
 * `// GENERATED CODE - DO NOT MODIFY BY HAND` 라 사람이 고치지 않습니다. Flutter 점검
 * (trouble-painter)에서 8칸 중 5칸을 이것이 가져갔고, 그 저장소의 `analysis_options.yaml`
 * 도 같은 세 가지를 분석에서 뺍니다.
 *
 * 다른 생성기가 이름에 붙이는 표시도 같이 뺍니다(#388 리뷰). mockito 의 `.mocks.dart`,
 * auto_route 의 `.gr.dart`, flutter_gen 의 `.gen.dart`, protobuf 의 `.pb.dart` ·
 * `.pbenum.dart` · `.pbjson.dart` · `.pbgrpc.dart` · `.pbserver.dart` 입니다. 각 생성기
 * 저장소의 README 와 코드에서 확인했습니다. injectable 의 `.config.dart` 는 넣지
 * 않았습니다. `app.config.dart` 처럼 사람이 짠 설정 파일과 이름이 겹칠 수 있습니다.
 *
 * `generated/` 폴더는 `.dart` 파일만 뺍니다. 다른 언어에서는 이 이름의 폴더를 점검에서
 * 본 적이 없습니다.
 */
const DART_CODEGEN_SUFFIX =
  /\.(?:g|freezed|mocks|gr|gen|pb|pbenum|pbjson|pbgrpc|pbserver)\.dart$/;

function isDartCodegen(name: string, segments: readonly string[]): boolean {
  if (!name.endsWith(".dart")) return false;
  if (DART_CODEGEN_SUFFIX.test(name)) return true;
  return segments.slice(0, -1).includes("generated");
}

function isReadme(path: string): boolean {
  return /^readme(?:\.[^/]+)?$/i.test(basename(path));
}

export function isRecognizedManifestPath(path: string): boolean {
  return MANIFEST_NAMES.has(basename(path).toLowerCase());
}

export function isDockerfilePath(path: string): boolean {
  return /^dockerfile(?:\.[^/]+)?$/i.test(basename(path));
}

function isDeliveryFile(path: string): boolean {
  const lower = path.toLowerCase();
  const name = basename(lower);
  return (
    isDockerfilePath(path) ||
    name === "docker-compose.yml" ||
    name === "docker-compose.yaml" ||
    name === "compose.yml" ||
    name === "compose.yaml" ||
    name === "jenkinsfile" ||
    name === ".gitlab-ci.yml" ||
    name === ".gitlab-ci.yaml" ||
    name === "makefile" ||
    name.endsWith(".tf") ||
    lower.startsWith(".github/workflows/") ||
    lower.includes("/helm/") ||
    lower.includes("/k8s/") ||
    lower.includes("/kubernetes/")
  );
}

function isTestFile(path: string): boolean {
  const lower = path.toLowerCase();
  const name = basename(lower);
  const segments = pathSegments(lower);
  return (
    segments.some((segment) =>
      ["test", "tests", "__tests__", "spec", "specs"].includes(segment),
    ) || /(?:^|[._-])(?:test|spec)\.[^.]+$/.test(name)
  );
}

function kindOf(path: string): EvidenceFileKind | null {
  if (isReadme(path)) return "readme";
  if (isRecognizedManifestPath(path)) return "manifest";
  if (isDeliveryFile(path)) return "delivery";
  if (!SOURCE_EXTENSIONS.has(extension(path))) return null;
  return isTestFile(path) ? "test" : "source";
}

/** 개발용 진단과 실제 선별이 같은 제외 규칙을 사용하도록 사유를 한 곳에서 계산한다. */
export function evidenceExclusionReason(
  file: RepositoryTreeFile,
  limits: EvidenceSelectionLimits = DEFAULT_SELECTION_LIMITS,
): EvidenceExclusionReason | null {
  if (file.type !== "blob") return "not_a_file";
  if (!isSafePath(file.path)) return "unsafe_path";
  if ((file.size ?? 0) > limits.maxFileBytes) return "oversized";
  // 빈 파일은 근거가 될 수 없습니다. Python 의 `__init__.py` 처럼 0바이트로 존재만
  // 하는 파일이 예산 한 칸을 가져가고 있었습니다.
  if (file.size === 0) return "empty";
  if (isSensitivePath(file.path)) return "sensitive_path";
  if (isGeneratedOrBinaryPath(file.path)) return "generated_or_binary";
  if (!kindOf(file.path)) return "unsupported_file_type";
  return null;
}

/**
 * 직무 신호는 **이름이 있는 자리에서만** 셉니다 — 파일명과 그 바로 위 폴더입니다.
 *
 * 전에는 경로 전체에서 부분일치를 봤습니다. 그래서 `imageserver/...` 로 시작하는
 * 곁다리 서비스가 backend 신호 `server` 에 걸려, 1KB 짜리 보일러플레이트가 본체
 * 컨트롤러(4.8KB)를 이겼습니다. 조상 디렉터리 이름은 그 파일이 무엇인지 말해 주지
 * 않습니다.
 */
/**
 * 모노레포에서 하위 프로젝트가 어느 직무의 것인지 짐작하는 이름들.
 *
 * 디렉터리 이름 하나로 단정하지 않고, **그 디렉터리에 자기 매니페스트가 있을 때만**
 * 하위 프로젝트로 봅니다. Next.js 의 `app/` 라우트 폴더나 Rails 의 `app/` 처럼 이름만
 * 겹치는 경우를 걸러내기 위해서입니다.
 */
/** 서로의 폴더를 나눠 쓰는 직무들. 이 사이에는 하위 프로젝트 벌점을 주지 않습니다. */
const SERVER_SIDE_ROLES = new Set(["backend", "data-ai"]);

/**
 * 하위 프로젝트의 폴더 이름이 알려 주는 직무.
 *
 * `pipeline` · `pipelines` 는 데이터·AI 입니다(#340). refactor-me 를 웹 프론트엔드로
 * 넣으면 `pipeline/` 이 하위 프로젝트로 잡히지 않아, 파이썬 변환 스크립트와
 * `pipeline/pyproject.toml` 이 감점 없이 8칸에 들어왔습니다.
 *
 * `data` 는 넣지 않습니다. Android 의 저장소 계층 모듈 이름이라(`core/data`,
 * `data/auth`) 모바일 재현율이 69.5% 에서 66.9% 로 내려갑니다. `ml` · `etl` · `models`
 * · `notebooks` · `dags` 같은 이름은 표본 47개에 걸리는 저장소가 없어 재지 못했고,
 * 그래서 넣지 않았습니다.
 */
const PROJECT_ROLE_HINTS: Record<string, string> = {
  api: "backend",
  backend: "backend",
  server: "backend",
  client: "frontend",
  frontend: "frontend",
  web: "frontend",
  android: "mobile",
  app: "mobile",
  ios: "mobile",
  mobile: "mobile",
  pipeline: "data-ai",
  pipelines: "data-ai",
};

/**
 * 하위 프로젝트의 뿌리로 보는 설정 파일입니다.
 *
 * `Package.swift` 는 뺍니다(#394 리뷰). iOS 앱은 모듈을 로컬 Swift 패키지로 나누는
 * 일이 흔해서, `Modules/API/Package.swift` 를 뿌리로 보면 모바일을 골라도 앱의 통신
 * 계층이 서버·백엔드 하위 프로젝트가 되어 30점 깎입니다.
 */
const PROJECT_MANIFEST_NAMES = new Set([
  ...[...MANIFEST_NAMES].filter((name) => name !== "package.swift"),
  "settings.gradle",
  "settings.gradle.kts",
]);

/**
 * 하위 디렉터리에 자기 매니페스트를 둔 프로젝트들을 찾습니다. 하나도 없으면 단일
 * 프로젝트 저장소라 아무 판단도 하지 않습니다.
 */
export function detectSubProjects(
  files: readonly RepositoryTreeFile[],
): { directory: string; roleId: string }[] {
  const roots = new Set<string>();
  for (const file of files) {
    if (file.type !== "blob") continue;
    const name = basename(file.path).toLowerCase();
    if (!PROJECT_MANIFEST_NAMES.has(name)) continue;
    const directory = file.path.includes("/")
      ? file.path.slice(0, file.path.lastIndexOf("/"))
      : "";
    if (directory !== "") roots.add(directory);
  }

  return [...roots].flatMap((directory) => {
    const hint = pathSegments(directory)
      .map((segment) => PROJECT_ROLE_HINTS[segment])
      .find((role) => role !== undefined);
    return hint ? [{ directory, roleId: hint }] : [];
  });
}

/**
 * 고른 직무와 다른 하위 프로젝트의 파일을 뒤로 보냅니다.
 *
 * 모노레포에서는 `backend/` `frontend/` `app/` 이 사실상 서로 다른 저장소인데,
 * 점수는 그 경계를 몰라서 프론트엔드를 고른 사용자에게 서버 코드를, 서버를 고른
 * 사용자에게 모바일 앱의 `package.json` 을 근거로 내밀었습니다.
 */
function subProjectPenalty(
  path: string,
  roleId: string,
  subProjects: readonly { directory: string; roleId: string }[],
): number {
  const owner = subProjects
    .filter((project) => path.startsWith(`${project.directory}/`))
    .sort((a, b) => b.directory.length - a.directory.length)[0];
  if (!owner) return 0;
  if (owner.roleId === roleId) return 0;
  // backend 와 data-ai 는 같은 자리에서 삽니다. RAG 서비스의 검색·임베딩 코드는
  // 대개 `backend/` 아래 있는데, 폴더 이름만 보고 data-ai 사용자에게 깎으면 그
  // 저장소의 본론이 통째로 뒤로 밀립니다(documind-rag 재현율 29% → 43%).
  if (SERVER_SIDE_ROLES.has(owner.roleId) && SERVER_SIDE_ROLES.has(roleId))
    return 0;
  // Next.js 앱은 화면과 서버 핸들러가 한 프로젝트에 삽니다. `apps/web` 처럼 이름으로는
  // 프론트엔드 하위 프로젝트여도 `app/api/` · `pages/api/` 아래는 서버 코드라,
  // 서버·백엔드를 골랐을 때는 깎지 않습니다. refactor-me 를 서버·백엔드로 넣으면
  // 분석 API(`apps/web/src/app/api/repository-analysis/route.ts`)가 30점 깎여
  // 8칸이 모두 `pipeline` 으로 찼습니다(#340 A 점검).
  if (
    roleId === "backend" &&
    owner.roleId === "frontend" &&
    isNextServerHandler(path)
  )
    return 0;
  return -30;
}

/**
 * 구현의 두께. 23바이트짜리 배럴 파일(`export * from "./x"`)과 16KB 짜리 구현이
 * 경로만으로는 같은 점수를 받던 문제를 메웁니다. 로그로 눌러서 아주 큰 파일 하나가
 * 목록을 독차지하지 않게 합니다.
 *
 * 설정·README 에는 주지 않습니다 — 긴 설정 파일이 길다고 더 강한 근거가 되지는
 * 않습니다.
 *
 * 선별 v6 에서 직무 신호를 걷어내며 이 자가 순위를 정하는 주된 신호가 됐습니다.
 * 계수를 5→10, 상한을 36→60 으로 올렸습니다. 상한을 45 로 낮추면 재현율이 4.6%p
 * 떨어지고 0% 표본이 다시 생기므로, 60 은 실측으로 고른 값입니다.
 */
function substanceScore(
  kind: EvidenceFileKind,
  size: number | undefined,
): number {
  if (kind !== "source" && kind !== "test") return 0;
  if (!size || size <= 0) return 0;
  const steps = Math.log2(size / 400);
  return Math.max(0, Math.min(60, Math.round(steps * 10)));
}

/**
 * 이름으로 자기가 데이터라고 밝히는 파일. 확장자는 코드인데 안에는 표가 들어 있어,
 * 크기 점수만 보면 구현보다 위로 올라옵니다.
 *
 * `mock`·`fixture` 는 넣지 않습니다 — MSW 핸들러처럼 API 계약을 직접 짠 근거가 되는
 * 경우가 있습니다.
 */
const DATA_FILE_MARKERS = [
  "constants",
  "dataset",
  "dictionary",
  "dump",
  "seed",
];

/**
 * 프레임워크가 만들어 준 진입점과 스캐폴딩. **저장소 주인이 쓴 코드가 아닙니다.**
 *
 * 1회차 판정에서 한 번도 인용되지 않은 파일을 전수로 보니 `django-board` 는 8칸 중
 * 넷이 이것이었습니다(`manage.py` `board/asgi.py` `polls/admin.py` `board/settings.py`).
 * 정답지가 "프레임워크 boilerplate" 로 분류한 파일과 모델이 안 쓴 파일이 서로 못 보는
 * 상태에서 정확히 일치했습니다.
 *
 * 이름으로 확정할 수 있는 것만 넣습니다. `admin.py` `settings.py` 처럼 사람이 실제로
 * 손대기도 하는 파일은 넣지 않고 크기 점수에 맡깁니다 — django-board 의 `admin.py` 가
 * 86바이트라 어차피 밀립니다.
 */
const FRAMEWORK_BOILERPLATE = new Set([
  "manage.py",
  "wsgi.py",
  "asgi.py",
  "apps.py",
  "mockserviceworker.js",
]);

/**
 * 이름만으로는 확정할 수 없어 크기까지 보는 생성 파일. 이 크기 미만일 때만
 * 도구가 만든 그대로라고 봅니다.
 *
 * `widget_test.dart` 는 `flutter create` 의 카운터 예제입니다. 테스트를 따로 쓰지
 * 않은 저장소에서 약 1KB 라 예약 자리 최소 크기를 넘어 테스트 자리를 가져갔습니다
 * (#258). 그런데 템플릿을 지우지 않고 그 안에 진짜 테스트를 써 넣는 경우도 흔해서,
 * 이름만 보면 그 파일까지 밀어냅니다(#260 리뷰). 표본 넷의 템플릿은 1,033~1,099B 입니다.
 *
 * 나머지는 `create-expo-app` 기본 템플릿 파일입니다(#340). Expo 점검(Took-APP)에서
 * 285B 짜리 `ThemedText-test.tsx` 가 `widget_test.dart` 와 같은 식으로 테스트 자리를
 * 가져갔습니다. 기준은 Expo 저장소 템플릿(SDK 52 · 53 · 54 · 55 · 57)과 Took-APP 에서 잰
 * 가장 큰 크기의 약 두 배입니다. SDK 54 부터 `themed-text.tsx` 처럼 하이픈 이름으로
 * 바뀌어, 하이픈을 지운 이름으로 찾습니다.
 *
 * 템플릿에만 있는 이름만 넣었습니다. `Collapsible.tsx` `ExternalLink.tsx` `Colors.ts`
 * `useColorScheme.ts` 도 템플릿에 있지만 사람이 직접 짠 파일에도 흔한 이름입니다.
 */
const TEMPLATE_UNTIL_BYTES: Record<string, number> = {
  "widget_test.dart": 2_000,
  "themedtext.tsx": 3_400,
  "themedview.tsx": 1_000,
  "haptictab.tsx": 1_200,
  "hellowave.tsx": 1_900,
  "parallaxscrollview.tsx": 4_500,
  "iconsymbol.tsx": 2_900,
  "iconsymbol.ios.tsx": 1_200,
  "tabbarbackground.tsx": 400,
  "tabbarbackground.ios.tsx": 1_400,
  "themedtexttest.tsx": 600,
  "usethemecolor.ts": 1_100,
  "resetproject.js": 9_700,
};

/**
 * 도구가 만들어 준 예제 파일. `ExampleUnitTest.kt`(안드로이드),
 * `example.spec.ts`(Playwright) 처럼 이름이 스스로 예제라고 밝힙니다.
 *
 * `example` 뒤에 올 수 있는 건 테스트 접미사뿐입니다. `examples.py` 나
 * `exampleRenderer.ts` 는 사람이 쓴 파일이라 여기서 걸리면 안 됩니다.
 */
function isScaffoldExample(stem: string): boolean {
  return /^example[-_.]?(?:unit|instrumented)?(?:test|spec)?$/.test(stem);
}

const NO_FOLDERS: ReadonlySet<string> = new Set();

/**
 * shadcn/ui 가 만들어 주는 부품 이름 (#340). `npx shadcn add` 는 `components.json` 의
 * `ui` 자리에 이 이름 그대로(소문자 · 하이픈) 파일을 씁니다. 지금 레지스트리
 * (`apps/v4/registry/new-york-v4/ui`)와 예전 레지스트리(`shadcn@2.1.0`)의 이름을
 * 합쳤습니다(`toast` · `toaster` 는 예전에만 있음). `use-toast` 는 `shadcn-ui@0.8.0`
 * 레지스트리까지 `ui/` 에 `.ts` 로 들어 있었습니다(#388 리뷰). `shadcn@2.1.0` 부터는
 * `hooks/` 로 옮겨졌습니다.
 */
const SHADCN_UI_STEMS = new Set([
  "accordion",
  "alert",
  "alert-dialog",
  "aspect-ratio",
  "attachment",
  "avatar",
  "badge",
  "breadcrumb",
  "bubble",
  "button",
  "button-group",
  "calendar",
  "card",
  "carousel",
  "chart",
  "checkbox",
  "collapsible",
  "combobox",
  "command",
  "context-menu",
  "dialog",
  "direction",
  "drawer",
  "dropdown-menu",
  "empty",
  "field",
  "form",
  "hover-card",
  "input",
  "input-group",
  "input-otp",
  "item",
  "kbd",
  "label",
  "marker",
  "menubar",
  "message",
  "message-scroller",
  "native-select",
  "navigation-menu",
  "pagination",
  "popover",
  "progress",
  "radio-group",
  "resizable",
  "scroll-area",
  "select",
  "separator",
  "sheet",
  "sidebar",
  "skeleton",
  "slider",
  "sonner",
  "spinner",
  "switch",
  "table",
  "tabs",
  "textarea",
  "toast",
  "toaster",
  "toggle",
  "toggle-group",
  "tooltip",
  "use-toast",
]);

/** shadcn 부품 폴더로 보려면 한 폴더에 레지스트리 이름 파일이 이만큼 있어야 합니다. */
const SHADCN_FOLDER_MIN_FILES = 3;

/** 파일명이 shadcn 레지스트리 이름과 대소문자까지 같은가. 직접 짠 `Button.tsx` 는 아닙니다. */
function isShadcnRegistryName(name: string): boolean {
  const match = /^([a-z0-9-]+)\.(?:tsx|jsx|ts)$/.exec(name);
  return match !== null && SHADCN_UI_STEMS.has(match[1]);
}

/**
 * shadcn/ui 가 만든 부품인가 (#340).
 *
 * 웹 점검 meetlink-fe 에서 shadcn 이 만든 `components/ui/alert-dialog.tsx`(5.4KB)가
 * 한 칸을 가져갔고, 모델은 이 파일을 한 번도 인용하지 않았습니다. `detectShadcnFolders`
 * 가 찾은 부품 폴더 안에서 파일명이 레지스트리 이름과 같을 때만 봅니다. 같은 폴더의
 * 직접 짠 `confirm-modal.tsx` · `icon-button.tsx`(dpm-team1-fe `shared/ui`)는 걸리지
 * 않습니다.
 *
 * 사람이 고쳐 쓰기도 하는 파일이라 빼지 않고 감점만 합니다.
 */
function isShadcnComponent(
  path: string,
  shadcnFolders: ReadonlySet<string>,
): boolean {
  if (shadcnFolders.size === 0) return false;
  const slash = path.lastIndexOf("/");
  return (
    shadcnFolders.has(path.slice(0, slash + 1)) &&
    isShadcnRegistryName(path.slice(slash + 1))
  );
}

function isFrameworkBoilerplate(
  file: RepositoryTreeFile,
  shadcnFolders: ReadonlySet<string> = NO_FOLDERS,
): boolean {
  const name = basename(file.path.toLowerCase());
  if (FRAMEWORK_BOILERPLATE.has(name)) return true;
  if (isShadcnComponent(file.path, shadcnFolders)) return true;
  const templateUntil = TEMPLATE_UNTIL_BYTES[name.replace(/-/g, "")];
  if (templateUntil !== undefined) return (file.size ?? 0) < templateUntil;
  return isScaffoldExample(fileStem(file.path));
}

function looksLikeDataFile(path: string): boolean {
  const name = basename(path.toLowerCase());
  const stem = name.includes(".") ? name.slice(0, name.lastIndexOf(".")) : name;
  if (DATA_FILE_MARKERS.some((marker) => stem.includes(marker))) return true;
  // `MockLocationData.kt` 처럼 이름이 mock 으로 시작해 data 로 끝나는 파일은 화면을
  // 채우려고 넣어 둔 값의 표입니다(#340). 17th-team6-android 에서 좌표 배열뿐인
  // 13.6KB 파일이 크기 점수로 한 칸을 가져갔습니다. `mocks/handlers.ts`(MSW 핸들러)나
  // `MockAuthDataSource.kt`(가짜 구현)는 이름이 data 로 끝나지 않아 걸리지 않습니다.
  if (/^mock[a-z0-9_-]*data\d*$/.test(stem)) return true;
  return /(?:^|[-_.])data(?:[-_.]|$)|[-_.]data\d*$/.test(stem);
}

/**
 * `x_v2.py` `x_old.ts` 처럼 같은 것의 다른 판본임을 이름으로 밝히는 파일.
 *
 * 한 저장소에서 같은 줄기의 판본을 여럿 뽑으면 자리만 낭비합니다 — 하나만 봐도
 * 무엇을 구현했는지는 같기 때문입니다.
 */
const VERSION_SUFFIX =
  /[-_.](?:v\d+|old|new|bak|backup|copy|legacy|deprecated|prev)$/;

function versionedStem(path: string): string | null {
  const stem = fileStem(path);
  return VERSION_SUFFIX.test(stem) ? stem.replace(VERSION_SUFFIX, "") : null;
}

/**
 * 이미 고른 파일의 **변종**인지 봅니다 — 같은 폴더에서 이름이 구분자까지 포함해
 * 접두 관계이거나(`subscriber_mailer` / `subscriber_mailer_targeted`), 판본 꼬리표만
 * 다른 경우(`_v2` / `_v3`)입니다. 하나만 봐도 무엇을 구현했는지는 같아서, 나머지는
 * 예산만 먹습니다.
 *
 * 구분자를 요구하는 이유는 `user` 가 `users` 를 삼키지 않게 하기 위해서입니다.
 *
 * 테스트 파일과 본체는 변종으로 보지 않습니다(#340). `github-repository.test.ts` 는
 * `github-repository` 뒤에 `.` 이 붙은 이름이라 접두 관계에 걸리는데, 테스트 자리에서
 * 먼저 뽑히면 본체가 남은 칸에 들어오지 못했습니다. 본체는 구현을, 테스트는 검증을
 * 보여 줘서 하나가 다른 하나를 대신하지 못합니다.
 */
function isVariantOfChosen(
  path: string,
  chosen: readonly SelectedEvidenceFile[],
): boolean {
  const stem = fileStem(path);
  const directory = path.slice(0, path.lastIndexOf("/") + 1);
  const base = versionedStem(path);
  const isTest = isTestFile(path);

  return chosen.some((file) => {
    if (isTestFile(file.path) !== isTest) return false;
    if (!file.path.startsWith(directory)) return false;
    if (file.path.slice(directory.length).includes("/")) return false;
    const other = fileStem(file.path);
    if (base !== null && base === versionedStem(file.path)) return true;
    const [shorter, longer] =
      stem.length < other.length ? [stem, other] : [other, stem];
    return (
      longer.startsWith(shorter) && /^[-_.]/.test(longer.slice(shorter.length))
    );
  });
}

function fileStem(path: string): string {
  const name = basename(path.toLowerCase());
  return name.includes(".") ? name.slice(0, name.lastIndexOf(".")) : name;
}

function compareFiles(
  a: SelectedEvidenceFile,
  b: SelectedEvidenceFile,
): number {
  return b.score - a.score || a.path.localeCompare(b.path);
}

/**
 * 크로스플랫폼 앱이 플랫폼마다 두는 폴더.
 *
 * Flutter·React Native 는 앱을 최상위(`lib/`, `src/`)에 쓰고, 이 폴더에는 도구가
 * 만들어 준 껍데기를 둡니다 — `windows/runner/win32_window.cpp`(8.5KB) 가 크기
 * 점수로 제품 코드와 나란히 섰습니다(#258). `web/` 은 넣지 않습니다. 프론트엔드
 * 저장소에서 본론이 사는 이름이기도 합니다.
 */
const PLATFORM_SHELL_FOLDERS = new Set([
  "android",
  "ios",
  "windows",
  "linux",
  "macos",
]);

const NO_SHELLS: ReadonlySet<string> = new Set();

/**
 * 앱을 감싸는 껍데기로 볼 최상위 플랫폼 폴더들.
 *
 * 최상위에 앱 매니페스트가 있고 플랫폼 폴더가 둘 이상일 때만 껍데기로 봅니다.
 * 플랫폼 폴더가 하나뿐이면 그 안이 본론일 수 있고, 매니페스트 없이 `android/`
 * `ios/` 만 있으면 네이티브 앱 둘을 한 저장소에 둔 것입니다.
 */
export function detectPlatformShells(
  files: readonly RepositoryTreeFile[],
): ReadonlySet<string> {
  const folders = new Set<string>();
  let rootManifest = false;
  for (const file of files) {
    if (file.type !== "blob") continue;
    const segments = pathSegments(file.path);
    if (segments.length === 1) {
      if (MANIFEST_NAMES.has(segments[0])) rootManifest = true;
    } else if (PLATFORM_SHELL_FOLDERS.has(segments[0])) {
      folders.add(segments[0]);
    }
  }
  return rootManifest && folders.size >= 2 ? folders : NO_SHELLS;
}

/**
 * shadcn/ui 부품이 모인 폴더 (#340). 끝에 `/` 를 붙여 돌려줍니다.
 *
 * shadcn 설정 파일 `components.json` 이 있는 프로젝트 안에서, 레지스트리 이름과 같은
 * 파일이 `SHADCN_FOLDER_MIN_FILES` 개 이상 모인 폴더입니다. refactor-me 의
 * `components/ui/` 는 직접 짠 디자인 시스템이고 `components.json` 이 없어 걸리지 않습니다.
 *
 * 폴더 이름은 보지 않습니다(#388 리뷰). 부품 자리는 `components.json` 에서 바꿀 수 있어,
 * 기본 `components/ui` 말고도 dpm-team1-fe 의 `shared/ui`, shadcn 모노레포 템플릿의
 * `packages/ui/src/components` 가 있습니다. 대신 개수를 봅니다. 기능마다 `ui/` 를 두는
 * 구조(FSD)에서 `features/login/ui/form.tsx` 같은 직접 짠 파일이 걸리지 않게 하려는
 * 것입니다. dpm-team1-fe 의 기능 · 엔티티 · 위젯 `ui/` 32곳에는 레지스트리 이름 파일이
 * 하나도 없었고, 그 저장소의 `shared/ui` 와 meetlink-fe 의 `components/ui` 에는 9개씩
 * 있었습니다. 부품을 한두 개만 받아 쓴 저장소는 놓칩니다.
 */
export function detectShadcnFolders(
  files: readonly RepositoryTreeFile[],
): ReadonlySet<string> {
  const roots = files
    .filter(
      (file) => file.type === "blob" && basename(file.path) === "components.json",
    )
    .map((file) => file.path.slice(0, file.path.length - "components.json".length));
  if (roots.length === 0) return NO_FOLDERS;

  const counts = new Map<string, number>();
  for (const file of files) {
    if (file.type !== "blob") continue;
    const slash = file.path.lastIndexOf("/");
    if (!isShadcnRegistryName(file.path.slice(slash + 1))) continue;
    if (!roots.some((root) => file.path.startsWith(root))) continue;
    const folder = file.path.slice(0, slash + 1);
    counts.set(folder, (counts.get(folder) ?? 0) + 1);
  }
  const folders = new Set(
    [...counts]
      .filter(([, count]) => count >= SHADCN_FOLDER_MIN_FILES)
      .map(([folder]) => folder),
  );
  return folders.size === 0 ? NO_FOLDERS : folders;
}

/** 제품 코드가 아닌 것이 사는 폴더. 경로 어디에 있든 봅니다. */
const SIDE_FOLDERS = new Set([
  "example",
  "examples",
  "sample",
  "samples",
  "fixture",
  "fixtures",
  // 문서 폴더 안의 코드는 설명용 예제입니다. 문서 자체(.md)는 확장자에서
  // 이미 걸리지만, docs/alerts.js 나 controller/docs/ItemControllerApi.kt
  // 처럼 코드 확장자를 단 것은 크기까지 커서 구현을 밀어냅니다.
  "docs",
  "doc",
  // 에이전트·훅 설정 폴더. 저장소 주인이 만든 제품 코드가 아닙니다.
  ".specify",
  ".claude",
  ".cursor",
  ".husky",
]);

/**
 * 성능 · 품질을 재는 코드가 사는 폴더. 직무 칸 후보에서만 뺍니다 (#399 리뷰).
 *
 * rpchat-backend 에서 서버·백엔드의 엔드포인트 칸에 `bench/retired/triggerSupply/
 * retiredRouter.ts`(쓰지 않는 벤치 코드)가 들어왔습니다. 이름이 `Router` 로 끝났을
 * 뿐 서버 엔드포인트가 아닙니다. 직무 칸은 크기와 상관없이 이름으로 자리를 주므로,
 * 제품 코드가 아닌 폴더의 파일이 이름만 맞아 들어오면 칸을 쓴 뜻이 없습니다.
 *
 * `SIDE_FOLDERS` 에 넣어 점수를 깎지는 않습니다. 벤치 코드는 "측정하고 개선해 봤다" 의
 * 근거라서, 같은 표본의 정답지에 `bench/` 아래 파일이 다섯 개 있습니다. 깎으면 12칸
 * 재현율이 80.3% 에서 80.0% 로 내려갑니다. 나머지 칸에서는 지금처럼 점수로 겨룹니다.
 */
const BENCH_FOLDERS = new Set(["bench", "benchmark", "benchmarks"]);

function isUnderBenchFolder(path: string): boolean {
  return pathSegments(path)
    .slice(0, -1)
    .some((segment) => BENCH_FOLDERS.has(segment));
}

/** 역순 도메인 패키지의 맨 앞 조각 (`com.example.demo` 의 `com`). */
const PACKAGE_ROOTS = new Set(["com", "org", "net", "io", "kr", "dev"]);

/**
 * 경로의 이 조각이 제품 코드가 아닌 폴더인가.
 *
 * `com/example/` 처럼 패키지 이름으로 쓰인 `example` · `sample` 은 예제 폴더가
 * 아닙니다(#340). Spring Initializr 의 기본 패키지가 `com.example` 이라, 그대로 둔
 * 저장소는 소스 전체가 깎였고 직무 칸 후보도 하나도 남지 않았습니다(SmartAir-BE
 * `src/main/java/com/example/smartair/`).
 */
function isSideFolder(segments: readonly string[], index: number): boolean {
  if (!SIDE_FOLDERS.has(segments[index])) return false;
  const usedAsPackageName =
    (segments[index] === "example" || segments[index] === "sample") &&
    index > 0 &&
    PACKAGE_ROOTS.has(segments[index - 1]);
  return !usedAsPackageName;
}

/**
 * 파일이 놓인 자리 때문에 깎는 점수. 제품 코드가 아닌 자리마다 30점씩 깎습니다.
 *
 * 점수(`rankEvidenceFile`)와 직무 칸 후보 조건이 같은 판단을 쓰도록 한곳에 둡니다.
 * 0 이 아니면 직무 칸 후보가 되지 못합니다(#384).
 */
function locationPenalty(
  path: string,
  kind: EvidenceFileKind,
  platformShells: ReadonlySet<string>,
): number {
  const segments = pathSegments(path);
  let penalty = 0;
  if (segments.some((segment, index) => isSideFolder(segments, index)))
    penalty -= 30;
  // `.github` 아래 배포 설정(workflows)은 배포 근거라 그대로 두고, 나머지는 저장소
  // 운영 자동화입니다 — 배포·프로젝트 동기화 스크립트가 .py·.js·.sh 라 소스로 잡히고
  // 크기까지 커서, RomRom-FE 에서는 8칸 중 5칸을 가져갔습니다. 템플릿에서 그대로
  // 복사해 오는 경우가 많아(automate_playstore.py) 저장소 주인의 구현도 아닙니다.
  if (kind !== "delivery" && segments[0] === ".github") penalty -= 30;
  if (kind !== "delivery" && platformShells.has(segments[0])) penalty -= 30;
  return penalty;
}

/**
 * Next.js 가 서버에서 돌리는 핸들러 자리(`pages/api/` · `app/api/`)인가 (#384).
 *
 * 두 곳에서 씁니다.
 *
 * - 직무 칸: 웹 프론트엔드 목록은 통신 계층을 폴더 `api` 로 찾는데, `pages/api/auth.ts` 도
 *   바로 위 폴더가 `api` 입니다. 서버 코드가 프론트엔드 통신 계층의 근거로 들어가지 않도록
 *   웹 프론트엔드를 골랐을 때 직무 칸 후보에서 뺍니다.
 * - 점수: 서버·백엔드를 골랐을 때 프론트엔드 하위 프로젝트 안의 핸들러는
 *   `subProjectPenalty` 로 깎지 않습니다 (#340). 다른 직무의 점수는 건드리지 않습니다.
 *
 * 경로만 보므로 Next.js 가 아닌 프로젝트의 `app/api/` 폴더도 같은 대접을 받습니다.
 */
function isNextServerHandler(path: string): boolean {
  const segments = pathSegments(path);
  return segments.some(
    (segment, index) =>
      segment === "api" &&
      index > 0 &&
      (segments[index - 1] === "pages" || segments[index - 1] === "app"),
  );
}

export function rankEvidenceFile(
  file: RepositoryTreeFile,
  roleId: string,
  limits: EvidenceSelectionLimits = DEFAULT_SELECTION_LIMITS,
  subProjects: readonly { directory: string; roleId: string }[] = [],
  platformShells: ReadonlySet<string> = NO_SHELLS,
  shadcnFolders: ReadonlySet<string> = NO_FOLDERS,
): SelectedEvidenceFile | null {
  if (evidenceExclusionReason(file, limits)) return null;

  const kind = kindOf(file.path);
  if (!kind) return null;

  const lower = file.path.toLowerCase();
  const name = basename(lower);
  const depth = file.path.split("/").length - 1;
  let score =
    KIND_BASE_SCORE[kind] +
    substanceScore(kind, file.size) +
    subProjectPenalty(file.path, roleId, subProjects);

  if (looksLikeDataFile(file.path)) score -= 25;
  // 35 부터 평평합니다. 그 아래에서는 벌점을 줘도 같은 점수로 뭉친 무리를 못 넘습니다.
  if (isFrameworkBoilerplate(file, shadcnFolders)) score -= 40;

  if (lower.startsWith("src/") || lower.includes("/src/")) score += 8;
  if (/^(?:app|index|main|server)\.[^.]+$/.test(name)) score += 8;
  score += locationPenalty(file.path, kind, platformShells);
  if (kind === "readme" || kind === "manifest" || kind === "delivery")
    score -= depth * 3;

  return { ...file, kind, score };
}

/** `selectRepositoryEvidenceFiles` 의 선택 입력. 모두 안 넘겨도 됩니다. */
export type EvidenceSelectionOptions = {
  /**
   * 직무 파일 목록. 넘기면 이 목록 하나로 직무 칸 한 칸만 씁니다. 안 넘기면 `roleId` 에
   * 맞는 목록들(`roleFileSlotsFor`)을 쓰고, 목록마다 한 칸씩 씁니다.
   */
  roleFileRules?: readonly RoleFileRule[];
  /**
   * 사용자가 짠 파일의 경로 (#372). 넘기면 이 안에 있는 파일만 고릅니다.
   *
   * **안 넘긴 것과 빈 Set 은 다릅니다.** 안 넘기면 거르지 않고, 빈 Set 은 "짠 파일이
   * 하나도 없다" 는 뜻이라 아무것도 고르지 않습니다. GitHub 아이디를 받지 않은
   * 분석은 안 넘깁니다.
   *
   * 경로는 파일 트리의 `path` 와 글자 그대로 같아야 합니다.
   */
  authoredPaths?: ReadonlySet<string>;
};

/** 저장소 전체 파일 목록에서 한 번만 찾아 두는 것들. 점수와 직무 칸 후보가 같이 봅니다. */
type RankingContext = {
  subProjects: ReturnType<typeof detectSubProjects>;
  platformShells: ReturnType<typeof detectPlatformShells>;
  shadcnFolders: ReturnType<typeof detectShadcnFolders>;
};

function rankingContext(files: readonly RepositoryTreeFile[]): RankingContext {
  return {
    subProjects: detectSubProjects(files),
    platformShells: detectPlatformShells(files),
    shadcnFolders: detectShadcnFolders(files),
  };
}

/** 고를 수 있는 파일에 점수를 매깁니다. 순서는 정하지 않습니다. */
function rankCandidates(
  files: readonly RepositoryTreeFile[],
  roleId: string,
  limits: EvidenceSelectionLimits,
  context: RankingContext,
): SelectedEvidenceFile[] {
  return (
    files
      .map((file) =>
        rankEvidenceFile(
          file,
          roleId,
          limits,
          context.subProjects,
          context.platformShells,
          context.shadcnFolders,
        ),
      )
      .filter((file): file is SelectedEvidenceFile => file !== null)
      // README 는 근거 파일 자리를 쓰지 않습니다. 설계 §11.2 대로 README 만 인용한
      // 후보는 강한 근거가 되지 못하는데, 구현 파일이 적은 저장소에서는 남는 칸에
      // 들어와 근거로 인용됐습니다. `selectRepositoryDescriptionFile` 이 따로 골라
      // "저장소 설명" 으로 보냅니다 (#340).
      .filter((file) => file.kind !== "readme")
  );
}

/** 예약 자리를 쓸 수 있는 파일인가 — 너무 작거나 도구가 만들어 준 파일은 못 씁니다. */
function canHoldReservedSlot(
  candidate: SelectedEvidenceFile,
  shadcnFolders: RankingContext["shadcnFolders"],
): boolean {
  return (
    (candidate.size ?? 0) >= QUOTA_MIN_BYTES &&
    !isFrameworkBoilerplate(candidate, shadcnFolders)
  );
}

/**
 * 직무 칸 하나의 후보가 될 수 있는 파일인가. 이유는 `selectRepositoryEvidenceFiles`
 * 안의 "직무 파일 자리" 설명에 있습니다.
 */
function canTakeRoleFileSlot(
  candidate: SelectedEvidenceFile,
  roleId: string,
  roleFileRules: readonly RoleFileRule[],
  context: RankingContext,
): boolean {
  return (
    canHoldReservedSlot(candidate, context.shadcnFolders) &&
    subProjectPenalty(candidate.path, roleId, context.subProjects) === 0 &&
    locationPenalty(candidate.path, candidate.kind, context.platformShells) ===
      0 &&
    !(roleId === "frontend" && isNextServerHandler(candidate.path)) &&
    !isUnderBenchFolder(candidate.path) &&
    matchesRoleFile(candidate.path, roleFileRules)
  );
}

/**
 * 직무 칸마다 후보가 될 수 있는 파일을 점수 순으로 `perSlot` 개까지 돌려줍니다 (#410).
 *
 * 사용자가 짠 파일을 가려낼 때 씁니다(`github-repository.ts` 의 `findAuthoredPaths`).
 * blame 은 상위 후보만 묻는데, 거기에는 직무 칸 파일이 목록마다 점수 1등 하나만
 * 들어갑니다. 직무 칸은 작아서 점수로는 못 들어오는 파일을 위한 자리라, 나머지는
 * 상위 후보에 들지 못합니다. 그래서 1등이 팀원 파일이면 본인이 짠 직무 칸 파일이
 * 있어도 blame 을 묻지 않아 칸이 비었습니다. 팀 저장소 표본에서 모바일 18명 중 8명,
 * 웹 프론트엔드 15명 중 4명이 그랬습니다.
 *
 * 여기서는 고르지 않고 물어볼 후보만 늘립니다. 형제 감쇠와 판본 걸러내기는 실제로
 * 고를 때(`selectRepositoryEvidenceFiles`) 걸립니다.
 */
export function listRoleFileCandidates(
  files: readonly RepositoryTreeFile[],
  roleId: string,
  perSlot: number,
  limits: EvidenceSelectionLimits = DEFAULT_SELECTION_LIMITS,
): string[] {
  if (perSlot <= 0 || limits.maxFileBytes <= 0) return [];
  const context = rankingContext(files);
  const ranked = rankCandidates(files, roleId, limits, context).sort(compareFiles);
  const paths = new Set<string>();
  for (const roleFileRules of roleFileSlotsFor(roleId)) {
    ranked
      .filter((candidate) =>
        canTakeRoleFileSlot(candidate, roleId, roleFileRules, context),
      )
      .slice(0, perSlot)
      .forEach((candidate) => paths.add(candidate.path));
  }
  return [...paths];
}

/**
 * 분석에 보낼 파일을 고른다. 순서는 세 단계다.
 *
 *  1. 고른 직무의 파일 칸(목록마다 `ROLE_FILE_SLOTS`) — 목록에 맞는 파일이 있을 때만
 *  2. 종류별로 떼어 둔 자리(`KIND_QUOTAS`) — 소스, 설정, 테스트
 *  3. 남은 자리는 `FALLBACK_KIND_ORDER` 순서로, 소스부터 채운다
 *
 * 그 뒤에 `maxFiles` 와 별도로 배포 설정 파일 하나를 덧붙입니다(`extra: true`,
 * `pickExtraDeliveryFile`). 그래서 돌려주는 개수는 `maxFiles + 1` 까지입니다.
 */
export function selectRepositoryEvidenceFiles(
  files: readonly RepositoryTreeFile[],
  roleId: string,
  limits: EvidenceSelectionLimits = DEFAULT_SELECTION_LIMITS,
  options: EvidenceSelectionOptions = {},
): SelectedEvidenceFile[] {
  if (limits.maxFiles <= 0 || limits.maxFileBytes <= 0) return [];
  const roleFileSlots = options.roleFileRules
    ? [options.roleFileRules]
    : roleFileSlotsFor(roleId);
  const { authoredPaths } = options;

  const context = rankingContext(files);
  const { shadcnFolders } = context;
  const ranked = rankCandidates(files, roleId, limits, context)
    // 팀원이 짠 파일은 후보에서만 뺍니다. 파일 목록에서 미리 지우고 넘기면 팀원이
    // 만든 `package.json` 도 같이 빠져, 위의 하위 프로젝트 찾기가 `frontend/`
    // `backend/` 를 못 찾고 감점과 직무 칸 제외가 함께 꺼집니다. 그래서 하위
    // 프로젝트, 플랫폼 껍데기, shadcn 설정(`components.json`)은 전체 목록에서 찾고
    // 여기서 거릅니다 (#372).
    .filter((file) => !authoredPaths || authoredPaths.has(file.path))
    .sort(compareFiles);

  const selected: SelectedEvidenceFile[] = [];
  const chosenPaths = new Set<string>();

  /**
   * 같은 폴더에서 이미 뽑은 만큼 깎습니다. 형제 파일은 대개 같은 방식으로 짜여 있어,
   * 라우터 세 개를 보든 하나를 보든 판단이 같습니다 — 두 번째부터는 예산만 먹습니다.
   */
  const withSiblingDecay = (file: SelectedEvidenceFile) => {
    const directory = file.path.slice(0, file.path.lastIndexOf("/") + 1);
    const siblings = selected.filter(
      (chosen) =>
        chosen.path.slice(0, chosen.path.lastIndexOf("/") + 1) === directory,
    ).length;
    return file.score - siblings * SIBLING_DECAY;
  };

  /** 남은 자리를 후보 중 가장 좋은 것으로 하나씩 채웁니다. 감쇠가 매번 다시 걸립니다. */
  const fill = (pool: readonly SelectedEvidenceFile[], count: number) => {
    for (let taken = 0; taken < count; taken += 1) {
      if (selected.length >= limits.maxFiles) return;
      let best: SelectedEvidenceFile | undefined;
      let bestScore = Number.NEGATIVE_INFINITY;
      for (const file of pool) {
        if (chosenPaths.has(file.path)) continue;
        if (isVariantOfChosen(file.path, selected)) continue;
        const score = withSiblingDecay(file);
        if (score > bestScore) {
          bestScore = score;
          best = file;
        }
      }
      if (!best) return;
      selected.push(best);
      chosenPaths.add(best.path);
    }
  };

  /** 예약 자리를 쓸 수 있는 파일인가 — 너무 작거나 도구가 만들어 준 파일은 못 씁니다. */
  const canHoldQuota = (candidate: SelectedEvidenceFile) =>
    canHoldReservedSlot(candidate, shadcnFolders);

  /**
   * 직무 파일 자리 (#340). 고른 직무의 목록에 맞는 파일 가운데 점수가 가장 높은 것
   * 하나를 먼저 넣습니다.
   *
   * 이름이 맞는다고 점수를 올려 주지는 않습니다 — 선별 v6 에서 직무 신호를 걷어낸
   * 이유가 그것이었습니다(경로 이름에 점수를 주자 곁다리 파일이 본체를 이김). 여기서
   * 이름은 **이 한 칸의 후보** 를 정할 뿐이고, 후보 안의 순위와 나머지 일곱 칸은
   * 지금과 같은 점수로 정합니다.
   *
   * 이 자리는 새로 생긴 칸이 아니라 종류별 자리에서 한 칸을 가져온 것입니다. 가져온
   * 만큼 그 종류의 자리를 줄이지 않으면 소스 6 + 직무 1 로 일곱 칸이 먼저 차서,
   * 맨 뒤의 테스트 자리가 밀려납니다. 종류별 자리가 없는 파일(배포 설정 등)이
   * 들어오면 가장 넉넉한 소스 자리에서 뺍니다.
   *
   * 다른 직무의 하위 프로젝트로 잡힌 파일은 후보에서 뺍니다. `routes` 는 화면 쪽
   * 라우터 폴더로도 흔한 이름이라, 프론트엔드와 백엔드가 한 저장소에 있으면
   * `frontend/src/routes/` 의 파일이 감점을 받고도 후보 안에서 1등이 되어 서버·백엔드
   * 칸을 가져갔습니다(chongchong-backend 재현율 4/7 → 3/7, #371 리뷰).
   *
   * 놓인 자리 때문에 점수가 깎인 파일도 뺍니다(#384). `.specify/` 의 에이전트 도구
   * 스크립트(`update-agent-context.sh`)나 Flutter 가 만들어 둔 `ios/Runner/
   * AppDelegate.swift` 가 목록 낱말에만 맞으면 감점을 받고도 칸을 가져갔습니다.
   * 웹 프론트엔드에서는 Next.js 서버 핸들러(`pages/api/` · `app/api/`)도 뺍니다.
   * 벤치 폴더(`bench/` 등) 아래 파일도 뺍니다(`BENCH_FOLDERS`).
   *
   * 목록이 비어 있거나 맞는 파일이 없으면 아무것도 넣지 않아, 결과가 전과 같습니다.
   *
   * 목록이 둘인 직무는 목록마다 한 칸씩 뽑습니다. 서버·백엔드는 엔드포인트 파일을
   * 따로 뽑습니다 — 한 목록에 합치면 큰 컨트롤러가 워커 · 스케줄러의 칸을 가져갑니다
   * (`role-files/backend.ts`).
   */
  for (const roleFileRules of roleFileSlots) {
    fill(
      ranked.filter((candidate) =>
        canTakeRoleFileSlot(candidate, roleId, roleFileRules, context),
      ),
      ROLE_FILE_SLOTS,
    );
  }
  const roleFileKinds = selected.map((file) => file.kind);
  const quotaLeft = (kind: EvidenceFileKind, quota: number) => {
    const reserved = new Set(KIND_QUOTAS.map(([quotaKind]) => quotaKind));
    const taken = roleFileKinds.filter((roleKind) =>
      reserved.has(roleKind) ? roleKind === kind : kind === "source",
    ).length;
    return Math.max(0, quota - taken);
  };

  for (const [kind, quota] of KIND_QUOTAS) {
    fill(
      ranked.filter(
        (candidate) => candidate.kind === kind && canHoldQuota(candidate),
      ),
      quotaLeft(kind, quota),
    );
  }
  for (const kind of FALLBACK_KIND_ORDER) {
    fill(
      ranked.filter((candidate) => candidate.kind === kind),
      limits.maxFiles,
    );
  }

  const extraDelivery = selected.some((file) => file.kind === "delivery")
    ? []
    : pickExtraDeliveryFile(ranked);
  return [...selected.sort(compareFiles), ...extraDelivery];
}

/**
 * 8칸 밖에서 따로 보내는 배포 설정 파일 하나 (#340).
 *
 * 배포 설정(워크플로, Dockerfile, docker-compose)에는 떼어 둔 자리가 없어서 소스와
 * 테스트가 8칸을 채우면 들어오지 못합니다. 워크플로가 있는 표본 26개 가운데 8칸에 든
 * 곳은 1개였고, #340 A 첫 점검의 세 저장소도 `cd.yml`(SmartAir-BE, 252줄) 같은 파일이
 * 한 번도 가지 않았습니다. 그래서 "배포 자동화" · "코드 품질 자동화" · "실행 환경 재현" 은
 * 보통 크기의 저장소에서 근거가 모델에게 가지 않았습니다.
 *
 * 자리를 다시 떼면(소스 6 → 5) 전체 재현율이 72.9% → 72.0%, 웹 프론트엔드가 73.9% →
 * 68.8% 로 내려갑니다. 8칸은 그대로 두고 한 개를 더 보냅니다. README 를 저장소 설명으로
 * 따로 보내는 것과 달리 **근거 파일로** 보내서, 모델이 인용할 수 있습니다.
 *
 *  - 8칸에 배포 설정이 이미 있으면 더 보내지 않습니다(작은 저장소).
 *  - 워크플로를 먼저 봅니다. 배포 자동화와 코드 품질 자동화 두 경험의 근거가 되고,
 *    점검에서 빠진 것도 워크플로였습니다. 워크플로 가운데서는 배포하는 것, 빌드 ·
 *    테스트를 돌리는 것 순으로 고르고 저장소 운영용은 보내지 않습니다(`workflowTier`).
 *    보낼 워크플로가 없으면 Dockerfile · compose 등을 봅니다.
 *  - `Makefile` 은 보내지 않습니다. 손으로 돌리는 명령 모음이라 자동화의 근거가 되지
 *    못하는데, trouble-painter 에서는 `make deploy` 와 `build_runner watch` 를 배포 ·
 *    코드 품질 자동화로 읽은 틀린 후보 2개만 만들었습니다(#340 B 다시 점검).
 *  - 둘 다 보내면 4개를 채우지만 정답지에 없는 파일이 26개에서 35개로 늘어 한 개만
 *    보냅니다.
 *  - `ranked` 는 이미 본인 파일로 걸러져 있어(`authoredPaths`), 팀원이 짠 워크플로는
 *    가지 않습니다.
 */
function pickExtraDeliveryFile(
  ranked: readonly SelectedEvidenceFile[],
): SelectedEvidenceFile[] {
  const pool = ranked.filter(
    (candidate) =>
      candidate.kind === "delivery" &&
      !isMakefilePath(candidate.path) &&
      (candidate.size ?? 0) >= QUOTA_MIN_BYTES,
  );
  const workflows = pool
    .filter((candidate) => workflowTier(candidate.path) !== null)
    // 같은 단계에서는 큰 것을 먼저 봅니다. 배포 설정은 점수에 크기가 들어가지 않아
    // (`rankEvidenceFile`), 그대로 두면 이름순으로 맨 앞 파일이 뽑힙니다.
    .sort(
      (a, b) =>
        workflowTier(a.path)! - workflowTier(b.path)! ||
        (b.size ?? 0) - (a.size ?? 0) ||
        a.path.localeCompare(b.path),
    );
  const picked =
    workflows[0] ?? pool.find((candidate) => !isWorkflowPath(candidate.path));
  return picked ? [{ ...picked, extra: true }] : [];
}

function isMakefilePath(path: string): boolean {
  return basename(path).toLowerCase() === "makefile";
}

function isWorkflowPath(path: string): boolean {
  return path.toLowerCase().startsWith(".github/workflows/");
}

/**
 * 배포를 하는 워크플로의 이름. `ci-cd.yml` `prod-deploy.yml` `ROMROM-IOS-CICD.yaml`
 *
 * `pages` 는 GitHub Pages 배포입니다(`pages.yml`, `api-docs-pages.yml`). 이름에 다른 배포
 * 낱말이 없어 `ci.yml` 에 밀렸고, 배포 단계 없는 워크플로를 배포 자동화로 읽지 않게 한
 * 뒤로는(#414) 배포 워크플로가 있는 저장소인데도 후보가 나오지 않았습니다(#415).
 */
const DEPLOY_WORKFLOW =
  /(?:^|[-_.])(?:cd|cicd|deploy|release|publish|pages)(?:[-_.]|$)/;
/** 빌드 · 테스트 · 린트를 돌리는 워크플로의 이름. `ci.yml` `be-ci.yml` `build-check.yml` */
const CHECK_WORKFLOW = /(?:^|[-_.])(?:ci|build|test|tests|lint|check)(?:[-_.]|$)/;
/**
 * 저장소 운영을 돕는 워크플로의 이름. 이슈 · PR 을 정리하거나 알림을 보내는 것이라
 * 배포 자동화나 코드 품질 자동화의 근거가 되지 못합니다. 표본에서 이름순으로 맨 앞에
 * 와서 뽑히던 것들입니다(`add-project-to-issue.yml`, `Auto_Issue_Setting.yml`,
 * `Auto_PR_Setting.yml`, `set-reviewers.yaml`, `chuseok22-issue-helper.yml`, `claude.yml`).
 */
const HOUSEKEEPING_WORKFLOW =
  /issue|label|reviewer|assign|noti|slack|comment|changelog|metadata|policy|project|sync|bot|helper|claude|(?:^|[-_.])pr(?:[-_.]|$)/;

/**
 * 따로 보낼 워크플로의 순서. 작을수록 먼저이고, 보내지 않을 파일은 null 입니다.
 *
 *  0. 배포를 하는 워크플로 — 배포 자동화의 근거
 *  1. 빌드 · 테스트 · 린트를 돌리는 워크플로 — 코드 품질 자동화의 근거
 *  2. 이름으로 알 수 없는 나머지(`main.yml`, `backend.yml`)
 *
 * YAML 이 아닌 파일(`.DS_Store`)과 저장소 운영용 워크플로는 보내지 않습니다.
 */
function workflowTier(path: string): number | null {
  if (!isWorkflowPath(path)) return null;
  const name = basename(path.toLowerCase());
  if (!/\.ya?ml$/.test(name)) return null;
  const stem = name.replace(/\.ya?ml$/, "");
  // 운영용 낱말보다 먼저 봅니다. `ROMROM-ANDROID-PR-BUILD.yaml` · `PROJECT-CHECK-
  // FLUTTER.yml` 처럼 `pr` · `project` 가 들어 있어도 빌드 · 검사를 돌리는 워크플로입니다.
  if (DEPLOY_WORKFLOW.test(stem)) return 0;
  if (CHECK_WORKFLOW.test(stem)) return 1;
  if (HOUSEKEEPING_WORKFLOW.test(stem)) return null;
  return 2;
}

/**
 * "저장소 설명" 으로 보낼 README 하나를 고릅니다 (#340).
 *
 * 저장소 맨 위에 가까운 것을 고릅니다. 하위 폴더의 README 는 그 폴더만 설명하는
 * 경우가 많아, 무엇을 만든 저장소인지 알려 주는 것은 맨 위 README 입니다. 깊이가
 * 같으면 경로 순으로 골라 결과가 늘 같게 합니다.
 *
 * 근거 파일과 같은 기준(`evidenceExclusionReason`)으로 거릅니다 — 너무 크거나 빈
 * 파일, 안전하지 않은 경로는 고르지 않습니다.
 */
export function selectRepositoryDescriptionFile(
  files: readonly RepositoryTreeFile[],
  limits: EvidenceSelectionLimits = DEFAULT_SELECTION_LIMITS,
): RepositoryTreeFile | null {
  if (limits.maxFileBytes <= 0) return null;
  const depthOf = (path: string) => path.split("/").length;
  const readmes = files
    .filter(
      (file) => isReadme(file.path) && !evidenceExclusionReason(file, limits),
    )
    .sort(
      (a, b) =>
        depthOf(a.path) - depthOf(b.path) || a.path.localeCompare(b.path),
    );
  return readmes[0] ?? null;
}

export type RepositoryDescription = {
  path: string;
  content: string;
  /** 상한에 걸려 앞부분만 남겼는지. */
  truncated: boolean;
};

/**
 * README 원문을 "저장소 설명" 으로 보낼 형태로 줄입니다. 근거 파일과 같은 마스킹을
 * 거치고, 앞부분만 줄 경계에서 자릅니다. 보낼 내용이 없으면 null 입니다.
 */
export function prepareRepositoryDescription(
  path: string,
  content: string,
  maxCharacters: number = REPOSITORY_DESCRIPTION_MAX_CHARACTERS,
): RepositoryDescription | null {
  if (maxCharacters <= 0) return null;
  const cleaned = maskPotentialSecrets(content.replace(/\r\n?/g, "\n")).trim();
  if (cleaned === "" || looksBinary(cleaned)) return null;
  const cut = truncateAtLine(cleaned, maxCharacters);
  return { path, content: cut.content, truncated: cut.truncated };
}

function looksBinary(content: string): boolean {
  if (content.includes("\0")) return true;
  const sample = content.slice(0, 4_000);
  if (!sample) return false;
  let controls = 0;
  for (const character of sample) {
    const code = character.charCodeAt(0);
    if (
      code < 32 &&
      character !== "\n" &&
      character !== "\r" &&
      character !== "\t"
    ) {
      controls += 1;
    }
  }
  return controls / sample.length > 0.01;
}

/** 공개 저장소에 실수로 들어간 토큰 형태를 외부 LLM에 전달하기 전에 가린다. */
export function maskPotentialSecrets(content: string): string {
  return content
    .replace(
      /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
      (secret) =>
        `[REDACTED_PRIVATE_KEY]${"\n".repeat(secret.match(/\n/g)?.length ?? 0)}`,
    )
    .replace(/\bAKIA[0-9A-Z]{16}\b/g, "[REDACTED_AWS_KEY]")
    .replace(/\bgh[pousr]_[A-Za-z0-9_]{20,}\b/g, "[REDACTED_GITHUB_TOKEN]")
    .replace(/\bBearer\s+[A-Za-z0-9._~+/=-]{12,}/gi, "Bearer [REDACTED_TOKEN]")
    .replace(
      /((?:["'])?(?:api[_-]?key|access[_-]?token|auth[_-]?token|client[_-]?secret|password|passwd|secret)(?:["'])?\s*[:=]\s*["'])([^"'\r\n]{8,})(["'])/gi,
      "$1[REDACTED_SECRET]$3",
    )
    .replace(
      /^(\s*(?:API_KEY|ACCESS_TOKEN|AUTH_TOKEN|CLIENT_SECRET|PASSWORD|PASSWD|SECRET)\s*=\s*)(?!["'])([^\s#]{8,})/gim,
      "$1[REDACTED_SECRET]",
    );
}

function fairCharacterBudgets(
  lengths: readonly number[],
  maximum: number,
): number[] {
  const budgets = lengths.map(() => 0);
  let remainingBudget = Math.max(0, maximum);
  let remaining = lengths.map((length, index) => ({ length, index }));

  while (remaining.length > 0 && remainingBudget > 0) {
    const share = Math.floor(remainingBudget / remaining.length);
    const small = remaining.filter(({ length }) => length <= share);
    if (small.length === 0) {
      for (const { index } of remaining) budgets[index] = share;
      let remainder = remainingBudget - share * remaining.length;
      for (const { index } of remaining) {
        if (remainder <= 0) break;
        budgets[index] += 1;
        remainder -= 1;
      }
      break;
    }

    const completed = new Set(small.map(({ index }) => index));
    for (const { index, length } of small) {
      budgets[index] = length;
      remainingBudget -= length;
    }
    remaining = remaining.filter(({ index }) => !completed.has(index));
  }

  return budgets;
}


/**
 * 언어별 "정의" 를 알아보는 패턴. 완전한 파서가 아니라 줄 단위 어림입니다 — 틀리면
 * 그 줄을 덜 넣거나 더 넣을 뿐이고, 개요가 없는 언어는 앞부분 자르기로 돌아갑니다.
 */
const DEFINITION_PATTERNS: Record<string, RegExp> = {
  ".py": /^\s*(?:async\s+)?(?:def|class)\s+\w/,
  ".ts": /^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:function|class|interface|type|const|enum)\s+\w/,
  ".tsx": /^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:function|class|interface|type|const|enum)\s+\w/,
  ".js": /^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:function|class|const)\s+\w/,
  ".mjs": /^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:function|class|const)\s+\w/,
  ".java":
    /^\s*(?:(?:public|private|protected|static|final|abstract)\s+)*(?:class|interface|enum|record)\s+\w|^\s{2,}(?:public|private|protected)\s+[\w<>[\],\s?]+\s+\w+\s*\(/,
  ".kt": /^\s*(?:(?:public|private|internal|open|abstract|data|sealed)\s+)*(?:class|object|interface|fun|val|var)\s+\w/,
  ".swift":
    /^\s*(?:(?:public|private|internal|open|fileprivate|final|static)\s+)*(?:class|struct|enum|protocol|func|extension|var|let)\s+\w/,
  ".rs": /^\s*(?:pub\s+)?(?:async\s+)?(?:fn|struct|enum|trait|impl|mod)\s+\w/,
  ".go": /^\s*(?:func|type)\s+\w/,
  ".rb": /^\s*(?:def|class|module)\s+\w/,
  ".sql": /^\s*create\s+(?:or\s+replace\s+)?(?:table|view|function|materialized\s+view)\s+/i,
};

/** 건너뛴 구간을 표시합니다. Claude 가 이어진 코드로 오해하지 않게 하는 표시입니다. */
const OUTLINE_GAP = "…";

/**
 * 앞부분에 쓰는 예산 비율. 나머지는 정의 줄을 모으는 데 씁니다.
 *
 * 표본 저장소 6곳의 6KB 이상 파일 276개(정의 10,165개)로 쟀습니다. 지금처럼 앞부분만
 * 자르면 정의의 41.4% 만 전달됩니다 — 67KB 짜리 `chat.ts` 는 정의 182개 중 15개,
 * 56KB 짜리 `retention.py` 는 28개 중 1개만 갑니다.
 *
 * 앞부분 비율을 20%~40% 로 움직여 봐도 정의 생존율은 85.8%~90.4% 로 평평한데, 끊기지
 * 않고 이어지는 본문 줄은 22줄에서 48줄로 늡니다. 그래서 생존율을 거의 잃지 않는
 * 선에서 앞부분을 가장 길게 가져가는 40% 를 골랐습니다.
 */
const OUTLINE_HEAD_SHARE = 0.4;

function definitionPattern(path: string): RegExp | undefined {
  return DEFINITION_PATTERNS[extension(path)];
}

/**
 * 예산을 넘는 파일을 "앞부분 + 그 뒤의 정의 줄" 로 줄입니다.
 *
 * 설계 §11.2 는 구현을 직접 했는지로 근거의 강도를 가릅니다. 앞부분만 보내면 큰
 * 파일일수록 import 와 첫 정의 하나만 가고, 그 사람이 무엇을 만들었는지는 뒤에 남아
 * 잘려 나갑니다.
 */
export function outlineContent(
  path: string,
  content: string,
  maximum: number,
): { content: string; outlined: boolean } {
  const pattern = definitionPattern(path);
  if (!pattern) return { content: "", outlined: false };

  const lines = content.split("\n");
  const headBudget = Math.floor(maximum * OUTLINE_HEAD_SHARE);
  const kept: string[] = [];
  let used = 0;
  let consumedUpTo = 0;
  for (const line of lines) {
    if (used + line.length + 1 > headBudget) break;
    kept.push(line);
    used += line.length + 1;
    consumedUpTo += 1;
  }

  let previous = consumedUpTo - 1;
  let added = 0;
  for (let index = consumedUpTo; index < lines.length; index += 1) {
    if (!pattern.test(lines[index])) continue;
    if (index !== previous + 1 && used + OUTLINE_GAP.length + 1 <= maximum) {
      kept.push(OUTLINE_GAP);
      used += OUTLINE_GAP.length + 1;
    }
    if (used + lines[index].length + 1 > maximum) break;
    kept.push(lines[index]);
    used += lines[index].length + 1;
    previous = index;
    added += 1;
  }

  // 정의를 한 줄도 못 더 넣었으면 앞부분 자르기와 다를 바가 없습니다.
  if (added === 0) return { content: "", outlined: false };
  return { content: kept.join("\n"), outlined: true };
}

function truncateAtLine(
  content: string,
  maximum: number,
): { content: string; truncated: boolean } {
  if (content.length <= maximum) return { content, truncated: false };
  const candidate = content.slice(0, maximum);
  const lastNewline = candidate.lastIndexOf("\n");
  const end = lastNewline >= Math.floor(maximum * 0.7) ? lastNewline : maximum;
  return { content: candidate.slice(0, end), truncated: true };
}

function countLines(content: string): number {
  if (content.length === 0) return 0;
  return content.endsWith("\n")
    ? content.slice(0, -1).split("\n").length
    : content.split("\n").length;
}

/**
 * 내려받은 텍스트를 마스킹하고 모든 파일이 일부 근거를 가질 수 있도록 전체 글자
 * 예산을 공평하게 나눈다. 반환된 content 합계는 항상 전체 상한 이하다.
 */
export function prepareEvidenceFiles(
  files: readonly RepositoryTextFile[],
  limits: EvidenceContentLimits = DEFAULT_CONTENT_LIMITS,
): PreparedEvidenceFile[] {
  if (limits.maxTotalCharacters <= 0 || limits.maxCharactersPerFile <= 0)
    return [];

  const cleaned = files
    .map((file) => ({
      ...file,
      content: maskPotentialSecrets(file.content.replace(/\r\n?/g, "\n")),
    }))
    .filter((file) => file.content.trim() !== "" && !looksBinary(file.content));

  const desiredLengths = cleaned.map((file) =>
    Math.min(file.content.length, limits.maxCharactersPerFile),
  );
  const budgets = fairCharacterBudgets(
    desiredLengths,
    limits.maxTotalCharacters,
  );

  return cleaned.flatMap((file, index): PreparedEvidenceFile[] => {
    const budget = budgets[index];
    if (budget <= 0) return [];
    if (file.content.length <= budget) {
      return [
        {
          ...file,
          content: file.content,
          lineCount: countLines(file.content),
          truncated: false,
          outlined: false,
        },
      ];
    }

    const outline = outlineContent(file.path, file.content, budget);
    const prepared = outline.outlined
      ? { content: outline.content, truncated: true }
      : truncateAtLine(file.content, budget);
    return [
      {
        ...file,
        content: prepared.content,
        lineCount: countLines(prepared.content),
        truncated: true,
        outlined: outline.outlined,
      },
    ];
  });
}
