import type { RoleFileRule } from "./types";

/**
 * 데이터·AI 직무의 경험이 주로 담기는 파일 (#340, #378).
 *
 * 적는 법은 `index.ts` 의 주석을 봅니다. 점검에서 "이 파일이 갔어야 했다" 고 본
 * 것을 근거로 채웠습니다(#340 C 첫 점검: refactor-me, #339 job-trend-mcp, 표본
 * loco-agent).
 *
 * 데이터·AI 저장소에서 빠지는 것은 큰 수집 · 크롤러 파일이 아니라 작은 핵심
 * 파일이었습니다. 수집 파일은 크기 점수로 이미 8칸에 들어와 있고(job-trend-mcp 는
 * 소스 6칸이 모두 `src/crawlers/`), 검증 규칙이나 고정 지시문은 작아서 밀려났습니다.
 * 그래서 목록에는 밀려나는 쪽만 적었습니다.
 *
 *  - 데이터 품질 검증: refactor-me 는 검사 조건이 든 `analysis_validation.py` 대신
 *    검증 함수를 부르기만 하는 `analysis_converter.py` 가 갔고, job-trend-mcp 는
 *    `scripts/quality_gate.py` 가 빠졌습니다.
 *  - 프롬프트: loco-agent 의 고정 지시문 `prompt_prefix.py` 가 빠졌습니다.
 *
 * 넣지 않은 낱말 (`npm run bench:evidence` 와 위 두 저장소로 재 봤습니다)
 *  - 폴더 `ingest` · `extract` · `operators` · `crawlers`, 파일명 `crawler` · `extract`:
 *    맞는 파일 중 점수가 가장 높은 것이 이미 8칸에 있어 아무것도 바뀌지 않습니다.
 *  - 파일명 `train` · `evaluat` · `predict` · `inference`: movie-recsys 에서 1.3KB
 *    `train.py` 가 정답 파일 `models.py` 를 밀어냈습니다(6/7 → 5/7).
 *  - 파일명 `metric` · `stats` · `aggregat`: 바뀐 표본이 없습니다.
 *  - 폴더 `retrieval` · `rag`, 파일명 `retriev` · `embedding`: documind-rag 에서
 *    `retrieval.py` 가 들어오는 대신 같은 정답 파일인 `generation.py` 가 빠져 재현율이
 *    같습니다.
 *  - 파일명 `gate`: `navigate`, `aggregate` 에 걸립니다. `quality_gate.py` 는 `quality`
 *    로 맞습니다.
 */
export const DATA_AI_FILES: readonly RoleFileRule[] = [
  {
    experience: "데이터 품질 검증",
    folders: ["validation", "validators", "quality"],
    fileNames: ["validat", "quality"],
  },
  {
    experience: "프롬프트 · 맥락 구성",
    folders: ["prompts"],
    fileNames: ["prompt"],
  },
];
