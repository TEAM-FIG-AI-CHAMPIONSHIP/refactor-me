import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { it } from "vitest";
import { importManualResponses, loadManifest } from "./import";
import { renderImportReport } from "./report";
import { MANUAL_DIR } from "./paths";

/**
 * `npm run analysis:import`
 *
 * 아무것도 부르지 않습니다. manifest 가 보낸 것을 통째로 들고 있어서
 * 오프라인에서 몇 번을 돌려도 같은 답이 나옵니다 — 응답 파일을 고쳐 가며
 * 검증이 무엇을 버리는지 반복해서 볼 수 있습니다.
 *
 * 응답이 아직 없는 조합은 건너뛰고 몇 개가 비었는지만 알려 줍니다. 다섯
 * 개를 한자리에서 다 붙여넣을 필요는 없습니다.
 */

it("받은 응답을 검증하고 무엇이 쓰였는지 센다", () => {
  const manifest = loadManifest(MANUAL_DIR);
  const report = importManualResponses(manifest, MANUAL_DIR);

  console.log(renderImportReport(report));

  const reportFile = join(MANUAL_DIR, "import_report.json");
  writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  console.log(`표를 만든 근거: ${reportFile}`);
  console.log("");
});
