import { ExternalIcon } from "@/components/ui/icons";

/**
 * 회사 채용 목록으로 나가는 줄. 영역 칩 바로 아래에 붙습니다.
 *
 * 칩은 "이 회사가 글로 다룬 주제 + 그 주제로 열린 공고 N건" 까지만 말하고
 * 멈춥니다. 그 N건이 무엇인지 보려면 화면을 떠나야 하는데, 전에는 떠날 문이
 * 없어 사용자가 회사 이름을 직접 검색해야 했습니다. 칩이 센 대상 바로 옆이
 * 그 문의 자리입니다.
 *
 * 공고 하나로 바로 보내지 않고 목록으로 보냅니다. 화면은 빌드 시점에 굽는데
 * 공고는 그 뒤에도 닫히므로, 개별 주소를 박아 두면 언제부터 죽었는지 모르는
 * 링크가 됩니다. 목록 페이지는 닫힌 공고를 스스로 걷어내니 "지금 열린 것" 을
 * 회사가 답하게 둡니다 — 문구가 `지금 열린 공고` 라고 약속하는 것도 그래서
 * 지킬 수 있습니다.
 *
 * `href` 가 없으면 아무것도 그리지 않습니다. 크롤러가 닿지 못한 회사가 있고,
 * 주소를 추측해서 채우면 틀렸을 때 확인할 길이 없기 때문입니다. 자리를
 * 비워 두는 편이 엉뚱한 곳으로 보내는 것보다 낫습니다.
 *
 * ── 색을 주지 않는 이유 ──────────────────────────────────────────────────
 *
 * `globals.css` 의 `a` 규칙(강조색, hover 시 진한 강조색 + 밑줄)을 그대로
 * 받습니다. 이 저장소의 약속이 **옮겨 가는 것(링크·새 탭)만 강조색이고,
 * 제자리에서 켜고 끄는 것은 먹색**이기 때문입니다 — `SuggestionCards.tsx`
 * 와 `MyStages.tsx` 에 같은 말이 적혀 있고, 옆의 근거 링크들도 색 클래스
 * 없이 `text-caption` 만 씁니다. 이 줄은 정말로 옮겨 갑니다.
 *
 * 처음에는 `text-ink-soft` 로 조용히 두려 했는데 두 가지가 어긋났습니다.
 * 규칙과 반대인 것이 하나. 그리고 Tailwind v4 는 `utilities` 레이어를
 * `base` 뒤에 두므로 명시도와 무관하게 `.text-ink-soft` 가 `a` 와 `a:hover`
 * 의 색을 **둘 다** 이깁니다. 밑줄만 남아 `회색 + hover 시 밑줄` 이라는, 앱
 * 어디에도 없는 상태가 만들어졌습니다. 일부러 먹색으로 둘 때는 `Button.tsx`
 * 처럼 밑줄까지 함께 꺼야 합니다.
 */
export function CareersLink({
  href,
  companyName,
}: {
  href?: string;
  companyName: string;
}) {
  if (!href) return null;

  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      /* 칩 줄에 딸린 각주라 본문(`text-body`)보다 한 단계 작습니다. 칩과 같은
         크기로 두면 칩 한 장이 더 붙은 것처럼 읽힙니다. 색 클래스는 없습니다
         — 위 주석 참고. */
      className="inline-flex w-fit items-center gap-1.5 text-caption"
    >
      채용 페이지에서 지금 열린 공고 보기
      <span className="sr-only"> — {companyName} (새 탭)</span>
      <ExternalIcon size={12} strokeWidth={1.5} className="shrink-0" />
    </a>
  );
}
