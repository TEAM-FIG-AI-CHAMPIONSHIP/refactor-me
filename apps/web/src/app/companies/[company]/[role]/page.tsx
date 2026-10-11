import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  getAnalysis,
  getCompany,
  getExperienceCatalog,
  hasContent,
  listCombinations,
  dataSource,
} from "@/lib/data";
import { routes } from "@/lib/routes";
import { PageWidth } from "@/components/ui/PageWidth";
import {
  NewSuggestions,
  DeepenSuggestions,
} from "@/components/result/SuggestionCards";
import { DomainChips } from "@/components/result/DomainChips";
import { CareersLink } from "@/components/result/CareersLink";
import { PickedExport } from "@/components/result/PickedExport";
import { scopeOf } from "@/lib/picks-scope";
import { CompanyStepHeader } from "@/components/ui/CompanyStepHeader";
import { CommandLine } from "@/components/ui/CommandLine";
import { ButtonLink } from "@/components/ui/Button";
import { StepNav } from "@/components/ui/StepNav";
import { DataSourceNote } from "@/components/ui/DataSourceNote";
import { Empty } from "@/components/ui/state/Empty";
import { ResultStepNav } from "./ResultStepNav";
import { TerminalWindow } from "@/components/ui/TerminalWindow";
import { ArrowLeftIcon } from "@/components/ui/icons";

