"use client";

import type { ExperienceCatalog } from "@/types/data";
import { describeExperience } from "@/lib/personalize";
import { useExperience } from "@/lib/experience-store";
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
  meHref,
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
  /** 고른 경험으로 제안을 세 칸에 나눠 보는 화면. */
  meHref: string;
}) {
  const input = useExperience(catalog.version);

  /* 고른 항목이 하나도 없으면 입력이 없는 것과 같습니다. 타입이 밝혀 둔 대로
     `itemIds` 는 빈 배열일 수 있고(최소 개수를 강제하지 않습니다), 그때
     요약을 그리면 칩 한 장 없는 빈 절이 제목과 버튼만 달고 남습니다.
     실제로 카탈로그 버전이 올라간 뒤 그 상태가 만들어집니다 — 옛 입력이
     버려진 채로 화면을 한 번 만지면 빈 배열이 저장됩니다. */
  const done = input ? describeExperience(input, catalog, role) : [];

  if (!input || done.length === 0) {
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

  return (
    <div className="flex flex-col gap-3.5">
      <ExperienceSummary
        done={done}
        editHref={experienceHref}
        /* 이 화면에서 고른 경험이 하는 일은 아래 버튼 하나입니다. 전에는
           "겹치는 제안에 ✓ 표시가 붙어요" 라고 적었는데, 그 배지는 카드 단위라
           정확도가 낮아 세 칸으로 나누는 `/me` 로 대체했습니다. 약한 표시와
           강한 화면을 한 자리에서 같이 권하면 무엇을 믿을지 흐려집니다. */
      />
      {/* 경험을 넣은 사람에게만 보입니다. 넣기 전에는 나눌 기준이 없어서
          눌러 봐야 빈 화면입니다. */}
      <ButtonLink variant="secondary" href={meHref} className="self-start">
        내 경험 기준으로 다시 보기
        <ArrowRightIcon size={16} />
      </ButtonLink>
    </div>
  );
}
