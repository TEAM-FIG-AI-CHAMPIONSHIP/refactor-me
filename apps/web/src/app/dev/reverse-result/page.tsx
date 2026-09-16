import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReverseMatch, Stage } from "@/lib/personalize";
import { getCompanyIndex } from "@/lib/data";
import { AppHeader } from "@/components/ui/AppHeader";
import { PageWidth } from "@/components/ui/PageWidth";
import { CommandLine } from "@/components/ui/CommandLine";
import { ReverseStages } from "@/components/match/ReverseStages";

export const metadata: Metadata = {
  title: "역매칭 결과 카드 미리보기",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

/**
 * 역매칭 결과 카드를 목 데이터로 보는 개발 전용 화면입니다.
 *
 * `/match/{직무}/result` 는 `reverseMatch()` 가 `null` 을 돌려주는 동안 세 칸이
 * 비어 있어서, 카드가 실제로 어떻게 생겼는지 볼 방법이 없습니다. 목 데이터를
 * 제품 화면에 넣어 확인하면 그 데이터가 사용자에게 나갈 위험이 남으므로,
 * 확인은 프로덕션에 존재하지 않는 이 경로에서 합니다.
 *
 * 회사 이름·로고·게시 여부는 진짜 `index.json` 에서 가져옵니다. 지어낸 것은
 * 판정 결과(어느 칸인지와 그 이유)뿐입니다 — 그게 아직 없는 유일한 부분입니다.
 */

const JOB_SLUG = "backend";

/** 지어낸 것은 이 세 줄짜리 판정뿐입니다. */
const MOCK_VERDICTS: { slug: string; stage: Stage; body: string; step?: string }[] =
  [
    {
      slug: "oliveyoung",
      stage: "fit",
      body: "이미 만든 재고 동기화 배치가 이 회사가 반복해서 쓰는 주제와 같은 자리에 있어요.",
    },
    {
      slug: "daangn",
      stage: "fit",
      body: "동시 요청을 막아 본 경험이 있어 이야기를 바로 이어갈 수 있습니다.",
    },
    {
      slug: "toss",
      stage: "fit",
      body: "결제 흐름의 상태 전이를 직접 설계해 본 것이 그대로 쓰입니다.",
    },
    {
      slug: "naver",
      stage: "step",
      body: "검색 기능은 만들어 봤지만 대용량 색인을 다뤄 본 적이 없습니다.",
      step: "지금 프로젝트의 검색을 색인 갱신까지 포함해 다시 만들어 보세요.",
    },
    {
      slug: "socar",
      stage: "step",
      body: "예약 도메인은 겹치는데 실패한 작업을 되살리는 쪽이 비어 있습니다.",
      step: "예약 처리에 재시도와 보상 트랜잭션을 붙여 보세요.",
    },
    {
      slug: "line-plus",
      stage: "far",
      body: "실시간 채널과 대규모 메시지 전달이 중심인데, 아직 그쪽 경험이 없습니다.",
    },
    {
      slug: "megazone",
      stage: "far",
      body: "클라우드 운영과 비용 절감이 주제라 지금 순서보다 뒤에 두는 편이 낫습니다.",
    },
  ];

function mockMatches(): ReverseMatch[] {
  const companies = new Map(
    getCompanyIndex().companies.map((company) => [company.slug, company]),
  );

  return MOCK_VERDICTS.flatMap(({ slug, stage, body, step }) => {
    const company = companies.get(slug);
    if (!company) return [];
    return [
      {
        company: {
          slug: company.slug,
          name: company.name,
          mark: company.mark,
          logoSrc: company.logoSrc,
          status: company.status,
        },
        jobSlug: JOB_SLUG,
        stage,
        body,
        step,
      },
    ];
  });
}

function Scenario({
  title,
  note,
  matches,
}: {
  title: string;
  note: string;
  matches: ReverseMatch[] | null;
}) {
  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-col gap-1 border-b border-line-strong pb-2.5">
        <h2 className="text-h2 font-semibold">{title}</h2>
        <p className="text-body-sm text-ink-soft">{note}</p>
      </div>
      <div className="flex flex-col gap-11">
        <ReverseStages matches={matches} />
      </div>
    </section>
  );
}

export default function ReverseResultPreviewPage() {
  if (process.env.NODE_ENV === "production") notFound();

  const matches = mockMatches();

  return (
    <>
      <AppHeader
        right={
          <span className="text-body-sm text-ink-soft">
            개발 도구 · 역매칭 결과 카드
          </span>
        }
      />

      <main className="grow py-12 lg:py-14">
        <PageWidth className="flex flex-col gap-14">
          <div className="flex max-w-3xl flex-col gap-3">
            <CommandLine>preview reverse-result --role {JOB_SLUG}</CommandLine>
            <h1 className="text-display font-semibold text-pretty">
              역매칭 결과 카드
            </h1>
            {/* 무엇을 확인할지·왜 이 화면이 있는지는 PR 과 문서에 적습니다.
                화면에는 오해를 막는 데 꼭 필요한 한 줄만 둡니다 — 판정이
                진짜 데이터처럼 보이면 안 되기 때문입니다. */}
            <p className="text-body text-ink-soft">
              판정은 예시입니다. 회사 정보만 실제 데이터입니다.
            </p>
          </div>

          <Scenario
            title="세 칸이 모두 찬 화면"
            note="게시된 회사는 눌러서 결과로 가고, 준비 중인 회사는 눌리지 않습니다."
            matches={matches}
          />

          <Scenario
            title="한 칸이 빈 화면"
            note="fit 이 비었습니다. 칸마다 빈 것의 뜻이 달라 문장도 다릅니다."
            matches={matches.filter((match) => match.stage !== "fit")}
          />

          <Scenario
            title="판정 규칙이 없을 때 (지금 제품 화면)"
            note="reverseMatch() 가 null 인 동안의 모습입니다."
            matches={null}
          />
        </PageWidth>
      </main>
    </>
  );
}
