/**
 * 직무 파일 목록 (#340).
 *
 * 직무를 바꿔도 분석에 보내는 파일 8개가 똑같아서, 서버·백엔드를 골라도 라우터나
 * DB 마이그레이션이 빠졌습니다. 이 목록은 직무마다 "그 직무의 경험이 주로 담기는
 * 파일" 을 적어 두고, 파일 고르기(`repository-evidence.ts`)가 8칸 중 한 칸을 그
 * 파일에 주도록 합니다.
 *
 * 적을 때 지킬 것:
 *
 *  - **바로 위 폴더와 파일명만 적습니다.** 전에 경로 전체에서 이름을 찾았더니
 *    `imageserver/` 아래 1KB 짜리 파일이 `server` 에 걸려 본체 컨트롤러를 이겼습니다.
 *    조상 폴더 이름은 그 파일이 무엇인지 말해 주지 않습니다.
 *  - **넓은 낱말은 피합니다.** `app` `src` `utils` `index` 처럼 어느 저장소에나 있는
 *    이름을 넣으면 거의 모든 파일이 걸려, 자리를 떼어 둔 뜻이 없어집니다.
 *  - **이름이 맞는다고 점수를 올려 주지 않습니다.** 목록은 자리 한 칸의 후보를 정할
 *    뿐이고, 후보 가운데 무엇을 넣을지는 기존 점수가 정합니다.
 *
 * 목록이 비어 있는 직무는 고르는 결과가 목록이 없을 때와 같습니다.
 */
import { BACKEND_FILES } from "./backend";
import { DATA_AI_FILES } from "./data-ai";
import { FRONTEND_FILES } from "./frontend";
import { MOBILE_FILES } from "./mobile";
import type { RoleFileRule } from "./types";

export type { RoleFileRule } from "./types";

const NO_RULES: readonly RoleFileRule[] = [];

const RULES_BY_ROLE: Readonly<Record<string, readonly RoleFileRule[]>> = {
  backend: BACKEND_FILES,
  frontend: FRONTEND_FILES,
  mobile: MOBILE_FILES,
  "data-ai": DATA_AI_FILES,
};

export function roleFileRulesFor(roleId: string): readonly RoleFileRule[] {
  return Object.hasOwn(RULES_BY_ROLE, roleId)
    ? RULES_BY_ROLE[roleId]
    : NO_RULES;
}

/** 경로가 목록의 어느 줄에든 맞으면 true. 대소문자는 가리지 않습니다. */
export function matchesRoleFile(
  path: string,
  rules: readonly RoleFileRule[],
): boolean {
  if (rules.length === 0) return false;
  const segments = path.split("/");
  const fileName = segments[segments.length - 1];
  const dot = fileName.lastIndexOf(".");
  // 끝 낱말은 대소문자로 낱말의 경계를 보므로, 소문자로 바꾸기 전 이름을 남겨 둡니다.
  const originalStem = dot <= 0 ? fileName : fileName.slice(0, dot);
  const stem = originalStem.toLowerCase();
  const parent =
    segments.length >= 2 ? segments[segments.length - 2].toLowerCase() : "";
  return rules.some(
    (rule) =>
      rule.folders.some((folder) => folder.toLowerCase() === parent) ||
      rule.fileNames.some((word) => stem.includes(word.toLowerCase())) ||
      (rule.fileNameEndings ?? []).some((word) =>
        endsWithWord(originalStem, word),
      ),
  );
}

/**
 * 파일명이 낱말로 끝나고, 그 앞이 낱말의 경계인가 (#384).
 *
 * 경계는 파일명의 처음, `-` `_` `.` 뒤, 소문자나 숫자 뒤에 대문자로 시작하는 자리
 * (`cartStore` 의 `S`)입니다. `restore` 는 `store` 로 끝나지만 앞이 경계가 아니라
 * 맞지 않습니다.
 */
function endsWithWord(stem: string, word: string): boolean {
  if (word === "" || !stem.toLowerCase().endsWith(word.toLowerCase()))
    return false;
  const start = stem.length - word.length;
  if (start === 0) return true;
  const before = stem[start - 1];
  if (before === "-" || before === "_" || before === ".") return true;
  const first = stem[start];
  return /[a-z0-9]/.test(before) && /[A-Z]/.test(first);
}
