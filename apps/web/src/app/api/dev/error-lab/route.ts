import { analyzeRepositoryForLab } from "@/lib/error-lab/boom";
import { errorLabEnabled } from "@/lib/error-lab/enabled";
import { reportHandledServerError } from "@/lib/error-tracking/report";

/**
 * E. 처리하지 않은 오류 — Next 가 500 으로 바꾸고 `onRequestError` 로 넘깁니다.
 * F. 잡아서 실패 응답으로 돌려주는 오류 — 저장소 분석 실패와 같은 모양입니다.
 *    Next 입장에서는 정상 응답이라, 직접 보내지 않으면 수집되지 않습니다.
 */
export async function GET(request: Request): Promise<Response> {
  if (!errorLabEnabled()) return new Response(null, { status: 404 });

  const labCase = new URL(request.url).searchParams.get("case");

  if (labCase === "E") analyzeRepositoryForLab("E-route-handler");

  if (labCase === "F") {
    try {
      analyzeRepositoryForLab("F-handled");
    } catch (error) {
      await reportHandledServerError(error, "lab_handled");
      return Response.json({ ok: false, reason: "lab_handled" }, { status: 502 });
    }
  }

  return Response.json({ ok: false, reason: "unknown_case" }, { status: 400 });
}
