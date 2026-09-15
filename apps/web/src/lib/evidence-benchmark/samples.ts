import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { LabelFile, SampleRepository } from "./benchmark";

/**
 * 표본 저장소 트리와 정답지를 읽습니다.
 *
 * 트리는 `samples/{slug}.json` 에 받아 둔 GitHub 파일 트리 그대로입니다. 새 표본을
 * 늘리려면 파일을 하나 떨구고 `labels.json` 에 요구사항을 적으면 됩니다 — 코드는
 * 건드리지 않습니다.
 */

const here = dirname(fileURLToPath(import.meta.url));

export function loadSamples(): Record<string, SampleRepository> {
  const directory = join(here, "samples");
  const entries = readdirSync(directory).filter((name) =>
    name.endsWith(".json"),
  );
  return Object.fromEntries(
    entries.map((name) => [
      name.replace(/\.json$/, ""),
      JSON.parse(
        readFileSync(join(directory, name), "utf8"),
      ) as SampleRepository,
    ]),
  );
}

export function loadLabels(): LabelFile {
  return JSON.parse(
    readFileSync(join(here, "labels.json"), "utf8"),
  ) as LabelFile;
}
