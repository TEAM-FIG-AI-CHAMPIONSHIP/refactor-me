import {
  selectRepositoryDescriptionFile,
  selectRepositoryEvidenceFiles,
  type EvidenceFileKind,
  type EvidenceSelectionLimits,
  type RepositoryTreeFile,
  DEFAULT_SELECTION_LIMITS,
} from "@/lib/repository-evidence";

/**
 * 근거 수집기가 "볼 가치가 있는 파일"을 실제로 고르는지 재는 자.
 *
 * 선별은 파일 트리에 대한 순수 함수라 네트워크가 필요 없습니다. 그래서 표본
 * 저장소의 트리를 `samples/` 에 받아 두고 오프라인에서 반복 측정합니다 — 점수를
 * 바꿔 가며 몇 번을 돌려도 GitHub API 도 Claude 도 쓰지 않습니다.
 *
 * 재는 것은 두 가지입니다.
 *
 *  - **재현율**: 사람이 "반드시 봐야 한다"고 적은 요구사항 중 몇 개가 8칸 안에
 *    들어왔는가. 놓친 요구사항은 Claude 가 아무리 좋아도 판단할 근거 자체가
 *    없다는 뜻입니다. 저장소 설명으로 따로 보내는 README 도 들어온 것으로 셉니다
 *    (`measureSample` 주석).
 *  - **낭비율**: 고른 파일 중 어느 요구사항에도 해당하지 않는 비율. 이 파일들은
 *    그대로 입력 토큰 값으로 나갑니다(설계 §11.4 기준 저장소당 $0.02~0.07).
 *
 * 요구사항은 파일 하나가 아니라 `anyOf` 묶음입니다. 라우터 3개처럼 서로 바꿔 봐도
 * 같은 판단이 나오는 파일들을 한 묶음으로 두고, 그중 하나만 뽑혀도 충족으로
 * 셉니다 — 대체 가능한 형제 파일을 놓쳤다고 깎으면 점수가 거짓이 됩니다.
 */

export type SampleRepository = {
  roleId: string;
  url: string;
  commitSha: string;
  treeTruncated: boolean;
  languages: Record<string, number>;
  fetchedAt: string;
  files: RepositoryTreeFile[];
};

export type Requirement = {
  anyOf: string[];
  why: string;
  /**
   * 이 파일이 "그 사람이 무엇을 해 봤는지"에 대해 보여주는 것. 경험 카탈로그 id 가
   * 아니라 자유 서술입니다.
   *
   * 예전에는 `data/experience.json` 의 id 를 적었는데, 그 카탈로그 자체가 근거 없는
   * 임시값이라(`data/README-experience.md`) 맞는 칸이 없으면 억지로 끼워 넣게
   * 됐습니다 — 소셜 로그인 구현이 `rest-api` 로, 규칙 엔진이 `component-ui` 로
   * 들어갔습니다. 여기서 모인 서술이 거꾸로 카탈로그 초안이 됩니다.
   *
   * 도구 이름이 아니라 행동으로 씁니다. "Spring Security 로 인증" 이 아니라
   * "로그인과 권한 부여를 직접 붙여 봤다" 입니다 — 도구 이름으로 적으면 매니페스트만
   * 보고도 체크되는 항목이 되어, 설계 §6 이 거부한 키워드 매핑으로 되돌아갑니다.
   *
   * 스택 식별용으로만 뽑는 매니페스트처럼 보여주는 것이 없으면 빈 배열입니다.
   */
  shows: string[];
};

