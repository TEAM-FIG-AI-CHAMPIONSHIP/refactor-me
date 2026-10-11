import type { ReactNode } from "react";
import type { ExperienceCatalog } from "@/types/data";
import { AppHeader } from "@/components/ui/AppHeader";
import { PageWidth } from "@/components/ui/PageWidth";
import { CommandLine } from "@/components/ui/CommandLine";
import { Chip } from "@/components/ui/Chip";
import { ButtonLink } from "@/components/ui/Button";
import { StepNav } from "@/components/ui/StepNav";
import { DataSourceNote } from "@/components/ui/DataSourceNote";
import { ArrowLeftIcon, ArrowRightIcon } from "@/components/ui/icons";
import { dataSource } from "@/lib/data";

/**
 * 두 상세 페이지의 공통 틀. 머리글·제목 블록·하단 이동·출처 줄이 같고, 그
 * 사이 절의 **순서**만 페이지마다 다릅니다(문제는 "내가 만들 것", 사례는
 * "회사가 한 일" 이 먼저).
 *
 * 세로 리듬은 결과 화면과 같습니다 — 제목 블록 안 gap-3, 블록 사이 gap-11.
 */
export function DetailShell({
  companyName,
  jobName,
  command,
  chip,
  heading,
  back,
  next,
  children,
}: {
  companyName: string;
  jobName: string;
  command: string;
  chip?: string;
  heading: ReactNode;
  back: { href: string; label: string };
  next?: { href: string; label: string };
  children: ReactNode;
}) {
  return (
    <>
      <AppHeader
        right={
          <span className="text-body-sm text-ink-soft">
            {companyName} · {jobName}
          </span>
        }
      />
      <main className="grow py-12 lg:py-14">
        <PageWidth className="flex flex-col gap-11">
          <div className="flex max-w-3xl flex-col gap-3">
            <CommandLine>{command}</CommandLine>
            {chip && (
              <div>
                <Chip>{chip}</Chip>
              </div>
            )}
            {heading}
          </div>

          {children}

          <StepNav
            align={next ? "between" : "end"}
            back={
              <ButtonLink variant="secondary" href={back.href}>
                <ArrowLeftIcon size={14} strokeWidth={1.7} />
                {back.label}
              </ButtonLink>
            }
            next={
              next && (
                <ButtonLink variant="secondary" href={next.href}>
                  {next.label}
                  <ArrowRightIcon size={16} />
                </ButtonLink>
              )
            }
          />
        </PageWidth>
      </main>
      <footer className="mt-auto">
        <DataSourceNote source={dataSource()} />
      </footer>
    </>
  );
}

/** 경험 항목 id → 이름. Map 은 서버 경계를 못 넘어 평범한 객체로 만듭니다. */
export function itemLabelsOf(catalog: ExperienceCatalog): Record<string, string> {
  return Object.fromEntries(
    catalog.groups.flatMap((group) =>
      group.items.map((item) => [item.id, item.label]),
    ),
  );
}
