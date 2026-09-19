import type { ImportReport } from "./import";

/**
 * 결과를 사람이 읽는 표로 찍습니다.
 *
 * 숫자를 파일로만 남기면 아무도 안 봅니다. `bench:evidence` 가 표를 바로
 * 찍어 주는 것과 같은 이유로 여기서도 찍습니다.
 */

const pct = (value: number): string => `${(value * 100).toFixed(1)}%`;

export function renderImportReport(report: ImportReport): string {
  const lines: string[] = [];

  lines.push("");
  lines.push(`정답지 labelVersion ${report.labelVersion}`);
  lines.push(
    `응답 ${report.totals.answered}/${report.totals.expected}` +
      ` · 남은 후보 ${report.totals.kept}` +
      ` · 버려진 후보 ${report.totals.rejected}` +
      ` · 등급 강등 ${report.totals.downgraded}`,
  );

  const missing = report.combos.filter((combo) => !combo.answered);
  if (missing.length > 0) {
    lines.push("");
    lines.push(`아직 응답이 없는 조합 ${missing.length}개:`);
    for (const combo of missing) lines.push(`  - ${combo.key}`);
  }

  lines.push("");
  lines.push("## 종류별로 실제 인용됐는가");
  lines.push("");
  lines.push("인용률이 낮은 종류는 8칸 중 그만큼을 낭비하고 있다는 뜻입니다.");
  lines.push("");
  lines.push(`  ${"종류".padEnd(10)}${"보냄".padStart(6)}${"인용됨".padStart(8)}${"인용률".padStart(9)}${"글자".padStart(10)}`);
  for (const row of report.byKind) {
    lines.push(
      `  ${row.kind.padEnd(10)}${String(row.sent).padStart(6)}${String(row.cited).padStart(8)}${pct(row.citedRatio).padStart(9)}${row.chars.toLocaleString().padStart(10)}`,
    );
  }

  if (report.rejectionsByReason.length > 0) {
    lines.push("");
    lines.push("## 검증이 버린 이유");
    lines.push("");
    for (const row of report.rejectionsByReason) {
      lines.push(`  ${row.reason.padEnd(24)}${String(row.count).padStart(4)}`);
    }
  }

  lines.push("");
  lines.push("## 조합별");

  for (const combo of report.combos) {
    lines.push("");
    lines.push(`### ${combo.key}`);
    lines.push(`    ${combo.why}`);
    if (!combo.answered) {
      lines.push("    (응답 없음)");
      continue;
    }
    if (combo.parseError) {
      lines.push(`    JSON 파싱 실패: ${combo.parseError}`);
      continue;
    }
    lines.push(
      `    후보 ${combo.keptCount}개 남김 · ${combo.rejected.length}개 버림 · ${combo.downgraded.length}개 강등` +
        ` · 안 쓰인 파일 ${pct(combo.uncitedRatio)}`,
    );
    lines.push("");
    for (const file of combo.files) {
      const mark = file.citedBy > 0 ? `인용 ${file.citedBy}` : "안 쓰임";
      const label =
        file.labelClass === "requirement"
          ? "정답지"
          : file.labelClass === "alsoFine"
            ? "허용"
            : "미표시";
      lines.push(
        `    ${mark.padEnd(8)} ${label.padEnd(7)} ${file.kind.padEnd(9)} ${file.path}`,
      );
    }
    for (const rejection of combo.rejected) {
      lines.push(`    버림: ${rejection.reason} — ${rejection.detail}`);
    }
  }

  lines.push("");
  return lines.join("\n");
}
