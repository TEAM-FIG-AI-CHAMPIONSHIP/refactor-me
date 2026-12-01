import type { ExperienceCatalog, ExperienceItem } from "@/types/data";
import {
  EVIDENCE_RULES_BY_GROUP,
  type EvidenceRulesByGroup,
} from "@/lib/evidence-rules";

/**
 * 경험 카탈로그를 프롬프트에 넣을 형태로 줄입니다.
 *
 * Claude 가 하는 일은 근거 안에서 **기존 경험 id 를 고르는 것**입니다(§6).
 * 그러려면 고를 수 있는 id 와 그것이 무엇인지만 있으면 됩니다. 파일을
 * 통째로 넣으면 들여쓰기·따옴표·키 이름·화면 전용 필드(`appliesTo`,
 * `levels`)까지 토큰으로 나갑니다.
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
/**
 * 저장소를 보고 판정할 수 있는 항목인가.
 *
 * 카탈로그가 `githubAnalysis: false` 로 표시해 둔 항목은 코드에 드러나지
 * 않습니다 — `operations` 그룹의 성능 병목 개선·장애 원인 분석·비용 최적화
 * 같은 것들이고, 당시 그룹 캡션도 "저장소만 봐서는 알 수 없어 직접 골라
 * 주세요" 였습니다(#314 에서 그룹 캡션을 모두 걷음). 화면은 사람에게 그렇게
 * 말하면서 **모델에게는 고를 수 있다고 알려 주고 있었습니다**(#196). backend 기준 36개 중 8개(22%)가 그랬습니다.
 *
 * 빼는 이유는 둘입니다. 하나는 모델이 README 한 줄로 "장애를 분석해 봤다" 를
 * 만들어 낼 자리를 없애는 것이고, 다른 하나는 **후보 자리가 여덟 개뿐**이라는
 * 것입니다(#195). 판정할 수 없는 항목이 그 자리를 먹으면 진짜 후보가
 * 밀려납니다.
 *
 * 플래그가 없으면 판정할 수 있는 것으로 봅니다. 카탈로그 62개 중 54개가
 * 그렇고, 새 항목을 추가하는 사람에게 기본값을 강요하지 않습니다.
 */
function judgeableFromRepository(item: ExperienceItem): boolean {
  return item.githubAnalysis !== false;
}

export function renderExperienceCatalogForPrompt(
  catalog: ExperienceCatalog,
  roleId: string,
): string {
  const groups = catalog.groups.filter(
    (group) => !group.appliesTo || group.appliesTo.includes(roleId),
  );

  return groups
    .map((group) => {
      const items = group.items
        .filter(judgeableFromRepository)
        .map((item) =>
          [item.id, item.label, item.description ?? ""]
            .filter(Boolean)
            .join("\t"),
        );
      return items.length > 0 ? [`# ${group.title}`, ...items].join("\n") : "";
    })
    .filter(Boolean)
    .join("\n\n");
}

/**
 * 고른 직무에서 모델이 고를 수 있는 항목의 읽는 규칙을 프롬프트에 넣을 형태로 줄입니다
 * (#372).
 *
 * 경험 목록과 같은 기준으로 거릅니다. 그 직무에 보이지 않는 묶음이나
 * `githubAnalysis: false` 항목의 규칙은 모델이 고를 수 없는 항목의 규칙이라 넣지
 * 않습니다. 순서는 경험 목록과 같게 카탈로그 순서를 따릅니다.
 *
 * 규칙이 하나도 없으면 빈 문자열입니다. 이때 시스템 프롬프트는 규칙을 두기 전과 같습니다.
 */
export function renderEvidenceRulesForPrompt(
  catalog: ExperienceCatalog,
  roleId: string,
  rulesByGroup: EvidenceRulesByGroup = EVIDENCE_RULES_BY_GROUP,
): string {
  const lines: string[] = [];
  for (const group of catalog.groups) {
    if (group.appliesTo && !group.appliesTo.includes(roleId)) continue;
    const rules = Object.hasOwn(rulesByGroup, group.id)
      ? rulesByGroup[group.id]
      : [];
    for (const item of group.items.filter(judgeableFromRepository)) {
      const rule = rules.find((candidate) => candidate.experienceId === item.id);
      if (!rule) continue;
      lines.push(`- \`${item.id}\``, `  - 보여야 하는 것: ${rule.mustShow}`);
      if (rule.notEnough.length > 0)
        lines.push(`  - 이것만으로는 아님: ${rule.notEnough.join(", ")}`);
    }
  }
  return lines.join("\n");
}

/** 이 직무에서 고를 수 있는 id 전부. 서버가 응답을 검증할 때 씁니다(§11.1). */
export function selectableExperienceIds(
  catalog: ExperienceCatalog,
  roleId: string,
): Set<string> {
  return new Set(
    catalog.groups
      .filter((group) => !group.appliesTo || group.appliesTo.includes(roleId))
      .flatMap((group) =>
        group.items.filter(judgeableFromRepository).map((item) => item.id),
      ),
  );
}
