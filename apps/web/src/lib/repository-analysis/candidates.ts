import type { PreparedEvidenceFile } from "@/lib/repository-evidence";
import type {
  CandidateEvidence,
  EvidenceLevel,
  ExperienceCandidate,
} from "./types";

/**
 * Claude 응답을 믿을 수 있는 것만 남기고 걸러냅니다.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 모델 출력은 **주장**이지 사실이 아닙니다.
 *
 * 설계 §11.2 가 "서버는 README 와 설정 파일만 인용한 strong_signal 을
 * 자동으로 needs_confirmation 으로 낮춘다" 고 정한 것이 바로 이 뜻입니다.
 * 같은 이유로 여기서는 다섯 가지를 서버가 다시 확인합니다.
 *
 *   1. 그 직무에서 고를 수 있는 경험 id 인가
 *   2. 인용한 경로가 실제로 보낸 파일인가 — 없는 파일을 지어내지 않았나
 *   3. 줄 번호가 그 파일 안에 있는가
 *   4. 줄 번호가 있는 구현이나 테스트를 인용했는가 — 개요로 줄인 파일뿐이어도
 *      등급을 낮춘다
 *   5. 인용이 너무 얇지 않은가 — 얇으면 등급을 낮춘다
 *
 * 걸러낸 이유를 함께 돌려줍니다. 실험에서 무엇이 얼마나 버려지는지 봐야
 * 프롬프트를 고칠 수 있습니다.
 * ─────────────────────────────────────────────────────────────────────────
 */

/** §11.2 — 이 두 종류만 `strong_signal` 의 근거가 될 수 있습니다. */
const IMPLEMENTATION_KINDS = new Set(["source", "test"]);

/**
 * **구현 파일에서 짚은 고유한 줄**이 이보다 적으면서 `strong_signal` 을
 * 주장하면 등급을 낮춥니다. 무엇을 세는지는 `countImplementationLines` 에
 * 적었습니다 — 구현이 아닌 줄이나 겹치는 인용으로 채울 수 없습니다.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 종류 기준(`IMPLEMENTATION_KINDS`)만으로는 **소스 파일이면 네 줄이어도
 * 통과**합니다. 표본에서 실제로 나온 것이 `get_object_or_404` 한 번을 인용하고
 * `공통 오류 처리를 해 봤다` 고 주장한 건이었습니다.
 *
 * **기각이 아니라 강등입니다.** 얇은 인용은 틀린 게 아니라 **물어봐야 아는
 * 것**입니다. 세 줄로 끝나는 구현은 세 줄로 끝나는 게 맞고, 기각으로 쓰면
 * 간결한 코드를 벌합니다. 확인 화면(§5.1)이 어차피 전부 물어보므로, 강등은
 * 그 질문을 더 눈에 띄게 만드는 것일 뿐입니다.
 *
 * 개요로 줄인 파일은 여기서 세지 않습니다. 이유는 `countsTowardStrong` 에
 * 적었습니다.
 *
 * 5 는 보관된 판정 3회분에 임계값을 바꿔 가며 대 본 값입니다(세는 대상을
 * 구현 줄로 좁힌 뒤 다시 쟀고, 이 표본에는 위 세 우회가 없어 숫자가 같습니다). 모델이
 * `strong_signal` 이라 한 103건 중 §11.2 를 통과한 100건 기준으로, 이 규칙이
 * **추가로** 낮추는 건수입니다.
 *
 * ```
 *  3줄   0건      5줄   1건      8줄   1건
 * 10줄   3건     15줄   5건     20줄  10건
 * ```
 *
 * 5 에서 걸리는 1건이 위에 적은 `get_object_or_404` 건입니다. 10 으로 올리면
 * `data-model`(8줄 — Django 모델 정의 전체)처럼 **정상 인용이 섞이기
 * 시작합니다.** 그래서 5 에서 끊습니다.
 * ─────────────────────────────────────────────────────────────────────────
 */
const MIN_STRONG_EVIDENCE_LINES = 5;

