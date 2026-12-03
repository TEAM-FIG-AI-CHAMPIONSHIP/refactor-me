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
  /**
   * 파일명(확장자 제외)이 **이 낱말로 끝날 때만** 맞는 낱말 (#384).
   *
   * `store` 처럼 짧아서 `fileNames` 에 넣으면 `StorePage.tsx` · `restoreSession.ts` 까지
   * 걸리는 낱말을 여기에 적습니다. 낱말 앞이 낱말의 경계여야 맞습니다 — 파일명의 처음,
   * `-` `_` `.` 뒤, 또는 소문자 뒤에 대문자로 시작할 때(`cartStore`)입니다. 그래서
   * `restore.ts` 는 맞지 않습니다.
   */
  fileNameEndings?: readonly string[];
};
