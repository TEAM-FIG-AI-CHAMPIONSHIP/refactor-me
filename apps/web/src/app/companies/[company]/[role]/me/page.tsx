import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  getAnalysis,
  getExperienceCatalog,
  hasContent,
  listCombinations,
  dataSource,
} from "@/lib/data";
import { roleItemIds } from "@/lib/personalize";
import { routes } from "@/lib/routes";
import { PageWidth } from "@/components/ui/PageWidth";
import { AppHeader } from "@/components/ui/AppHeader";
import { CommandLine } from "@/components/ui/CommandLine";
import { ButtonLink } from "@/components/ui/Button";
import { StepNav } from "@/components/ui/StepNav";
import { DataSourceNote } from "@/components/ui/DataSourceNote";
import { ArrowLeftIcon } from "@/components/ui/icons";
import { MyStages } from "./MyStages";

type Props = { params: Promise<{ company: string; role: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return listCombinations().map(({ company, job }) => ({ company, role: job }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { company, role } = await params;
  const analysis = getAnalysis(company, role);
  if (!analysis) return { title: "내 경험 기준" };
  return {
    title: `${analysis.company.name} · ${analysis.job.name} — 내 경험 기준`,
  };
}

/**
 * 같은 회사×직무를 고른 경험 기준으로 다시 본 화면.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 왜 `/companies/{회사}/{직무}` 안에서 모드를 바꾸지 않고 주소를 나눴나
 *
 * 경험은 브라우저에만 있고 서버는 모릅니다(`experience-store.ts` 의
 * `getServerSnapshot` 이 늘 `null`). 그래서 한 주소에서 모드를 바꾸면 서버가
 * 구운 제안 카드 아홉 장이 먼저 보이고, 하이드레이션이 끝나는 순간 세 칸으로
 * 통째로 갈아 끼워집니다 — 경험을 넣은 사람은 들어올 때마다 그 교체를 봅니다.
 * 주소를 나누면 처음부터 세 칸 그릇이 그려져 있고 안이 채워지기만 합니다.
 *
 * 그리고 원래 목록으로 돌아갈 길이 남습니다. 모드를 바꾸는 방식이면 경험을
 * 지워야만 전체 제안을 다시 볼 수 있습니다.
 * ─────────────────────────────────────────────────────────────────────────
 *
 * 경험이 없을 때 입력 화면으로 바로 보내지 않습니다. 링크를 받고 처음 온
 * 사람이 이 화면이 무엇인지 보고 나서 정할 수 있어야 합니다.
 */
export default async function CompanyResultForMePage({ params }: Props) {
  const { company, role } = await params;
  const analysis = getAnalysis(company, role);
  if (!analysis) notFound();

  /* 내용이 없는 조합은 나눌 제안 자체가 없습니다. 원래 화면이 "아직 근거를
     모으는 중" 을 이미 그리므로 그쪽으로 넘깁니다. */
  if (!hasContent(analysis)) notFound();

  const catalog = getExperienceCatalog();
  /* 화면에는 항목 이름을 씁니다. id(`write-tests`)를 그대로 내보이면 무엇을
     더 해야 하는지 읽을 수 없습니다. Map 은 서버 경계를 못 넘어 평범한
     객체로 만듭니다. */
  const itemLabels = Object.fromEntries(
    catalog.groups.flatMap((group) =>
      group.items.map((item) => [item.id, item.label]),
    ),
  );

  return (
    <>
      <AppHeader
        right={
          <span className="text-body-sm text-ink-soft">
            {analysis.company.name} · {analysis.job.name}
          </span>
        }
      />

      <main className="grow py-12 lg:py-14">
        <PageWidth className="flex flex-col gap-11">
          <div className="flex max-w-3xl flex-col gap-3">
            <CommandLine>
              analyze {company}/{role} --me
            </CommandLine>
            <h1 className="text-display font-semibold text-balance">
              {analysis.company.name} {analysis.job.name}
            </h1>
            <p className="text-body text-pretty text-ink-soft">
              고른 경험을 기준으로 다시 봤어요.
            </p>
          </div>

          <MyStages
            analysis={analysis}
            catalogVersion={catalog.version}
            itemLabels={itemLabels}
            experienceHref={routes.companyExperience(company, role)}
            /* 빈 `이미 한 것` 칸이 무엇을 권할지 고르는 범위입니다. 이 직무에서
               고를 수 있는 항목만 넘깁니다 — 다른 직무 항목을 권하면 경험 입력
               화면에서 찾을 수조차 없는 것을 가리킵니다. */
            candidateItemIds={roleItemIds(catalog, role)}
          />

          <StepNav
            back={
              <ButtonLink
                variant="secondary"
                href={routes.companyResult(company, role)}
              >
                <ArrowLeftIcon size={14} strokeWidth={1.7} />
                전체 제안 보기
              </ButtonLink>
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
