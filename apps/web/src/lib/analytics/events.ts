import type { RepositoryAnalysisFailure } from "@/lib/repository-analysis/types";

/**
 * 직접 보내는 이벤트와 실어 보낼 수 있는 값 (#339 4번).
 *
 * 이름과 값을 여기 한 곳에 묶어 둡니다. `track()` 은 이 표에 있는 이름만,
 * 이 모양의 값만 받습니다 — 이름을 잘못 적거나 값을 하나 더 얹으면 타입
 * 검사에서 막힙니다.
 *
 * **저장소 주소 원문, 경험 입력 내용, GitHub 사용자 이름은 넣지 않습니다.**
 * 그래서 값은 개수 · 성공 여부 · 이유 코드 · 우리가 매긴 id 뿐입니다. 회사 ·
 * 직무 · 화면은 보내기 직전에 주소에서 붙습니다(`page-context.ts`).
 *
 * 페이지 방문(`$pageview`)은 PostHog 가 주소가 바뀔 때마다 알아서 보냅니다.
 * 갈래별 진입 · 결과 화면까지 간 비율 · 재방문은 그것으로 셉니다.
 */
export type UsageEvents = {
  /** 경험 입력을 마치고 결과로 넘어갈 때. 경험 입력 완료율의 분자입니다. */
  experience_submitted: {
    /** 고른 경험 수. 무엇을 골랐는지는 보내지 않습니다. */
    item_count: number;
    /** 함께 넘긴 저장소 수. 주소는 보내지 않습니다. */
    repository_count: number;
  };

  /** 저장소 하나의 분석 응답을 받았을 때. 저장소 분석 성공률을 셉니다. */
  repository_analysis_finished:
    | {
        ok: true;
        duration_ms: number;
        /**
         * 사용자가 짠 파일만 골랐는지(#372). 아이디를 넣는 비율과, 넣었는데
         * 가려내지 못한(`unavailable`) 비율을 셉니다. 아이디 자체는 보내지 않습니다.
         */
        authorship: "not_requested" | "applied" | "unavailable";
      }
    | { ok: false; reason: RepositoryAnalysisFailure; duration_ms: number };

  /** 카드를 담거나 뺄 때. */
  card_picked: {
    card_id: string;
    group: "new" | "deepen";
    picked: boolean;
  };

  /** 담은 것을 복사하거나 파일로 내려받을 때. */
  picks_exported: {
    method: "copy" | "download";
    /** 담은 프로젝트 수. */
    card_count: number;
  };

  /** 근거 글 링크를 눌렀을 때. 어느 화면에서 눌렀는지는 `screen` 이 말합니다. */
  evidence_clicked: {
    evidence_id: string;
  };
};

export type UsageEventName = keyof UsageEvents;
