import type { ReactNode } from "react";
import Link from "next/link";
import type { ExperienceCatalog } from "@/types/data";
import { AppHeader } from "@/components/ui/AppHeader";
import { PageWidth } from "@/components/ui/PageWidth";
import { Chip } from "@/components/ui/Chip";
import { ButtonLink } from "@/components/ui/Button";
import { StepNav } from "@/components/ui/StepNav";
import { DataSourceNote } from "@/components/ui/DataSourceNote";
import { ArrowLeftIcon, ArrowRightIcon } from "@/components/ui/icons";
import { dataSource } from "@/lib/data";

/**
 * 두 상세 페이지의 공통 틀.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 처음에는 절 여섯 개를 제목·밑줄 한 모양으로 왼쪽 좁은 열에 늘어놓았습니다.
 * 카드에서 넘어왔는데 카드보다 덜 정리돼 보였고, 새로 보여 주는 것(설명 전문,
 * 필요한 경험)이 다른 절과 같은 무게라 묻혔습니다. 오른쪽 절반은 비어
 * 있었습니다.
 *
 * 그래서 읽는 순서대로 무게를 나눕니다.
 *
 *   머리   종류 배지 · 제목 · 설명(리드 문단) — "이게 뭔지"
 *   본문   할 일 카드 — 이 화면에서 실제로 손을 움직이는 곳
 *   옆     필요한 경험 · 회사 글 · 이슈 — 할 일을 보며 곁눈질하는 것
 *
 * 옆 칸은 스크롤해도 따라옵니다. 할 일이 길어져도 "내가 이걸 할 수 있나"
 * 와 "어디서 온 건가" 가 화면 밖으로 나가지 않습니다. 좁은 화면에서는 본문
 * 아래로 쌓입니다.
 *
 * 맨 위 `$ refactor problem sg-…` 줄은 뺐습니다. 해시 id 는 사람에게 아무
 * 뜻이 없고, 대신 이 화면이 문제인지 사례인지가 어디에도 없었습니다.
 * ─────────────────────────────────────────────────────────────────────────
 */
export function DetailShell({
  companyName,
  jobName,
  kindLabel,
  chip,
  heading,
  lead,
  feature,
  aside,
  back,
  next,
  children,
}: {
  companyName: string;
  jobName: string;
  /** "직접 풀어볼 문제" · "따라 해 볼 사례". 결과 화면 묶음 제목과 같은 말. */
  kindLabel: string;
  chip?: string;
  heading: ReactNode;
  /** 제목 바로 아래 설명. 카드에 없던 `body` 라 가장 먼저 읽혀야 합니다. */
  lead: string;
  /** 머리와 본문 사이에 한 장 크게 둘 것. 사례 페이지의 "회사가 실제로 한 일". */
  feature?: ReactNode;
  aside: ReactNode;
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
      <main className="grow py-10 lg:py-12">
        <PageWidth className="flex flex-col gap-8">
          <div className="flex max-w-3xl flex-col gap-4">
            <Link
              href={back.href}
              className="inline-flex items-center gap-1.5 self-start text-body-sm text-ink-soft no-underline hover:text-ink hover:no-underline"
            >
              <ArrowLeftIcon size={14} strokeWidth={1.7} />
              {companyName} · {jobName} {back.label}
            </Link>
            <div className="flex flex-wrap items-center gap-2">
              <Chip tone="accent">{kindLabel}</Chip>
              {chip && <Chip>{chip}</Chip>}
            </div>
            {heading}
            <p className="text-body text-pretty break-keep text-ink-soft">
              {lead}
            </p>
          </div>

          {feature}

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
            <div className="flex min-w-0 flex-col gap-4">{children}</div>
            <aside className="lg:sticky lg:top-6">{aside}</aside>
          </div>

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
