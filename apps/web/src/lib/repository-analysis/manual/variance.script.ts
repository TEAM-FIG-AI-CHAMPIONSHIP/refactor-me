import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { it } from "vitest";
import { loadManifest } from "./import";
import { MANUAL_DIR } from "./paths";
import {
  findRepDirectories,
  measureVariance,
  renderVarianceReport,
} from "./variance";

/**
 * `npm run analysis:variance`
 *
 * `reps/{회차}/` 아래에 같은 프롬프트로 받은 응답 묶음을 여러 개 두고 돌립니다.
 * 아무것도 부르지 않습니다 — `analysis:import` 와 같은 검증기를 회차 수만큼
 * 돌릴 뿐입니다.
 *
 * 재려는 것은 모델의 성적이 아니라 **자의 눈금**입니다. 여기서 나온 폭보다
 * 작은 변화는 어떤 변경의 효과라고 말하면 안 됩니다.
 */

it("같은 프롬프트를 여러 번 돌린 결과가 얼마나 흔들리는지 잰다", () => {
  const repsRoot = join(MANUAL_DIR, "reps");
  const reps = findRepDirectories(repsRoot);

  if (reps.length < 2) {
    console.log(
      `\n회차가 ${reps.length}개뿐입니다: ${repsRoot}\n` +
        "같은 프롬프트로 받은 응답 묶음을 reps/rep1, reps/rep2 … 로 두고 다시 돌리세요.\n",
    );
    return;
  }

  const manifest = loadManifest(MANUAL_DIR);
  const report = measureVariance(manifest, repsRoot, reps);

  console.log(renderVarianceReport(report));

  const reportFile = join(MANUAL_DIR, "variance_report.json");
  writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  console.log(`표를 만든 근거: ${reportFile}`);
  console.log("");
});
