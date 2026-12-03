/**
 * GitHub 아이디를 다루는 함수 (#372). 화면과 서버가 같이 씁니다.
 *
 * 서버 전용 파일(`github-repository.ts`)에 두면 화면이 가져다 쓸 때 빌드가 깨지고,
 * 화면과 서버에 따로 두면 한쪽만 규칙이 바뀌어 화면이 통과시킨 아이디를 서버가
 * 거절할 수 있습니다.
 */

/**
 * GitHub 아이디 모양. 영문, 숫자, 하이픈으로 39자 이내이고 영문이나 숫자로
 * 시작합니다. GitHub 의 지금 규칙(하이픈으로 끝나거나 두 번 잇따르지 않음)보다
 * 느슨하게 둡니다. 옛 규칙으로 만든 아이디가 남아 있고, 아이디는 GitHub 으로
 * 보내지 않고 blame 결과와 대조하는 데만 씁니다.
 */
const GITHUB_LOGIN = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}$/;

/** 앞뒤 공백과 앞에 붙은 `@` 를 지웁니다. 프로필에서 `@아이디` 를 그대로 복사해 넣는 경우가 있습니다. */
export function cleanGithubLogin(value: string): string {
  return value.trim().replace(/^@/, "");
}

/** `cleanGithubLogin` 을 거친 값이 GitHub 아이디 모양인지. */
export function isGithubLogin(value: string): boolean {
  return GITHUB_LOGIN.test(value);
}

/**
 * 두 아이디가 같은 사람인지. GitHub 아이디는 대소문자를 가리지 않고, 비어 있는
 * 것(아이디를 넣지 않음)끼리는 같다고 봅니다.
 */
export function sameGithubLogin(
  a: string | null | undefined,
  b: string | null | undefined,
): boolean {
  return cleanGithubLogin(a ?? "").toLowerCase() === cleanGithubLogin(b ?? "").toLowerCase();
}
