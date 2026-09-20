"use client";

import type { ExperienceCatalog } from "@/types/data";
import { routes } from "@/lib/routes";
import { useDoneExperience } from "@/lib/experience-done";
import { ArrowLeftIcon, ArrowRightIcon } from "@/components/ui/icons";
import { ButtonLink } from "@/components/ui/Button";
import { StepNav } from "@/components/ui/StepNav";

/**
 * 회사 결과 화면 맨 아래 단계 이동 줄.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 전에는 여기에 `회사 선택` 하나만 있었습니다. 카드를 끝까지 읽고 내려온
 * 사람이 다음에 할 수 있는 일이 **되돌아가기뿐**이었습니다. `/me` 로 가는
 * 버튼은 화면 위쪽 `ExperiencePanel` 안에 있어서, 스크롤해 내려온 눈에는 이미
 * 지나간 자리였습니다.
 *
 * `StepNav` 은 여섯 화면이 단계 이동을 두는 자리이고 `/me` 로 가는 것도 단계
 * 이동이라, 그 버튼을 여기로 내렸습니다. **경험 입력은 위에 그대로 둡니다** —
 * `ExperiencePanel` 이 적어 둔 "일곱 장을 읽고 나서야 권하면 이미 늦다" 는
 * 입력에 대한 이야기고, 여기 내려온 것은 입력이 아니라 그 결과를 보러 가는
 * 링크입니다.
 *
 * 왜 서버 페이지가 직접 못 그리나 — 이 버튼은 **경험을 넣은 사람에게만**
 * 보입니다(넣기 전에는 나눌 기준이 없어 눌러 봐야 빈 화면입니다). 경험은
 * 브라우저에만 있어서 판단이 클라이언트에서 나야 합니다.
 *
 * 경험이 없을 때는 `align` 을 `end` 로 되돌립니다. `between` 으로 두면
 * `회사 선택` 이 왼쪽 끝에 혼자 남는데, 그건 `StepNav` 주석이 없앤 모양
 * 입니다. 첫 방문은 대부분 이 경우라 기본이 그쪽이어야 합니다.
 * ─────────────────────────────────────────────────────────────────────────
 */
export function ResultStepNav({
  catalog,
  role,
  company,
}: {
  catalog: ExperienceCatalog;
  role: string;
  company: string;
}) {
  const done = useDoneExperience(catalog, role);
  const hasExperience = done.length > 0;

  return (
    <StepNav
      align={hasExperience ? "between" : "end"}
      back={
        <ButtonLink variant="secondary" href={routes.companies}>
          <ArrowLeftIcon size={14} strokeWidth={1.7} />
          회사 선택
        </ButtonLink>
      }
      next={
        hasExperience ? (
          <ButtonLink
            variant="secondary"
            href={routes.companyResultForMe(company, role)}
          >
            내 경험 기준으로 다시 보기
            <ArrowRightIcon size={16} />
          </ButtonLink>
        ) : undefined
      }
    />
  );
}
