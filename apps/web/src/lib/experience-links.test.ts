import { readdirSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { Analysis, ExperienceCatalog } from "@/types/data";

/**
 * 제안이 가리키는 경험 항목이 카탈로그에 실제로 있는지 봅니다.
 *
 * 이 끈이 끊기면 **화면이 조용히 아무것도 안 합니다.** `groundedSuggestionIds`
 * 는 겹치는 id 가 없으면 빈 집합을 돌려주고, 그러면 `내 경험과 겹침` 배지가
 * 한 장도 안 붙고 `발전시킬 것` 의 순서도 안 바뀝니다. 에러가 나지 않아서
 * 화면을 열어 봐도 "원래 저런가 보다" 로 지나갑니다.
 *
 * 실제로 두 번 끊겼습니다. `data/experience.json` 을 v3 로 새로 짜면서 항목
 * id 가 전부 바뀌었는데, `keyword-experience.ts` 의 매핑과 이 fixture 의
 * `coversItemIds`/`fromItemIds` 가 옛 id 를 그대로 물고 있었습니다.
 */

const root = fileURLToPath(new URL("../../../../data", import.meta.url));

const catalog = JSON.parse(
  readFileSync(join(root, "experience.json"), "utf8"),
) as ExperienceCatalog;

const itemIds = new Set(
  catalog.groups.flatMap((group) => group.items.map((item) => item.id)),
);

function analyses(): { path: string; analysis: Analysis }[] {
  const dir = join(root, "fixtures");
  const out: { path: string; analysis: Analysis }[] = [];
  for (const company of readdirSync(dir)) {
    const companyDir = join(dir, company);
    if (!statSync(companyDir).isDirectory()) continue;
    for (const file of readdirSync(companyDir)) {
      if (!file.endsWith(".json")) continue;
      out.push({
        path: `${company}/${file}`,
        analysis: JSON.parse(
          readFileSync(join(companyDir, file), "utf8"),
        ) as Analysis,
      });
    }
  }
  return out;
}

describe("제안과 경험 카탈로그의 연결", () => {
  it("제안이 가리키는 경험 항목이 카탈로그에 있다", () => {
    const broken: string[] = [];

    for (const { path, analysis } of analyses()) {
      const check = (id: string, where: string) => {
        if (!itemIds.has(id)) broken.push(`${path} ${where}: ${id}`);
      };
      for (const suggestion of analysis.suggestions?.new ?? []) {
        for (const id of suggestion.coversItemIds ?? [])
          check(id, `new/${suggestion.id}`);
      }
      for (const suggestion of analysis.suggestions?.deepen ?? []) {
        for (const id of suggestion.fromItemIds ?? [])
          check(id, `deepen/${suggestion.id}`);
      }
    }

    expect(broken).toEqual([]);
  });

  it("경험을 가리키는 제안이 적어도 하나는 있다", () => {
    // 위 검사는 "없는 id 를 쓰지 않는다" 만 봅니다. 배열을 전부 비워 두면
    // 그것도 통과하는데, 그때도 화면은 똑같이 아무 표시를 못 붙입니다.
    const linked = analyses().flatMap(({ analysis }) => [
      ...(analysis.suggestions?.new ?? []).flatMap(
        (s) => s.coversItemIds ?? [],
      ),
      ...(analysis.suggestions?.deepen ?? []).flatMap(
        (s) => s.fromItemIds ?? [],
      ),
    ]);

    expect(linked.length).toBeGreaterThan(0);
  });
});
