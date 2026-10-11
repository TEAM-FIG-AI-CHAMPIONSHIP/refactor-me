import { Suspense } from "react";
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
import { ArrowLeftIcon, ArrowRightIcon } from "@/components/ui/icons";
import { MyStages } from "./MyStages";

type Props = {
  params: Promise<{ company: string; role: string }>;
  searchParams: Promise<{ from?: string | string[] }>;
};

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
export default async function CompanyResultForMePage({
  params,
  searchParams,
}: Props) {
  const { company, role } = await params;
  const { from } = await searchParams;
  /* 결과 카드만 `?from=match` 를 붙입니다. 회사 페이지·경험 입력에서 온
     사람은 역매칭을 거친 적이 없어서, 뒤로가 그쪽으로 가면 안 됩니다. */
  const fromMatch = from === "match";
  const analysis = getAnalysis(company, role);
  if (!analysis) notFound();

  /* 내용이 없는 조합은 나눌 제안 자체가 없습니다. 원래 화면이 "아직 근거를
     모으는 중" 을 이미 그리므로 그쪽으로 넘깁니다. */
  if (!hasContent(analysis)) notFound();

  const catalog = getExperienceCatalog();
  /* 화면에는 항목 이름을 씁니다. id(`write-tests`)를 그대로 내보이면 무엇을
     더 해야 하는지 읽을 수 없습니다. Map 은 서버 경계를 못 넘어 평범한
     객체로 만듭니다. */
  const total =
    analysis.suggestions.new.length + analysis.suggestions.deepen.length;
  const itemById = new Map(
    catalog.groups.flatMap((group) => group.items).map((item) => [item.id, item]),
  );
  const roleItems = roleItemIds(catalog, role).flatMap(
    (id) => itemById.get(id) ?? [],
  );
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
            {/* 무내용 문장을 두지 않습니다. 전에는 "고른 경험을 기준으로
                다시 봤어요" 였는데, 화면이 방금 무슨 일을 했는지는 한 글자도
                없었습니다. 숫자는 클라이언트만 알 수 있어(경험이 브라우저에만
                있습니다) `MyStages` 안의 `SectionHead` 가 칸마다 맡고, 여기는
                이 화면이 무엇인지만 적습니다.

                #180 의 "세 칸 위 분포 막대" 는 일부러 안 만들었습니다. 재설계로
                칸마다 세는 단위가 갈렸습니다 — `fit` 은 제안을, `step`·`far` 는
                경험을 셉니다(`SectionHead` 의 `unit`). 단위가 다른 셋을 한
                막대에 그리면 길이가 비교되는 것처럼 보여서 거짓 그림이
                됩니다. 개수는 칸마다 숫자로 적습니다. */}
            <p className="text-body text-pretty text-ink-soft">
              {analysis.company.name} {analysis.job.name} 직무에 맞는 프로젝트를{" "}
              {total}개 제안할게요. 고른 경험에 따라 순서대로 놨어요.
            </p>
          </div>

          {/* `MyStages` 가 담은 것을 주소(`?picked=`)에 싣습니다. 정적으로
              구운 경로에서 `useSearchParams()` 를 쓰면 가장 가까운 `Suspense`
              경계까지가 클라이언트에서 그려지므로 여기서 경계를 답니다. 위
              제목 블록은 그대로 서버가 구워 보냅니다.

              fallback 은 경험이 없을 때의 화면과 같은 높이를 노려 둡니다 —
              어차피 경험이 브라우저에만 있어 서버가 그릴 수 있는 내용이
              없습니다. */}
          <Suspense fallback={<div className="min-h-64" />}>
            <MyStages
              analysis={analysis}
              catalogVersion={catalog.version}
              /* 담은 것을 주소에서 되읽을 때 쓰는 데이터 판입니다. 재생성 뒤에
                 옛 주소를 열면 담아 둔 것이 왜 비는지 화면이 말해 줍니다 —
                 `roadmap-picks.ts` 에 적었습니다.

                 **초까지** 싣습니다. 분까지만 쓰면 같은 분 안에 두 번 만든
                 데이터가 같은 판이 되어, id 는 바뀌었는데 가드가 안 걸립니다. */
              dataVersion={analysis.generatedAt.replace(/\D/g, "").slice(0, 14)}
              itemLabels={itemLabels}
              experienceHref={routes.companyExperience(company, role)}
              /* 묶음 이름으로 쓸 수 있는 범위입니다. 이 직무에서 고를 수 있는
                 항목만 넘깁니다 — 다른 직무 항목을 권하면 경험 입력 화면에서
                 찾을 수조차 없는 것을 가리킵니다. */
              candidateItemIds={roleItemIds(catalog, role)}
              resultHref={routes.companyResult(company, role)}
              roleItems={roleItems}
              selfHref={routes.companyResultForMe(company, role)}
            />
          </Suspense>

          <StepNav
            back={
              fromMatch ? (
                <ButtonLink
                  variant="secondary"
                  href={routes.matchResult(role)}
                >
                  <ArrowLeftIcon size={14} strokeWidth={1.7} />
                  다른 회사 보기
                </ButtonLink>
              ) : (
                <ButtonLink
                  variant="secondary"
                  href={routes.companyResult(company, role)}
                >
                  <ArrowLeftIcon size={14} strokeWidth={1.7} />
                  전체 제안 보기
                </ButtonLink>
              )
            }
            next={
              fromMatch ? (
                <ButtonLink
                  variant="secondary"
                  href={routes.companyResult(company, role)}
                >
                  전체 제안 보기
                  <ArrowRightIcon size={16} />
                </ButtonLink>
              ) : undefined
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
