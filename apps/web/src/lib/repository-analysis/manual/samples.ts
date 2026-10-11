/**
 * claude.ai 우회 실험에 쓸 표본 조합.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 왜 벤치마크 표본에서 고르는가 — 정답지가 붙어 있기 때문입니다.
 *
 * 이 실험이 답하려는 것은 "Claude 가 실제로 어느 파일을 인용했는가" 이고,
 * 그 답이 값어치를 가지려면 인용된 파일을 **사람이 미리 적어 둔 목록**과
 * 대조할 수 있어야 합니다. `evidence-benchmark/labels.json` 이 그 목록이라
 * 거기 있는 저장소에서만 고릅니다. 정답지 없는 저장소를 돌리면 "그럴듯한
 * 후보가 나왔다" 이상은 말할 수 없습니다.
 *
 * 다섯 개인 이유는 사람이 붙여넣기 때문입니다. #98 이 "가장 싼 모델로 표본
 * 저장소 3~5개를 한 번만" 이라고 적어 둔 것과 같은 수입니다.
 * ─────────────────────────────────────────────────────────────────────────
 */

export type ManualSample = {
  /** `labels.json` 의 표본 키. 정답지를 찾는 데 씁니다. */
  slug: string;
  roleId: string;
  /** 왜 이 표본을 골랐는지. 결과를 읽을 때 이 문장이 가설입니다. */
  why: string;
  /**
   * 정답지가 없는 저장소를 넣을 때만 씁니다. 있으면 `labels.json` 을 거치지
   * 않고 이 주소를 받으며, 인용된 파일은 전부 "미표시" 로 셉니다.
   */
  url?: string;
};

/**
 * 네 직무를 모두 덮고, 파일 수 35개부터 848개까지 벌려 골랐습니다.
 *
 * 앞의 둘은 `docs/repository-evidence.md` 의 평균값 뒤에 숨어 있던 양극단입니다.
 * 전체 재현율 69.9% · 낭비율 14.7% 는 평균이고, 개별 편차가 그보다 훨씬 큽니다.
 * **저장소 크기에 따라 칸 수를 바꾸는 것은 한 번도 시도된 적이 없어서**, 그
 * 판단에 필요한 재료를 이 실험에서 처음 모읍니다.
 */
export const MANUAL_SAMPLES: readonly ManualSample[] = [
  {
    slug: "django-board",
    roleId: "backend",
    why: "작은 저장소(38개). 8칸이 남아돌아 정답지에 없는 파일로 채워지는 쪽 — 칸을 줄여야 하는지 본다",
  },
  {
    slug: "chongchong-backend",
    roleId: "backend",
    why: "큰 저장소(848개). 요구사항 7개 중 셋을 놓치는 쪽 — 칸을 늘려야 하는지 본다",
  },
  {
    slug: "documind-rag",
    roleId: "data-ai",
    why: "선별 v11 을 끌어낸 RAG 저장소. 재현율 43% 로 여전히 낮아, 근거가 모자란 채로 판정하면 무엇이 나오는지 본다",
  },
  {
    slug: "interactive-portfolio-2026",
    roleId: "frontend",
    why: "작은 프론트엔드(35개) holdout. 프론트엔드는 얇은 껍데기 파일이 많아 등급 강등이 가장 많이 일어날 자리다",
  },
  {
    slug: "dpm-team5-ios",
    roleId: "mobile",
    why: "모바일(811개). 요구사항 8개로 가장 촘촘하게 라벨링된 표본이고, 모바일은 아직 한 번도 판정을 돌려 보지 않았다",
  },
] as const;

/**
 * 실제 API 로 결과 품질을 재는 표본(`npm run analysis:measure`).
 *
 * 팀원 저장소를 앞에 둡니다. 정답지는 "봐야 할 파일" 까지만 적혀 있어서,
 * 뽑힌 경험이 맞는지는 저장소 주인이 후보를 보고 직접 확인해야 하기
 * 때문입니다. 마지막은 시연 저장소라 정답지가 없습니다.
 *
 * `chongchong-backend` 는 정답지 커밋 뒤로 파일 300개가 바뀌어 낭비율을
 * 믿을 수 없습니다. 요구사항 파일은 모두 남아 있어 재현율만 씁니다.
 */
export const MEASURE_SAMPLES: readonly ManualSample[] = [
  { slug: "notification-system", roleId: "backend", why: "팀원(다은) 채용 과제. 동시성·메시징 근거가 있는지" },
  { slug: "trafficlens", roleId: "data-ai", why: "팀원(다은) 데이터 팀프로젝트. 노트북이 섞인 작은 저장소" },
  { slug: "django-board", roleId: "backend", why: "팀원(서현) 작은 저장소(38개). 8칸이 남아도는 쪽" },
  { slug: "romrom-fe", roleId: "mobile", why: "팀원(서현) 공동 작업 Flutter 앱. #257 이후 결과" },
  { slug: "chaerok-fe", roleId: "mobile", why: "팀원(서현) Flutter 앱. 진짜 테스트가 있는 저장소" },
  { slug: "rust-wasm-api", roleId: "backend", why: "팀원(예령) Rust 저장소. 선별 재현율 100% 가 판정에서도 이어지는지" },
  { slug: "chongchong-backend", roleId: "backend", why: "큰 저장소(848개). 재현율만 본다(정답지 이후 파일 300개 변경)" },
  { slug: "documind-rag", roleId: "data-ai", why: "외부 RAG 저장소. 선별 재현율이 낮은 쪽" },
  { slug: "interactive-portfolio-2026", roleId: "frontend", why: "외부 작은 프론트엔드(35개). 팀원 프론트 정답지가 없어 대신 넣음" },
  {
    slug: "sejong-life-be",
    roleId: "backend",
    why: "시연 저장소(지우). 정답지가 없어 후보를 사람이 확인한다",
    url: "https://github.com/greedy-team/sejong-life-be",
  },
];