type Props = { params: Promise<{ company: string; role: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return listCombinations().map(({ company, job }) => ({ company, role: job }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { company, role } = await params;
  const analysis = getAnalysis(company, role);
  if (!analysis) return { title: "결과" };
  return { title: `${analysis.company.name} · ${analysis.job.name}` };
}

/**
 * 절 제목 — 지금은 영역 칩 줄 위에만 씁니다. 제안 두 무리의 제목은 창 안으로
 * 옮겼습니다(`SuggestionWindow`, #298).
 *
 * 그 아래 내용보다 큰 글자를 씁니다. 라벨이 내용보다 작으면 내용만 눈에
 * 들어와 절이 왜 나뉘어 있는지 보이지 않습니다.
 */
function GroupTitle({
  children,
  caption,
}: {
  children: string;
  caption: string;
}) {
  return (
    <div className="flex flex-wrap items-baseline gap-3 border-b border-line-strong pb-2.5">
      <h2 className="text-h2 font-semibold text-ink">{children}</h2>
      <span className="text-caption text-ink-muted">{caption}</span>
    </div>
  );
}

/**
 * 제안 무리 하나를 담는 창(#298).
 *
 * 두 무리는 같은 모양의 카드가 이어져 있어, 제목 한 줄로는 서로 다른 말을
 * 한다는 것이 보이지 않았습니다. 무리마다 창 하나로 감싸 한눈에 갈리게 합니다.
 * 창은 입력과 출력이 오가는 곳에만 두는데, 두 무리는 분석 명령의 **출력**이라
 * 그 규칙 안입니다 — 창 제목도 그 명령입니다.
 *
 * 무리 이름은 창 안의 큰 제목입니다(#297). 카드 제목(`text-h2`)보다 커야
 * 무리가 카드보다 먼저 읽힙니다. 창 몸통은 바탕색이라 흰 카드가 그 위에
 * 뜹니다 — 창도 흰색이면 카드 테두리만 남아 창과 카드가 한 면으로 붙습니다.
 */
function SuggestionWindow({
  command,
  title,
  caption,
  children,
}: {
  command: string;
  title: string;
  caption: string;
  children: React.ReactNode;
}) {
  return (
    <TerminalWindow title={command} bodyClassName="bg-paper p-4 sm:p-6">
      {/* 창 몸통의 기본 글꼴은 고정폭이라 고딕으로 되돌립니다. */}
      <section className="flex flex-col gap-5 font-sans">
        <div className="flex flex-col gap-1">
          <h2 className="text-h1 font-semibold text-ink">{title}</h2>
          <p className="text-body text-ink-soft">{caption}</p>
        </div>
        {children}
      </section>
    </TerminalWindow>
  );
}

/**
 * 회사·직무 제목과, 그 옆에 붙는 채용 페이지 링크.
 *
 * 링크는 전에 영역 칩 줄 아래에 있었습니다. 칩이 `공고 N건` 을 말하던 때는
 * 그 숫자를 읽은 자리에서 바로 이어졌지만, 건수를 뺀 뒤로(#237) 칩 아래에
 * 둘 까닭이 없어졌습니다. 링크는 직무·영역과 무관하게 **회사** 채용 목록
 * 전체로 가니, 회사 이름이 적힌 제목 옆이 그 말에 맞는 자리입니다(#294).
 *
 * 한 줄에 두고 `flex-wrap` 으로 엽니다. 넓은 화면에서는 제목 옆에 서고, 좁은
 * 화면에서 자리가 모자라면 제목 아래로 내려갑니다 — 가로로 넘치지 않습니다.
 * `items-baseline` 이라 글자 크기가 크게 달라도 제목 첫 줄의 글자선에 맞춰
 * 앉습니다.
 *
 * 주소가 없는 회사에서는 `CareersLink` 가 스스로 아무것도 그리지 않으므로
 * 제목만 남습니다. 결과가 있는 화면과 `CollectingResult` 가 이 컴포넌트를
 * 함께 써서 두 갈래의 링크 자리가 어긋나지 않습니다.
 */
function ResultTitle({
  company,
  role,
  companyName,
  jobName,
  careersUrl,
}: {
  company: string;
  role: string;
  companyName: string;
  jobName: string;
  careersUrl?: string;
}) {
  return (
    <div className="flex max-w-3xl flex-col gap-3">
      <CommandLine>
        analyze {company}/{role}
      </CommandLine>
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-2">
        <h1 className="min-w-0 text-display font-semibold text-balance">
          {companyName} {jobName}
        </h1>
        <CareersLink href={careersUrl} companyName={companyName} />
      </div>
    </div>
  );
}

/**
 * 화면 순서는 이렇습니다.
 *
 *  1. 이 조직이 반복해서 다루는 일   — 제목 바로 아래 배지
 *  2. 새 프로젝트 아이디어          — 창 하나(`SuggestionWindow`)
 *  3. 내 프로젝트 업그레이드        — 창 하나
 *
 * 영역 배지가 위에 있는 이유는 제안 카드마다 그 영역 이름이 태그로 붙기
 * 때문입니다. 배지가 아래에 있으면 태그에 쓰인 말을 화면 끝에 가서야 배웁니다.
 *
 * 두 제안 무리를 한 절로 묶지 않습니다. 바깥 제목을 하나 더 두면 무리 제목이
 * 가운데 눌려 카드 제목보다 작아집니다. 무리마다 창이 따로인 것도 같은
 * 까닭입니다 — 두 창이 각자 자기 무리의 틀입니다.
 *
 * 경험 입력 유도·요약(`ExperiencePanel`)은 이 화면에서 뺐습니다(#295). 경험은
 * 여전히 심화 무리 정렬(`groundedFirst`)에 쓰이지만, 넣는 자리는 역매칭
 * 흐름(`/match`)과 `/me` 뿐입니다 — 맨 아래 단계 이동 줄의 `내 경험으로
 * 회사 찾기` 가 그 입구입니다.
 */
/** 선언은 됐지만 아직 근거가 모이지 않은 조합. 404 가 아닙니다. */
function CollectingResult({
  company,
  role,
  companyName,
  jobName,
  careersUrl,
}: {
  company: string;
  role: string;
  companyName: string;
  jobName: string;
  careersUrl?: string;
}) {
  return (
    <>
      <CompanyStepHeader current={2} />

      <main className="grow py-12 lg:py-14">
        <PageWidth className="flex flex-col gap-11">
          {/* 보여줄 결과가 없는 화면입니다. 전에는 나갈 곳이 back 버튼뿐이라
              "없다" 로 끝났습니다. 우리가 아직 못 모았을 뿐 회사는 지금도
              뽑고 있으니, 그 쪽은 열어 둡니다 — 결과가 있는 화면보다 오히려
              여기서 더 쓸모 있습니다. 링크 자리는 결과가 있는 화면과 같은
              제목 옆입니다(`ResultTitle`).

              지금 게시 인덱스에는 이 화면을 그리는 조합이 0개라(모든 조합에
              내용이 있습니다) 눈으로 확인할 수 없습니다. 인덱스에 선언만 된
              조합이 생기면 그때 보입니다. */}
          <ResultTitle
            company={company}
            role={role}
            companyName={companyName}
            jobName={jobName}
            careersUrl={careersUrl}
          />

          <div className="max-w-3xl">
            <Empty
              title="아직 근거를 모으는 중이에요"
              description="이 회사·직무는 목록에 올라와 있지만 아직 결과가 없어요. 근거가 모인 조합만 보여드려요."
            />
          </div>

          <StepNav
            back={
              <ButtonLink variant="secondary" href={routes.companies}>
                <ArrowLeftIcon size={14} strokeWidth={1.7} />
                회사 선택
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

export default async function CompanyResultPage({ params }: Props) {
  const { company, role } = await params;
  const analysis = getAnalysis(company, role);
  if (!analysis) notFound();

  /* 회사 표식은 분석 파일에 없습니다 — `Analysis.company` 는 `{slug, name}`
     뿐이라 채용 목록 주소는 인덱스에서 가져옵니다. 두 갈래(수집 중 / 결과
     있음)가 모두 쓰므로 갈라지기 전에 한 번만 읽습니다. */
  const entry = getCompany(company);

  const catalog = getExperienceCatalog();

  /* 선언에는 있지만 아직 내용이 없는 조합입니다. 전에는 빈 껍데기 JSON 이
     제목만 띄운 빈 화면을 그렸습니다 — 고장인지 준비 중인지 구분이 안 됐죠.
     경험 입력과 내보내기는 여기서 뺍니다. 고를 제안이 없으면 둘 다 할 일이
     없습니다. */
  if (!hasContent(analysis)) {
    return (
      <CollectingResult
        company={company}
        role={role}
        companyName={analysis.company.name}
        jobName={analysis.job.name}
        careersUrl={entry?.careersUrl}
      />
    );
  }
  /* 담기 바구니를 나누는 키입니다. 제안 id 는 조합 안에서만 유일해서, 키가
     id 하나뿐이면 다른 회사에서 담은 할 일이 이 화면의 내보내기에 섞여
     나옵니다(#185). */
  const picksScope = scopeOf(company, role);

  /* 제안 카드는 클라이언트 컴포넌트입니다. Map 이나 함수는 서버 경계를 넘지
     못하므로 평범한 객체로 만들어 넘깁니다. */
  const evidence = Object.fromEntries(
    analysis.evidence.map((item) => [item.id, item]),
  );
  const domainLabels = Object.fromEntries(
    analysis.domains.map((domain) => [domain.id, domain.label]),
  );

  return (
    <>
      <CompanyStepHeader current={2} />

      <main className="grow py-12 lg:py-14">
        {/* 세로 리듬은 /match 세 화면과 같습니다 — 제목 블록 안은 gap-3,
            블록과 블록 사이는 gap-11. 전에는 제목·영역·내 경험이 gap-4 로
            붙어 있어 셋이 한 덩어리로 보였습니다. */}
        <PageWidth className="flex flex-col gap-11">
          <div className="flex flex-col gap-3">
            <ResultTitle
              company={company}
              role={role}
              companyName={analysis.company.name}
              jobName={analysis.job.name}
              careersUrl={entry?.careersUrl}
            />

            {/* 영역 칩을 제목 바로 아래에 둡니다(#293).
                전에는 칩 위에 "{직무}로 접근할 수 있는 주제" 라는 제목과
                "아래 제안은 모두 여기서 나왔어요" 라는 설명이 따로 있었는데,
                제목 블록과 칩 사이에 가로줄(GroupTitle 의 border-b)까지 있어
                둘이 멀어 보였습니다. 설명을 인포 아이콘 호버로 옮겨 봤지만,
                회의에서 설명 자체를 없애기로 했습니다 — 칩 이름이 스스로 뭘
                말하는지 읽히면 되고, 그걸 뒷받침하는 문장을 또 하나 얹을
                필요가 없다는 판단입니다.

                `ResultTitle` 은 스스로 `max-w-3xl` 을 두르므로, 칩은 그
                다음 형제로 둬서 `PageWidth` 전체 너비를 그대로 씁니다 —
                가두면 가로로 넓은 화면에서도 칩이 꺾여 나왔습니다(#293
                뱃지 정렬 후속).

                이 자리에서 공고는 **아무것도 그리지 않습니다** — 제목
                목록도, 칩의 `공고 N건` 도. 한 번 그려 봤다가
                뺐습니다(#233 → #237) — Area×공고 매칭이 이름 토큰
                겹침이라 그 영역과 상관없는 공고가 그대로 보였습니다
                (토스 백엔드 영역에 걸린 9건에 백엔드 공고가 하나도
                없었습니다). 건수도 같은 매칭에서 나온 값이라 같이
                뺐습니다. 매칭을 고치면(#236) 그때 다시 켭니다. 채용
                페이지 링크(`CareersLink`)는 공고 매칭과 무관하게 맞는
                말이라 그대로 두지만, 자리는 회사 제목 옆으로
                옮겼습니다(#294, `ResultTitle`). */}
            {analysis.domains.length > 0 && (
              <DomainChips domains={analysis.domains} />
            )}
          </div>

          {analysis.suggestions.new.length > 0 && (
            <SuggestionWindow
              command="refactor suggest --new"
              title="새 프로젝트 아이디어"
              caption="이 회사가 겪은 문제로 새 프로젝트를 생성해요"
            >
              <NewSuggestions
                scope={picksScope}
                suggestions={analysis.suggestions.new}
                evidence={evidence}
                domainLabels={domainLabels}
              />
            </SuggestionWindow>
          )}

          {analysis.suggestions.deepen.length > 0 && (
            <SuggestionWindow
              command="refactor suggest --deepen"
              title="내 프로젝트 업그레이드"
              caption="이 회사의 문제 해결 방법을 내 프로젝트에 적용해요"
            >
              <DeepenSuggestions
                scope={picksScope}
                suggestions={analysis.suggestions.deepen}
                evidence={evidence}
                domainLabels={domainLabels}
                catalogVersion={catalog.version}
              />
            </SuggestionWindow>
          )}

          {/* 고른 제안은 여기서 밖으로 나갑니다. 세션을 끝내는 행동이라 맨
              아래에 혼자 둡니다. */}
          <PickedExport
            scope={picksScope}
            heading={`${analysis.company.name} · ${analysis.job.name} — 다음에 만들 것`}
          />

          {/* 카드를 다 읽고 내려온 자리입니다. 경험 입력 흐름을 이 화면에서
              뺀 뒤(#295), 오른쪽은 `내 경험으로 회사 찾기`(역매칭 입구)로
              고정됩니다. */}
          <ResultStepNav />
        </PageWidth>
      </main>

      <footer className="mt-auto">
        <DataSourceNote source={dataSource()} />
      </footer>
    </>
  );
}
