"use client";

import type { MergedCandidate } from "@/lib/repository-analysis/merge";
import {
  evidenceLink,
  primaryEvidence,
} from "@/lib/repository-analysis/evidence-link";
import { cardStyle } from "@/components/ui/Card";
import { Chip } from "@/components/ui/Chip";
import { evidenceBadge } from "@/lib/repository-analysis/evidence-badge";
import { CheckMark } from "@/components/ui/CheckMark";

/**
 * 저장소에서 찾은 경험 후보를 사용자에게 **묻는** 칸.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 설계 §5.1 이 정한 것은 한 줄입니다 — **판정 결과는 매칭 데이터가 아니라
 * 확인을 요청할 후보입니다.** 그래서 여기서 체크하기 전에는 어떤 후보도
 * 경험으로 세지 않습니다. 미리 체크해 두지 않는 것이 이 칸의 전부입니다.
 *
 * 전에는 아래 카탈로그 목록에도 `GitHub 제안` 배지가 있었습니다. 저장소
 * **키워드**로 고른 것이라 근거가 "package.json 에 next 가 있었다" 수준인데
 * 미리 체크까지 됐습니다. §6 이 기각한 방식이고 §5.1 과도 어긋나서, 이 칸이
 * 생기면서 지웠습니다. 여기는 모델이 **코드 줄을 짚어** 낸 것이라 물어볼
 * 문장과 볼 자리가 같이 옵니다.
 *
 * 근거를 링크로 여는 이유 — "이 부분을 직접 만드셨나요?" 라고 물으면서 어느
 * 부분인지 안 보여 주면 물어본 것이 아닙니다. F04 가 근거 타임라인에 요구한
 * 것과 같은 기준입니다.
 * ─────────────────────────────────────────────────────────────────────────
 */
export function CandidateConfirm({
  candidates,
  checkedIds,
  onToggle,
}: {
  candidates: MergedCandidate[];
  /** 지금 경험으로 골라져 있는 id. 카탈로그에서 직접 고른 것도 들어옵니다. */
  checkedIds: Set<string>;
  onToggle: (experienceId: string) => void;
}) {
  if (candidates.length === 0) return null;

  const confirmed = candidates.filter((c) =>
    checkedIds.has(c.experienceId),
  ).length;

  return (
    <section className="flex flex-col gap-3.5">
      <div className="flex flex-wrap items-baseline gap-2.5 border-b border-line-strong pb-2.5">
        <h2 className="text-h3 font-semibold sm:text-[1.125rem]">
          저장소에서 찾은 것
        </h2>
        <p className="font-mono text-caption text-ink-muted">
          맞는 것만 골라 주세요 · {confirmed}/{candidates.length}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {candidates.map((candidate) => (
          <CandidateCard
            key={candidate.experienceId}
            candidate={candidate}
            checked={checkedIds.has(candidate.experienceId)}
            onToggle={() => onToggle(candidate.experienceId)}
          />
        ))}
      </div>
    </section>
  );
}

function CandidateCard({
  candidate,
  checked,
  onToggle,
}: {
  candidate: MergedCandidate;
  checked: boolean;
  onToggle: () => void;
}) {
  const { statement, confirmationQuestion, evidence, evidenceLevel } =
    candidate;
  const primary = primaryEvidence(evidence);
  const badge = evidenceBadge(evidenceLevel);

  return (
    /* 카드 전체가 `<label>` 이고 `action` 입니다(#218). 카드 어디를 눌러도
       고르고, hover 도 카드 전체에 걸립니다 — 아래쪽 카탈로그 카드
       (`CheckboxCard`)와 같은 동작입니다. 한 화면에 두 칸이 같이 있어서 한쪽만
       체크 네모에서만 반응하면 서로 다른 종류의 선택으로 보입니다.

       전에는 안의 근거 링크가 체크를 뒤집을까 봐 label 을 좁혔습니다. 하지만
       label 안의 `<a>` 는 그 링크 자체가 눌린 것이라 label 이 동작하지 않습니다
       (HTML 명세). 그래서 링크를 눌러도 체크는 그대로이고, 링크 밖은 어디든
       체크를 뒤집습니다. */
    <label
      className={cardStyle("action", {
        selected: checked,
        className:
          "group relative flex h-full cursor-pointer flex-col gap-3 p-4 pr-10",
      })}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={onToggle}
        className="sr-only"
      />
      <div className="flex flex-col gap-2">
        {/* `CheckboxCard` 와 같은 자리·같은 모양입니다. 두 칸이 한 화면에
            같이 있어서 고른 표시가 다르면 다른 종류의 선택으로 보입니다.
            그래서 모양을 여기서 정하지 않고 `CheckMark` 를 같이 씁니다. */}
        <CheckMark checked={checked} />

        {/* 배지는 제목 옆이 아니라 **첫 줄에 따로** 둡니다. 옆에 두면 질문이
            길어 줄이 바뀔 때 카드마다 자리가 달라져 훑어 읽을 수 없었습니다
            (#218). 두 배지 모두 글자를 굵게 하고 테두리를 둬서 읽히게 하고,
            실선(`found`)과 점선(`uncertain`)으로 갈립니다. 파랑은 누를 수
            있는 것의 색이라 쓰지 않고, 색이 아니라 테두리 모양과 글자로도 갈립니다. */}
        <Chip
          className={
            badge.kind === "uncertain"
              ? "self-start border border-dashed border-line-strong bg-transparent font-semibold"
              : "self-start border border-line-strong font-semibold"
          }
        >
          {badge.mark && <span aria-hidden="true">{badge.mark}</span>}
          {badge.label}
        </Chip>

        <span className="text-h3 font-semibold text-pretty">
          {confirmationQuestion}
        </span>

        {/* 모델이 주장한 내용. 질문만 있으면 무엇을 묻는지 알 수 없고, 주장만
            있으면 단정이 됩니다. 둘을 같이 둡니다. */}
        <span className="text-body-sm break-keep text-pretty text-ink-soft">
          {statement}
        </span>
      </div>

      {/* 근거 파일 경로는 화면에 적지 않습니다.
          자바처럼 패키지가 깊은 저장소는 한 줄이
          `backend/src/main/java/withoutc/chongchong/assignment/service/AssignmentService.java:1-55`
          입니다. 683px 라 554px 짜리 카드를 146px 넘겼습니다 — flex 항목의
          `min-width: auto` 때문에 좁혀지지도 않습니다(경로에 공백이 없어
          최소 너비가 문자열 전체입니다).

          줄이거나 접어서 넣을 수도 있었지만, 이 카드에서 사람이 답하는 것은
          "이거 직접 만드셨나요?" 하나입니다. 경로는 그 판단에 쓰이지 않으면서
          카드에서 가장 눈에 띄는 자리를 차지하고 있었습니다. */}
      <p className="text-caption text-ink-soft">
        {primary && (
          <a
            href={evidenceLink(primary)}
            target="_blank"
            rel="noreferrer"
            className="underline decoration-line-strong underline-offset-2 hover:text-ink"
          >
            근거 보기
          </a>
        )}
        {/* 링크는 한 곳만 엽니다. 그래서 개수는 링크 글자에 넣지 않고 밖에
            적습니다 — `근거 3곳 보기` 로 적으면 눌렀을 때 세 곳이 열릴 것처럼
            읽힙니다. */}
        {evidence.length > 1 && <span> · 모두 {evidence.length}곳</span>}
      </p>
    </label>
  );
}
