import { cardStyle } from "@/components/ui/Card";
import { ArrowRightIcon, CheckIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";

/**
 * `/me` 맨 위의 답 두 칸 — 이 회사 기준으로 내가 어디쯤이고(`지금 통하는
 * 경험`), 다음에 무엇을 하면 되나(`다음에 해 볼 경험`).
 *
 * 전에는 두 답이 본문 크기 문장과 칩 줄로 `내 경험` 칩 바로 아래 이어져,
 * 같은 모양의 칩이 세 줄 쌓였고 답이 설명처럼 읽혔습니다. 이제 카드 두 장으로
 * 나눠 화면에서 가장 먼저 읽히게 하고, 숫자는 크게 둡니다.
 *
 * 오른쪽 줄은 칩이 아니라 순위 목록입니다. 누르면 아래 프로젝트 창이 그
 * 경험의 탭으로 바뀝니다 — 줄의 프로젝트 수와 그 탭의 카드 수가 같습니다.
 *
 * 통하는 경험이 없다는 결과도 그대로 보여 줍니다. 그 자체로 쓸모 있는
 * 정보이고, 그럴수록 오른쪽 칸이 할 일을 말해 줍니다.
 */
export function ExperienceAtCompany({
  chosen,
  often,
  activeId,
  onPick,
}: {
  /**
   * 이 직무에서 고른 경험 전부와, 그것이 이 회사 프로젝트에 쓰이는지.
   * 쓰이는 것이 앞입니다.
   */
  chosen: { label: string; used: boolean }[];
  /** 아직 안 해 본 경험 중 이 회사 프로젝트에 많이 들어가는 것. */
  often: { id: string; label: string; count: number }[];
  /** 아래 창에서 지금 열린 경험 탭. */
  activeId?: string;
  onPick: (id: string) => void;
}) {
  const usedCount = chosen.filter((item) => item.used).length;
  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
      {/* `2 / 4` 처럼 분모를 숫자로만 두면 4 가 무엇인지 모릅니다 — 오른쪽
          칸의 경험까지 더한 수로 읽히기도 했습니다. 그래서 분모를 세지 않고
          **보여 줍니다**. 고른 경험을 다 늘어놓고 쓰이는 것에만 ✓ 를 달면,
          무엇 중 몇 개인지가 목록 자체로 보입니다. 위 `내 경험` 한 줄의 칩
          목록도 이 목록이 대신합니다. */}
      <section
        aria-labelledby="me-used"
        className={cardStyle("static", {
          className: "flex flex-col gap-3 p-5 sm:p-6",
        })}
      >
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="me-used" className="text-body-sm font-medium text-ink-soft">
            지금 통하는 경험
          </h2>
          {chosen.length > 0 && (
            <p className="text-body-sm text-ink-soft">
              <span className="font-mono text-h2 font-semibold tabular-nums text-ink">
                {usedCount}
              </span>
              개
            </p>
          )}
        </div>
        {chosen.length > 0 ? (
          <ul className="-mx-2 flex flex-col">
            {chosen.map(({ label, used }) => (
              <li
                key={label}
                className="flex min-h-11 items-center gap-3 px-2 py-1.5"
              >
                <span className="flex w-4 shrink-0 justify-center">
                  {used ? (
                    <CheckIcon size={16} className="text-accent" />
                  ) : (
                    <span
                      aria-hidden="true"
                      className="size-1 rounded-full bg-line-strong"
                    />
                  )}
                </span>
                <span
                  className={cn(
                    "text-body break-keep",
                    used ? "font-medium text-ink" : "text-ink-soft",
                  )}
                >
                  {label}
                  <span className="sr-only">
                    {used
                      ? " — 이 회사 프로젝트에 쓰여요"
                      : " — 이 회사 프로젝트에는 안 쓰여요"}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-body break-keep text-ink-soft">
            이 직무에서 고른 경험이 아직 없어요.
          </p>
        )}
        {chosen.length > 0 && usedCount === 0 && (
          <p className="text-body-sm break-keep text-ink-soft">
            이 회사 프로젝트에 쓰이는 경험은 아직 없어요. 오른쪽 경험부터 쌓아
            보세요.
          </p>
        )}
      </section>

      <section
        aria-labelledby="me-often"
        className={cardStyle("static", {
          className: "flex flex-col gap-3 p-5 sm:p-6",
        })}
      >
        <h2 id="me-often" className="text-body-sm font-medium text-ink-soft">
          다음에 해 볼 경험
        </h2>
        {often.length > 0 ? (
          <ol className="-mx-2 flex flex-col">
            {often.map(({ id, label, count }, index) => {
              const active = id === activeId;
              return (
                <li key={id}>
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => onPick(id)}
                    className={cn(
                      "group flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-btn px-2 py-1.5 text-left transition-colors",
                      "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                      active ? "bg-accent-tint" : "hover:bg-sunken",
                    )}
                  >
                    <span className="w-4 shrink-0 font-mono text-body-sm tabular-nums text-ink-soft">
                      {index + 1}
                    </span>
                    <span className="min-w-0 grow text-body font-medium break-keep text-ink">
                      {label}
                    </span>
                    <span className="shrink-0 text-body-sm whitespace-nowrap text-ink-soft">
                      프로젝트{" "}
                      <span className="font-mono tabular-nums">{count}</span>개
                    </span>
                    <ArrowRightIcon
                      size={14}
                      className={cn(
                        "shrink-0 transition-colors",
                        active
                          ? "text-accent"
                          : "text-ink-muted group-hover:text-accent",
                      )}
                    />
                  </button>
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="text-body break-keep text-ink-soft">
            이 회사 프로젝트에 들어가는 경험은 이미 다 해 봤어요.
          </p>
        )}
      </section>
    </div>
  );
}
