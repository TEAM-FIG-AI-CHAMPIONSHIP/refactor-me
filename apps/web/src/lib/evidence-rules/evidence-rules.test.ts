import { describe, expect, it } from "vitest";
import { getExperienceCatalog } from "@/lib/data";
import { renderEvidenceRulesForPrompt } from "@/lib/experience-prompt";
import { buildSystemPrompt } from "@/lib/repository-analysis/prompt";
import type { ExperienceCatalog } from "@/types/data";
import {
  EVIDENCE_RULES_BY_GROUP,
  type EvidenceRule,
  type EvidenceRulesByGroup,
} from "./index";

const catalog = getExperienceCatalog();
const ROLES = ["backend", "frontend", "mobile", "data-ai"];
const NO_RULES: EvidenceRulesByGroup = {};

function rule(experienceId: string, notEnough: string[] = []): EvidenceRule {
  return { experienceId, mustShow: `${experienceId} 의 흔적`, notEnough };
}

/**
 * 규칙 목록에서 고쳐야 할 곳을 모읍니다. 실제 목록이 비어 있는 동안에도 이 검사가
 * 제대로 잡는지 아래에서 일부러 틀린 목록으로 확인합니다.
 */
function ruleProblems(
  source: ExperienceCatalog,
  rulesByGroup: EvidenceRulesByGroup,
): string[] {
  const problems: string[] = [];
  for (const [groupId, rules] of Object.entries(rulesByGroup)) {
    const group = source.groups.find((candidate) => candidate.id === groupId);
    if (!group) {
      problems.push(`${groupId}: 카탈로그에 없는 묶음`);
      continue;
    }
    const judgeable = new Set(
      group.items
        .filter((item) => item.githubAnalysis !== false)
        .map((item) => item.id),
    );
    const seen = new Set<string>();
    for (const { experienceId, mustShow } of rules) {
      if (!judgeable.has(experienceId))
        problems.push(`${groupId}: ${experienceId} 는 이 묶음에서 모델이 고르는 항목이 아님`);
      if (seen.has(experienceId))
        problems.push(`${groupId}: ${experienceId} 규칙이 두 번 있음`);
      if (mustShow.trim() === "")
        problems.push(`${groupId}: ${experienceId} 의 mustShow 가 비어 있음`);
      seen.add(experienceId);
    }
  }
  return problems;
}

