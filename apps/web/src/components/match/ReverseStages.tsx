import type { ReverseMatch, Stage } from "@/lib/personalize";
import { CompanyMark } from "@/components/company/CompanyMark";
import { StageBadge, STAGE_ORDER } from "@/components/ui/StageBadge";
import { CardLink, cardStyle } from "@/components/ui/Card";
import { ArrowRightIcon } from "@/components/ui/icons";
import { routes } from "@/lib/routes";

/**
 * 역매칭 결과의 세 칸(fit·step·far)과 그 안에 들어갈 회사 카드입니다.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 판정 규칙은 여기 없습니다. 이 파일은 그릇만 만듭니다.
 *
 * 어느 회사를 어느 칸에 넣을지는 `personalize.ts` 의 `reverseMatch()` 가
 * 정하고, 그건 아직 `null` 입니다(설계 §20 5단계). 그래서 `matches` 가
 * `null` 이면 세 칸 모두 "아직 나누지 않았어요" 로 남습니다 — 임시 규칙을
 * 넣어 회사를 아무 데나 배정하지 않습니다.
 *
 * 줄을 세우지 않습니다. 칸 안에서는 받은 순서를 그대로 그리고, 점수도
 * 퍼센트도 표시하지 않습니다. 칸마다 적는 "N곳" 은 순위가 아니라 이 칸이
 * 비었는지 알려 주는 숫자입니다.
 * ─────────────────────────────────────────────────────────────────────────
 *
 * 글자 단계는 넷이고 서로 다른 일을 합니다. 같은 회색으로 여럿을 적으면
 * 화면이 "글이 많다" 로만 읽혀서, 무엇을 먼저 볼지가 사라집니다.
 *
 *   회사 이름   text-h3 · ink        카드에서 가장 진한 것
 *   이유        text-body-sm · ink-soft
 *   한 걸음     text-body-sm · ink   바탕을 파서 구분합니다(아래 참고)
 *   단계 설명   text-caption · ink-muted   배지가 주인공이라 한 단계 낮춥니다
 */

/**
 * 배지가 이미 "잘 맞아요 / 한 걸음 필요해요 / 지금은 거리가 있어요" 를
 * 말합니다. 그래서 여기서는 같은 말을 되풀이하지 않고, 배지가 못 하는 말만
 * 짧게 덧붙입니다.
 */
const STAGE_NOTE: Record<Stage, string> = {
  fit: "지금 경험이 이 회사가 다루는 문제와 겹쳐요",
  step: "한 가지만 더 해두면 겹쳐요",
  far: "겹치는 경험이 아직 없을 뿐, 못 간다는 뜻은 아니에요",
};

/**
 * 칸이 비었을 때의 문장. 세 칸이 서로 다릅니다.
 *
 * 한 문장을 돌려쓰면 far 가 비었을 때도 "아직 없습니다" 가 나오는데, 그건
 * 사실 좋은 소식입니다. 칸마다 빈 것의 뜻이 달라서 문장도 달라야 합니다.
 */
const STAGE_EMPTY: Record<Stage, string> = {
  fit: "겹치는 회사가 아직 없어요. 아래 두 칸을 보세요.",
  step: "한 가지만 더 하면 되는 회사가 없어요.",
  far: "지금 순서를 미뤄 둘 회사가 없어요.",
};

/**
 * 회사 카드. 회사 선택 화면(`/companies`)의 목록 카드와 같은 표식·같은 이름
 * 활자를 씁니다 — 고르는 화면과 결과 화면에서 같은 회사가 다르게 생기면
 * 같은 회사인지 한 번 더 확인하게 됩니다.
 *
 * 다른 점은 아래 한 줄입니다. 목록 카드가 "3개 직무 · 근거 12건" 을 적는
 * 자리에, 여기서는 왜 이 칸에 있는지를 적습니다. 결과 화면에서 직무 수는
 * 답이 아닙니다.
 *
 * 직무 이름은 카드에 반복하지 않습니다. 이 화면 전체가 직무 하나라서
 * 카드마다 "백엔드" 를 적으면 같은 말이 화면에 수십 번 깔립니다.
 */
