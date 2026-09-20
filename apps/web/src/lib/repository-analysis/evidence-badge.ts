import type { EvidenceLevel } from "./types";

/**
 * 후보 카드의 근거 배지에 적을 말과 모양(#218).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 화면 밖으로 뺀 이유는 두 가지입니다. 하나는 문구를 한곳에 모아야 카드와
 * 안내 문장이 서로 다른 말을 하지 않는다는 것이고, 다른 하나는 화면 테스트
 * 환경이 없어서 순수 함수여야 값을 고정할 수 있다는 것입니다.
 *
 * **"했다" 로 읽히는 말을 쓰지 않습니다.** 코드에서 찾은 것이지 사용자가
 * 했다고 확인한 것이 아닙니다 — 그건 체크해야 경험으로 세는 설계 §5.1 의
 * 몫입니다. 그래서 "확인됨" 이 아니라 "찾았어요" 입니다.
 * ─────────────────────────────────────────────────────────────────────────
 */
export type EvidenceBadge = {
  label: string;
  /**
   * `found` 는 흔한 쪽이라 조용한 이름표, `uncertain` 은 예외라 점선 테두리로
   * 눈에 띄게 합니다. 파랑은 "누를 수 있거나 켜져 있는 것" 이라 쓰지 않습니다.
   */
  kind: "found" | "uncertain";
  /** 글자 앞에 붙는 기호. 없으면 글자만 적습니다. 스크린리더는 읽지 않습니다. */
  mark?: string;
};

const BADGES: Record<EvidenceLevel, EvidenceBadge> = {
  strong_signal: { label: "코드에서 찾았어요", kind: "found", mark: "✓" },
  needs_confirmation: {
    label: "직접 판단해 주세요",
    kind: "uncertain",
  },
};

export function evidenceBadge(level: EvidenceLevel): EvidenceBadge {
  return BADGES[level];
}
