"use client";

import Link from "next/link";
import { useExperience } from "@/lib/experience-store";
import { cn } from "@/lib/cn";

/**
 * 이 제안을 시작하려면 있어야 하는 경험과 내 경험을 대조합니다.
 *
 * 경험은 브라우저에만 있어서 이 칸만 클라이언트에서 그립니다. 경험을 안
 * 넣었으면 대조하지 않습니다 — 전부 "아직 없음" 으로 그리면 사실이 아닌
 * 말을 하게 됩니다. 대신 넣으러 가는 링크를 둡니다.
 *
 * `fallback` 은 사례 페이지가 씁니다. 사례는 출발점 경험이 있어야 성립하므로
 * (`DeepenSuggestion.fromItemIds`), 모자라면 같은 영역의 문제 한 장을 권합니다.
 */
export function PrereqExperience({
  itemIds,
  itemLabels,
  catalogVersion,
  experienceHref,
  fallback,
}: {
  itemIds: string[];
  itemLabels: Record<string, string>;
  catalogVersion: number;
  experienceHref: string;
  fallback?: { title: string; href: string };
}) {
  const input = useExperience(catalogVersion);
  const hasInput = !!input && input.itemIds.length > 0;
  const chosen = new Set(input?.itemIds ?? []);
  const missing = itemIds.filter((id) => !chosen.has(id));

  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-1.5">
        {itemIds.map((id) => {
          const have = hasInput && chosen.has(id);
          return (
            <li key={id} className="flex items-start gap-2 text-body-sm">
              {hasInput && (
                <span
                  aria-hidden="true"
                  className={cn("font-mono", have ? "text-accent" : "text-ink-muted")}
                >
                  {have ? "✓" : "○"}
                </span>
              )}
              <span className={have ? "text-ink" : "text-ink-soft"}>
                {itemLabels[id] ?? id}
                {hasInput && (
                  <span className="text-ink-muted">
                    {have ? " · 해 봤어요" : " · 아직 없어요"}
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ul>

      {!hasInput && (
        <Link href={experienceHref} className="self-start text-body-sm font-medium">
          내 경험 넣고 비교하기 →
        </Link>
      )}

      {hasInput && missing.length > 0 && fallback && (
        <p className="text-body-sm break-keep text-ink-soft">
          이 사례는 위 경험이 있을 때 성립해요. 먼저{" "}
          <Link href={fallback.href}>{fallback.title}</Link> 부터 만들어 보세요.
        </p>
      )}
    </div>
  );
}
