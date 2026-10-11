"use client";

import { usePathname } from "next/navigation";
import { resultPathOf } from "@/lib/suggestion-detail";
import { routes } from "@/lib/routes";
import { ButtonLink } from "@/components/ui/Button";
import { Empty } from "@/components/ui/state/Empty";
import { PageWidth } from "@/components/ui/PageWidth";
import { AppHeader } from "@/components/ui/AppHeader";

/**
 * 상세 페이지 404. 제안이 다시 만들어지면 옛 id 는 사라집니다(내용 해시라
 * 다른 제안을 가리키지는 않습니다). 링크를 받아 온 사람이 그 회사 결과로
 * 돌아갈 수 있어야 합니다. `not-found` 는 params 를 못 받아 주소창에서 찾습니다.
 */
export function DetailNotFound() {
  const back = resultPathOf(usePathname() ?? "") ?? routes.companies;
  return (
    <>
      <AppHeader />
      <main className="grow py-12 lg:py-14">
        <PageWidth className="flex max-w-3xl flex-col gap-4">
          <Empty
            title="이 프로젝트를 찾을 수 없어요"
            description="제안이 새로 만들어지면서 주소가 바뀌었을 수 있어요. 이 회사의 전체 제안에서 다시 골라 주세요."
          />
          <ButtonLink href={back} className="self-start">
            전체 제안 보기
          </ButtonLink>
        </PageWidth>
      </main>
    </>
  );
}