/**
 * **개요로 줄인 파일만 인용한 `strong_signal` 은 낮춥니다(#340).**
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 큰 파일은 앞부분과 정의 줄만 추려(`outlined`) 줄 번호 없이 보냅니다. 그래서
 * 그 인용은 아래에서 줄 범위를 덮어쓰고, 예전에는 덮어쓴 범위를 그대로 세었습니다.
 * 덮어쓴 값이 개요의 줄 수(예: 428줄 파일에 `1-80`)라 늘 5줄을 넘었고, **개요
 * 파일을 인용한 후보는 얇은 인용 기준(`MIN_STRONG_EVIDENCE_LINES`)에 한 번도
 * 걸리지 않았습니다.**
 *
 * 모델이 본 것은 앞부분 수십 줄과 그 뒤의 정의 줄입니다. 앞부분은 원본과 같은
 * 이어진 코드지만 줄 번호 없이 가므로, 모델은 "그 행동을 구현했다" 를 줄로
 * 가리킬 수 없고 서버도 어느 줄을 짚었는지 알 수 없습니다.
 *
 * - refactor-me 데이터·AI(#340 첫 점검): 구현 파일 7개가 모두 개요였고, 후보 8개가
 *   모두 `strong_signal` 이었습니다. 코드와 대조하니 맞음 3 · 애매 3 · 틀림 2.
 * - #339 검토: 틀린 후보 8개 중 5개가 `strong_signal` 이었습니다.
 * - 표본 10곳에서 고른 구현 파일 중 개요 비율은 0/7 ~ 8/8 입니다. 큰 저장소일수록
 *   거의 전부가 개요라, 이 규칙이 없으면 등급이 사실상 모델 말 그대로입니다.
 *
 * **기각이 아니라 강등입니다.** 개요에서 짐작한 경험이 맞는 경우도 많습니다(시연
 * 저장소 sejong-life-be 의 고정 결과에서 개요만 인용한 `strong_signal` 2개는 둘 다
 * 맞았습니다). 확인 화면이 묻게 하는 것이지 버리는 것이 아닙니다.
 *
 * 줄 번호가 있는 구현을 함께 인용했으면 그 줄로 판단합니다 — 개요 인용은 등급을
 * 올리지도 내리지도 않습니다.
 * ─────────────────────────────────────────────────────────────────────────
 */
function countsTowardStrong(file: PreparedEvidenceFile): boolean {
  return IMPLEMENTATION_KINDS.has(file.kind) && !file.outlined;
}

/**
 * 구현 파일에서 **실제로 짚은 줄이 몇 줄인가.**
 *
 * 단순히 더하면 세 가지로 부풀려집니다. 셋 다 표본이 아니라 리뷰에서
 * 재현된 것입니다([#178](https://github.com/TEAM-FIG-AI-CHAMPIONSHIP/refactor-me/pull/178)).
 *
 * ```
 * service.ts 4-7 + package.json 1-40   구현은 4줄인데 44줄로 샘
 * service.ts 4-7 + service.ts   5-8    고유 4-8 = 5줄인데 8줄로 샘
 * service.ts 4-6 + service.ts   4-6    고유 3줄인데 6줄로 샘
 * ```
 *
 * 첫째가 특히 나쁩니다 — §11.2 가 있는 이유가 *"모델이 manifest 를 근거로
 * 든다"* 인데, 그 manifest 를 **같이** 인용하면 이 축이 통째로 무력화됩니다.
 *
 * 그래서 **구현 파일만**, **파일별로 구간을 합쳐서** 셉니다. 등급을 정하는 두
 * 축(`citedImplementation` 과 줄 수)이 같은 대상을 보게 하는 것이 핵심입니다.
 */
function countImplementationLines(
  ranges: Map<string, Array<[number, number]>>,
): number {
  let total = 0;
  for (const spans of ranges.values()) {
    const sorted = [...spans].sort((a, b) => a[0] - b[0]);
    let [, end] = sorted[0];
    total += sorted[0][1] - sorted[0][0] + 1;
    for (const [start, stop] of sorted.slice(1)) {
      if (start > end) {
        total += stop - start + 1;
        end = stop;
      } else if (stop > end) {
        /* 겹칩니다. 이미 센 끝 뒤쪽만 더합니다. */
        total += stop - end;
        end = stop;
      }
    }
  }
  return total;
}

export type RejectedCandidate = {
  reason:
    | "unknown_experience_id"
    | "duplicate_experience_id"
    | "no_evidence"
    | "unknown_path"
    | "line_out_of_range"
    | "missing_field";
  detail: string;
};

