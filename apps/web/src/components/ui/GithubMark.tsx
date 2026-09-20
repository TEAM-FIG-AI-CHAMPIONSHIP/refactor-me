/**
 * GitHub 공식 마크.
 *
 * `icons.tsx` 의 `GithubIcon` 은 손으로 그린 단순화 도형이라 GitHub 로 읽히지
 * 않습니다. 디자인 시스템이 정해 둔 대로(`docs/design-system.md` 외부 브랜드
 * 마크) **실제 브랜드를 가리키는 자리에는 그 브랜드의 공식 마크**를 씁니다.
 *
 * 색이 고정된 그림이라 라이트·다크 두 장을 두고 CSS 로 한 장을 숨깁니다 —
 * `Logo.tsx` · `RepoField.tsx` 와 같은 방식입니다. 그 둘이 같은 코드를 각자
 * 갖고 있었는데, 쓰는 자리가 셋이 되어 여기로 모읍니다.
 */
export function GithubMark({ size = 16 }: { size?: number }) {
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/icons/github-mark-light.svg"
        alt=""
        aria-hidden="true"
        width={size}
        height={size}
        style={{ width: size, height: size }}
        className="theme-light-only block shrink-0"
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/icons/github-mark-dark.svg"
        alt=""
        aria-hidden="true"
        width={size}
        height={size}
        style={{ width: size, height: size }}
        className="theme-dark-only block shrink-0"
      />
    </>
  );
}
