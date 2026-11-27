import { sendDiscordAlert, type AlertResult } from "@/lib/alerts/discord";
import { reportHandledServerError } from "@/lib/error-tracking/report";
import type { AnalysisFailureCause } from "./client";
import type { RepositoryAnalysisFailure } from "./types";

/**
 * 저장소 분석이 **우리 쪽 사정으로** 실패하면 팀에 알립니다 (#339 · #349).
 *
 * 알리는 것과 안 알리는 것을 가릅니다. 주소를 잘못 넣었거나 비공개 저장소인
 * 것은 사용자가 고칠 일이라 알리지 않습니다 — 그것까지 보내면 채널이 시끄러워져
 * 정작 봐야 할 알림을 놓칩니다.
 *
 * **저장소 주소는 보내지 않습니다.** 누가 무엇을 분석하려 했는지는 개인정보에
 * 가깝고, 원인을 찾는 데는 이유 · 직무 · 시각이면 충분합니다.
 */
const GUIDE: Partial<Record<RepositoryAnalysisFailure, { meaning: string; todo: string }>> = {
  llm_unavailable: {
    meaning: "Anthropic 호출이 실패했습니다.",
    todo: "잠깐이면 저절로 풀립니다. 반복되면 Anthropic 상태 페이지를 봅니다.",
  },
  analysis_credit_exhausted: {
    meaning: "Anthropic 계정 잔액이 없습니다.",
    todo: "콘솔에서 잔액을 채웁니다. 채울 때까지 모든 분석이 실패합니다.",
  },
  analysis_budget_exceeded: {
    meaning: "입력이 토큰 상한(6만)을 넘어 부르지 않았습니다.",
    todo: "한두 번이면 큰 저장소입니다. 반복되면 근거 선별 크기를 봅니다.",
  },
  analysis_timeout: {
    meaning: "GitHub 수집이나 모델 호출이 제한 시간을 넘겼습니다.",
    todo: "한두 번이면 넘어갑니다. 반복되면 GitHub · Anthropic 상태를 봅니다.",
  },
  invalid_llm_response: {
    meaning: "모델 응답을 쓸 수 없었습니다(잘렸거나, 형식이 틀렸거나, 전부 검증에서 탈락).",
    todo: "반복되면 프롬프트와 출력 상한을 봅니다. 이 호출은 과금됐습니다.",
  },
  github_auth_failed: {
    meaning: "GitHub 이 `GITHUB_TOKEN` 을 거절했습니다(만료 · 폐기 · 권한 변경).",
    todo: "새 토큰(공개 저장소 읽기 전용)을 Vercel 에 넣고 다시 배포합니다. 그때까지 모든 분석이 실패합니다.",
  },
  github_rate_limited: {
    meaning: "GitHub API 한도에 걸렸습니다.",
    todo: "프로덕션에 `GITHUB_TOKEN` 이 붙어 있는지 봅니다. 없으면 익명 한도(IP 당 시간 60회)입니다.",
  },
};

const CAUSE_GUIDE: Record<AnalysisFailureCause, { meaning: string; todo: string }> = {
  key_missing: {
    meaning: "`ANTHROPIC_API_KEY` 가 없습니다.",
    todo: "Vercel 환경변수에 키를 넣고 다시 배포합니다.",
  },
  key_invalid: {
    meaning: "Anthropic 이 키를 거절했습니다(만료 · 폐기 · 권한 없음).",
    todo: "콘솔에서 키 상태를 보고, 새 키를 Vercel 에 넣은 뒤 다시 배포합니다. 그때까지 모든 분석이 실패합니다.",
  },
  model_not_found: {
    meaning: "모델 이름이 없습니다(지원 종료됐거나 `ANTHROPIC_MODEL` 이 틀림).",
    todo: "쓸 수 있는 모델로 바꿉니다. 그때까지 모든 분석이 실패합니다.",
  },
  upstream_error: {
    meaning: "Anthropic 쪽 오류입니다(과부하 · 5xx 등).",
    todo: "잠깐이면 저절로 풀립니다. 반복되면 Anthropic 상태 페이지를 봅니다.",
  },
};

/**
 * 같은 이유는 이 시간 안에 한 번만 알립니다.
 *
 * 키가 만료되면 누르는 사람마다 같은 실패가 납니다. 그걸 전부 보내면 채널이
 * 같은 글로 덮입니다. **프로세스 메모리에 둡니다** — 서버리스는 인스턴스가
 * 여럿이고 수시로 새로 떠서 정확히 한 번은 아니지만, 저장소를 따로 두지 않고
 * 얻을 수 있는 만큼입니다. 오류 건수는 Sentry 가 빠짐없이 셉니다.
 */
const QUIET_MS = 10 * 60 * 1_000;
const lastSentAt = new Map<string, number>();

export function clearAlertHistory(): void {
  lastSentAt.clear();
}

export function shouldAlert(reason: RepositoryAnalysisFailure): boolean {
  return reason in GUIDE;
}

function koreaTime(now: Date): string {
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    dateStyle: "short",
    timeStyle: "short",
  }).format(now);
}

export function buildAlertMessage(
  reason: RepositoryAnalysisFailure,
  context: { roleId: string; cause?: AnalysisFailureCause },
  now: Date = new Date(),
): string {
  const guide = (context.cause && CAUSE_GUIDE[context.cause]) || GUIDE[reason];
  const label = context.cause ? `${reason} (${context.cause})` : reason;
  const environment = process.env.VERCEL_ENV ?? "local";
  return [
    `**저장소 분석 실패 — \`${label}\`**`,
    guide ? `무슨 일: ${guide.meaning}` : null,
    guide ? `할 일: ${guide.todo}` : null,
    `직무 \`${context.roleId}\` · 환경 \`${environment}\` · ${koreaTime(now)}`,
  ]
    .filter((line) => line !== null)
    .join("\n");
}

export async function notifyAnalysisFailure(
  reason: RepositoryAnalysisFailure,
  context: { roleId: string; cause?: AnalysisFailureCause },
): Promise<AlertResult> {
  if (!shouldAlert(reason)) return "skipped";

  const label = context.cause ? `${reason}:${context.cause}` : reason;

  /* Sentry 에는 조용한 시간과 상관없이 매번 남깁니다. 건수를 세는 곳입니다. */
  const tracked = reportHandledServerError(
    new Error(`repository-analysis ${label}`),
    label,
  ).catch(() => undefined);

  const now = Date.now();
  const last = lastSentAt.get(label);
  if (last !== undefined && now - last < QUIET_MS) {
    await tracked;
    return "skipped";
  }
  lastSentAt.set(label, now);

  const [sent] = await Promise.all([
    sendDiscordAlert(buildAlertMessage(reason, context)),
    tracked,
  ]);
  return sent;
}
