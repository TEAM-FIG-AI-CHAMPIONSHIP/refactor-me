import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getAnalysis, getExperienceCatalog, listCombinations } from "@/lib/data";
import { routes } from "@/lib/routes";
import { scopeOf } from "@/lib/picks-scope";
import {
  blogEvidence,
  carryQuery,
  detailBack,
  detailParams,
  findNew,
  nextInDomain,
  readDetailQuery,
} from "@/lib/suggestion-detail";
import { DetailShell, itemLabelsOf } from "@/components/detail/DetailShell";
import {
  AsideBlock,
  DetailAside,
  DetailSection,
} from "@/components/detail/DetailSection";
import { EvidenceList } from "@/components/detail/EvidenceList";
import { PrereqExperience } from "@/components/detail/PrereqExperience";
import { StepList } from "@/components/result/StepList";
import { SuggestionIssue } from "@/components/result/SuggestionCards";

type Props = {
  params: Promise<{ company: string; role: string; id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/* `dynamicParams` 를 끄지 않습니다. 끄면 재생성으로 사라진 id 가 이 폴더의
   `not-found` 가 아니라 앱 기본 404 로 가서, 그 회사 결과로 돌아갈 링크가
   없어집니다. 모르는 id 는 아래 `notFound()` 가 받습니다. */
export function generateStaticParams() {
  return detailParams(listCombinations(), getAnalysis, "new");
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { company, role, id } = await params;
  const analysis = getAnalysis(company, role);
  const suggestion = analysis && findNew(analysis, id);
  if (!analysis || !suggestion) return { title: "직접 풀어볼 문제" };
  return { title: `${suggestion.title} · ${analysis.company.name}` };
}

export default async function ProblemPage({ params, searchParams }: Props) {
  const { company, role, id } = await params;
  const query = readDetailQuery(await searchParams);
  const analysis = getAnalysis(company, role);
  if (!analysis) notFound();
  const suggestion = findNew(analysis, id);
  if (!suggestion) notFound();

  const catalog = getExperienceCatalog();
  const links = blogEvidence(analysis, suggestion.evidenceIds);
  const domain = analysis.domains.find((d) => d.id === suggestion.domainId);
  const nextId = nextInDomain(analysis, "new", id);
  const evidence = Object.fromEntries(analysis.evidence.map((e) => [e.id, e]));

  return (
    <DetailShell
      companyName={analysis.company.name}
      jobName={analysis.job.name}
      kindLabel="직접 풀어볼 문제"
      chip={domain?.label}
      heading={
        <h1 className="text-display font-semibold text-balance">
          {suggestion.title}
        </h1>
      }
      lead={suggestion.body}
      back={detailBack(company, role, query)}
      next={
        nextId
          ? {
              href: `${routes.companyProblem(company, role, nextId)}${carryQuery(query)}`,
              label: "같은 영역 다른 문제",
            }
          : undefined
      }
      aside={
        <DetailAside>
          <AsideBlock title="시작하려면 필요한 경험">
            <PrereqExperience
              itemIds={suggestion.coversItemIds}
              itemLabels={itemLabelsOf(catalog)}
              catalogVersion={catalog.version}
              experienceHref={routes.companyExperience(company, role)}
            />
          </AsideBlock>
          {links.length > 0 && (
            <AsideBlock title="이 문제가 나온 회사 글">
              <EvidenceList items={links} />
            </AsideBlock>
          )}
          <AsideBlock>
            <SuggestionIssue
              title={suggestion.title}
              steps={suggestion.steps}
              evidenceIds={suggestion.evidenceIds}
              evidence={evidence}
              source={{
                companyName: analysis.company.name,
                jobName: analysis.job.name,
                url: routes.companyProblem(company, role, id),
              }}
              catalogVersion={catalog.version}
            />
          </AsideBlock>
        </DetailAside>
      }
    >
      <DetailSection
        title="해볼 것"
        caption="체크하면 전체 제안 화면의 체크리스트에 담겨요"
      >
        <StepList
          scope={scopeOf(company, role)}
          id={suggestion.id}
          title={suggestion.title}
          steps={suggestion.steps}
        />
      </DetailSection>
    </DetailShell>
  );
}
