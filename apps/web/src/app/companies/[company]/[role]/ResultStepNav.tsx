import { routes } from "@/lib/routes";
import { ArrowLeftIcon, ArrowRightIcon } from "@/components/ui/icons";
import { ButtonLink } from "@/components/ui/Button";
import { StepNav } from "@/components/ui/StepNav";

/**
 * 회사 결과 화면 맨 아래 단계 이동 줄.
 *
 * 전에는 여기에 `회사 선택` 하나만 있었습니다. 카드를 끝까지 읽고 내려온
 * 사람이 다음에 할 수 있는 일이 **되돌아가기뿐**이었습니다.
 *
 * 경험 입력 흐름을 이 화면에서 뺀 뒤(#295), 오른쪽 자리는 `내 경험 기준으로
 * 다시 보기`(`/me`) 대신 `내 경험으로 회사 찾기`(`/match`, 메인 화면 오른쪽
 * 박스와 같은 곳)로 바뀌었습니다. 경험 저장 여부와 무관하게 늘 보입니다 —
 * 전에는 경험을 넣은 사람에게만 보여서 클라이언트에서 판단해야 했지만,
 * 지금은 고정된 링크라 서버에서 그립니다.
 *
 * `align="between"` 은 그대로 둡니다 — 카드를 다 읽고 내려온 사람에게
 * `내 경험으로 회사 찾기` 는 이 화면이 권하는 다음 걸음이고, `회사 선택` 은
 * 처음으로 돌아가는 길이라 둘의 무게가 다릅니다(`StepNav` 주석).
 */
export function ResultStepNav() {
  return (
    <StepNav
      align="between"
      back={
        <ButtonLink variant="secondary" href={routes.companies}>
          <ArrowLeftIcon size={14} strokeWidth={1.7} />
          회사 선택
        </ButtonLink>
      }
      next={
        <ButtonLink variant="secondary" href={routes.match}>
          내 경험으로 회사 찾기
          <ArrowRightIcon size={16} />
        </ButtonLink>
      }
    />
  );
}
