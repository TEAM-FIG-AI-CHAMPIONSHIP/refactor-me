"use client";

import type { AlreadyDone } from "@/lib/personalize";
import { clearExperience } from "@/lib/experience-store";
import { Button, ButtonLink } from "@/components/ui/Button";
import { PencilIcon, TrashIcon } from "@/components/ui/icons";
import { Chip } from "@/components/ui/Chip";
import { GithubMark } from "@/components/ui/GithubMark";
import { parseGithubUrl, shortRepositoryNames } from "@/lib/repo-keywords";

/**
 * 사용자가 고른 경험을 되읽어 주고, 고치거나 지울 수 있게 하는 절.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 두 화면이 같은 것을 서로 다르게 그리고 있었습니다.
 *
 *   역매칭 결과 `이미 한 것` (h2) + 입력 고치기 / 입력 지우기 · 밑줄 그은 절
 *   회사 결과   `$ 내 경험 4개`   + 고치기 / 지우기          · 파인 칸
 *
 * 같은 값을 보여 주고 같은 일을 하는데 이름도, 버튼 글자도, 생김새도
 * 달랐습니다. 화면을 오가는 사람은 이 둘이 같은 것인지 한 번 더 확인해야
 * 했습니다.
 *
 * **역매칭 결과 화면의 모양을 기준으로 맞췄습니다.** 파인 칸은 이 값을
 * 곁다리처럼 보이게 하는데, 실제로는 아래에 무엇이 보일지를 정하는 조건이라
 * 그만한 자리를 줘야 합니다. 밑줄 그은 절은 아래 내용과 같은 층에 서면서도
 * 카드가 아니라 선 하나라 제안·회사 카드와 무게를 다투지 않습니다.
 *
 * 이름은 `내 경험` 입니다. "이미 한 것" 보다 무엇을 가리키는지 분명하고,
 * 회사 결과 화면이 이미 쓰던 말입니다.
 * ─────────────────────────────────────────────────────────────────────────
 *
 * 역매칭 결과와 `/me` 가 같이 씁니다. 둘 다 이 경험을 기준으로 나눈 화면이라,
 * 무엇을 기준으로 했는지를 같은 자리 · 같은 모양으로 먼저 보여 줍니다.
 *
 * 고치기와 지우기를 둘 다 `ButtonLink`/`Button` 으로 둡니다. 전에는 한쪽이
 * 맨 링크라 누를 수 있는 넓이가 서로 달랐습니다.
 *
 * 둘 다 글자 없이 아이콘(연필 · 휴지통)만 떠 있고, 마우스를 올리면 연한
 * 바탕이 깔립니다(`iconSmall`). 머리 줄에 제목 · 설명 · 버튼 글자가 다
 * 글자라 화면이 글자로 빽빽했습니다. 테두리 있는 44px 정사각형 둘이나, 둘을
 * 테두리 하나로 묶은 모양은 머리 줄 옆에서 무거웠습니다.
 * 무엇을 하는지는 `aria-label` 로 알리고, 마우스를 올리면 `title` 로도
 * 보입니다.
 */
export function ExperienceSummary({
  done,
  editHref,
  onEdit,
}: {
  done: AlreadyDone[];
  editHref: string;
  /**
   * 고치러 가기 직전에 부릅니다. `/me` 는 여기서 돌아올 곳(`beginMatchFlow`)을
   * 적어, 경험을 고친 뒤 보던 회사 화면으로 돌아오게 합니다.
   */
  onEdit?: () => void;
}) {
  /* 고른 경험과 넣은 저장소를 따로 그립니다. 전에는 저장소 주소도 같은
     강조색 칩으로 경험 칩 뒤에 붙어 있었는데, 저장소는 고른 것이 아니고
     회사를 나누는 데 쓰이지도 않았습니다. 주소 전체라 칩이 길어 경험보다 눈에 더 띄기도 했습니다. */
  const items = done.filter((entry) => entry.kind === "item");
  const repositories = done
    .filter((entry) => entry.kind === "repository")
    .map((entry) => entry.label);
  const names = shortRepositoryNames(repositories);

  return (
    <section className="flex flex-col gap-3.5">
      {/* 제목 옆 설명 줄은 두지 않습니다. 전에는 "이 경험으로 아래 회사를
          나눠요" 가 있었는데, 무엇을 어떻게 나누는지 알 수 없었고 페이지
          머리 설명과 하는 일이 겹쳤습니다. */}
      <div className="flex items-center justify-between gap-3 border-b border-line-strong pb-2.5">
        <h2 className="text-h2 font-semibold">내 경험</h2>

        {/* 두 버튼 사이를 8px 띄웁니다. 4px 였을 때는 휴대폰에서 연필을 누르려다
            휴지통을 누르기 쉬웠습니다(#312 리뷰). */}
        <div className="-mr-2 flex shrink-0 items-center gap-2">
          <ButtonLink
            variant="ghost"
            shape="iconSmall"
            href={editHref}
            onClick={onEdit}
            aria-label="경험 고치기"
            title="고치기"
          >
            <PencilIcon size={16} />
          </ButtonLink>
          <Button
            variant="ghost"
            shape="iconSmall"
            onClick={() => {
              /* 지우면 고른 경험과 넣은 저장소를 다시 입력해야 해서 한 번
                 묻습니다. 되돌리기는 두지 않았습니다 — 기본 확인 창이 가장
                 단순하고, 지울 일이 드뭅니다. */
              if (window.confirm("고른 경험과 넣은 저장소를 지울까요?")) {
                clearExperience();
              }
            }}
            aria-label="경험 지우기"
            title="지우기"
          >
            <TrashIcon size={16} />
          </Button>
        </div>
      </div>

      {items.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {items.map((item) => (
            <li key={`${item.origin}-${item.label}`}>
              {/* 사용자가 고른 것이라 강조색입니다 — 디자인 시스템이 강조색을
                "지금 켜져 있는 것" 에 쓰기로 한 바로 그 경우입니다. */}
              <Chip tone="selected" className="font-normal">
                {item.label}
              </Chip>
            </li>
          ))}
        </ul>
      )}

      {/* 저장소는 칩이 아니라 출처처럼 적습니다 — 저장소 화면의 카드와 같은
          마크 · 이름 모양입니다. 누르면 그 저장소가 새 창으로 열립니다. */}
      {repositories.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-caption text-ink-soft">
          <span>살펴본 저장소</span>
          <ul className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
            {repositories.map((url, index) => {
              const parts = parseGithubUrl(url);
              const name = names.get(url) ?? url;
              return (
                <li key={url} className="flex items-center gap-1.5">
                  {index > 0 && <span aria-hidden="true">·</span>}
                  <GithubMark size={12} />
                  {parts ? (
                    <a
                      href={`https://github.com/${parts.owner}/${parts.repo}`}
                      target="_blank"
                      rel="noreferrer"
                      className="font-mono break-all underline decoration-line-strong underline-offset-2 hover:text-ink"
                    >
                      {name}
                    </a>
                  ) : (
                    <span className="font-mono break-all">{name}</span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
