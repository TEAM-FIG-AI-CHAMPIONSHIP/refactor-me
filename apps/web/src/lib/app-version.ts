/**
 * 지금 떠 있는 배포의 버전입니다 (#341). 규칙은 `docs/releases.md` 에 있습니다.
 *
 * 운영에 올릴 때 `vercel-deploy.yml` 의 Build 단계가 두 값을 넣습니다. 빌드할
 * 때 코드에 박히는 값이라 브라우저에서도 읽을 수 있습니다.
 *
 * 미리보기와 로컬에는 버전이 없어 `unreleased` 입니다. 빈 글자로 두지 않는
 * 이유는 기록에서 "버전이 없는 배포" 와 "값을 빠뜨린 것" 이 똑같아 보여서입니다.
 */
export const UNRELEASED = "unreleased";

export const APP_VERSION =
  process.env.NEXT_PUBLIC_APP_VERSION || UNRELEASED;

/** 빌드한 커밋. 배포 워크플로를 거치지 않은 빌드(로컬)에서는 비어 있습니다. */
export const APP_COMMIT = process.env.NEXT_PUBLIC_APP_COMMIT || null;