export type CandidateReview = {
  candidates: ExperienceCandidate[];
  rejected: RejectedCandidate[];
  /** `strong_signal` 이었다가 서버가 낮춘 것. §11.2 */
  downgraded: string[];
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const text = (value: unknown): string | null =>
  typeof value === "string" && value.trim() !== "" ? value.trim() : null;

export function reviewCandidates(
  raw: unknown,
  context: {
    repositoryUrl: string;
    commitSha: string;
    files: readonly PreparedEvidenceFile[];
    selectableIds: ReadonlySet<string>;
  },
): CandidateReview {
  const byPath = new Map(context.files.map((file) => [file.path, file]));
  const candidates: ExperienceCandidate[] = [];
  const rejected: RejectedCandidate[] = [];
  const downgraded: string[] = [];
  const seen = new Set<string>();

  const list =
    isRecord(raw) && Array.isArray(raw.candidates) ? raw.candidates : [];

  for (const entry of list) {
    if (!isRecord(entry)) {
      rejected.push({ reason: "missing_field", detail: "객체가 아님" });
      continue;
    }

    const experienceId = text(entry.experienceId);
    const statement = text(entry.statement);
    const confirmationQuestion = text(entry.confirmationQuestion);

    if (!experienceId || !statement || !confirmationQuestion) {
      rejected.push({
        reason: "missing_field",
        detail: `experienceId=${String(entry.experienceId)}`,
      });
      continue;
    }
    if (!context.selectableIds.has(experienceId)) {
      // 목록에 없는 id 를 지어냈거나 다른 직무의 것을 골랐습니다.
      rejected.push({ reason: "unknown_experience_id", detail: experienceId });
      continue;
    }
    if (seen.has(experienceId)) {
      rejected.push({ reason: "duplicate_experience_id", detail: experienceId });
      continue;
    }

    const evidence: CandidateEvidence[] = [];
    /** 구현 파일의 인용 구간. 파일별로 모아 두었다가 합집합으로 셉니다. */
    const implementationRanges = new Map<string, Array<[number, number]>>();
    let citedImplementation = false;
    let brokenPath: string | null = null;
    let brokenLine: string | null = null;

    for (const item of Array.isArray(entry.evidence) ? entry.evidence : []) {
      if (!isRecord(item)) continue;
      const path = text(item.path);
      const summary = text(item.summary);
      if (!path || !summary) continue;

      const file = byPath.get(path);
      if (!file) {
        brokenPath = path;
        continue;
      }

      /* 개요로 줄인 파일은 줄 번호를 주지 않았으므로 되돌려받은 번호도
         믿을 수 없습니다. 파일 전체를 가리키는 것으로 둡니다. */
      const startLine = file.outlined ? 1 : Number(item.startLine);
      const endLine = file.outlined ? file.lineCount : Number(item.endLine);

      if (
        !Number.isInteger(startLine) ||
        !Number.isInteger(endLine) ||
        startLine < 1 ||
        endLine < startLine ||
        endLine > file.lineCount
      ) {
        brokenLine = `${path} ${String(item.startLine)}-${String(item.endLine)} (파일 ${file.lineCount}줄)`;
        continue;
      }

      /* 개요 파일의 줄 범위는 덮어쓴 값이라 세지 않습니다(`countsTowardStrong`). */
      if (countsTowardStrong(file)) {
        citedImplementation = true;
        const spans = implementationRanges.get(path) ?? [];
        spans.push([startLine, endLine]);
        implementationRanges.set(path, spans);
      }
      evidence.push({
        repositoryUrl: context.repositoryUrl,
        commitSha: context.commitSha,
        path,
        startLine,
        endLine,
        summary,
        /* 줄 번호가 우리가 덮어쓴 값이라는 것을 화면까지 들고 갑니다. 여기서
           안 실으면 그 사실이 서버 경계에서 사라지고, 화면은 `1-158` 을 정말
           그 범위를 짚은 것으로 그립니다. */
        ...(file.outlined ? { outlined: true } : {}),
      });
    }

    if (evidence.length === 0) {
      rejected.push({
        reason: brokenPath
          ? "unknown_path"
          : brokenLine
            ? "line_out_of_range"
            : "no_evidence",
        detail: brokenPath ?? brokenLine ?? experienceId,
      });
      continue;
    }

    const claimed: EvidenceLevel =
      entry.evidenceLevel === "strong_signal"
        ? "strong_signal"
        : "needs_confirmation";
    /* 구현 파일에서 짚은 고유한 줄 수. 파일이 몇 개인지가 아니라 **얼마나
       짚었는지**를 봅니다. */
    const citedLines = countImplementationLines(implementationRanges);
    const level: EvidenceLevel =
      claimed === "strong_signal" &&
      (!citedImplementation || citedLines < MIN_STRONG_EVIDENCE_LINES)
        ? "needs_confirmation"
        : claimed;
    if (level !== claimed) downgraded.push(experienceId);

    seen.add(experienceId);
    candidates.push({
      experienceId,
      statement,
      evidenceLevel: level,
      evidence,
      confirmationQuestion,
    });
  }

  return { candidates, rejected, downgraded };
}
