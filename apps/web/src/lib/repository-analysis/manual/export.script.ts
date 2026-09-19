import { it } from "vitest";
import { exportManualPrompts, prepareOutputDir } from "./export";
import { loadEnvLocal } from "./load-env";
import { MANUAL_DIR } from "./paths";

/**
 * `npm run analysis:export`
 *
 * GitHub 만 부릅니다(무료). Claude 는 부르지 않습니다 — 부르는 것이 사람의
 * 몫이라서 이 실험이 성립합니다.
 *
 * vitest 로 도는 이유는 `@/` 별칭 때문입니다. 이 스크립트가 쓰는 코드가
 * 별칭으로 서로를 부르고 있어서 해석기가 필요한데, 저장소에 이미 있는 것이
 * vitest 입니다 (`bench:evidence` 도 같은 자리를 씁니다). **`npm test` 에는
 * 안 걸립니다** — 파일 이름이 `.test.ts` 가 아니고, 전용 설정으로만 돕니다.
 * 네트워크를 타는 자가 테스트에 섞이면 테스트가 남의 사정으로 빨개집니다.
 *
 * 표본을 좁히려면: `ONLY=django-board,documind-rag npm run analysis:export`
 */

it(
  "붙여넣을 프롬프트를 만든다",
  async () => {
    loadEnvLocal();

    const only = process.env.ONLY?.split(",")
      .map((value) => value.trim())
      .filter(Boolean);

    prepareOutputDir(MANUAL_DIR);
    const { manifest, failures } = await exportManualPrompts({
      outputDir: MANUAL_DIR,
      only,
    });

    console.log("");
    console.log(`프롬프트를 만든 곳: ${MANUAL_DIR}`);
    console.log("");
    console.log(
      `  ${"조합".padEnd(38)}${"파일".padStart(5)}${"고정부".padStart(9)}${"근거".padStart(9)}`,
    );
    for (const entry of manifest.entries) {
      console.log(
        `  ${entry.key.padEnd(38)}${String(entry.files.length).padStart(5)}` +
          `${entry.chars.system.toLocaleString().padStart(9)}` +
          `${entry.chars.message.toLocaleString().padStart(9)}`,
      );
    }

    if (manifest.entries.length > 0) {
      const evidence = manifest.entries.map((entry) => entry.chars.message);
      const mean = evidence.reduce((a, b) => a + b, 0) / evidence.length;
      console.log("");
      console.log(
        `  근거 평균 ${Math.round(mean).toLocaleString()}자 ` +
          `(§10.3 목표 20,000~25,000자, 상한 40,000자)`,
      );
    }

    if (failures.length > 0) {
      console.log("");
      console.log("만들지 못한 표본:");
      for (const failure of failures) {
        console.log(`  - ${failure.slug}: ${failure.message}`);
      }
    }

    console.log("");
    console.log("다음: prompts/*.txt 를 각각 claude.ai 새 대화에 붙여넣고,");
    console.log("      나온 JSON 을 responses/ 아래 같은 이름으로 저장한 뒤");
    console.log("      npm run analysis:import 을 돌립니다.");
    console.log("");
  },
  /* 저장소 다섯 곳을 실제로 훑습니다. 큰 모노레포는 트리만 848개입니다. */
  300_000,
);
