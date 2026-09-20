"use client";

import type { ExperienceCatalog } from "@/types/data";
import { describeExperience, type AlreadyDone } from "@/lib/personalize";
import { useExperience } from "@/lib/experience-store";

/**
 * 화면에 그릴 수 있는 "이미 한 것". **빈 배열이면 경험이 없는 것과 같습니다.**
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 회사 결과 화면에서 두 곳이 같은 판단을 합니다 — `ExperiencePanel` 은 요약을
 * 그릴지 권유 버튼을 그릴지 정하고, `ResultStepNav` 는 맨 아래 `내 경험 기준
 * 으로 다시 보기` 를 그릴지 정합니다. 두 곳이 조건을 따로 쓰면 한쪽만 고쳤을 때
 * 요약은 있는데 다음 걸음이 없거나 그 반대가 됩니다.
 *
 * 입력이 있는지만 보면 안 되는 이유는 `ExperiencePanel` 이 적어 둔 그대로
 * 입니다 — `itemIds` 는 빈 배열일 수 있고(최소 개수를 강제하지 않습니다),
 * 카탈로그 버전이 올라간 뒤 옛 입력이 버려지면 실제로 그 상태가 만들어집니다.
 * 그래서 **고른 항목이 하나라도 남아 있는지**까지 봐야 합니다.
 * ─────────────────────────────────────────────────────────────────────────
 */
export function useDoneExperience(
  catalog: ExperienceCatalog,
  /** 직무별 항목만 셉니다. 다른 직무의 항목은 이 화면에서 의미가 없습니다. */
  role: string,
): AlreadyDone[] {
  const input = useExperience(catalog.version);
  return input ? describeExperience(input, catalog, role) : [];
}
