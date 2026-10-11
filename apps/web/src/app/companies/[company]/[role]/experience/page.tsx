import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  getAnalysis,
  getExperienceCatalog,
  hasContent,
  listCombinations,
} from "@/lib/data";
import { routes } from "@/lib/routes";
import { PageWidth } from "@/components/ui/PageWidth";
import { AppHeader } from "@/components/ui/AppHeader";
import { CommandLine } from "@/components/ui/CommandLine";
import { ExperienceForm } from "@/components/experience/ExperienceForm";
import { suggestionItemIdsOf } from "@/lib/follow-up";

type Props = { params: Promise<{ company: string; role: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return listCombinations().map(({ company, job }) => ({ company, role: job }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { company, role } = await params;
  const analysis = getAnalysis(company, role);
  if (!analysis) return { title: "경험 입력" };
  return { title: `경험 입력 — ${analysis.company.name} · ${analysis.job.name}` };
}

/**
 * 회사 흐름의 경험 입력.
 *
 * 폼은 역매칭 흐름과 같은 `ExperienceForm` 입니다. 주소를 나눈 것은 두 흐름의
 * 단계가 다르기 때문입니다.
 *
 *   역매칭    직무 고르기 → GitHub 저장소 → 경험 → 맞는 회사
 *   회사 선택  회사·직무 → 결과 → 경험 → 개인화
 *
 * 회사 쪽에는 GitHub 단계가 없어서, 역매칭 흐름의 `StepHeader`(3단계)와
 * "이전 → GitHub" 를 그대로 쓰면 안 거친 단계를 가리키게 됩니다. 그래서
 * 머리는 회사 화면과 같은 모양으로 두고, 오갈 곳은 URL 에서 바로 만듭니다 —
 * 세션에 복귀 주소를 적어 둘 이유가 없습니다.
 */
export default async function CompanyExperiencePage({ params }: Props) {
  const { company, role } = await params;
  const analysis = getAnalysis(company, role);
  if (!analysis) notFound();
  /* 나눌 제안이 없는 조합은 경험을 받아도 보여줄 것이 없습니다. */
  if (!hasContent(analysis)) notFound();

  const catalog = getExperienceCatalog();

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
            <CommandLine>cat ./my-experience</CommandLine>
            <h1 className="text-display font-semibold text-balance">
              무엇을 만들어 봤나요?
            </h1>
            <p className="text-body text-pretty text-ink-soft">
              고른 것을 기준으로 {analysis.company.name} {analysis.job.name}{" "}
              제안을 이미 한 것과 다음 단계로 나눠 드려요
            </p>
          </div>

          <ExperienceForm
            catalog={catalog}
            role={role}
            backHref={routes.companyResult(company, role)}
            backLabel="회사 결과"
            doneHref={routes.companyResultForMe(company, role)}
            doneLabel="내 경험 기준으로 보기"
            suggestionItemIds={suggestionItemIdsOf([analysis])}
          />
        </PageWidth>
      </main>
    </>
  );
}
