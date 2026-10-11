import type { ReactNode } from "react";
import { cardStyle } from "@/components/ui/Card";

/**
 * 상세 페이지 본문의 카드 한 장. 결과 화면의 제안 카드와 같은 면·테두리를
 * 씁니다 — 카드에서 넘어온 사람이 "그 카드를 펼친 것" 으로 읽어야 합니다.
 *
 * 나중에 생성할 필드(완료 조건·힌트, 회사가 푼 순서)는 이 카드를 하나 더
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
    <section
      className={cardStyle("static", {
        className: "flex flex-col gap-4 p-5 sm:p-6",
      })}
    >
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="text-h2 font-semibold text-ink">{title}</h2>
        {caption && (
          <span className="text-caption text-ink-muted">{caption}</span>
        )}
      </div>
      {children}
    </section>
  );
}

/**
 * 옆 칸. 카드 한 장 안에 칸을 가는 선으로 나눕니다 — 칸마다 카드를 따로
 * 세우면 본문 카드와 무게가 같아져 어느 쪽이 주인지 흐려집니다.
 */
export function DetailAside({ children }: { children: ReactNode }) {
  return (
    <div
      className={cardStyle("static", {
        className: "flex flex-col divide-y divide-line",
      })}
    >
      {children}
    </div>
  );
}

export function AsideBlock({
  title,
  children,
}: {
  title?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 p-5">
      {title && (
        <h2 className="text-body-sm font-semibold text-ink">{title}</h2>
      )}
      {children}
    </div>
  );
}
