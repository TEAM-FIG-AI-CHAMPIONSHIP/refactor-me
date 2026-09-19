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
 * 같은 이유로 여기서는 네 가지를 서버가 다시 확인합니다.
 *
 *   1. 그 직무에서 고를 수 있는 경험 id 인가
 *   2. 인용한 경로가 실제로 보낸 파일인가 — 없는 파일을 지어내지 않았나
 *   3. 줄 번호가 그 파일 안에 있는가
 *   4. 구현·테스트를 인용했는가 — 아니면 등급을 낮춘다
 *
 * 걸러낸 이유를 함께 돌려줍니다. 실험에서 무엇이 얼마나 버려지는지 봐야
 * 프롬프트를 고칠 수 있습니다.
 * ─────────────────────────────────────────────────────────────────────────
 */

/** §11.2 — 이 두 종류만 `strong_signal` 의 근거가 될 수 있습니다. */
const IMPLEMENTATION_KINDS = new Set(["source", "test"]);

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

      if (IMPLEMENTATION_KINDS.has(file.kind)) citedImplementation = true;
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
    const level: EvidenceLevel =
      claimed === "strong_signal" && !citedImplementation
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
