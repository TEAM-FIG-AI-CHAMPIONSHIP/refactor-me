"use client";

import type { ExperienceCatalog } from "@/types/data";
import {
  describeExperience,
  reverseMatch,
  roleItemIds,
  type ReverseCandidate,
} from "@/lib/personalize";
import { useExperience } from "@/lib/experience-store";
import { routes } from "@/lib/routes";
import { ReverseStages } from "@/components/match/ReverseStages";
import { ExperienceSummary } from "@/components/experience/ExperienceSummary";
import { ButtonLink } from "@/components/ui/Button";
import { StepNav } from "@/components/ui/StepNav";
import { cardStyle } from "@/components/ui/Card";
import { ArrowLeftIcon } from "@/components/ui/icons";

export function ReverseResult({
  catalog,
  role,
  roleName,
  companyCount,
  candidates,
  itemLabels,
}: {
  catalog: ExperienceCatalog;
  role: string;
  roleName: string;
  companyCount: number;
  /**
   * 판정 재료. 서버가 `listReverseCandidates()` 로 줄여서 보냅니다 —
   * 분석을 통째로 받으면 이 화면이 읽지 않는 부분까지 번들에 실립니다.
   */
  candidates: ReverseCandidate[];
  /** 경험 항목 id → 사람이 읽는 이름. 화면에 id 를 내보이지 않기 위해 받습니다. */
  itemLabels: Record<string, string>;
}) {
  const input = useExperience(catalog.version);
  const experienceHref = routes.matchRepository(role);

  /* 경험이 없을 때와, 화면까지 왔지만 하나도 고르지 않았을 때를 같이
     막습니다. 뒤엣것을 안 막으면 전 회사가 far 로 몰려서, 나눠 준 것처럼
     보이지만 실은 아무것도 나누지 못한 화면이 됩니다. 회사 갈래의
     `MyStages` 가 같은 이유로 같은 분기를 둡니다. */
  if (!input || input.itemIds.length === 0) {
    return (
      <div className="flex flex-col gap-11">
        <div
          className={cardStyle("cta", {
            className: "flex flex-col items-start gap-5 p-[26px]",
          })}
        >
          <div className="flex flex-col gap-1.5">
            <p className="text-h3 font-semibold">해본 것을 먼저 알려주세요</p>
            <p className="max-w-2xl text-body-sm text-ink-soft">
              {roleName} 직무를 여는 회사 {companyCount}곳과 대조하려면 만든
              것이 필요해요. 고른 값은 이 브라우저에만 남아요.
            </p>
          </div>
          <ButtonLink variant="primary" href={experienceHref}>
            내 경험 입력하기
          </ButtonLink>
        </div>

        <StepNav
          back={
            <ButtonLink variant="secondary" href={routes.matchExperience(role)}>
              <ArrowLeftIcon size={14} strokeWidth={1.7} />
              경험 입력
            </ButtonLink>
          }
        />
      </div>
    );
  }

  const done = describeExperience(input, catalog, role);
  const matches = reverseMatch(
    candidates,
    input,
    itemLabels,
    roleItemIds(catalog, role),
  );

  return (
    <div className="flex flex-col gap-11">
      <ExperienceSummary
        done={done}
        editHref={experienceHref}
        caption="이 경험으로 아래 회사를 나눠요"
      />

      <ReverseStages matches={matches} />

      <StepNav
        back={
          <ButtonLink variant="secondary" href={routes.matchExperience(role)}>
            <ArrowLeftIcon size={14} strokeWidth={1.7} />
            경험 입력
          </ButtonLink>
        }
      />
    </div>
  );
}
