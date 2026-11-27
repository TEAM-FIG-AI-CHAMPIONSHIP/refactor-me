/**
 * 오류 수집(Sentry) 설정. 도구를 고른 근거는 #349 에 있습니다.
 *
 * DSN 이 없으면 꺼집니다. 그래서 값을 안 넣은 팀원의 로컬에서는 아무것도
 * 보내지 않고 앱은 그대로 돕니다.
 *
 * DSN 은 브라우저로 내려가는 값이라 숨길 수 없습니다. 이 값으로는 오류를
 * **보내기만** 할 수 있고 쌓인 것을 읽지는 못합니다. 남이 가짜 오류를 보내
 * 한도를 쓰는 것은 Sentry 프로젝트 설정의 Allowed Domains 로 막습니다.
 */
export const SENTRY_DSN = (process.env.NEXT_PUBLIC_SENTRY_DSN ?? "").trim();

export function errorTrackingEnabled(): boolean {
  return SENTRY_DSN !== "";
}

/**
 * 어디서 난 오류인지 가르는 이름. 프로덕션 · 미리보기 · 로컬을 섞어 두면
 * 실험하다 낸 오류와 실제 사용자 오류가 한 목록에 나옵니다.
 *
 * 배포 빌드는 GitHub Actions 에서 돌아 `NEXT_PUBLIC_VERCEL_ENV` 가 비어 있습니다.
 * 그래서 `vercel-deploy.yml` 의 Build 단계가 `NEXT_PUBLIC_SENTRY_ENVIRONMENT` 에
 * `production` · `preview` 를 넣습니다(#339).
 */
export const SENTRY_ENVIRONMENT =
  process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT ??
  process.env.NEXT_PUBLIC_VERCEL_ENV ??
  "local";

/**
 * 오류 수집만 켭니다. 성능 추적 · 세션 녹화는 켜지 않습니다 — 무료 한도를
 * 오류에만 쓰고, 화면 내용이나 입력값을 모으지 않기 위해서입니다.
 */
export const SENTRY_OPTIONS = {
  dsn: SENTRY_DSN,
  environment: SENTRY_ENVIRONMENT,
  tracesSampleRate: 0,
} as const;
