import type { CandidateEvidence } from "./types";

/**
 * 근거 한 줄을 GitHub 에서 열 수 있는 주소로 만듭니다.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 설계 §5.1 은 판정 결과를 **확인을 요청할 후보**로 못 박았습니다. 확인을
 * 요청하려면 사용자가 그 자리를 **직접 볼 수 있어야** 합니다 — "이 부분을
 * 직접 만드셨나요?" 라고 물으면서 어느 부분인지 안 보여 주면 물어본 것이
 * 아닙니다.
 *
 * `lib/github-repository.ts` 에도 같은 계산이 있지만 그 파일은
 * `server-only` 라 확인 화면(클라이언트)에서 못 부릅니다. 계산이 짧고
 * 서버 쪽은 파일 전체를, 여기는 줄 범위를 가리켜 목적도 달라서 옮겨
 * 쓰지 않고 따로 둡니다.
 *
 * 커밋 sha 로 고정합니다. 브랜치 이름으로 걸면 저장소가 바뀐 뒤에 열었을 때
 * 판정이 본 것과 다른 코드가 보입니다.
 * ─────────────────────────────────────────────────────────────────────────
 */
export function evidenceLink(evidence: CandidateEvidence): string {
  const path = evidence.path.split("/").map(encodeURIComponent).join("/");
  const sha = encodeURIComponent(evidence.commitSha);
  return `${evidence.repositoryUrl}/blob/${sha}/${path}${lineAnchor(evidence)}`;
}

/**
 * 줄 앵커.
 *
 * 개요 파일에는 붙이지 않습니다. 선별기가 앞부분과 정의 줄만 추려 보내면서
 * 줄 번호를 지웠고, `candidates.ts` 가 파일 전체를 가리키도록 덮어쓴 값이라
 * 앵커로 칠하면 우리가 모르는 범위를 아는 척 강조하게 됩니다.
 */
function lineAnchor(evidence: CandidateEvidence): string {
  const { startLine, endLine, outlined } = evidence;
  if (outlined) return "";
  if (startLine === endLine) return `#L${startLine}`;
  return `#L${startLine}-L${endLine}`;
}

/**
 * 링크로 열 근거 하나를 고릅니다.
 *
 * 개요 파일 근거는 줄 앵커가 없어 파일 맨 위로 가므로, 줄 범위가 정확한
 * 근거가 있으면 그쪽을 먼저 씁니다. 모두 개요 파일이면 첫 번째입니다.
 */
export function primaryEvidence(
  evidence: CandidateEvidence[],
): CandidateEvidence | undefined {
  return evidence.find((e) => !e.outlined) ?? evidence[0];
}