describe("읽는 규칙 목록", () => {
  it("모델에게 보내는 항목이 있는 묶음마다 파일이 하나씩 있다", () => {
    // 운영·인프라처럼 모든 항목이 `githubAnalysis: false` 인 묶음은 빠집니다.
    const judgeableGroups = catalog.groups
      .filter((group) =>
        group.items.some((item) => item.githubAnalysis !== false),
      )
      .map((group) => group.id);
    expect(Object.keys(EVIDENCE_RULES_BY_GROUP).sort()).toEqual(
      judgeableGroups.sort(),
    );
  });

  it("지금 적힌 규칙에 고칠 곳이 없다", () => {
    expect(ruleProblems(catalog, EVIDENCE_RULES_BY_GROUP)).toEqual([]);
  });

  it("직무와 상관없이 해본 것 12개에 모두 규칙이 있고, 모든 직무의 프롬프트에 실린다 (#372)", () => {
    const foundation = catalog.groups.find((group) => group.id === "foundation");
    const ids = (foundation?.items ?? []).map((item) => item.id);
    expect(ids).toHaveLength(12);
    expect(
      EVIDENCE_RULES_BY_GROUP.foundation.map((r) => r.experienceId).sort(),
    ).toEqual([...ids].sort());

    for (const roleId of ROLES) {
      const prompt = buildSystemPrompt(catalog, roleId);
      expect(prompt).toContain("## 고르기 전에 확인할 것");
      for (const id of ids) expect(prompt).toContain(`- \`${id}\``);
    }
  });

  it("웹 프론트엔드 9개 · 모바일 6개에 모두 규칙이 있고, 그 직무의 프롬프트에만 실린다 (#340 B)", () => {
    const idsOf = (groupId: string) =>
      (catalog.groups.find((group) => group.id === groupId)?.items ?? [])
        .filter((item) => item.githubAnalysis !== false)
        .map((item) => item.id);
    const frontend = idsOf("frontend");
    const mobile = idsOf("mobile");
    expect(frontend).toHaveLength(9);
    expect(mobile).toHaveLength(6);
    expect(EVIDENCE_RULES_BY_GROUP.frontend.map((r) => r.experienceId).sort()).toEqual(
      [...frontend].sort(),
    );
    expect(EVIDENCE_RULES_BY_GROUP.mobile.map((r) => r.experienceId).sort()).toEqual(
      [...mobile].sort(),
    );

    const prompts = Object.fromEntries(
      ROLES.map((roleId) => [roleId, buildSystemPrompt(catalog, roleId)]),
    );
    for (const [groupId, ids] of [
      ["frontend", frontend],
      ["mobile", mobile],
    ] as const) {
      for (const roleId of ROLES) {
        for (const id of ids) {
          if (roleId === groupId) expect(prompts[roleId]).toContain(`- \`${id}\``);
          else expect(prompts[roleId]).not.toContain(`- \`${id}\``);
        }
      }
    }
  });

  it("서버·백엔드 10개에 모두 규칙이 있고, 서버·백엔드 프롬프트에만 실린다 (#340 A)", () => {
    const backend = (
      catalog.groups.find((group) => group.id === "backend")?.items ?? []
    )
      .filter((item) => item.githubAnalysis !== false)
      .map((item) => item.id);
    expect(backend).toHaveLength(10);
    expect(
      EVIDENCE_RULES_BY_GROUP.backend.map((r) => r.experienceId).sort(),
    ).toEqual([...backend].sort());

    for (const roleId of ROLES) {
      const prompt = buildSystemPrompt(catalog, roleId);
      for (const id of backend) {
        if (roleId === "backend") expect(prompt).toContain(`- \`${id}\``);
        else expect(prompt).not.toContain(`- \`${id}\``);
      }
    }
  });

  it("데이터·AI 11개 · 언어 모델 6개에 모두 규칙이 있고, 언어 모델 규칙은 서버·백엔드에도 실린다 (#378)", () => {
    const idsOf = (groupId: string) =>
      (catalog.groups.find((group) => group.id === groupId)?.items ?? [])
        .filter((item) => item.githubAnalysis !== false)
        .map((item) => item.id);
    const dataAi = idsOf("data-ai");
    const ai = idsOf("ai");
    expect(dataAi).toHaveLength(11);
    expect(ai).toHaveLength(6);
    expect(EVIDENCE_RULES_BY_GROUP["data-ai"].map((r) => r.experienceId).sort()).toEqual(
      [...dataAi].sort(),
    );
    expect(EVIDENCE_RULES_BY_GROUP.ai.map((r) => r.experienceId).sort()).toEqual(
      [...ai].sort(),
    );

    // 언어 모델 묶음은 `appliesTo` 가 서버·백엔드와 데이터·AI 라 두 직무에 실립니다.
    for (const [ids, roles] of [
      [dataAi, ["data-ai"]],
      [ai, ["backend", "data-ai"]],
    ] as const) {
      for (const roleId of ROLES) {
        const prompt = buildSystemPrompt(catalog, roleId);
        for (const id of ids) {
          if ((roles as readonly string[]).includes(roleId))
            expect(prompt).toContain(`- \`${id}\``);
          else expect(prompt).not.toContain(`- \`${id}\``);
        }
      }
    }
  });

  it("다른 묶음의 id, 없는 id, 모델에게 보내지 않는 id, 같은 id 두 번, 빈 mustShow 를 잡는다", () => {
    const problems = ruleProblems(catalog, {
      foundation: [
        rule("http-contract"), // 서버·백엔드 묶음의 id
        rule("no-such-id"),
        rule("environment-config"),
        rule("environment-config"),
        { experienceId: "scheduled-job", mustShow: " ", notEnough: [] },
      ],
      operations: [rule("perf-tuning")], // githubAnalysis: false
    });
    expect(problems).toEqual([
      "foundation: http-contract 는 이 묶음에서 모델이 고르는 항목이 아님",
      "foundation: no-such-id 는 이 묶음에서 모델이 고르는 항목이 아님",
      "foundation: environment-config 규칙이 두 번 있음",
      "foundation: scheduled-job 의 mustShow 가 비어 있음",
      "operations: perf-tuning 는 이 묶음에서 모델이 고르는 항목이 아님",
    ]);
  });
});

