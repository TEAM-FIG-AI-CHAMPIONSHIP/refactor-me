import { CheckIcon } from "./icons";
import { cn } from "@/lib/cn";

/**
 * 고를 수 있는 것 옆에 놓는 체크 표시. **앱의 체크박스는 전부 이것입니다.**
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 전에는 같은 표시가 세 곳에 따로 있었고 셋이 다 달랐습니다 — 카탈로그 카드와
 * 확인 칸은 동그라미에 고른 것만 표시, 제안 카드는 각진 네모에 늘 표시.
 * 한 사람이 세 화면을 지나가는데 고르는 방식이 매번 다르게 보였습니다.
 *
 * **안 고른 상태에도 그립니다.** 표시가 없으면 읽기만 하는 것과 구별되지
 * 않아서, 누를 수 있다는 걸 눌러 봐야 알게 됩니다. 대신 안 고른 쪽은
 * 테두리만 그려 목록이 시끄러워지지 않게 합니다.
 *
 * 모양은 디자인 시스템이 정해 둔 그대로입니다 — **각진 2px 네모에 진한
 * 테두리**(`docs/design-system.md` 체크박스). 동그라미는 라디오(하나만 고름)의
 * 모양이라 다중 선택에 쓰지 않고, 흐린 테두리는 "표시" 로 읽혀 "조작" 으로
 * 읽히지 않습니다.
 * ─────────────────────────────────────────────────────────────────────────
 */
export function CheckMark({
  checked,
  placement = "corner",
}: {
  checked: boolean;
  /**
   * `corner` 카드 오른쪽 위에 겹쳐 놓습니다. 쓰는 쪽이 `relative` 와 자리를
   *          비울 여백(`pr-10`)을 가집니다 — 표시가 흐름 안에 있으면 누르는
   *          순간 글자가 옆으로 밀립니다.
   * `inline` 글줄 앞에 놓습니다. 본문(14px)과 나란히 서도록 한 단계 작습니다.
   */
  placement?: "corner" | "inline";
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex items-center justify-center rounded-[2px] border transition-colors",
        placement === "corner"
          ? "absolute top-3.5 right-3.5 size-[18px]"
          : "mt-[5px] size-4 shrink-0",
        checked
          ? "border-accent bg-accent text-accent-on"
          : /* 누를 수 있는 자리에 커서가 오면 테두리도 같이 반응합니다. 카드
               테두리만 바뀌고 네모가 가만히 있으면, 네모가 상관없는 장식으로
               읽힙니다 — 빈 네모를 그린 목적과 반대가 됩니다.

               `group` 은 쓰는 쪽에서 **실제로 눌리는 영역**에 답니다. 확인 칸
               카드처럼 카드 일부만 눌리는 경우가 있어서, 카드 전체에 달면
               안 눌리는 자리에서도 네모가 켜집니다. */
            "border-ink-muted bg-surface group-hover:border-accent",
      )}
    >
      {checked && <CheckIcon size={11} strokeWidth={2.6} />}
    </span>
  );
}