export type SampleLabels = {
  /** 트리 파일 이름. 생략하면 라벨 slug 와 같은 이름을 씁니다. */
  tree?: string;
  /** 점수를 맞추는 데 쓰는 표본인지(tuning), 그 결과를 확인하는 표본인지(holdout). */
  set?: "tuning" | "holdout";
  /** 트리에 적힌 roleId 를 덮어씁니다 — 같은 모노레포를 직무별로 여러 번 재는 데 씁니다. */
  roleId?: string;
  requirements: Requirement[];
  /**
   * 요구사항은 아니지만 근거로 뽑혀도 괜찮은 파일.
   *
   * 재현율과 낭비율은 서로 다른 종류의 정답을 필요로 합니다. 재현율은 **필요조건**
   * 목록이면 되지만("이건 반드시 있어야 한다"), 낭비율은 **충분조건** 목록을
   * 요구합니다("허용되는 것은 이게 전부다"). requirements 는 앞의 것만 씁니다.
   *
   * 그래서 여기 적지 않으면 좋은 구현 파일도 낭비로 셉니다. 저장소 전체를 열거할
   * 수는 없으니, 뽑힐 만한데 요구사항으로 적기엔 필수가 아닌 것만 적습니다.
   */
  alsoFine?: string[];
  notes?: string;
};

export type LabelFile = {
  labelVersion: number;
  labeledAt: string;
  method: string;
  samples: Record<string, SampleLabels>;
};

export type SampleResult = {
  slug: string;
  roleId: string;
  set: "tuning" | "holdout";
  /** 충족된 요구사항 수 / 전체 요구사항 수 */
  met: number;
  total: number;
  recall: number;
  /** 요구사항을 채우지 못한 선별 파일. redundant + unlabeled 를 합친 것 */
  wasted: string[];
  /**
   * 이미 충족된 anyOf 묶음의 형제. 하나면 충분한데 둘을 뽑았다는 뜻이라 **확실한
   * 낭비**입니다 — 선별기가 고칠 수 있는 몫입니다.
   */
  redundant: string[];
  /**
   * 어느 요구사항에도 안 적힌 파일. 쓸모없다는 뜻이 **아닙니다.** 정답지는 필요조건
   * 목록이라(`labels.json` 의 method) "반드시 봐야 할 것"만 적고 "그 밖에 무엇이
   * 허용되는지"는 적지 않습니다. alsoFine 에 적어 두지 않은 한, 이 자리에 온 파일이
   * 좋은 근거인지 boilerplate 인지 이 자는 구분하지 못합니다.
   */
  unlabeled: string[];
  /** `maxFiles` 밖에서 따로 보낸 파일(배포 설정). 낭비율에는 들어가지 않습니다. */
  extra: string[];
  /** 그 가운데 정답지(요구사항 · alsoFine) 어디에도 없는 것. */
  extraUnlabeled: string[];
  selectedCount: number;
  wasteRate: number;
  missed: Requirement[];
  selectedByKind: Record<EvidenceFileKind, number>;
};

export type BenchmarkResult = {
  samples: SampleResult[];
  /** 저장소마다 같은 무게를 주는 평균 — 파일이 많은 저장소가 결과를 끌고 가지 않게 */
  meanRecall: number;
  meanWasteRate: number;
};

const EMPTY_KIND_COUNTS: Record<EvidenceFileKind, number> = {
  readme: 0,
  manifest: 0,
  delivery: 0,
  test: 0,
  source: 0,
};

