import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FAILURE_REASONS } from "./browser";

/**
 * 설계 문서 §12 의 실패 이유 표가 코드와 같은지 봅니다(#229).
 *
 * 이유를 더할 때마다 "처음 설계 문서라 손대지 않는다" 며 표를 미뤄 왔고,
 * #213 · #228 두 번 연속 그렇게 어긋났습니다. 합의는 잊히므로 이 자가
 * 대신 지킵니다 — 이유를 하나 더하면 `FAILURE_MESSAGES` 에 문구를 달아야
 * `tsc` 가 통과하고, 그 문구가 생기면 이 테스트가 문서의 표를 요구합니다.
 *
 * 문서 쪽 표는 둘입니다(라우트가 싣는 이유 / 브라우저가 상태 코드로 고르는
 * 이유). 어느 표에 둘지는 사람이 판단할 일이라, 여기서는 **둘을 합친 것이
 * 정본과 같은지**와 **한 번씩만 적혔는지**만 봅니다.
 */

const SPEC = new URL(
  "../../../../../docs/superpowers/specs/2026-09-13-github-experience-company-matching-design.md",
  import.meta.url,
);

/** §12 안의 표에서 첫 칸이 `` `이유` `` 인 줄만 골라 이유 이름을 꺼냅니다. */
function documentedReasons(): string[] {
  const spec = readFileSync(SPEC, "utf8");
  const start = spec.indexOf("\n## 12.");
  const end = spec.indexOf("\n## 13.", start);
  if (start === -1 || end === -1) {
    throw new Error("설계 문서에서 §12 를 찾지 못했습니다. 제목이 바뀌었다면 이 테스트도 고쳐 주세요.");
  }

  return [...spec.slice(start, end).matchAll(/^\|\s*`([a-z_]+)`\s*\|/gm)].map(
    (match) => match[1],
  );
}

describe("설계 문서 §12 실패 이유 표", () => {
  it("코드의 이유와 같다", () => {
    const documented = new Set(documentedReasons());
    const actual = new Set<string>(FAILURE_REASONS);

    /* 하나로 비교하면 실패 메시지가 긴 배열 둘이라, 무엇을 고쳐야 하는지
       바로 보이도록 갈라 봅니다. */
    const missingFromDoc = [...actual].filter((reason) => !documented.has(reason));
    const notInCode = [...documented].filter((reason) => !actual.has(reason));

    /* 표에 적었는데도 여기 걸린다면 대개 첫 칸에 설명을 붙인 것입니다
       (`` `analysis_timeout` (504) ``). 그래서 형식을 메시지에 같이 적습니다. */
    expect(
      missingFromDoc,
      "문서 표에 없는 이유 — §12 표에 한 줄 더해 주세요. 첫 칸에는 `이유` 만 적습니다",
    ).toEqual([]);
    expect(notInCode, "코드에 없는 이유 — §12 표에서 빼 주세요").toEqual([]);
  });

  it("이유마다 한 번씩만 적혀 있다", () => {
    const reasons = documentedReasons();
    const duplicated = reasons.filter(
      (reason, index) => reasons.indexOf(reason) !== index,
    );

    expect(duplicated, "§12 표에 두 번 적힌 이유 — 하나를 빼 주세요").toEqual([]);
  });
});
