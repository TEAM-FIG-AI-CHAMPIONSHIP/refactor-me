"use client";

import type { ExperienceCatalog } from "@/types/data";
import { useDoneExperience } from "@/lib/experience-done";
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
  experienceHref,
}: {
  catalog: ExperienceCatalog;
  /** 직무별 항목만 요약에 보여주는 데 씁니다. */
  role: string;
  /**
   * 회사 흐름 전용 경험 입력. 역매칭 흐름(`/match/{직무}/...`)은 GitHub 저장소
   * 단계를 거치는데 회사 쪽은 그 단계가 없어서, 같은 주소를 쓰면 안 거친
   * 단계가 머리와 "이전" 에 남습니다.
   */
  experienceHref: string;
}) {
  /* 빈 배열이면 경험이 없는 것과 같습니다 — 왜 입력 유무만 보면 안 되는지는
     `useDoneExperience` 주석에 있습니다. 맨 아래 단계 이동 줄
     (`ResultStepNav`)도 같은 값을 봅니다. */
  const done = useDoneExperience(catalog, role);

  if (done.length === 0) {
    return (
      /* 문구는 경험을 넣으면 실제로 일어나는 일만 적습니다.
         전에는 "맞는 회사까지 찾아드립니다" 였는데, 그때는 여기서 경험이
         하는 일이 없어서 다른 화면을 가리킬 수밖에 없었습니다. 지금은
         `/me` 가 이 회사의 제안을 세 칸으로 나눠 주므로, 그 칸 이름을
         그대로 씁니다 — 눌러서 보게 될 것과 같은 말이라야 확인이 됩니다.

         입력을 마치면 `/me` 로 돌아옵니다. 원래 화면으로 돌려보내면 방금
         약속한 것이 어디 있는지 다시 찾아야 합니다. */
      <ButtonLink
        variant="secondary"
        href={experienceHref}
        className="justify-between gap-4 px-4 font-normal"
      >
        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="font-mono text-caption text-accent">$ cat</span>
          <span className="text-body-sm">
            만든 것을 알려주면 이미 한 것과 다음 단계로 나눠 드려요
          </span>
        </span>
        <ArrowRightIcon size={16} className="shrink-0 text-accent" />
      </ButtonLink>
    );
  }

  /* 요약만 남습니다. 전에는 여기에 `내 경험 기준으로 다시 보기` 가 붙어
     있었는데, 카드를 다 읽고 내려온 사람 눈에는 이미 지나간 자리여서 맨 아래
     단계 이동 줄(`ResultStepNav`)로 내렸습니다. 두 곳에 같이 두지 않습니다 —
     같은 곳으로 가는 버튼이 한 화면에 둘이면 어느 쪽이 주인지 흐려집니다. */
  return <ExperienceSummary done={done} editHref={experienceHref} />;
}
