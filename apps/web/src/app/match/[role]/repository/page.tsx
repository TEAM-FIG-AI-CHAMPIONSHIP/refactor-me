import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getExperienceCatalog, listRoles } from "@/lib/data";
import { RepositoryForm } from "@/components/experience/RepositoryForm";
import { StepHeader } from "@/components/ui/StepHeader";
import { CommandLine } from "@/components/ui/CommandLine";
import { PageWidth } from "@/components/ui/PageWidth";

type Props = { params: Promise<{ role: string }> };

export const metadata: Metadata = { title: "GitHub 저장소 선택" };

export default async function MatchRepositoryPage({ params }: Props) {
  const { role } = await params;
  const job = listRoles().find((candidate) => candidate.slug === role);
  if (!job) notFound();

  const catalog = getExperienceCatalog();

  return (
    <>
      <StepHeader current={2} role={role} />

      <main className="grow py-12 lg:py-14">
        <PageWidth className="flex flex-col gap-11">
          <div className="flex max-w-3xl flex-col gap-3">
            <CommandLine>github-scan --role {role}</CommandLine>
            <h1 className="text-display font-semibold text-pretty">
              GitHub 저장소 (선택)
            </h1>
            <p className="text-body text-ink-soft">
              공개 저장소의 코드를 읽고 직접 해 본 경험을 찾아 드려요. 저장소가
              없으면 건너뛰어도 괜찮아요
            </p>
          </div>

          <RepositoryForm role={role} catalog={catalog} />
        </PageWidth>
      </main>
    </>
  );
}
