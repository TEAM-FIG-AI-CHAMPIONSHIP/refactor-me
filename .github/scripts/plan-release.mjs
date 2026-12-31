/**
 * 다음에 운영에 올릴 버전 번호를 정합니다 (#341). `release.yml` 이 부릅니다.
 *
 * 번호를 사람이 적지 않는 이유: 이미 쓴 번호를 다시 적거나 하나를 건너뛰면,
 * 인터뷰 기록에 적힌 버전이 어느 코드였는지 알 수 없게 됩니다. 사람은 어느
 * 자리를 올릴지만 고릅니다.
 *
 * 규칙은 `docs/releases.md` 에 있습니다. 여기를 고치면 그 문서도 고칩니다.
 */
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const VERSION_TAG = /^v(\d+)\.(\d+)\.(\d+)$/;
const BUMPS = ["major", "minor", "patch"];
export const FIRST_VERSION = "v1.0.0";

function parse(tag) {
  const match = VERSION_TAG.exec(tag);
  return match ? match.slice(1).map(Number) : null;
}

/** 글자가 아니라 숫자로 견줍니다. 글자로 견주면 v1.10.0 이 v1.9.0 보다 앞섭니다. */
export function latestVersion(tags) {
  const versions = tags.map(parse).filter((v) => v !== null);
  if (versions.length === 0) return null;
  versions.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
  return `v${versions.at(-1).join(".")}`;
}

function nextVersion(latest, bump) {
  const [major, minor, patch] = parse(latest);
  if (bump === "major") return `v${major + 1}.0.0`;
  if (bump === "minor") return `v${major}.${minor + 1}.0`;
  return `v${major}.${minor}.${patch + 1}`;
}

/**
 * @param {object} input
 * @param {string} input.bump 올릴 자리
 * @param {string} input.branch 워크플로를 돌린 브랜치
 * @param {string} input.freeze 버전을 고정한 이유. 비어 있으면 고정하지 않은 것
 * @param {string[]} input.tags 저장소의 태그 전부
 * @param {(tag: string) => boolean} input.contains 지금 커밋이 그 태그에서 이어졌는지
 * @returns {{ version: string, previous: string | null }}
 */
export function planRelease({ bump, branch, freeze, tags, contains }) {
  if (!BUMPS.includes(bump)) {
    throw new Error(`올릴 자리는 ${BUMPS.join(", ")} 중 하나입니다: ${bump}`);
  }

  const hotfix = branch.startsWith("hotfix/");
  if (branch !== "main" && !hotfix) {
    throw new Error(
      `운영에는 main 이나 hotfix/ 브랜치만 올립니다. 지금 브랜치: ${branch}`,
    );
  }

  /* 고정한 동안 main 에는 인터뷰와 상관없는 변경도 들어옵니다. main 을 올리면
     그것까지 나가므로, 고정한 버전에서 갈라 나온 hotfix/ 만 받습니다. */
  if (freeze.trim() !== "" && !(hotfix && bump === "patch")) {
    throw new Error(
      `운영 버전을 고정한 기간입니다(${freeze.trim()}). 진행을 막는 버그만 hotfix/ 브랜치에서 patch 로 올립니다.`,
    );
  }

  const latest = latestVersion(tags);
  if (latest === null) {
    if (hotfix) throw new Error("첫 버전은 main 에서 올립니다.");
    return { version: FIRST_VERSION, previous: null };
  }

  if (hotfix) {
    if (bump !== "patch") {
      throw new Error("hotfix/ 브랜치에서는 patch 만 올립니다.");
    }
    if (!contains(latest)) {
      throw new Error(
        `이 브랜치는 ${latest} 에서 갈라 나오지 않았습니다. \`git switch -c hotfix/이름 ${latest}\` 로 다시 만듭니다.`,
      );
    }
  }

  return { version: nextVersion(latest, bump), previous: latest };
}

function git(...args) {
  return execFileSync("git", args, { encoding: "utf8" });
}

function isAncestor(tag) {
  try {
    execFileSync("git", ["merge-base", "--is-ancestor", tag, "HEAD"], {
      stdio: "ignore",
    });
    return true;
  } catch {
    return false;
  }
}

function main() {
  const plan = planRelease({
    bump: process.env.BUMP ?? "",
    branch: process.env.BRANCH ?? "",
    freeze: process.env.FREEZE ?? "",
    tags: git("tag", "--list").split("\n").filter(Boolean),
    contains: isAncestor,
  });

  console.log(`${plan.previous ?? "(없음)"} → ${plan.version}`);
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(
      process.env.GITHUB_OUTPUT,
      `version=${plan.version}\nprevious=${plan.previous ?? ""}\n`,
    );
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main();
  } catch (error) {
    console.log(`::error::${error.message}`);
    process.exit(1);
  }
}