describe("읽는 규칙을 프롬프트에 넣기", () => {
  it("규칙이 없으면 아무것도 넣지 않는다", () => {
    for (const roleId of ROLES) {
      expect(renderEvidenceRulesForPrompt(catalog, roleId, NO_RULES)).toBe("");
      expect(buildSystemPrompt(catalog, roleId, NO_RULES)).not.toContain(
        "고르기 전에 확인할 것",
      );
    }
  });

  it("직무와 상관없는 묶음의 규칙은 모든 직무에 들어간다", () => {
    const rules = { foundation: [rule("environment-config")] };
    for (const roleId of ROLES) {
      expect(renderEvidenceRulesForPrompt(catalog, roleId, rules)).toContain(
        "`environment-config`",
      );
    }
  });

  it("직무 묶음의 규칙은 그 직무에만 들어간다", () => {
    const rules = { backend: [rule("http-contract")] };
    expect(renderEvidenceRulesForPrompt(catalog, "backend", rules)).toContain(
      "`http-contract`",
    );
    expect(renderEvidenceRulesForPrompt(catalog, "frontend", rules)).toBe("");
  });

  it("notEnough 가 비어 있으면 그 줄을 쓰지 않는다", () => {
    const withNotEnough = renderEvidenceRulesForPrompt(catalog, "backend", {
      foundation: [rule("environment-config", ["코드 안에 둔 상수", "학습 옵션"])],
    });
    expect(withNotEnough).toContain("이것만으로는 아님: 코드 안에 둔 상수, 학습 옵션");

    const without = renderEvidenceRulesForPrompt(catalog, "backend", {
      foundation: [rule("environment-config")],
    });
    expect(without).not.toContain("이것만으로는 아님");
  });

  it("규칙에 맞지 않는 후보를 둘로 나눠 지시한다 (#340 C 의견)", () => {
    const prompt = buildSystemPrompt(catalog, "backend", {
      foundation: [rule("environment-config", ["코드 안에 둔 상수"])],
    });
    const section = prompt.slice(
      prompt.indexOf("## 고르기 전에 확인할 것"),
      prompt.indexOf("## 무엇을 고르나"),
    );

    /* 잘못 읽은 것만 보이면 고르지 않습니다. 낮춰서 고르는 것도 아닙니다. */
    expect(section).toContain("`이것만으로는 아님` 에 적힌 것뿐이면 그 경험은 고르지 않습니다");
    expect(section).toContain("`needs_confirmation` 으로도 고르지 않습니다");
    /* `보여야 하는 것` 이 보이면 분명함으로 고릅니다. */
    expect(section).toContain("`보여야 하는 것` 이 보이면 `strong_signal` 로 고릅니다");
    /* 안 보여도 관련 코드가 보이면 버리지 않고 낮춰서 고릅니다. 근거 파일이
       8개에 안 들어왔을 수 있습니다. */
    expect(section).toContain("1번에 해당하지 않는 관련 코드가 보이면 `needs_confirmation` 으로 고릅니다");
  });

  it("notEnough 를 needs_confirmation 갈래보다 먼저 확인하게 한다 (#406)", () => {
    // 뒤에 두면 모델이 notEnough 에 적은 코드도 "관련된 코드" 로 보고 낮춰 고릅니다.
    const prompt = buildSystemPrompt(catalog, "backend", {
      foundation: [rule("environment-config", ["코드 안에 둔 상수"])],
    });
    const excludeAt = prompt.indexOf("1. 근거로 인용하려는 코드가 `이것만으로는 아님`");
    const strongAt = prompt.indexOf("2. 받은 파일에서 `보여야 하는 것`");
    const confirmAt = prompt.indexOf("3. `보여야 하는 것` 은 안 보이지만");
    expect(excludeAt).toBeGreaterThan(-1);
    expect(strongAt).toBeGreaterThan(excludeAt);
    expect(confirmAt).toBeGreaterThan(strongAt);
  });

  it("규칙 구역은 경험 목록 뒤, 고르는 법 앞에 온다", () => {
    const prompt = buildSystemPrompt(catalog, "backend", {
      foundation: [rule("environment-config")],
    });
    const catalogAt = prompt.indexOf("## 고를 수 있는 경험");
    const rulesAt = prompt.indexOf("## 고르기 전에 확인할 것");
    const howAt = prompt.indexOf("## 무엇을 고르나");
    expect(catalogAt).toBeGreaterThan(-1);
    expect(rulesAt).toBeGreaterThan(catalogAt);
    expect(howAt).toBeGreaterThan(rulesAt);
  });
});
