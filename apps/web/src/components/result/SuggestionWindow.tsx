import type { ReactNode } from "react";
import { TerminalWindow } from "@/components/ui/TerminalWindow";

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
 *
 * `/me` 도 같은 창 하나를 씁니다. 그쪽은 창 안을 칸으로 나누고 칸마다 이름이
 * 있어, 창 제목과 설명 없이 칸부터 시작합니다(`title` 생략).
 */
export function SuggestionWindow({
  command,
  title,
  caption,
  children,
}: {
  command: string;
  title?: string;
  caption?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <TerminalWindow title={command} bodyClassName="bg-paper p-4 sm:p-6">
      {/* 창 몸통의 기본 글꼴은 고정폭이라 고딕으로 되돌립니다. */}
      <section className="flex flex-col gap-5 font-sans">
        {title && (
          <div className="flex flex-col gap-1">
            <h2 className="text-h1 font-semibold text-ink">{title}</h2>
            {caption && <p className="text-body text-ink-soft">{caption}</p>}
          </div>
        )}
        {children}
      </section>
    </TerminalWindow>
  );
}
