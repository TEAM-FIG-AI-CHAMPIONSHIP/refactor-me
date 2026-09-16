import type { Metadata } from "next";
import { getCompanyIndex } from "@/lib/data";
import { CompanyList } from "@/components/company/CompanyList";
import { AppHeader } from "@/components/ui/AppHeader";
import { CommandLine } from "@/components/ui/CommandLine";
import { PageWidth } from "@/components/ui/PageWidth";

export const metadata: Metadata = {
  title: { absolute: "회사·직무 탐색 | Refactor.me" },
};

/** S1 회사 선택 — 회사를 고르면 그 자리에서 직무가 펼쳐집니다. */
export default function CompaniesPage() {
  const index = getCompanyIndex();
  const combinationCount = index.companies.reduce(
    (total, company) => total + (company.jobs?.length ?? 0),
    0,
  );

  return (
    <>
      <AppHeader />

      {/* 세로 리듬은 /match 세 화면과 같습니다 — 제목 블록 안은 gap-3,
          제목과 내용 사이는 gap-11. 전에는 이 화면만 header 의 pb 로 간격을
          만들어서 흐름을 오갈 때 내용이 시작되는 높이가 달라졌습니다. */}
      <main className="grow py-12 lg:py-14">
        <PageWidth className="flex flex-col gap-11">
          <header className="flex max-w-3xl flex-col gap-3">
            <CommandLine>ls ./companies</CommandLine>
            <h1 className="text-display font-semibold text-balance">
              어떤 회사가 궁금하세요?
            </h1>
            <p className="text-body text-pretty text-ink-soft sm:text-base sm:leading-[1.8] lg:whitespace-nowrap">
              회사와 직무를 고르면 그 회사가 반복해서 다루는 문제와 다음
              프로젝트를 근거와 함께 볼 수 있어요.
            </p>
            <p className="font-mono text-meta text-accent tabular-nums">
              근거 기준 통과 · 회사 {index.companies.length}곳 · 회사×직무{" "}
              {combinationCount}개
            </p>
          </header>

          <CompanyList companies={index.companies} />
        </PageWidth>
      </main>
    </>
  );
}
