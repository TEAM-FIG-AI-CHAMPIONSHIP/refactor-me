/**
 * 카드에 보여 줄 판정 문장을 한 말투로 맞춥니다.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * `statement` 는 모델이 쓴 문장을 그대로 받습니다. 프롬프트가 끝맺음을 정하지
 * 않아서 회차마다 `~했습니다.` 와 `~했다` 가 섞여 나옵니다. 한 화면의 카드
 * 여덟 장이 서로 다른 말투로 끝나면 같은 종류의 문장으로 읽히지 않습니다.
 *
 * **`~했다` 로, 끝 마침표 없이 맞춥니다.** 다음 화면 경험 목록의 설명이 모두
 * `~해 봤다` 로 끝나서 같은 경험을 설명하는 문장끼리 말투가 같아지고, 끝
 * 마침표를 빼는 것은 디자인 시스템 규칙입니다.
 *
 * 프롬프트를 고치지 않고 화면에서 맞추는 이유 — 프롬프트를 고치면
 * `PROMPT_VERSION` 이 올라 서버 캐시와 시연용 고정 결과가 모두 낡은 것이
 * 됩니다. 이미 받아 둔 결과도 이 함수 하나로 맞춰집니다.
 *
 * 끝말만 봅니다. 문장 가운데는 건드리지 않습니다.
 * ─────────────────────────────────────────────────────────────────────────
 */

const HANGUL_BASE = 0xac00;
const JONG_COUNT = 28;
/** 받침 번호 — ㄴ · ㅂ · ㅆ */
const JONG_N = 4;
const JONG_B = 17;
const JONG_SS = 20;

function jongOf(syllable: string): number | null {
  const code = syllable.charCodeAt(0) - HANGUL_BASE;
  if (code < 0 || code > 11171) return null;
  return code % JONG_COUNT;
}

function withJong(syllable: string, jong: number): string {
  const code = syllable.charCodeAt(0) - HANGUL_BASE;
  return String.fromCharCode(HANGUL_BASE + code - (code % JONG_COUNT) + jong);
}

export function plainStatement(statement: string): string {
  let text = statement
    .trim()
    .replace(/[.。]+$/, "")
    .trimEnd();

  /* 했습니다 · 있습니다 → 했다 · 있다 */
  if (text.endsWith("습니다")) return text.slice(0, -3) + "다";

  /* 합니다 · 됩니다 → 한다 · 된다 (ㅂ 받침 → ㄴ 받침) */
  if (text.endsWith("니다") && text.length >= 3) {
    const before = text.at(-3)!;
    if (jongOf(before) === JONG_B) {
      return text.slice(0, -3) + withJong(before, JONG_N) + "다";
    }
  }

  /* 했어요 → 했다 */
  if (text.endsWith("어요") && text.length >= 3) {
    const before = text.at(-3)!;
    if (jongOf(before) === JONG_SS) text = text.slice(0, -2) + "다";
  }

  return text;
}
