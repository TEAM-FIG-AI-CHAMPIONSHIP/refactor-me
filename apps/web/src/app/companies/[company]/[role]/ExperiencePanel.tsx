"use client";

import type { ExperienceCatalog } from "@/types/data";
import { describeExperience } from "@/lib/personalize";
import { useExperience } from "@/lib/experience-store";
import { beginMatchFlow } from "@/lib/match-flow-store";
import { routes } from "@/lib/routes";
import { ArrowRightIcon } from "@/components/ui/icons";
import { ButtonLink } from "@/components/ui/Button";
import { ExperienceSummary } from "@/components/experience/ExperienceSummary";

/**
 * 경험은 결과를 규정하는 조건이라 제안 목록보다 **위**에 둡니다.
 *
 * 전에는 제안을 다 읽고 난 맨 아래에 있었습니다. 일곱 장을 읽고 나서야 "사실
 * 더 정확하게 볼 수 있었어요" 라고 말하는 셈이라, 눌러도 이미 늦은 자리였습니다.
 *
 * 그리는 일은 `ExperienceSummary` 가 합니다 — 역매칭 결과 화면과 같은
 * 컴포넌트입니다. 전에는 이 화면만 파인 칸으로 그려서, 같은 값이 화면마다
 * 다르게 생겼습니다.
 *
 * 카드가 아니라 선 하나입니다. 이 화면의 주인공은 아래 제안이고, 경험은 그
 * 제안을 어떻게 볼지 정하는 조건입니다. 카드로 세우면 제안과 무게를 다툽니다.
 *
 * 넣기 전과 넣은 뒤가 같은 자리를 씁니다. 자리가 다르면 입력을 마치고
 * 돌아왔을 때 아래 내용이 통째로 밀립니다.
 */
export function ExperiencePanel({
  catalog,
  role,
  returnTo,
}: {
  catalog: ExperienceCatalog;
  role: string;
  returnTo: string;
}) {
  const input = useExperience(catalog.version);
  const experienceHref = routes.matchRepository(role);
  const prepareExperienceFlow = () => beginMatchFlow(role, returnTo);

  if (!input) {
    return (
      /* 문구가 이 화면을 더 정확하게 만든다고 말하지 않습니다. 지금은 넣어도
         아래 목록이 그대로입니다. 대신 경험이 실제로 쓰이는 곳 — 맞는 회사
         찾기 — 으로 가는 입구라고 밝힙니다. */
      <ButtonLink
        variant="secondary"
        href={experienceHref}
        onClick={prepareExperienceFlow}
        className="justify-between gap-4 px-4 font-normal"
      >
        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="font-mono text-caption text-accent">$ cat</span>
          <span className="text-body-sm">
            만든 것을 알려주면 맞는 회사까지 찾아드립니다
          </span>
        </span>
        <ArrowRightIcon size={16} className="shrink-0 text-accent" />
      </ButtonLink>
    );
  }

  const done = describeExperience(input, catalog, role);

  return (
    <ExperienceSummary
      done={done}
      editHref={experienceHref}
      onEdit={prepareExperienceFlow}
      /* 이 값이 이 화면에서 무엇을 하는지 적습니다. 없으면 고른 경험이
         화면을 바꾸고 있다는 사실 자체가 안 보여서, 왜 적어 넣었는지
         알 수 없습니다. 역매칭 결과에서는 "이걸 기준으로 아래를 나눠요"
         이고 여기서는 다릅니다 — 여기선 나누지 않고 표시만 붙입니다. */
      caption="이 경험과 겹치는 제안에 ✓ 표시가 붙어요"
    />
  );
}
