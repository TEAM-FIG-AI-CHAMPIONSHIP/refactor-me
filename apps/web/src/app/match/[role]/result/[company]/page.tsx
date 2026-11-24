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
import { ButtonLink } from "@/components/ui/Button";
import { StepNav } from "@/components/ui/StepNav";
import { DataSourceNote } from "@/components/ui/DataSourceNote";
import { ArrowLeftIcon } from "@/components/ui/icons";
import { MyStages } from "./MyStages";

type Props = { params: Promise<{ role: string; company: string }> };

export const dynamicParams = false;

/* 직무는 위의 `match/[role]/layout.tsx` 가 만들고, 여기서는 그 직무를 뽑는
   회사만 더합니다. */
export function generateStaticParams({
  params: { role },
}: {
  params: { role: string };
}) {
  return listCombinations()
    .filter(({ job }) => job === role)
    .map(({ company }) => ({ company }));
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
 * 들어오는 길은 역매칭 결과(`/match/{직무}/result`)의 회사 카드 하나뿐입니다.
 * 회사 흐름(관심 회사 선택 → 제안)에서 경험 입력으로 가는 길이 #295 에서
 * 빠지면서 회사 쪽 입구가 사라졌습니다. 그래서 머리는 역매칭
 * 단계(`StepHeader`)이고, 경험을 고치러 가는 곳도 역매칭의 GitHub 저장소
 * 화면입니다.
 *
 * 주소도 그 결과 아래(`/match/{직무}/result/{회사}`)에 둡니다. 전에는
 * `/companies/{회사}/{직무}/me` 여서 주소만 보면 회사 선택 흐름의 화면으로
 * 읽혔습니다. 예전에 공유한 링크와 내보낸 문서에 예전 주소가 남아 있어,
 * `next.config.ts` 가 예전 주소를 여기로 넘깁니다. 코드 주석은 이 화면을 예전
 * 이름 그대로 `/me` 라고 부릅니다.
 *
 * 그 링크에 붙어 온 `?picked=` · `?v=` 는 읽지 않고 안내도 하지 않습니다. 담기를
 * 이 화면에서 뺐기 때문입니다(#329). 안내를 두지 않은 이유는 ADR-002 의
 * "갱신 (2026-11-24)" 에 있습니다.
 *
 * 전에는 결과 카드가 `?from=match` 를 붙이고 이 화면이 그것으로 "이전" 을
 * 갈랐습니다. 가를 길이 하나뿐이라 뺐습니다 — 예전 링크로 와도 표시를
 * 읽지 않을 뿐 그대로 열립니다.
 *
 * ── 원본 결과 화면(`/companies/{회사}/{직무}`)과 같은 것 · 다른 것 ─────
 *
 * 제목 · 채용 페이지 링크 · 영역 칩, 같은 카드입니다. 같은 회사×직무의 같은
 * 제안이라 부품까지 달라지면 다른 것을 보는 것처럼 읽힙니다. 카드의 별(담기)과
 * 맨 아래 md 내보내기는 이 화면에서 뺐습니다 — 그 자리에는 추천 로드맵이
 * 들어갔습니다(#255).
 *
 * 다른 것은 화면의 흐름입니다. 맨 위에 내 경험과 이 회사를 맞댄 diff 창이
 * 있고, 그 아래 프로젝트가 "이미 해 본 경험으로 할 것 / 새 경험을 얻을 것" 으로
 * 나뉘며, 맨 아래 추천 로드맵이 무엇부터 쌓을지 보여 줍니다
 * (`MyStages`).
 */
export default async function MatchCompanyPage({ params }: Props) {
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
  const itemById = new Map(
    catalog.groups
      .flatMap((group) => group.items)
      .map((item) => [item.id, item]),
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

              이 화면이 무엇인지 적는 한 줄은 영역 칩 아래에 둡니다. 칩이 제목
              바로 아래에 붙어야 원본 결과 화면과 같은 제목 블록이 되고, 한
              줄은 그 아래에서 다음 diff 창으로 이어집니다.

              이 한 줄은 무내용 문장을 두지 않습니다. 전에는 "고른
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
            />
            {analysis.domains.length > 0 && (
              <DomainChips domains={analysis.domains} />
            )}
            <p className="text-body text-pretty text-ink-soft">
              이 회사 기술 블로그에서 다룬 주제를 내 경험과 비교해 프로젝트를
              추천했어요
            </p>
          </div>

          <MyStages
            analysis={analysis}
            role={role}
            /* 저장된 경험의 판(`version`)을 읽습니다. */
            catalog={catalog}
            itemLabels={itemLabels}
            experienceHref={routes.matchRepository(role)}
            /* 카드에 적을 수 있는 경험의 범위입니다. 이 직무에서 고를 수 있는
                 항목만 넘깁니다 — 다른 직무 항목을 권하면 경험 입력 화면에서
                 찾을 수조차 없는 것을 가리킵니다. */
            candidateItemIds={roleItemIds(catalog, role)}
            roleItems={roleItems}
            selfHref={routes.matchCompany(role, company)}
          />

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
