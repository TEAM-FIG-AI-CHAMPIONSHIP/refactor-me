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
import { ArrowLeftIcon } from "@/components/ui/icons";
import { rememberRepositoryAsked } from "@/lib/follow-up-shown";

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
}) {
  const router = useRouter();
  const stored = useExperience(catalog.version);
  const flow = useMatchFlow(role);
  const candidates = useMatchCandidates(role, catalog.version);
  const [draft, setDraft] = useState<Draft | null>(null);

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
     어긋났습니다. 확인은 앞 단계인 GitHub 화면의 확인 칸(`CandidateConfirm`)이
     맡고, 거기서 고른 것이 여기 `itemIds` 로 들어옵니다. */
  const current: Draft = draft ?? { itemIds: stored?.itemIds ?? [] };
  const { itemIds } = current;

  /* 이 직무 목록에 보이는 것만 셉니다. 다른 직무로 했던 입력이 남아 있으면
     `itemIds` 에는 여기 없는 항목이 섞일 수 있는데, 그것까지 세면 화면에는
     하나도 안 켜져 있는데 "2개 골랐어요" 가 되고 버튼도 켜집니다. */
  const pickedCount = itemIds.filter((id) => allowedItemIds.has(id)).length;

  // 경험을 하나 이상 고르면 넘어갑니다. 예전에는 "프로젝트 종류" 그룹과
  // "프로젝트 진행 수준" 을 하나씩 더 강제했는데, 전자는 프로젝트 형태지
  // 경험이 아니라 카탈로그 버전 3 에서(설계 §1), 후자는 세 값이 하나의
  // 단계가 아니라 동시에 성립할 수 있어서 버전 4 에서 없앴습니다(설계 §9.4).
  const canSubmit = pickedCount > 0;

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
    /* `/me` 의 후속 질문이 확인 칸에서 이미 물어본 것을 다시 묻지 않게
       남깁니다. 아래 `finishMatchFlow()` 가 세션의 후보를 지웁니다. */
    rememberRepositoryAsked(askable.map((c) => c.experienceId));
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

  return (
    <div className="flex flex-col gap-11">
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
                /* 앞 단계 확인 칸에 올라갔던 항목은 강조선을 답니다. 표시가
                   없으면, 이 화면에서 고른 적 없는 것이 왜 켜져 있는지 설명이
                   없습니다. */
                highlighted={askableIdSet.has(item.id)}
              />
            ))}
          </div>
        </section>
      ))}

      {/* 아래 버튼이 왜 꺼졌는지 말하는 줄입니다. 골라도 지우지 않고 개수로
          바꿉니다 — 지우면 줄이 빠지면서 버튼이 튀어 오르고, 다 끄면 다시
          나타나 경고가 깜빡이는 것처럼 보였습니다. "하나 이상" 이라는 규칙은
          고르기 전에 알아야 해서 페이지 머리에 적습니다. */}
      <p className="text-[0.8125rem] leading-[1.7] text-ink-soft">
        {pickedCount > 0 ? `${pickedCount}개 골랐어요` : "아직 고른 게 없어요"}
      </p>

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