export function measureSample(
  slug: string,
  sample: SampleRepository,
  labels: SampleLabels,
  limits: EvidenceSelectionLimits = DEFAULT_SELECTION_LIMITS,
): SampleResult {
  const roleId = labels.roleId ?? sample.roleId;
  const picked = selectRepositoryEvidenceFiles(sample.files, roleId, limits);
  /**
   * 따로 보내는 배포 설정 파일은 README 처럼 셉니다 (#340).
   *
   * 모델이 볼 수 있으니 재현율에는 넣고, `maxFiles` 칸을 쓰지 않으니 낭비율에는 넣지
   * 않습니다. 대신 `extra` 와 `extraUnlabeled` 로 따로 남겨, 몇 개 표본에 파일이 하나
   * 더 가고 그 가운데 몇 개가 정답지에 없는지 볼 수 있게 합니다. 그 파일도 입력 토큰
   * 값으로 나가기 때문입니다.
   */
  const selected = picked.filter((file) => !file.extra);
  const extra = picked.filter((file) => file.extra).map((file) => file.path);
  const selectedPaths = new Set(picked.map((file) => file.path));

  /**
   * 따로 보내는 README 도 "봤다" 로 셉니다 (#340).
   *
   * 재현율이 묻는 것은 "모델이 그 파일을 볼 수 있었나" 입니다. README 는 8칸에서
   * 빠졌지만 저장소 설명으로 여전히 모델에게 갑니다. 8칸만 세면 README 를 정답으로
   * 적은 표본(custom-object-detection, studysync-eda)이 보냈는데도 놓친 것으로
   * 잡힙니다.
   *
   * **너그러운 쪽으로 셉니다.** 설명은 앞부분만 가고 근거로 인용되지도 않습니다.
   * 그래도 정답표가 README 에 바라는 것은 "무엇을 한 프로젝트인지" 라서
   * (`shows` 가 빈 배열) 앞부분으로 채워진다고 봅니다. 낭비율에는 넣지 않습니다 —
   * 8칸을 쓰지 않기 때문입니다.
   */
  const descriptionPath =
    selectRepositoryDescriptionFile(sample.files, limits)?.path ?? null;
  const sentPaths = new Set(selectedPaths);
  if (descriptionPath) sentPaths.add(descriptionPath);

  const missed = labels.requirements.filter(
    (requirement) => !requirement.anyOf.some((path) => sentPaths.has(path)),
  );
  const met = labels.requirements.length - missed.length;

  /**
   * 요구사항 하나를 채우는 데 쓰인 파일 **한 개만** 유용으로 셉니다.
   *
   * 전에는 `anyOf` 에 적힌 파일이면 전부 유용으로 셌습니다. 그래서 같은 것의 판본
   * 넷(`_v2` `_v3` …)을 한 묶음에 적어 두면, 수집기가 셋을 뽑아 자리를 낭비해도
   * 낭비율이 오르지 않았습니다 — 재는 자가 문제를 가리고 있었습니다.
   */
  const useful = new Set<string>();
  for (const requirement of labels.requirements) {
    const hit = selected.find(
      (file) => requirement.anyOf.includes(file.path) && !useful.has(file.path),
    );
    if (hit) useful.add(hit.path);
  }
  const inSomeRequirement = new Set(
    labels.requirements.flatMap((requirement) => requirement.anyOf),
  );
  const alsoFine = new Set(labels.alsoFine ?? []);
  const wasted: string[] = [];
  const redundant: string[] = [];
  const unlabeled: string[] = [];
  for (const file of selected) {
    if (useful.has(file.path) || alsoFine.has(file.path)) continue;
    wasted.push(file.path);
    (inSomeRequirement.has(file.path) ? redundant : unlabeled).push(file.path);
  }

  const extraUnlabeled = extra.filter(
    (path) => !inSomeRequirement.has(path) && !alsoFine.has(path),
  );

  const selectedByKind = { ...EMPTY_KIND_COUNTS };
  for (const file of selected) selectedByKind[file.kind] += 1;

  return {
    slug,
    roleId,
    set: labels.set ?? "tuning",
    met,
    total: labels.requirements.length,
    recall:
      labels.requirements.length === 0 ? 1 : met / labels.requirements.length,
    wasted,
    redundant,
    unlabeled,
    extra,
    extraUnlabeled,
    selectedCount: selected.length,
    wasteRate: selected.length === 0 ? 0 : wasted.length / selected.length,
    missed,
    selectedByKind,
  };
}

export function runBenchmark(
  samples: Record<string, SampleRepository>,
  labelFile: LabelFile,
  limits: EvidenceSelectionLimits = DEFAULT_SELECTION_LIMITS,
): BenchmarkResult {
  const results = Object.entries(labelFile.samples).map(([slug, labels]) => {
    const sample = samples[labels.tree ?? slug];
    if (!sample)
      throw new Error(`표본 파일이 없습니다: ${labels.tree ?? slug}`);
    return measureSample(slug, sample, labels, limits);
  });

  const mean = (values: number[]) =>
    values.length === 0
      ? 0
      : values.reduce((sum, value) => sum + value, 0) / values.length;

  return {
    samples: results,
    meanRecall: mean(results.map((r) => r.recall)),
    meanWasteRate: mean(results.map((r) => r.wasteRate)),
  };
}
