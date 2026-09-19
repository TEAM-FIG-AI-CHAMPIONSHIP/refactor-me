import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * 프롬프트와 응답이 사는 곳.
 *
 * `data/work/` 아래입니다. 여기에 두는 것은 저장소 크기를 아끼려는 게
 * 아니라 **커밋하면 안 되기 때문**입니다 — 프롬프트 파일에는 남의 저장소
 * 원문이 통째로 들어 있고, `docs/collaboration.md` 는 GitHub README 원문과
 * `data/work` 의 수집 원문을 커밋 금지로 못박았습니다. `.gitignore` 가
 * `data/work/` 를 이미 막고 있습니다.
 */

const here = dirname(fileURLToPath(import.meta.url));

/** apps/web/src/lib/repository-analysis/manual → 저장소 루트 */
export const REPO_ROOT = join(here, "..", "..", "..", "..", "..", "..");

export const MANUAL_DIR = join(
  REPO_ROOT,
  "data",
  "work",
  "repository_analysis",
  "manual_prompts",
);
