import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { importManualResponses } from "./import";
import type { ManualPromptManifest } from "./manifest";

/**
 * **같은 프롬프트를 여러 번 돌려 자의 흔들림을 잽니다.**
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 왜 필요한가. 3회차에서 선별기를 고치고 판정 재현율이 31% → 53% 로 올랐는데,
 * 뜯어 보니 **입력이 한 글자도 안 바뀐 조합**에서도 인용 수가 1 → 5 로 뛰었습니다.
 * 조합당 한 번만 돌리면 변경의 효과와 잡음을 가를 수 없습니다.
 *
 * 흔들리는 이유는 우회 방식 자체에 있습니다 — 서브에이전트는 프롬프트를 파일로
 * 읽고, 읽기 도구가 문서 전체 줄 번호를 덧붙여 번호가 두 벌 보입니다. 그 혼란이
 * 회차마다 다르게 나타납니다(`README.md` 의 경고 참고).
 *
 * 그래서 이 자가 재는 것은 모델의 성적이 아니라 **자의 눈금**입니다. 여기서 나온
 * 폭보다 작은 변화는 어떤 변경의 효과라고 말하면 안 됩니다.
 * ─────────────────────────────────────────────────────────────────────────
 */

export type ComboVariance = {
  key: string;
  /** 회차별 살아남은 후보 수. */
  kept: number[];
  /** 회차별 버려진 후보 수. */
  rejected: number[];
  /** 회차별 인용된 요구사항 수. */
  cited: number[];
  /**
   * 요구사항 중 예산 안에 들어온 수. **선별기는 결정적이라 회차와 무관합니다** —
   * 회차마다 다르면 프롬프트를 다시 만든 것이니 비교가 성립하지 않습니다.
   */
  sent: number;
  total: number;
  /** 회차 간 최댓값 − 최솟값. 이 폭보다 작은 변화는 잡음과 구분되지 않습니다. */
  citedSpread: number;
};

export type VarianceReport = {
  /** 읽은 회차 폴더 이름. */
  reps: string[];
  combos: ComboVariance[];
  totals: {
    kept: number[];
    rejected: number[];
    cited: number[];
    sent: number;
    total: number;
    /** 합계 기준 최댓값 − 최솟값. **혼자 쓰면 안 됩니다** — 아래를 보세요. */
    citedSpread: number;
    /**
     * 조합별 폭을 그냥 더한 값. 합계 폭보다 이쪽을 씁니다.
     *
     * 5회차에서 조합별 폭이 1·0·1·2·0 인데 **합계 폭이 0** 으로 나왔습니다.
     * 한 조합이 올라간 만큼 다른 조합이 내려가 상쇄된 것입니다. 그걸 보고
     * "안 흔들린다" 고 하면 다음 회차에서 2~3건 차이를 효과라고 쓰게 됩니다.
     *
     * 상쇄는 우연이고 다음 회차에 같이 움직일 수도 있으므로, **조합별 폭의
     * 합을 보수적인 상한으로 씁니다.**
     */
    comboSpreadSum: number;
  };
};

const spread = (values: readonly number[]): number =>
  values.length === 0 ? 0 : Math.max(...values) - Math.min(...values);

/** `reps/` 아래에서 응답이 들어 있는 폴더를 이름순으로 찾습니다. */
export function findRepDirectories(repsRoot: string): string[] {
  if (!existsSync(repsRoot)) return [];
  return readdirSync(repsRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
}

export function measureVariance(
  manifest: ManualPromptManifest,
  repsRoot: string,
  reps: readonly string[],
): VarianceReport {
  const reports = reps.map((rep) =>
    importManualResponses(manifest, join(repsRoot, rep)),
  );

  const combos = manifest.entries.map((entry): ComboVariance => {
    const rows = reports.map(
      (report) => report.combos.find((combo) => combo.key === entry.key)!,
    );
    const cited = rows.map((row) => row.requirements.cited);
    return {
      key: entry.key,
      kept: rows.map((row) => row.keptCount),
      rejected: rows.map((row) => row.rejected.length),
      cited,
      // 회차마다 같아야 정상이라, 다르면 가장 큰 값을 보여 눈에 띄게 둡니다.
      sent: Math.max(...rows.map((row) => row.requirements.sent)),
      total: rows[0]?.requirements.total ?? 0,
      citedSpread: spread(cited),
    };
  });

  const citedTotals = reports.map((report) => report.totals.requirements.cited);
  return {
    reps: [...reps],
    combos,
    totals: {
      kept: reports.map((report) => report.totals.kept),
      rejected: reports.map((report) => report.totals.rejected),
      cited: citedTotals,
      sent: Math.max(...reports.map((r) => r.totals.requirements.sent)),
      total: reports[0]?.totals.requirements.total ?? 0,
      citedSpread: spread(citedTotals),
      comboSpreadSum: combos.reduce((sum, combo) => sum + combo.citedSpread, 0),
    },
  };
}

export function renderVarianceReport(report: VarianceReport): string {
  const lines: string[] = [];
  const list = (values: readonly number[]) =>
    values.map((value) => String(value).padStart(3)).join(" ");

  lines.push("");
  lines.push(`회차 ${report.reps.length}개: ${report.reps.join(" · ")}`);
  lines.push("");
  lines.push("## 같은 프롬프트를 여러 번 돌렸을 때");
  lines.push("");
  lines.push("인용된 요구사항 수입니다. 회차마다 보낸 파일은 완전히 같습니다.");
  lines.push("");
  lines.push(
    `  ${"조합".padEnd(38)}${"보냄".padStart(5)}${"전체".padStart(5)}   회차별 인용    폭`,
  );
  for (const combo of report.combos) {
    lines.push(
      `  ${combo.key.padEnd(38)}${String(combo.sent).padStart(5)}` +
        `${String(combo.total).padStart(5)}   ${list(combo.cited)}` +
        `${String(combo.citedSpread).padStart(6)}`,
    );
  }
  lines.push("");
  lines.push(
    `  ${"합계".padEnd(38)}${String(report.totals.sent).padStart(5)}` +
      `${String(report.totals.total).padStart(5)}   ${list(report.totals.cited)}` +
      `${String(report.totals.citedSpread).padStart(6)}`,
  );

  lines.push("");
  lines.push("## 계약");
  lines.push("");
  lines.push(`  살아남은 후보   ${list(report.totals.kept)}`);
  lines.push(`  버려진 후보     ${list(report.totals.rejected)}`);

  lines.push("");
  lines.push("## 이 눈금으로 무엇을 말할 수 있나");
  lines.push("");
  lines.push(
    `  조합별 폭을 더하면 ${report.totals.comboSpreadSum}건입니다` +
      ` (요구사항 ${report.totals.total}건 중).`,
  );
  lines.push(
    "  **이보다 작은 변화는 어떤 변경의 효과라고 말할 수 없습니다.**",
  );
  if (report.totals.citedSpread < report.totals.comboSpreadSum) {
    lines.push("");
    lines.push(
      `  합계만 보면 ${report.totals.citedSpread}건으로 보이지만 그건 조합끼리` +
        " 상쇄된 것입니다.",
    );
    lines.push("  상쇄는 우연이라 다음 회차에 같이 움직일 수 있습니다.");
  }
  lines.push("");
  return lines.join("\n");
}
