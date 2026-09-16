"use client";

import type { ExperienceCatalog } from "@/types/data";
import { describeExperience, type ReverseMatch } from "@/lib/personalize";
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
  matches = null,
}: {
  catalog: ExperienceCatalog;
  role: string;
  roleName: string;
  companyCount: number;
  /**
   * 세 칸에 들어갈 회사들. `personalize.ts` 의 `reverseMatch()` 결과가 올
   * 자리이고, 그 함수가 아직 `null` 이라 지금은 아무도 채우지 않습니다.
   *
   * 분석 데이터를 여기까지 끌어오는 배선은 판정 규칙이 정해질 때(설계 §20
   * 5단계) 같이 합니다. 지금 미리 이어 두면 화면에 한 번도 쓰이지 않는
   * 회사 분석 JSON 이 통째로 클라이언트 번들에 실립니다.
   */
  matches?: ReverseMatch[] | null;
}) {
  const input = useExperience(catalog.version);
  const experienceHref = routes.matchRepository(role);

  if (!input) {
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

  return (
    <div className="flex flex-col gap-11">
      <ExperienceSummary
        done={done}
        editHref={experienceHref}
        caption="이 경험으로 아래 회사를 나눠요"
      />

      <ReverseStages matches={matches} />

      {/* 판정 규칙이 없는 동안에만 나옵니다. 지우지 않습니다 — 세 칸이 비어
          있는 이유를 말해 주지 않으면 "내 경험으로는 갈 데가 없다" 로
          읽힙니다. 규칙이 생겨 matches 가 들어오면 이 설명은 사라집니다.

          전에는 여기에 `src/lib/personalize.ts 의 reverseMatch()` 라고 연결
          지점을 적어 두었는데, 그건 이 화면을 보는 사람이 아니라 우리가 볼
          말입니다. 취업을 준비하러 온 사람에게 파일 경로를 보여 줄 이유가
          없어 지웠습니다. 그 정보는 reverseMatch() 의 주석에 있습니다. */}
      {matches === null && (
        <div
          className={cardStyle("empty", {
            className: "flex flex-col gap-3 p-6",
          })}
        >
          <span className="font-mono text-meta text-ink-muted">준비 중</span>
          <p className="max-w-2xl text-body text-ink-soft">
            경험과 회사를 대조해 세 칸으로 나누는 규칙을 아직 만들고 있어요.
            근거 없이 회사를 배정하지 않으려고 비워 뒀어요.
          </p>
        </div>
      )}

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