export function ReverseCompanyCard({ match }: { match: ReverseMatch }) {
  const { company, jobSlug, body, step } = match;

  const inside = (
    <>
      <div className="flex grow items-start gap-3 p-4">
        <CompanyMark
          name={company.name}
          logoSrc={company.logoSrc}
          mark={company.mark}
        />
        <div className="flex min-w-0 grow flex-col gap-1">
          {/* 이름과 상태 표시를 양 끝으로 벌립니다. 붙여 두면 "당근마켓 /
              당근 준비 중" 처럼 상태가 회사 이름의 일부로 읽힙니다. */}
          <div className="flex items-center justify-between gap-2">
            <span className="min-w-0 truncate text-h3 font-semibold">
              {company.name}
            </span>
            {company.status === "published" ? (
              <ArrowRightIcon size={16} className="shrink-0 text-ink-muted" />
            ) : (
              <span className="shrink-0 text-caption text-ink-muted">
                준비 중
              </span>
            )}
          </div>
          <p className="text-body-sm break-keep text-ink-soft">{body}</p>
        </div>
      </div>

      {/* 한 걸음은 "라벨 + 문장" 이 아니라 바탕을 파서 구분합니다.
          전에는 `한 걸음` 이라는 고정폭 라벨을 옆에 뒀는데 두 가지가
          틀렸습니다. 하나는 고정폭 한글이라 자간이 벌어져(text-meta 는
          0.07em) 글자가 흩어져 보였고, 다른 하나는 STEP 칸의 카드는 전부
          한 걸음이라 카드마다 같은 라벨을 다는 것이 군더더기였습니다.
          단계 배지가 이미 그 말을 합니다. */}
      {step && (
        <p className="border-t border-line bg-sunken px-4 py-3 text-body-sm break-keep text-ink">
          {step}
        </p>
      )}
    </>
  );

  const shape = "flex min-h-24 w-full flex-col overflow-hidden";

  /* 미게시 회사는 링크를 걸지 않습니다. 회사 선택 화면도 같은 이유로
     collecting 회사를 누르지 못하게 둡니다(CompanyList 의 aria-disabled 분기).

     "이 회사가 잘 맞아요" 라고 해 놓고 빈 화면으로 보내는 쪽이 더 나쁩니다.

     전에는 여기에 "data/published 로 넘어가면 그 조합은 파일이 아예 없어지고
     dynamicParams=false 라 그때는 진짜 404 가 된다" 고 적어 두었는데, 더 이상
     사실이 아닙니다(#157). 라우트가 디렉터리가 아니라 index.json 선언에서
     나오게 되면서(#136) 게시본은 선언 79 = 파일 79 로 맞고, 미게시 조합은
     선언 자체가 없어 링크가 그려지지 않습니다. 지금 이 분기는 fixture 로
     되돌아갔을 때를 위한 방어입니다. */
  return (
    <li className="flex">
      {company.status === "published" ? (
        <CardLink
          href={routes.companyResult(company.slug, jobSlug)}
          className={shape}
        >
          {inside}
        </CardLink>
      ) : (
        <div className={cardStyle("static", { className: shape })}>{inside}</div>
      )}
    </li>
  );
}

export function ReverseStages({ matches }: { matches: ReverseMatch[] | null }) {
  return (
    <>
      {STAGE_ORDER.map((stage) => {
        const inStage = matches?.filter((match) => match.stage === stage);

        return (
          <section key={stage} className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <StageBadge stage={stage} />
              <span className="text-caption text-ink-muted">
                {STAGE_NOTE[stage]}
              </span>
              {inStage && (
                <span className="ml-auto font-mono text-meta tabular-nums text-ink-muted">
                  {inStage.length}곳
                </span>
              )}
            </div>

            {!inStage ? (
              <div className={cardStyle("empty", { className: "p-6" })}>
                <p className="text-body-sm text-ink-muted">
                  아직 나누지 않았어요.
                </p>
              </div>
            ) : inStage.length === 0 ? (
              <div className={cardStyle("empty", { className: "p-6" })}>
                <p className="text-body-sm break-keep text-ink-muted">
                  {STAGE_EMPTY[stage]}
                </p>
              </div>
            ) : (
              <ul className="grid grid-cols-1 content-start gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {inStage.map((match) => (
                  <ReverseCompanyCard key={match.company.slug} match={match} />
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </>
  );
}
