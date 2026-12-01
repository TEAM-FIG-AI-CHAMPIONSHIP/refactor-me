/**
 * 읽는 규칙 한 줄. "이 경험이라고 하려면 받은 파일에서 무엇이 보여야 하는가" 를 적습니다.
 */
export type EvidenceRule = {
  /** `data/experience.json` 에 있는 경험 id. 이 파일이 맡은 묶음의 id 만 씁니다. */
  experienceId: string;
  /** 이 경험이라고 하려면 받은 파일에서 보여야 하는 것. */
  mustShow: string;
  /** 비슷해 보이지만 이것만으로는 이 경험이라고 할 수 없는 것. 없으면 빈 배열로 둡니다. */
  notEnough: readonly string[];
};
