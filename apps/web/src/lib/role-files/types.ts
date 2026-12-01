/**
 * 직무 파일 목록의 한 줄. "이 직무의 이 경험은 보통 이런 파일에 담긴다" 를 적습니다.
 *
 * `folders` 와 `fileNames` 중 하나만 맞아도 그 직무의 파일로 봅니다.
 */
export type RoleFileRule = {
  /** 어떤 경험의 파일인지. 사람이 읽는 이름이고 코드는 쓰지 않습니다. */
  experience: string;
  /** 파일 **바로 위** 폴더 이름. 더 위쪽 폴더는 보지 않습니다. */
  folders: readonly string[];
  /** 파일명(확장자 제외)에 들어가는 낱말. */
  fileNames: readonly string[];
};
