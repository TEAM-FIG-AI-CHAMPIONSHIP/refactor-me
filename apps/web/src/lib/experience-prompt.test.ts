import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { ExperienceCatalog } from "@/types/data";
import {
  renderExperienceCatalogForPrompt,
  selectableExperienceIds,
} from "./experience-prompt";

const catalog = JSON.parse(
  readFileSync(
    new URL("../../../../data/experience.json", import.meta.url),
    "utf8",
  ),
) as ExperienceCatalog;

const ROLES = ["backend", "frontend", "data-ai", "mobile"];

describe("프롬프트에 넣을 경험 카탈로그", () => {
  it("그 직무에서 고를 수 없는 항목은 넣지 않는다", () => {
    const rendered = renderExperienceCatalogForPrompt(catalog, "backend");
    const mobileOnly = catalog.groups.find((group) => group.id === "mobile");
    expect(mobileOnly).toBeDefined();
    for (const item of mobileOnly!.items) {
      expect(rendered).not.toContain(item.id);
    }
  });

  it("고를 수 있는 항목은 id·이름·설명이 모두 들어간다", () => {
    const rendered = renderExperienceCatalogForPrompt(catalog, "backend");
    for (const id of selectableExperienceIds(catalog, "backend")) {
      expect(rendered).toContain(id);
    }
  });

  it("화면 전용 필드는 넣지 않는다", () => {
    // caption·appliesTo 는 화면이 쓰는 값입니다. 프롬프트에 넣으면 고를 수
    // 없는 것을 설명하는 토큰만 늘어납니다.
    //
    // 전에는 `levels`(혼자/팀/운영) 도 같이 봤는데, 카탈로그 v4 에서 그룹
    // 자체가 폐기됐습니다(#158). 없는 것을 계속 확인할 수는 없어 뺍니다.
    const rendered = renderExperienceCatalogForPrompt(catalog, "backend");
    for (const group of catalog.groups) {
      if (group.caption) expect(rendered).not.toContain(group.caption);
    }
  });

  it("크기를 기록한다 — 늘어나면 여기서 잡는다", () => {
    const whole = readFileSync(
      new URL("../../../../data/experience.json", import.meta.url),
      "utf8",
    ).length;

    const lines = ROLES.map((roleId) => {
      const size = renderExperienceCatalogForPrompt(catalog, roleId).length;
      const count = selectableExperienceIds(catalog, roleId).size;
      return `  ${roleId.padEnd(9)} 항목 ${String(count).padStart(2)}개  ${String(size).padStart(5)}자  (원문의 ${Math.round((size / whole) * 100)}%)`;
    });

    console.log(
      ["", `파일 원문 ${whole.toLocaleString()}자`, ...lines, ""].join("\n"),
    );

    // 근거 본문이 저장소당 3만 자를 넘습니다. 카탈로그가 그 10% 를 넘으면
    // 줄이는 의미가 사라지므로 그 선에서 막습니다.
    for (const roleId of ROLES) {
      expect(
        renderExperienceCatalogForPrompt(catalog, roleId).length,
      ).toBeLessThan(3_000);
    }
  });
});
