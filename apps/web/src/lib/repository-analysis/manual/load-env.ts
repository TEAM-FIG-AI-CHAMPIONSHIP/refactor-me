import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { REPO_ROOT } from "./paths";

/**
 * `apps/web/.env.local` 을 `process.env` 에 올립니다.
 *
 * Next.js 는 이 파일을 알아서 읽지만 vitest 는 읽지 않습니다. 그대로 두면
 * `GITHUB_TOKEN` 없이 익명으로 호출해 **시간당 60회**에 걸립니다 — 표본
 * 다섯 곳이면 트리 5회 + 본문 40회가량이라 한 번은 되고 두 번째가 막힙니다.
 * 토큰이 있으면 5,000회입니다.
 *
 * 없어도 죽지 않습니다. 토큰 없이 돌려 보는 것도 유효한 사용이라, 없으면
 * 없다고만 알리고 넘어갑니다.
 */

const ENV_FILE = join(REPO_ROOT, "apps", "web", ".env.local");

export function loadEnvLocal(): void {
  if (!existsSync(ENV_FILE)) {
    console.log(`(.env.local 이 없습니다: ${ENV_FILE})`);
    return;
  }

  for (const line of readFileSync(ENV_FILE, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (trimmed === "" || trimmed.startsWith("#")) continue;

    const separator = trimmed.indexOf("=");
    if (separator === -1) continue;

    const key = trimmed.slice(0, separator).trim();
    /* 이미 있는 값은 덮지 않습니다 — 셸에서 준 값이 파일보다 셉니다. */
    if (key === "" || process.env[key] !== undefined) continue;

    let value = trimmed.slice(separator + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }

  /* 값은 절대 찍지 않습니다. 있는지만 말합니다. */
  console.log(
    `.env.local: GITHUB_TOKEN ${process.env.GITHUB_TOKEN ? "있음" : "없음 (익명 60회/시간)"}`,
  );
}
