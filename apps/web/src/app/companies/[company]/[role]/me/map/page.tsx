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
import { StepHeader } from "@/components/ui/StepHeader";
import { ButtonLink } from "@/components/ui/Button";
import { StepNav } from "@/components/ui/StepNav";
import { DataSourceNote } from "@/components/ui/DataSourceNote";
import { CommandLine } from "@/components/ui/CommandLine";
import { ArrowLeftIcon } from "@/components/ui/icons";
import { ConnectionMapView } from "./ConnectionMapView";

type Props = { params: Promise<{ company: string; role: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return listCombinations().map(({ company, job }) => ({ company, role: job }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { company, role } = await params;
  const analysis = getAnalysis(company, role);
  if (!analysis) return { title: "연결 지도" };
  return {
    title: `${analysis.company.name} · ${analysis.job.name} — 연결 지도`,
  };
}

/**
 * 이 서비스가 하는 일을 한 화면에 — 회사가 실제로 겪은 문제(근거 글) → 그
 * 문제와 닿는 내 경험 → 그래서 다음에 만들 프로젝트.
 *
 * `/me` 가 "어디쯤이고 다음에 뭘 하나" 를 답한다면, 이 화면은 그 답이 **어디서
 * 나왔는지**를 보여 줍니다. 그래서 `/me` 아래 주소이고, `/me` 에서만 들어옵니다.
 *
 * 처음에는 네 단계를 차례로 엽니다(문제 → 닿는 경험 → 빈 경험 → 프로젝트).
 * 지도를 한 번에 다 펼치면 선이 수십 개라 무엇부터 봐야 할지 모릅니다. 다 열린
 * 뒤에는 노드를 눌러 길을 따라갈 수 있습니다.
 *
 * 경험은 브라우저에만 있어 지도는 클라이언트가 그립니다. 서버는 분석 파일에서
 * 문제 · 프로젝트 · 경험 이름만 넘깁니다.
 */
export default async function ConnectionMapPage({ params }: Props) {
  const { company, role } = await params;
  const analysis = getAnalysis(company, role);
  if (!analysis || !hasContent(analysis)) notFound();

  const catalog = getExperienceCatalog();
  const itemLabels = Object.fromEntries(
    catalog.groups.flatMap((group) =>
      group.items.map((item) => [item.id, item.label]),
    ),
  );
  const projects = [
    ...analysis.suggestions.new.map((s) => ({
      id: s.id,
      title: s.title,
      evidenceIds: s.evidenceIds,
      itemIds: s.coversItemIds,
    })),
    ...analysis.suggestions.deepen.map((s) => ({
      id: s.id,
      title: s.to,
      evidenceIds: s.evidenceIds,
      itemIds: s.fromItemIds,
    })),
  ];
  const evidence = analysis.evidence.map(({ id, title, url, source }) => ({
    id,
    title,
    url,
    source,
  }));
  const meHref = routes.companyResultForMe(company, role);

  return (
    <>
      <StepHeader current={3} role={role} />

      <main className="grow py-12 lg:py-14">
        <PageWidth className="flex flex-col gap-10">
          <div className="flex max-w-3xl flex-col gap-3">
            <CommandLine>
              map {company}/{role} --me
            </CommandLine>
            <h1 className="text-display font-semibold text-balance">
              {analysis.company.name} {analysis.job.name}
            </h1>
            <p className="text-body text-pretty text-ink-soft">
              회사가 실제로 겪은 문제에서 내 경험을 거쳐 다음 프로젝트까지
              이어지는 길이에요.
            </p>
          </div>

          <ConnectionMapView
            companyName={analysis.company.name}
            role={role}
            catalogVersion={catalog.version}
            projects={projects}
            evidence={evidence}
            itemLabels={itemLabels}
            candidateItemIds={roleItemIds(catalog, role)}
            experienceHref={routes.matchRepository(role)}
          />

          <StepNav
            back={
              <ButtonLink variant="secondary" href={meHref}>
                <ArrowLeftIcon size={14} strokeWidth={1.7} />
                프로젝트 목록으로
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
