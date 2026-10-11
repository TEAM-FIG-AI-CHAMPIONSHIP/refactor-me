"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { ExperienceCatalog, ExperienceInput } from "@/types/data";
import { CheckboxCard } from "@/components/ui/CheckOption";
import { Button } from "@/components/ui/Button";
import { useExperience, saveExperience } from "@/lib/experience-store";
import {
  finishMatchFlow,
  useMatchCandidates,
  useMatchFlow,
} from "@/lib/match-flow-store";
import { routes } from "@/lib/routes";
import { StepNav } from "@/components/ui/StepNav";
import { CandidateConfirm } from "@/components/experience/CandidateConfirm";
import { ArrowLeftIcon } from "@/components/ui/icons";
import {
  FollowUpQuestions,
  type FollowUpAnswer,
} from "@/components/experience/FollowUpQuestions";
import { pickFollowUpQuestions } from "@/lib/follow-up";

type Draft = { itemIds: string[] };

/**
 * 캡션이 저장소 스캔을 전제하는 그룹.
 *
 * 이 그룹 캡션만 "저장소만 봐서는 알 수 없어 직접 골라 주세요" 라고 말합니다.
 * 저장소를 넣지 않고 온 사람에게는 준 적도 없는 것을 근거로 말하게 되어
 * 감춥니다. 회사 갈래에는 GitHub 단계가 아예 없어 늘 감춰집니다.
 *
 * 그룹 id 를 코드에 적은 이유 — 지금 카탈로그에서 저장소를 전제하는 캡션이
 * 이 하나뿐이고, `data/experience.json` 에 "언제 보일지" 를 담을 자리가
 * 없습니다. 같은 성격의 캡션이 하나 더 생기면 데이터로 옮기는 편이 낫습니다.
 */
const REPOSITORY_SCOPED_CAPTION_GROUP = "operations";

/**
 * S5 경험 입력. 회사를 고른 흐름과 역매칭 흐름이 같은 폼을 씁니다.
 *
 * 경험 항목을 하나 이상 고르면 다음으로 넘어갑니다.
 * 각 칸에서 몇 개를 더 고를지는 강제하지 않습니다.
 * 입력값은 이 브라우저에만 남기고 서버로 보내지 않습니다.
 *
 * ── 두 흐름이 다른 점 ────────────────────────────────────────────────
 *
 *   역매칭    직무 고르기 → GitHub 저장소 → 경험 → 맞는 회사
 *   회사 선택  회사·직무 → 결과 → 경험 → 개인화
 *
 * 회사 쪽에는 GitHub 단계가 없습니다. 그래서 `backHref`/`doneHref` 를 받으면
 * 세션에 든 흐름(`match-flow-store`)을 아예 보지 않고 받은 주소로만 오갑니다 —
 * 회사와 직무는 URL 에 이미 있어서 어디로 돌아갈지 세션에 적어 둘 이유가
 * 없고, "이전" 이 안 거친 GitHub 단계를 가리키는 일도 없어집니다.
 */
