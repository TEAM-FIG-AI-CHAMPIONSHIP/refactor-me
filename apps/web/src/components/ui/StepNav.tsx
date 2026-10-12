import type { ReactNode } from "react";

/**
 * 본문 아래 단계 이동 줄. 뒤로는 왼쪽 끝, 다음은 오른쪽 끝에 둡니다.
 *
 * 화살표가 가리키는 쪽과 버튼 자리를 맞춥니다 — `←` 는 왼쪽에, `→` 와 다음
 * 단계 버튼은 오른쪽에 있어야 누르기 전에 어디로 가는지 읽힙니다. 버튼
 * 하나짜리 화면(`/match` 진입, `/match/{역할}/result`)도 뒤로 버튼이 왼쪽
 * 끝에 놓여, 두 버튼짜리 화면의 뒤로 버튼과 같은 자리입니다.
 *
 * 전에는 둘 다 오른쪽에 모으고 회사 결과 화면(`/companies/{회사}/{직무}`)만
 * `align="between"` 으로 벌렸습니다. 그 화면처럼 양 끝에 두는 쪽이 더
 * 읽기 쉬워 모든 화면을 그렇게 맞췄고, 따로 고를 값은 없앴습니다.
 */
export function StepNav({
  back,
  next,
}: {
  back?: ReactNode;
  next?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      {back}
      {next}
    </div>
  );
}
