/**
 * 팀 Discord 채널로 알림을 보냅니다 (#349).
 *
 * **알림은 본 작업을 방해하면 안 됩니다.** 그래서 세 가지를 지킵니다.
 *
 * - 주소(`DISCORD_ALERT_WEBHOOK_URL`)가 없으면 아무것도 안 합니다. 값을 안
 *   넣은 로컬과 테스트에서 조용히 넘어갑니다.
 * - 던지지 않습니다. Discord 가 죽었다고 사용자 요청이 실패하면 안 됩니다.
 * - 오래 기다리지 않습니다. 실패 응답이 알림 때문에 늦어지는 폭을 묶습니다.
 *
 * 웹훅 주소는 비밀입니다. 주소를 아는 사람은 누구나 그 채널에 글을 올릴 수
 * 있어서 환경변수로만 받습니다.
 */
const SEND_TIMEOUT_MS = 3_000;

/** Discord 는 한 메시지를 2,000자로 자릅니다. 넘으면 400 으로 거절합니다. */
const MAX_CONTENT_LENGTH = 1_900;

export type AlertResult = "sent" | "skipped" | "failed";

export async function sendDiscordAlert(content: string): Promise<AlertResult> {
  const url = (process.env.DISCORD_ALERT_WEBHOOK_URL ?? "").trim();
  if (url === "") return "skipped";

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        content: content.slice(0, MAX_CONTENT_LENGTH),
        /* 본문에 `@everyone` 같은 글자가 섞여도 사람을 부르지 않게 합니다. */
        allowed_mentions: { parse: [] },
      }),
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    });
    return response.ok ? "sent" : "failed";
  } catch {
    return "failed";
  }
}
