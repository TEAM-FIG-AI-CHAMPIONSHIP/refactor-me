import { Suspense } from "react";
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
import { roleItemIds } from "@/lib/personalize";
import { routes } from "@/lib/routes";
import { PageWidth } from "@/components/ui/PageWidth";
import { StepHeader } from "@/components/ui/StepHeader";
import { ResultTitle } from "@/components/result/ResultTitle";
import { DomainChips } from "@/components/result/DomainChips";
import { InfoHint } from "@/components/ui/InfoHint";
import { ButtonLink } from "@/components/ui/Button";
import { StepNav } from "@/components/ui/StepNav";
import { DataSourceNote } from "@/components/ui/DataSourceNote";
import { ArrowLeftIcon } from "@/components/ui/icons";
import { MyStages } from "./MyStages";

type Props = { params: Promise<{ company: string; role: string }> };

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
 *
 * ── 역매칭 흐름의 한 화면입니다 ─────────────────────────────────────────
 *
 * 주소는 `/companies` 아래지만 들어오는 길은 역매칭 결과의 회사 카드
 * 하나뿐입니다. 회사 흐름(관심 회사 선택 → 제안)에서 경험 입력으로 가는 길이
 * #295 에서 빠지면서 회사 쪽 입구가 사라졌습니다. 그래서 머리는 역매칭
 * 단계(`StepHeader`)이고, 경험을 고치러 가는 곳도 역매칭의 GitHub 저장소
 * 화면입니다.
 *
 * 전에는 결과 카드가 `?from=match` 를 붙이고 이 화면이 그것으로 "이전" 을
 * 갈랐습니다. 가를 길이 하나뿐이라 뺐습니다 — 예전 링크로 와도 표시를
 * 읽지 않을 뿐 그대로 열립니다. 주소 자체는 옮기지 않았습니다. 담은
 * 프로젝트를 싣는 `?picked=` 공유 링크와 내보낸 문서가 이 주소를 씁니다.
 *
 * ── 모양은 원본 결과 화면(`/companies/{회사}/{직무}`)과 같습니다 ──────────
 *
 * 제목 · 채용 페이지 링크 · 영역 칩, 묶음마다 창 하나, 같은 카드와 같은
 * 내보내기 창입니다. 같은 회사×직무의 같은 제안을 경험 기준으로 다시 놓은
 * 화면이라, 모양이 달라지면 다른 것을 보고 있는 것처럼 읽힙니다. 다른 것은
 * 명령 끝의 `--me`, 제목 아래 한 줄, 묶는 기준, 카드의 경험 줄뿐입니다.
 */
export default async function CompanyResultForMePage({ params }: Props) {
  const { company, role } = await params;
  const analysis = getAnalysis(company, role);
  if (!analysis) notFound();

  /* 내용이 없는 조합은 나눌 제안 자체가 없습니다. 원래 화면이 "아직 근거를
     모으는 중" 을 이미 그리므로 그쪽으로 넘깁니다. */
  if (!hasContent(analysis)) notFound();

  /* 채용 목록 주소는 분석 파일에 없어 인덱스에서 가져옵니다(원본 결과 화면과
     같습니다). */
  const entry = getCompany(company);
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
      <StepHeader current={3} role={role} />

      <main className="grow py-12 lg:py-14">
        <PageWidth className="flex flex-col gap-11">
          {/* 원본 결과 화면과 같은 제목 블록입니다 — 제목 옆 채용 페이지
              링크, 바로 아래 영역 칩. 제목 블록 안은 gap-3 입니다.

              제목 아래 한 줄은 무내용 문장을 두지 않습니다. 전에는 "고른
              경험을 기준으로 다시 봤어요" 였는데, 화면이 방금 무슨 일을
              했는지는 한 글자도 없었습니다. 묶음마다의 수는 클라이언트만 알
              수 있어(경험이 브라우저에만 있습니다) `MyStages` 의 창이 맡고,
              여기는 이 화면이 무엇인지만 적습니다. 회사와 직무는 바로 위
              제목이 이미 말하므로 다시 적지 않습니다.

              #180 의 "세 칸 위 분포 막대" 는 일부러 안 만들었습니다. 두
              묶음이 세는 것은 모두 프로젝트인데, 고른 경험에 따라 어느 묶음이
              비는지가 달라 한 막대의 길이로 견주면 거짓 그림이 됩니다.
              개수는 묶음마다 숫자로 적습니다. */}
          <div className="flex flex-col gap-3">
            <ResultTitle
              company={company}
              role={role}
              companyName={analysis.company.name}
              jobName={analysis.job.name}
              careersUrl={entry?.careersUrl}
              flag="--me"
              description={`이 직무에 맞는 프로젝트를 ${total}개 제안할게요. 고른 경험에 따라 순서대로 놨어요`}
            />
            {/* 원본 결과 화면은 영역 칩에 설명을 달지 않지만(#293), 이 화면은
                바로 앞이 역매칭 결과라 처음 보는 칩이 무엇인지 모른다는
                피드백이 있어 인포 호버를 답니다. */}
            {analysis.domains.length > 0 && (
              <DomainChips
                domains={analysis.domains}
                after={
                  <InfoHint description="이 회사 기술 블로그 글에서 이 직무로 자주 다루는 주제예요. 아래 프로젝트는 모두 여기서 나왔어요." />
                }
              />
            )}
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
              role={role}
              /* 내 경험 요약(`describeExperience`)이 이 직무에서 보이는 경험
                 묶음과 이름을 읽습니다. 역매칭 결과 화면도 같은 것을 받습니다. */
              catalog={catalog}
              /* 담은 것을 주소에서 되읽을 때 쓰는 데이터 판입니다. 재생성 뒤에
                 옛 주소를 열면 담아 둔 것이 왜 비는지 화면이 말해 줍니다 —
                 `roadmap-picks.ts` 에 적었습니다.

                 **초까지** 싣습니다. 분까지만 쓰면 같은 분 안에 두 번 만든
                 데이터가 같은 판이 되어, id 는 바뀌었는데 가드가 안 걸립니다. */
              dataVersion={analysis.generatedAt.replace(/\D/g, "").slice(0, 14)}
              itemLabels={itemLabels}
              experienceHref={routes.matchRepository(role)}
              /* 카드에 적을 수 있는 경험의 범위입니다. 이 직무에서 고를 수 있는
                 항목만 넘깁니다 — 다른 직무 항목을 권하면 경험 입력 화면에서
                 찾을 수조차 없는 것을 가리킵니다. */
              candidateItemIds={roleItemIds(catalog, role)}
              roleItems={roleItems}
              selfHref={routes.companyResultForMe(company, role)}
            />
          </Suspense>

          {/* `전체 제안 보기` 는 두지 않습니다. 이 화면이 보여 주는 것이 이미
              그 회사×직무의 제안 전부이고, 고른 경험에 따라 순서만 다르게 놓은
              것입니다. 나가는 길을 하나 더 두면 "여기 말고 전체가 따로 있다" 는
              뜻으로 읽힙니다. */}
          <StepNav
            back={
              <ButtonLink variant="secondary" href={routes.matchResult(role)}>
                <ArrowLeftIcon size={14} strokeWidth={1.7} />
                다른 회사 보기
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
