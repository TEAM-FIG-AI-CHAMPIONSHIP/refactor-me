"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { ExperienceCatalog, ExperienceInput } from "@/types/data";
import { CheckboxCard } from "@/components/ui/CheckOption";
import { Button } from "@/components/ui/Button";
import { useExperience, saveExperience } from "@/lib/experience-store";
import { finishMatchFlow, useMatchFlow } from "@/lib/match-flow-store";
import { routes } from "@/lib/routes";
import { StepNav } from "@/components/ui/StepNav";
import { itemIdsFromRepositoryKeywords } from "@/lib/keyword-experience";
import { ArrowLeftIcon } from "@/components/ui/icons";

type Draft = { itemIds: string[] };

/**
 * S5 경험 입력. 회사를 고른 흐름과 역매칭 흐름이 같은 폼을 씁니다.
 *
 * 경험 항목을 하나 이상 고르면 다음으로 넘어갑니다.
 * 각 칸에서 몇 개를 더 고를지는 강제하지 않습니다.
 * 입력값은 이 브라우저에만 남기고 서버로 보내지 않습니다.
 */
export function ExperienceForm({
  catalog,
  role,
}: {
  catalog: ExperienceCatalog;
  /** 직무별 항목을 걸러내고 입력 흐름을 이어가는 데 씁니다. */
  role: string;
}) {
  const router = useRouter();
  const stored = useExperience(catalog.version);
  const flow = useMatchFlow(role);
  const [draft, setDraft] = useState<Draft | null>(null);

  const groups = catalog.groups.filter(
    (g) => !g.appliesTo || g.appliesTo.includes(role),
  );
  const allowedItemIds = new Set(
    groups.flatMap((group) => group.items.map((item) => item.id)),
  );
  const suggestedItemIds = itemIdsFromRepositoryKeywords(
    flow?.repositoryKeywords,
    allowedItemIds,
  );
  const suggestedItemIdSet = new Set(suggestedItemIds);

  const current: Draft = draft ?? {
    // 저장된 값이 있어도(빈 배열이어도) GitHub 키워드 제안을 항상 반영한다 —
    // ?? 는 빈 배열을 "값 있음"으로 보고 제안을 통째로 무시해 버리는 문제가 있었다.
    itemIds: [...new Set([...(stored?.itemIds ?? []), ...suggestedItemIds])],
  };
  const { itemIds } = current;

  // 경험을 하나 이상 고르면 넘어갑니다. 예전에는 "프로젝트 종류" 그룹에서 하나를
  // 강제했는데, 그 그룹은 프로젝트 형태지 경험이 아니라 카탈로그 버전 3 에서
  // 없앴습니다(설계 §1).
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
    const finished = finishMatchFlow(role);
    saveExperience({
      catalogVersion: catalog.version,
      itemIds,
      repos: finished.active ? finished.repositories : (stored?.repos ?? []),
    });
    setDraft(null);
    router.push(finished.returnTo);
  };

  const goBack = () => {
    router.push(routes.matchRepository(role));
  };

  return (
    <div className="flex flex-col gap-11">
      {groups.map((group) => (
        <section key={group.id} className="flex flex-col gap-3.5">
          <div className="flex flex-wrap items-baseline gap-2.5 border-b border-line-strong pb-2.5">
            <h2 className="text-h3 font-semibold sm:text-[1.125rem]">
              {group.title}
            </h2>
            {group.caption ? (
              <p className="font-mono text-caption text-ink-muted">
                {group.caption}
              </p>
            ) : null}
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {group.items.map((item) => (
              <CheckboxCard
                key={item.id}
                label={item.label}
                description={item.description}
                checked={itemIds.includes(item.id)}
                onChange={() => toggle(item.id)}
                badge={
                  suggestedItemIdSet.has(item.id) ? "GitHub 제안" : undefined
                }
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
            GitHub 저장소
          </Button>
        }
        next={
          <Button variant="primary" onClick={submit} disabled={!canSubmit}>
            맞는 회사 찾기
          </Button>
        }
      />
    </div>
  );
}
