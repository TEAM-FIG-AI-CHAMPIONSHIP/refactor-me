import type { ReactNode } from "react";

/**
 * 상세 페이지의 절 하나. 결과 화면의 묶음 제목(`GroupTitle`)과 같은 머리를
 * 씁니다 — 카드에서 넘어온 사람이 같은 제품 안이라고 읽어야 합니다.
 *
 * 나중에 생성할 필드(완료 조건·힌트, 회사가 푼 순서)는 이 절을 하나 더
 * 끼우는 것으로 들어옵니다. 지금은 그 자리를 비워 두지 않습니다 — 빈 칸은
 * "준비 중" 이라고 말하는 것과 같고, 언제 채워질지 약속할 수 없습니다.
 */
export function DetailSection({
  title,
  caption,
  children,
}: {
  title: string;
  caption?: string;
  children: ReactNode;
}) {
  return (
    <section className="flex max-w-3xl flex-col gap-3.5">
      <div className="flex flex-wrap items-baseline gap-3 border-b border-line-strong pb-2.5">
        <h2 className="text-h2 font-semibold text-ink">{title}</h2>
        {caption && (
          <span className="text-caption text-ink-muted">{caption}</span>
        )}
      </div>
      {children}
    </section>
  );
}