export function ExperienceForm({
  catalog,
  role,
  backHref,
  backLabel,
  doneHref,
  doneLabel,
  resultUnits,
}: {
  catalog: ExperienceCatalog;
  /** 직무별 항목을 걸러내고 입력 흐름을 이어가는 데 씁니다. */
  role: string;
  /** "이전" 이 갈 곳. 없으면 역매칭 흐름의 GitHub 단계입니다. */
  backHref?: string;
  /**
   * "이전" 버튼에 적을 말. `backHref` 와 짝으로 줍니다 — 가는 곳만 바꾸고
   * 글자를 그대로 두면 `GitHub 저장소` 라고 쓰인 버튼이 회사 결과로 가는
   * 상태가 됩니다.
   */
  backLabel?: string;
  /** 저장 뒤 갈 곳. 없으면 세션에 적힌 복귀 주소입니다. */
  doneHref?: string;
  /**
   * "다음" 버튼에 적을 말. `doneHref` 와 짝으로 줍니다 — 기본값
   * `맞는 회사 찾기` 는 역매칭 흐름의 도착지 이름이라, 회사 흐름에서 그대로
   * 쓰면 눌러서 가는 곳과 다른 말을 하게 됩니다.
   */
  doneLabel?: string;
  /**
   * 결과 화면에 한 칸씩 놓이는 단위와 그 안 카드들의 전제 항목. 회사 흐름은
   * 카드 한 장(`cardUnits()`), 역매칭은 회사 하나가 한 단위입니다. 경험이
   * 모자란지, 무엇을 더 물을지 정하는 데만 씁니다(#256).
   */
  resultUnits: string[][][];
}) {
  const router = useRouter();
  const stored = useExperience(catalog.version);
  const flow = useMatchFlow(role);
  const candidates = useMatchCandidates(role, catalog.version);
  const [draft, setDraft] = useState<Draft | null>(null);
  /* 질문은 한 번만 정합니다. 답할 때마다 다시 고르면 보고 있던 질문이
     바뀝니다. "이전" 으로 돌아가도 지우지 않아서, 다시 "다음" 을 누르면
     또 묻지 않고 바로 넘어갑니다. */
  const [followUp, setFollowUp] = useState<{
    ids: string[];
    answers: Record<string, FollowUpAnswer>;
  } | null>(null);
  const [asking, setAsking] = useState(false);

  const groups = catalog.groups.filter(
    (g) => !g.appliesTo || g.appliesTo.includes(role),
  );
  const allowedItemIds = new Set(
    groups.flatMap((group) => group.items.map((item) => item.id)),
  );
  /* 이 직무에서 고를 수 없는 id 는 물어보지 않습니다. 서버가 이미 거르지만
     (`candidates.ts` 의 selectableIds), 세션에 담긴 판정은 직무를 바꾸기
     전에 만들어졌을 수 있습니다. */
  const askable = candidates.filter((candidate) =>
    allowedItemIds.has(candidate.experienceId),
  );
  const askableIdSet = new Set(askable.map((c) => c.experienceId));

  /* 저장소를 실제로 준 적이 있는지. 세션(역매칭 흐름)이든 저장된 입력이든
     한 곳에라도 있으면 준 것으로 봅니다. */
  const hasRepository =
    (flow?.repositories?.length ?? 0) > 0 || (stored?.repos?.length ?? 0) > 0;

  /* 미리 체크되는 것은 없습니다. 전에는 저장소 키워드로 고른 항목을 켜 두었는데,
     §6 이 기각한 방식이고 §5.1 의 "모든 후보는 사용자의 확인을 거친다" 와도
     어긋났습니다. 확인 칸(`CandidateConfirm`)이 그 자리를 맡습니다. */
  const current: Draft = draft ?? { itemIds: stored?.itemIds ?? [] };
  const { itemIds } = current;

  // 경험을 하나 이상 고르면 넘어갑니다. 예전에는 "프로젝트 종류" 그룹과
  // "프로젝트 진행 수준" 을 하나씩 더 강제했는데, 전자는 프로젝트 형태지
  // 경험이 아니라 카탈로그 버전 3 에서(설계 §1), 후자는 세 값이 하나의
  // 단계가 아니라 동시에 성립할 수 있어서 버전 4 에서 없앴습니다(설계 §9.4).
  const canSubmit = itemIds.length > 0;

  const persist = (next: Draft) => {
    const input: ExperienceInput = {
      catalogVersion: catalog.version,
      itemIds: next.itemIds,
      repos: flow?.repositories ?? stored?.repos ?? [],
    };
    saveExperience(input);
    setDraft(next);
  };

  const toggle = (id: string) =>
    persist({
      ...current,
      itemIds: itemIds.includes(id)
        ? itemIds.filter((x) => x !== id)
        : [...itemIds, id],
    });

  const submit = () => {
    if (!canSubmit) return;
    if (followUp === null) {
      const ids = pickFollowUpQuestions({
        units: resultUnits,
        chosen: itemIds,
        askableItemIds: [...allowedItemIds],
        alreadyAskedIds: askable.map((c) => c.experienceId),
      });
      if (ids.length > 0) {
        setFollowUp({ ids, answers: {} });
        setAsking(true);
        window.scrollTo({ top: 0 });
        return;
      }
    }
    leave();
  };

  /* "해 봤어요" 는 고른 것에 넣고 바로 저장합니다. "아니요" 는 저장하지
     않지만, 앞서 "해 봤어요" 로 넣은 것을 되돌리는 것이면 뺍니다. 이미 눌린
     답을 다시 누르면 답을 지웁니다 — 버튼이 `aria-pressed` 라 켜고 끄는
     것으로 읽히기 때문입니다. */
  const answer = (id: string, value: FollowUpAnswer) => {
    if (!followUp) return;
    const next = followUp.answers[id] === value ? undefined : value;
    const answers = { ...followUp.answers };
    if (next) answers[id] = next;
    else delete answers[id];
    setFollowUp({ ...followUp, answers });

    const has = itemIds.includes(id);
    if (next === "yes" && !has) {
      persist({ ...current, itemIds: [...itemIds, id] });
    }
    if (next !== "yes" && has) {
      persist({ ...current, itemIds: itemIds.filter((x) => x !== id) });
    }
  };

  const leave = () => {
    /* 받은 주소가 있으면 세션 흐름을 건드리지 않습니다. 회사 흐름은 GitHub
       단계를 안 거쳐 담아 둔 저장소가 없고, 흐름을 끝내 버리면 다른 갈래가
       진행 중이었을 때 그것까지 지웁니다. */
    const finished = doneHref ? null : finishMatchFlow(role);
    saveExperience({
      catalogVersion: catalog.version,
      itemIds,
      repos: finished?.active ? finished.repositories : (stored?.repos ?? []),
    });
    setDraft(null);
    router.push(doneHref ?? finished!.returnTo);
  };

  const goBack = () => {
    router.push(backHref ?? routes.matchRepository(role));
  };

  if (asking && followUp) {
    const itemById = new Map(
      groups.flatMap((g) => g.items).map((item) => [item.id, item]),
    );
    return (
      <div className="flex flex-col gap-11">
        <FollowUpQuestions
          items={followUp.ids.flatMap((id) => itemById.get(id) ?? [])}
          answers={followUp.answers}
          onAnswer={answer}
        />
        <StepNav
          back={
            <Button variant="secondary" onClick={() => setAsking(false)}>
              <ArrowLeftIcon size={14} strokeWidth={1.7} />
              경험 고르기
            </Button>
          }
          next={
            <>
              <Button variant="ghost" onClick={leave}>
                건너뛰기
              </Button>
              <Button variant="primary" onClick={leave}>
                {doneLabel ?? "맞는 회사 찾기"}
              </Button>
            </>
          }
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-11">
      {/* 카탈로그보다 먼저 묻습니다. 아래 목록을 훑고 내려온 뒤에 "사실 저장소
          에서 이런 걸 봤는데요" 라고 하면, 이미 손으로 고른 것과 겹쳐서 무엇을
          답하는 질문인지 흐려집니다. */}
      <CandidateConfirm
        candidates={askable}
        checkedIds={new Set(itemIds)}
        onToggle={toggle}
      />

      {groups.map((group) => (
        <section key={group.id} className="flex flex-col gap-3.5">
          <div className="flex flex-wrap items-baseline gap-2.5 border-b border-line-strong pb-2.5">
            <h2 className="text-h3 font-semibold sm:text-[1.125rem]">
              {group.title}
            </h2>
            {group.caption &&
            (group.id !== REPOSITORY_SCOPED_CAPTION_GROUP || hasRepository) ? (
              <p className="font-mono text-caption text-ink-muted">
                {group.caption}
              </p>
            ) : null}
            {/* 왼쪽 강조선의 범례입니다(#218). 카드마다 뜻을 적으면 카드가
                무거워지고, 글자 없는 선만으로는 뜻을 모릅니다. 선이 실제로
                붙은 그룹에서만 한 번 알려 줍니다. */}
            {group.items.some((item) => askableIdSet.has(item.id)) && (
              <p className="ml-auto flex items-center gap-1.5 text-caption text-ink-soft">
                <span
                  aria-hidden="true"
                  className="inline-block h-3.5 w-1 bg-accent"
                />
                저장소에서 찾은 것
              </p>
            )}
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {group.items.map((item) => (
              <CheckboxCard
                key={item.id}
                label={item.label}
                description={item.description}
                checked={itemIds.includes(item.id)}
                onChange={() => toggle(item.id)}
                /* 위 확인 칸에 올라간 항목은 강조선을 답니다. 같은 항목이 두 곳에
                   보이는데 표시가 없으면, 위에서 체크한 것이 왜 여기서도 켜져
                   있는지 설명이 없습니다. */
                highlighted={askableIdSet.has(item.id)}
              />
            ))}
          </div>
        </section>
      ))}

      {!canSubmit && (
        <span className="text-[0.8125rem] leading-[1.7] text-ink-soft">
          해본 것을 하나 이상 골라 주세요
        </span>
      )}

      <StepNav
        back={
          <Button variant="secondary" onClick={goBack}>
            <ArrowLeftIcon size={14} strokeWidth={1.7} />
            {backLabel ?? "GitHub 저장소"}
          </Button>
        }
        next={
          <Button variant="primary" onClick={submit} disabled={!canSubmit}>
            {doneLabel ?? "맞는 회사 찾기"}
          </Button>
        }
      />
    </div>
  );
}
