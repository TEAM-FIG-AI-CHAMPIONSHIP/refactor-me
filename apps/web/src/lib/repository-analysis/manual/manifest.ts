import type { PreparedEvidenceFile } from "@/lib/repository-evidence";
import type { AnalysisVersions } from "../types";

/**
 * export 가 남기고 import 가 읽는 기록.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * **보낸 것을 그대로 적어 둡니다.** import 는 GitHub 도 Claude 도 부르지
 * 않고 이 파일만으로 돌아야 합니다.
 *
 * 그래야 하는 이유가 있습니다. 검증(`reviewCandidates`)은 "인용한 경로가
 * 우리가 실제로 보낸 파일인가" 를 묻는데, 그 질문의 기준이 되는 목록을
 * 나중에 다시 만들면 답이 달라질 수 있습니다 — 저장소에 커밋이 하나만 더
 * 쌓여도 선별 결과가 바뀝니다. 붙여넣기는 사람이 며칠에 걸쳐 할 수도 있는
 * 일이라, 그 사이 저장소가 움직이면 멀쩡한 인용이 `unknown_path` 로
 * 잡힙니다. 보낸 순간을 박제합니다.
 *
 * `files` 에 본문까지 통째로 넣습니다. 메타데이터만 남기면 import 가
 * `PreparedEvidenceFile` 을 흉내 내야 하는데, 흉내 낸 것으로 검증을 돌리면
 * 검증이 무엇을 보고 있는지가 흐려집니다. 어차피 본문은 프롬프트 .txt 에도
 * 있고, 둘 다 `data/work/` 라 커밋되지 않습니다.
 * ─────────────────────────────────────────────────────────────────────────
 */

export type ManualPromptEntry = {
  /** `{slug}__{roleId}`. 프롬프트·응답 파일 이름이 이것입니다. */
  key: string;
  slug: string;
  roleId: string;
  why: string;
  /** `treeSha` 는 고정 결과의 키입니다(`pinned.ts`). 그 전에 뽑은 실행에는 없습니다. */
  repository: { url: string; commitSha: string; treeSha?: string };
  versions: AnalysisVersions;
  /** 붙여넣을 프롬프트. `manual_prompts/` 기준 상대 경로입니다. */
  promptFile: string;
  /** 응답 JSON 을 저장할 자리. 이 경로 그대로 두면 import 가 찾습니다. */
  expectedResponseFile: string;
  /** 그 직무에서 고를 수 있는 경험 id. 검증이 이 목록으로 후보를 거릅니다. */
  selectableIds: string[];
  /** 프롬프트에 실제로 들어간 파일. 순서까지 보낸 그대로입니다. */
  files: PreparedEvidenceFile[];
  chars: { system: number; message: number };
};

export type ManualPromptManifest = {
  generatedAt: string;
  /** 어느 정답지와 대조할 것인지. 정답지가 바뀌면 결과 해석도 달라집니다. */
  labelVersion: number;
  entries: ManualPromptEntry[];
};
