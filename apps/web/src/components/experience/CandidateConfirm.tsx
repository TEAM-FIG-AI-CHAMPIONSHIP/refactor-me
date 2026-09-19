"use client";

import type { MergedCandidate } from "@/lib/repository-analysis/merge";
import {
  evidenceLabel,
  evidenceLink,
} from "@/lib/repository-analysis/evidence-link";
import { cardStyle } from "@/components/ui/Card";
import { Chip } from "@/components/ui/Chip";
import { CheckIcon } from "@/components/ui/icons";

/**
 * 저장소에서 찾은 경험 후보를 사용자에게 **묻는** 칸.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 설계 §5.1 이 정한 것은 한 줄입니다 — **판정 결과는 매칭 데이터가 아니라
 * 확인을 요청할 후보입니다.** 그래서 여기서 체크하기 전에는 어떤 후보도
 * 경험으로 세지 않습니다. 미리 체크해 두지 않는 것이 이 칸의 전부입니다.
 *
 * 아래 카탈로그 목록의 `GitHub 제안` 배지와는 다른 물건입니다. 그쪽은 저장소
 * **키워드**로 고른 것이라 근거가 "package.json 에 next 가 있었다" 수준이고
 * 미리 체크됩니다. 여기는 모델이 **코드 줄을 짚어** 낸 것이라 물어볼 문장과
 * 볼 자리가 같이 옵니다.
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

  return (
    /* 카드 전체를 `<label>` 로 감싸지 않습니다 — 안에 근거 링크가 있어서,
       감싸면 근거를 열려고 누른 것이 체크를 뒤집습니다. 묻는 부분만 label 이
       덮고 링크는 그 밖에 둡니다. */
    <div
      className={cardStyle("static", {
        selected: checked,
        className: "relative flex h-full flex-col gap-3 p-4",
      })}
    >
      <label className="flex cursor-pointer flex-col gap-2 pr-10">
        <input
          type="checkbox"
          checked={checked}
          onChange={onToggle}
          className="sr-only"
        />
        {/* `CheckboxCard` 와 같은 자리·같은 모양입니다. 두 칸이 한 화면에
            같이 있어서 고른 표시가 다르면 다른 종류의 선택으로 보입니다. */}
        {checked && (
          <span
            aria-hidden="true"
            className="absolute top-3.5 right-3.5 flex size-[18px] items-center justify-center rounded-full bg-accent text-accent-on"
          >
            <CheckIcon size={11} strokeWidth={2.8} />
          </span>
        )}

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

      <ul className="flex flex-wrap gap-1.5">
        {evidence.map((item) => (
          <li key={evidenceLink(item)}>
            <a
              href={evidenceLink(item)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex rounded-pill bg-chip px-2.5 py-1 font-mono text-meta text-ink-soft underline decoration-line-strong underline-offset-2 hover:text-ink"
            >
              {evidenceLabel(item)}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
