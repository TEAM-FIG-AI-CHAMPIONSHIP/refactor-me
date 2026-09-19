"use client";

import type { MergedCandidate } from "@/lib/repository-analysis/merge";
import {
  evidenceLink,
  primaryEvidence,
} from "@/lib/repository-analysis/evidence-link";
import { cardStyle } from "@/components/ui/Card";
import { Chip } from "@/components/ui/Chip";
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

  return (
    /* 카드 전체를 `<label>` 로 감싸지 않습니다 — 안에 근거 링크가 있어서,
       감싸면 근거를 열려고 누른 것이 체크를 뒤집습니다. 묻는 부분만 label 이
       덮고 링크는 그 밖에 둡니다.

       **고를 수 있는 카드인데 `action` 이 아니라 `static` 입니다.** 카드 표에
       따르면 고르는 카드는 `action` 이지만, 그건 카드 전체가 눌릴 때의 이야기
       입니다. 여기는 아래쪽 `근거 보기` 가 체크를 뒤집지 않아서, 카드 테두리가
       통째로 hover 에 반응하면 안 눌리는 자리에서도 "누르면 골라진다" 고
       말하게 됩니다 — 설계 문서의 *"hover 는 누를 수 있다는 약속"* 을 어기는
       쪽이 오히려 `action` 입니다.

       약속은 `CheckMark` 가 대신 지킵니다. `label` 에 `group` 이 달려 있어
       **실제로 눌리는 자리에서만** 네모 테두리가 켜집니다. */
    <div
      className={cardStyle("static", {
        selected: checked,
        className: "relative flex h-full flex-col gap-3 p-4",
      })}
    >
      <label className="group flex cursor-pointer flex-col gap-2 pr-10">
        <input
          type="checkbox"
          checked={checked}
          onChange={onToggle}
          className="sr-only"
        />
        {/* `CheckboxCard` 와 같은 자리·같은 모양입니다. 두 칸이 한 화면에
            같이 있어서 고른 표시가 다르면 다른 종류의 선택으로 보입니다.
            그래서 모양을 여기서 정하지 않고 `CheckMark` 를 같이 씁니다. */}
        <CheckMark checked={checked} />

        <span className="flex flex-wrap items-center gap-1.5">
          <span className="text-h3 font-semibold text-pretty">
            {confirmationQuestion}
          </span>
          <Chip
            tone={evidenceLevel === "strong_signal" ? "accent" : "neutral"}
            className="px-2 py-0.5 font-mono text-meta"
          >
            {evidenceLevel === "strong_signal" ? "강한 근거" : "확인 필요"}
          </Chip>
        </span>

        {/* 모델이 주장한 내용. 질문만 있으면 무엇을 묻는지 알 수 없고, 주장만
            있으면 단정이 됩니다. 둘을 같이 둡니다. */}
        <span className="text-body-sm break-keep text-pretty text-ink-soft">
          {statement}
        </span>
      </label>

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
    </div>
  );
}
