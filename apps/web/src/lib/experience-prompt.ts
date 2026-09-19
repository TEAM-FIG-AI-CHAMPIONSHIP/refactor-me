import type { ExperienceCatalog } from "@/types/data";

/**
 * 경험 카탈로그를 프롬프트에 넣을 형태로 줄입니다.
 *
 * Claude 가 하는 일은 근거 안에서 **기존 경험 id 를 고르는 것**입니다(§6).
 * 그러려면 고를 수 있는 id 와 그것이 무엇인지만 있으면 됩니다. 파일을
 * 통째로 넣으면 들여쓰기·따옴표·키 이름·화면 전용 필드(`caption`,
 * `appliesTo`, `levels`)까지 토큰으로 나갑니다.
 *
 *   파일 원문                10,353자
 *   JSON 최소화               6,291자
 *   직무로 거른 id·이름·설명   1,711자  (backend 기준)
 *
 * 줄이는 힘의 대부분은 **직무 필터**에서 나옵니다. 62개 중 backend 에
 * 보이는 것은 36개뿐이고, 나머지 26개는 그 사용자에게 고를 수 없는
 * 항목이라 넣어 봐야 오답 후보만 늘립니다.
 *
 * 설명을 남기는 것은 803자 → 1,711자로 두 배가 되지만 그대로 둡니다.
 * `state-flow` 라는 id 와 `상태 전이 설계` 라는 이름만으로는 무엇을 보고
 * 골라야 하는지 알 수 없습니다. 900자를 아끼려고 오답을 늘릴 이유가
 * 없습니다 — 전체 입력에서 이 정도는 1%도 되지 않습니다.
 */
export function renderExperienceCatalogForPrompt(
  catalog: ExperienceCatalog,
  roleId: string,
): string {
  const groups = catalog.groups.filter(
    (group) => !group.appliesTo || group.appliesTo.includes(roleId),
  );

  return groups
    .map((group) => {
      const items = group.items.map((item) =>
        [item.id, item.label, item.description ?? ""]
          .filter(Boolean)
          .join("\t"),
      );
      return [`# ${group.title}`, ...items].join("\n");
    })
    .join("\n\n");
}

/** 이 직무에서 고를 수 있는 id 전부. 서버가 응답을 검증할 때 씁니다(§11.1). */
export function selectableExperienceIds(
  catalog: ExperienceCatalog,
  roleId: string,
): Set<string> {
  return new Set(
    catalog.groups
      .filter((group) => !group.appliesTo || group.appliesTo.includes(roleId))
      .flatMap((group) => group.items.map((item) => item.id)),
  );
}
