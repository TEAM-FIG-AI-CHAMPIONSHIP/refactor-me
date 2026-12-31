import { versionInfo } from "@/lib/version-info";

/**
 * 지금 떠 있는 배포가 어느 버전인지 알려 줍니다 (#341).
 *
 * 빌드할 때 한 번 만들어 둡니다. 담긴 값이 모두 빌드할 때 정해지고, 데이터
 * 파일도 그때만 옆에 있습니다. 그래서 `ANTHROPIC_MODEL` 을 Vercel 에서 바꾸면
 * 다시 올려야 여기에도 반영됩니다. Secret 으로 넣으면 빌드에 `[SENSITIVE]` 가
 * 들어오므로 일반 값으로 넣습니다.
 */
export const dynamic = "force-static";

export function GET() {
  return Response.json(versionInfo());
}
