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
  findDeepen,
  firstNewInDomain,
  nextInDomain,
  readDetailQuery,
} from "@/lib/suggestion-detail";
import { DetailShell, itemLabelsOf } from "@/components/detail/DetailShell";
import { DetailSection } from "@/components/detail/DetailSection";
import { EvidenceList } from "@/components/detail/EvidenceList";
import { PrereqExperience } from "@/components/detail/PrereqExperience";
import { StepList } from "@/components/result/StepList";
import { SuggestionIssue } from "@/components/result/SuggestionCards";

type Props = {
  params: Promise<{ company: string; role: string; id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/* `dynamicParams` 를 끄지 않는 이유는 문제 페이지와 같습니다 — 사라진 id 가
   이 폴더의 `not-found` 로 와야 돌아갈 링크가 있습니다. */
export function generateStaticParams() {
  return detailParams(listCombinations(), getAnalysis, "deepen");
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { company, role, id } = await params;
  const analysis = getAnalysis(company, role);
  const suggestion = analysis && findDeepen(analysis, id);
  if (!analysis || !suggestion) return { title: "따라 해 볼 사례" };
  return { title: `${suggestion.to} · ${analysis.company.name}` };
}

export default async function CasePage({ params, searchParams }: Props) {
  const { company, role, id } = await params;
  const query = readDetailQuery(await searchParams);
  const analysis = getAnalysis(company, role);
  if (!analysis) notFound();
  const suggestion = findDeepen(analysis, id);
  if (!suggestion) notFound();

  const catalog = getExperienceCatalog();
  const links = blogEvidence(analysis, suggestion.evidenceIds);
  const domain = analysis.domains.find((d) => d.id === suggestion.domainId);
  const nextId = nextInDomain(analysis, "deepen", id);
  const starter = firstNewInDomain(analysis, suggestion.domainId);
  const evidence = Object.fromEntries(analysis.evidence.map((e) => [e.id, e]));
  const carry = carryQuery(query);

  return (
    <DetailShell
      companyName={analysis.company.name}
      jobName={analysis.job.name}
      command={`refactor case ${id}`}
      chip={domain?.label}
      heading={
        /* 카드의 `FromTo` 와 같은 위계입니다 — "…해 봤다면" 은 작게, 그다음
           어디까지 갈지가 제목입니다. */
        <div className="flex flex-col gap-1">
          <p className="text-body text-ink-muted">{suggestion.from}</p>
          <h1 className="text-display font-semibold text-balance">
            {suggestion.to}
          </h1>
        </div>
      }
      back={detailBack(company, role, query)}
      next={
        nextId
          ? {
              href: `${routes.companyCase(company, role, nextId)}${carry}`,
              label: "같은 영역 다른 사례",
            }
          : undefined
      }
    >
      {/* 사례는 회사가 한 일을 따라가는 것이라 근거 글이 맨 위입니다. 원문을
          먼저 읽어야 아래 단계가 무엇을 재현하는지 보입니다. */}
      {links.length > 0 && (
        <DetailSection
          title="회사가 실제로 한 일"
          caption="원문을 먼저 읽고 아래를 따라 해 보세요"
        >
          <EvidenceList items={links} />
        </DetailSection>
      )}

      <DetailSection title="왜 해 보나">
        <p className="text-body text-pretty break-keep text-ink-soft">
          {suggestion.body}
        </p>
      </DetailSection>

      <DetailSection title="출발점">
        <PrereqExperience
          itemIds={suggestion.fromItemIds}
          itemLabels={itemLabelsOf(catalog)}
          catalogVersion={catalog.version}
          experienceHref={routes.companyExperience(company, role)}
          fallback={
            starter
              ? {
                  title: starter.title,
                  href: `${routes.companyProblem(company, role, starter.id)}${carry}`,
                }
              : undefined
          }
        />
      </DetailSection>

      <DetailSection
        title="따라 하기"
        caption="체크하면 전체 제안 화면의 체크리스트에 담겨요"
      >
        <StepList
          scope={scopeOf(company, role)}
          id={suggestion.id}
          title={suggestion.to}
          steps={suggestion.steps}
        />
      </DetailSection>

      <div className="max-w-3xl">
        <SuggestionIssue
          title={suggestion.to}
          from={suggestion.from}
          steps={suggestion.steps}
          evidenceIds={suggestion.evidenceIds}
          evidence={evidence}
          source={{
            companyName: analysis.company.name,
            jobName: analysis.job.name,
            url: routes.companyCase(company, role, id),
          }}
          catalogVersion={catalog.version}
        />
      </div>
    </DetailShell>
  );
}
