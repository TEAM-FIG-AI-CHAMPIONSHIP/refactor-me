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
import { SUGGESTION_GROUPS } from "@/lib/suggestion-groups";
import { AppHeader } from "@/components/ui/AppHeader";
import { CommandLine } from "@/components/ui/CommandLine";
import { ButtonLink } from "@/components/ui/Button";
import { StepNav } from "@/components/ui/StepNav";
import { DataSourceNote } from "@/components/ui/DataSourceNote";
import { Empty } from "@/components/ui/state/Empty";
import { ExperiencePanel } from "./ExperiencePanel";
import { ResultStepNav } from "./ResultStepNav";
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
 * 제안 무리의 제목.
 *
 * 카드 제목보다 큰 글자를 씁니다. 라벨이 그 아래 내용보다 작으면 카드만 눈에
 * 들어와 두 무리가 왜 나뉘어 있는지 보이지 않습니다.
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
 * 화면 순서는 이렇습니다.
 *
 *  1. 이 조직이 반복해서 다루는 일   — 제목 바로 아래 배지
 *  2. 새로 시작할 것
 *  3. 이미 만든 것을 발전시킬 것
 *  4. 내 경험                        — 유도 카드와 요약이 같은 자리를 씁니다
 *
 * 영역 배지가 위에 있는 이유는 제안 카드마다 그 영역 이름이 태그로 붙기
 * 때문입니다. 배지가 아래에 있으면 태그에 쓰인 말을 화면 끝에 가서야 배웁니다.
 *
 * 두 제안 무리를 한 절로 묶지 않습니다. 바깥 제목을 하나 더 두면 무리 제목이
 * 가운데 눌려 카드 제목보다 작아집니다.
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
      <AppHeader
        right={
          <span className="text-body-sm text-ink-soft">
            {companyName} · {jobName}
          </span>
        }
      />

      <main className="grow py-12 lg:py-14">
        <PageWidth className="flex flex-col gap-11">
          <div className="flex max-w-3xl flex-col gap-3">
            <CommandLine>
              analyze {company}/{role}
            </CommandLine>
            <h1 className="text-display font-semibold text-balance">
              {companyName} {jobName}
            </h1>
          </div>

          <div className="max-w-3xl">
            <Empty
              title="아직 근거를 모으는 중이에요"
              description="이 회사·직무는 목록에 올라와 있지만 아직 결과가 없어요. 근거가 모인 조합만 보여드려요."
            />
          </div>

          {/* 보여줄 결과가 없는 화면입니다. 전에는 나갈 곳이 back 버튼뿐이라
              "없다" 로 끝났습니다. 우리가 아직 못 모았을 뿐 회사는 지금도
              뽑고 있으니, 그 쪽은 열어 둡니다 — 결과가 있는 화면보다 오히려
              여기서 더 쓸모 있습니다.

              지금 게시 인덱스에는 이 화면을 그리는 조합이 0개라(모든 조합에
              내용이 있습니다) 눈으로 확인할 수 없습니다. 인덱스에 선언만 된
              조합이 생기면 그때 보입니다. */}
          <CareersLink href={careersUrl} companyName={companyName} />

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
  /* 이슈 본문 맨 아래에 적을 출처. 이슈만 보고도 어디서 온 제안인지 알 수
     있어야 합니다. */
  const source = {
    companyName: analysis.company.name,
    jobName: analysis.job.name,
    url: routes.companyResult(company, role),
  };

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
        {/* 세로 리듬은 /match 세 화면과 같습니다 — 제목 블록 안은 gap-3,
            블록과 블록 사이는 gap-11. 전에는 제목·영역·내 경험이 gap-4 로
            붙어 있어 셋이 한 덩어리로 보였습니다. */}
        <PageWidth className="flex flex-col gap-11">
          <div className="flex max-w-3xl flex-col gap-3">
            <CommandLine>
              analyze {company}/{role}
            </CommandLine>
            <h1 className="text-display font-semibold text-balance">
              {analysis.company.name} {analysis.job.name}
            </h1>
          </div>

          {/* 영역에 제목을 답니다.
              전에는 제목 아래에 칩 넉 장만 떠 있었는데, 제안 카드에도 같은
              모양의 영역 태그가 붙어 있어 같은 것을 두 번 보여 주는 것처럼
              읽혔습니다. 실제로는 역할이 다릅니다 — 위는 이 직무로 볼 수 있는
              영역 전부와 근거 건수(범례), 카드의 것은 그 제안이 어느 영역에서
              나왔는지(꼬리표)입니다. 위쪽에 이름을 달아 주면 그 차이가
              보이고, 아래 세 절과 머리 모양도 같아집니다.

              제목에 직무 이름을 넣습니다. 전에는 "이 팀이 글로 여러 번 다룬
              주제" 였는데 둘 다 사실이 아니었습니다 — 영역 라벨은 회사 단위로
              한 번 쓰여 같은 회사의 네 직무가 같은 칩을 봤고(그러니 "이 팀"이
              가리킬 팀이 없습니다), 근거가 한 건뿐인 영역도 "여러 번"이라고
              소개했습니다.

              라벨을 직무별로 다시 쓴 지금도 "이 팀"은 못 씁니다. 같은 글을
              어느 관점에서 읽었는지가 달라졌을 뿐, 그 글을 쓴 사람이 이 직무의
              팀이라는 근거는 어디에도 없습니다. 데이터가 뒷받침하는 말은
              "이 회사 글에서 이 직무로 손댈 수 있는 주제"까지입니다.

              조사는 `로`로 고정합니다. `role-catalog.json` 의 직무 넷이 모두
              받침이 없거나 ㄹ받침으로 끝나서(백엔드·프론트엔드·모바일·AI)
              `으로`가 되는 경우가 없습니다. 받침으로 끝나는 직무가 생기면
              여기서 갈라 줘야 합니다. */}
          {analysis.domains.length > 0 && (
            <section className="flex flex-col gap-3.5">
              <GroupTitle caption="아래 제안은 모두 여기서 나왔어요">
                {`${analysis.job.name}로 접근할 수 있는 주제`}
              </GroupTitle>
              <DomainChips domains={analysis.domains} />
              {/* 이 절에서 공고는 **아무것도 그리지 않습니다** — 제목 목록도,
                  칩의 `공고 N건` 도.

                  한 번 그려 봤다가 뺐습니다(#233 → #237). 제목을 펼치니 Area×
                  공고 매칭이 이름 토큰 겹침이라 그 영역과 상관없는 공고가 그대로
                  보였습니다 — 토스 백엔드 영역에 걸린 9건이 `관리`·`대규모
                  채용`·`인프라(IT·콜)` 같은 흔한 말 때문에 걸린 것이라 백엔드
                  공고가 하나도 없었습니다.

                  건수도 같은 매칭에서 나온 값이라 같이 뺐습니다. 오히려 제목을
                  볼 수 없게 되면서 **그 숫자가 틀렸는지 확인할 방법까지
                  없어졌습니다.** 매칭을 고치면(#236) 그때 둘 다 다시 켭니다.

                  그래도 이 자리에 채용 페이지 링크는 남깁니다. 그 링크는 공고
                  매칭이 아니라 사람이 직접 열어 확인한 회사 주소에서 오고(#216),
                  "이 회사가 이런 일을 한다" 다음에 "그래서 지금 뭘 뽑나" 로
                  이어지는 자리는 숫자가 빠져도 그대로이기 때문입니다. */}
              {/* 이 회사가 지금 뽑고 있는 것을 보러 나가는 문.

                  링크는 직무·영역과 무관하게 회사 채용 목록 전체로 갑니다.
                  우리가 가진 건 회사 단위 주소 하나뿐이고, 직무로 걸러진
                  주소를 만들어 내면 그건 추측입니다.

                  주소가 없는 회사에서는 `CareersLink` 가 스스로 아무것도
                  그리지 않습니다. 이 절은 `domains` 가 있을 때만 그려지는데,
                  게시본에 `domains` 가 빈 쪽은 0개라 그 때문에 가려지는
                  회사는 없습니다. 내용이 아예 없는 조합은 여기 닿기 전에
                  `CollectingResult` 로 갈라지고, 그쪽에도 같은 링크를 답니다. */}
              <CareersLink
                href={entry?.careersUrl}
                companyName={analysis.company.name}
              />
            </section>
          )}

          <ExperiencePanel
            catalog={catalog}
            role={role}
            experienceHref={routes.companyExperience(company, role)}
          />

          {analysis.suggestions.new.length > 0 && (
            <section className="flex flex-col gap-4">
              <GroupTitle caption={SUGGESTION_GROUPS.new.caption}>
                {SUGGESTION_GROUPS.new.title}
              </GroupTitle>
              <NewSuggestions
                scope={picksScope}
                suggestions={analysis.suggestions.new}
                evidence={evidence}
                domainLabels={domainLabels}
                catalogVersion={catalog.version}
                source={source}
              />
            </section>
          )}

          {analysis.suggestions.deepen.length > 0 && (
            <section className="flex flex-col gap-4">
              <GroupTitle caption={SUGGESTION_GROUPS.deepen.caption}>
                {SUGGESTION_GROUPS.deepen.title}
              </GroupTitle>
              <DeepenSuggestions
                scope={picksScope}
                suggestions={analysis.suggestions.deepen}
                evidence={evidence}
                domainLabels={domainLabels}
                catalogVersion={catalog.version}
                source={source}
              />
            </section>
          )}

          {/* 결과물은 여기서 밖으로 나갑니다 — 고른 것이 있으면 고른 것만,
              없으면 이 페이지 전체(#300). 세션을 끝내는 행동이라 맨 아래에
              혼자 둡니다 — 결과를 다시 계산하는 경험 입력과 같은 자리에
              놓으면 둘 다 흐려집니다. */}
          <PickedExport
            scope={picksScope}
            heading={`${analysis.company.name} · ${analysis.job.name} — 다음에 만들 것`}
            company={company}
            role={role}
            suggestions={analysis.suggestions}
            evidence={evidence}
            catalogVersion={catalog.version}
          />

          {/* 카드를 다 읽고 내려온 자리입니다. 전에는 `회사 선택` 하나뿐이라
              다음에 할 수 있는 일이 되돌아가기뿐이었습니다. 경험을 넣었으면
              `내 경험 기준으로 다시 보기` 가 오른쪽에 붙습니다 — 경험 유무를
              봐야 해서 클라이언트에서 그립니다. */}
          <ResultStepNav catalog={catalog} role={role} company={company} />
        </PageWidth>
      </main>

      <footer className="mt-auto">
        <DataSourceNote source={dataSource()} />
      </footer>
    </>
  );
}
