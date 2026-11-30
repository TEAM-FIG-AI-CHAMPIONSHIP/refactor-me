/**
 * 실험 화면은 `ERROR_LAB=1` 로 띄운 서버에서만 열립니다.
 *
 * 다른 dev 경로처럼 `NODE_ENV` 로 막지 않는 이유: 이 실험은 프로덕션 빌드로
 * 재야 합니다(개발 모드는 코드가 줄지 않아 소스맵 비교가 안 됩니다).
 */
export function errorLabEnabled(): boolean {
  return process.env.ERROR_LAB === "1";
}
