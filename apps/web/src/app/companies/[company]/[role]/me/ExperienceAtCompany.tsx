import { Chip } from "@/components/ui/Chip";
import { CheckIcon, PlusIcon } from "@/components/ui/icons";

/**
 * `/me` 맨 위, `내 경험` 바로 아래의 두 줄 — 이 회사 기준으로 내가 어디쯤이고,
 * 다음에 무엇을 하면 되나(`experienceAtCompany()`).
 *
 * 칩은 카드의 칩과 같은 모양입니다. 쓰이는 경험은 ✓ 칩(`selected`), 아직 안
 * 해 본 경험은 + 칩(이름표)이라, 여기서 본 이름을 아래 카드에서 같은 모양으로
 * 다시 찾을 수 있습니다.
 *
 * + 칩은 아래 창에서 그 경험을 얻는 프로젝트를 모은 칸으로 내려가는
 * 링크입니다. 칩의 프로젝트 수와 그 칸의 카드 수가 같습니다.
 *
 * 문장은 가제입니다 — 문구는 #327 에서 다시 정합니다.
 */
export function ExperienceAtCompany({
  chosenCount,
  used,
  often,
}: {
  /** 이 직무에서 고른 경험 수. */
  chosenCount: number;
  /** 고른 경험 중 이 회사 프로젝트에 쓰이는 것의 이름. */
  used: string[];
  /**
   * 아직 안 해 본 경험 중 이 회사 프로젝트에 많이 들어가는 것. `href` 는 아래
   * 창에서 그 경험의 칸입니다.
   */
  often: { label: string; count: number; href: string }[];
}) {
  return (
    <div className="flex flex-col gap-5">
      {chosenCount > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-body text-ink">
            {used.length > 0 ? (
              <>
                고른 경험{" "}
                <span className="font-mono tabular-nums">{chosenCount}</span>개
                중 <span className="font-mono tabular-nums">{used.length}</span>
                개가 이 회사 프로젝트에 쓰여요
              </>
            ) : (
              <>
                고른 경험{" "}
                <span className="font-mono tabular-nums">{chosenCount}</span>개
                중 이 회사 프로젝트에 쓰이는 것은 아직 없어요
              </>
            )}
          </p>
          {used.length > 0 && (
            <ul className="flex flex-wrap gap-1.5">
              {used.map((name) => (
                <li key={name}>
                  <Chip tone="selected" className="gap-1 font-normal">
                    <CheckIcon size={12} className="text-accent" />
                    {name}
                  </Chip>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {often.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-body text-ink">
            아직 안 해 본 경험 중 이 회사 프로젝트에 많이 들어가는 거예요
          </p>
          <ul className="flex flex-wrap gap-1.5">
            {often.map(({ label, count, href }) => (
              <li key={label}>
                <a
                  href={href}
                  className="group rounded-pill focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  <Chip className="gap-1 font-normal transition-colors group-hover:text-accent">
                    <PlusIcon size={12} className="text-ink-soft" />
                    {label}
                    <span className="text-ink-soft">
                      · 프로젝트{" "}
                      <span className="font-mono tabular-nums">{count}</span>개
                    </span>
                  </Chip>
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
