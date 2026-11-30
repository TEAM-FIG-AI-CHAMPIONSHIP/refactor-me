/**
 * GitHub 저장소 주소를 읽는 순수 함수.
 *
 * node:fs 등 서버 전용 API 에 기대지 않아서, 저장소 입력 화면(클라이언트)과
 * 저장소 분석(서버)이 같은 주소 검증을 씁니다.
 *
 * 예전에는 저장소에서 기술 키워드를 뽑는 추출기도 여기 있었습니다. 그것을 쓰던
 * `/api/repo-keywords` 를 저장소 분석이 대신하게 되어(#167) 함께 지웠고(#365),
 * 파일 이름만 그때 그대로입니다.
 */

const GITHUB_URL_RE =
  /^(?:https?:\/\/)?(?:www\.)?github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?\/?$/;

/**
 * "https://github.com/owner/repo" 형태(.git 접미사·후행 슬래시·프로토콜 생략
 * 허용)만 owner/repo로 뽑는다. 추가 경로 세그먼트(/tree/main 등)가 붙으면 null.
 */
export function parseGithubUrl(
  input: string,
): { owner: string; repo: string } | null {
  const match = GITHUB_URL_RE.exec(input.trim());
  if (!match) return null;
  const [, owner, repo] = match;
  if (owner === "." || owner === ".." || repo === "." || repo === "..")
    return null;
  return { owner, repo };
}

/**
 * 화면에 적을 짧은 저장소 이름. 주소 → 이름.
 *
 * 주소 전체는 길어서 저장소 이름만 적습니다. 다른 사람의 같은 이름 저장소가
 * 같이 있을 때만 그 둘을 `owner/이름` 으로 적어 가릅니다. 주소로 읽히지
 * 않는 값(옛 `owner/repo` 입력 등)은 그대로 둡니다.
 */
export function shortRepositoryNames(urls: string[]): Map<string, string> {
  const parsed = urls.map((url) => ({ url, parts: parseGithubUrl(url) }));
  const sameName = new Map<string, number>();
  for (const { parts } of parsed) {
    if (parts) sameName.set(parts.repo, (sameName.get(parts.repo) ?? 0) + 1);
  }

  return new Map(
    parsed.map(({ url, parts }) => [
      url,
      !parts
        ? url
        : (sameName.get(parts.repo) ?? 0) > 1
          ? `${parts.owner}/${parts.repo}`
          : parts.repo,
    ]),
  );
}
