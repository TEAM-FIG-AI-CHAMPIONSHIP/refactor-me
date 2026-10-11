import type { Evidence } from "@/types/data";
import { ExternalIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";

/**
 * 근거 글을 펼친 채로 보여 줍니다. 카드에서는 접어 두었지만(`EvidenceLinks`)
 * 상세 페이지는 "이 제안이 어디서 왔나" 를 보러 온 자리라 접지 않습니다.
 *
 * 본문은 싣지 않습니다(`types/data.ts` 의 `Evidence`). 제목·발행 연월·원문
 * 링크까지입니다. 발행일이 빈 글은 연월을 생략합니다.
 *
 * `large` 는 사례 페이지 맨 위에 씁니다. 사례는 원문을 먼저 읽고 따라 하는
 * 것이라, 옆 칸 링크 한 줄로 두면 출발점이 보이지 않습니다.
 */
export function EvidenceList({
  items,
  large = false,
}: {
  items: Evidence[];
  large?: boolean;
}) {
  return (
    <ul className={cn("flex flex-col", large ? "gap-4" : "gap-3")}>
      {items.map((item) => (
        <li key={item.id} className="flex flex-col gap-1">
          <a
            href={item.url}
            target="_blank"
            rel="noreferrer"
            className={cn(
              "inline-flex items-start gap-1.5 break-keep",
              large ? "text-h3 font-semibold" : "text-body-sm",
            )}
          >
            {item.title}
            <ExternalIcon
              size={large ? 14 : 12}
              strokeWidth={1.5}
              className={cn("shrink-0", large ? "mt-1.5" : "mt-1")}
            />
          </a>
          {item.publishedAt && (
            <span className="font-mono text-meta text-ink-muted tabular-nums">
              {item.publishedAt.slice(0, 7).replace("-", ".")}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
