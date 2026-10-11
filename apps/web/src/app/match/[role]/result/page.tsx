import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  getExperienceCatalog,
  listRoles,
  listJobs,
  listReverseCandidates,
  dataSource,
} from "@/lib/data";
import { DataSourceNote } from "@/components/ui/DataSourceNote";
import { StepHeader } from "@/components/ui/StepHeader";
import { CommandLine } from "@/components/ui/CommandLine";
import { ReverseResult } from "./ReverseResult";
import { PageWidth } from "@/components/ui/PageWidth";

type Props = { params: Promise<{ role: string }> };

export const metadata: Metadata = { title: "경험 기반 회사 찾기" };

export default async function MatchResultPage({ params }: Props) {
  const { role } = await params;
  const job = listRoles().find((candidate) => candidate.slug === role);
  if (!job) notFound();

  /* 직무 존재 여부는 listRoles(구조), 화면에 보여줄 회사 수는 listJobs(내용)
     에서 옵니다. 이 직무에 아직 매칭 가능한 회사가 없으면 0입니다 — 그 경우
     에도 화면 자체는 열려야 합니다. */
  const companyCount =
    listJobs().find((candidate) => candidate.slug === role)?.companyCount ?? 0;

  const catalog = getExperienceCatalog();

  /* 판정은 클라이언트에서 돕니다(경험이 브라우저에만 있습니다). 서버는
     재료만 내려보냅니다 — 분석을 통째로 넘기지 않는 이유는
     `listReverseCandidates()` 주석에 있습니다. */
  const candidates = listReverseCandidates(role);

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
      <StepHeader current="done" role={role} />

      <main className="grow py-12 lg:py-14">
        <PageWidth className="flex flex-col gap-11">
          <div className="flex max-w-3xl flex-col gap-3">
            <CommandLine>match --role {role}</CommandLine>
            <h1 className="text-display font-semibold text-pretty">
              경험과 맞는 회사
            </h1>
            <p className="text-body text-ink-soft">
              회사 기술블로그가 자주 다룬 일을 프로젝트로 만들었어요. 해 본
              경험이 이어지는 프로젝트가 있는 회사부터 놨어요
            </p>
          </div>

          <ReverseResult
            catalog={catalog}
            role={job.slug}
            roleName={job.name}
            companyCount={companyCount}
            candidates={candidates}
            itemLabels={itemLabels}
          />
        </PageWidth>
      </main>

      <footer className="mt-auto">
        <DataSourceNote source={dataSource()} />
      </footer>
    </>
  );
}
