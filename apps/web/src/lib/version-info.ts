import { APP_COMMIT, APP_VERSION } from "./app-version";
import {
  getAnalysis,
  getExperienceCatalog,
  hasContent,
  listCombinations,
} from "./data";
import { model } from "./repository-analysis/client";
import type { AnalysisVersions } from "./repository-analysis/types";
import { currentAnalysisVersions } from "./repository-analysis/versions";

/**
 * "지금 운영에 올라간 것" 을 한곳에 모은 값입니다 (#341). `/api/version` 이
 * 돌려주고, 릴리스 기록(`release.yml`)도 이 값을 그대로 옮겨 적습니다.
 */
export type VersionInfo = {
  version: string;
  commit: string | null;
  builtAt: string;
  data: {
    /** 화면에 나오는 회사와 직무 조합 수. */
    combinations: number;
    /**
     * 데이터 기준일. 조합마다 "이 날짜까지의 글을 봤다" 는 날(`window.to`)입니다.
     * 갱신이 새 글이 있는 조합만 다시 만들어서 조합마다 다를 수 있습니다.
     * 하나로 줄이면 오래된 조합이 가려지므로 가장 이른 날과 늦은 날을 냅니다.
     *
     * `index.json` 의 `generatedAt` 은 쓰지 않습니다. 첫 갱신(#413)이 조합의
     * 데이터를 바꾸면서도 이 값은 9월 그대로 두었습니다.
     */
    asOf: { oldest: string; newest: string } | null;
  };
  analysis: AnalysisVersions & { model: string };
};

export function versionInfo(): VersionInfo {
  const analyses = listCombinations()
    .map(({ company, job }) => getAnalysis(company, job))
    .filter((analysis) => analysis !== null)
    .filter(hasContent);
  // `YYYY-MM-DD` 라 글자 순서가 곧 날짜 순서입니다.
  const dates = analyses
    .map((analysis) => analysis.window.to)
    .filter(Boolean)
    .sort();
  const [oldest, newest] = [dates.at(0), dates.at(-1)];

  return {
    version: APP_VERSION,
    commit: APP_COMMIT,
    builtAt: new Date().toISOString(),
    data: {
      combinations: analyses.length,
      asOf: oldest && newest ? { oldest, newest } : null,
    },
    analysis: {
      ...currentAnalysisVersions(getExperienceCatalog().version),
      model: model(),
    },
  };
}
