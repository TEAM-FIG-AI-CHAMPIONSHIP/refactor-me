const HANGUL_FIRST = 0xac00;
const HANGUL_LAST = 0xd7a3;
/** 한 첫소리 · 가운뎃소리 묶음 안의 받침 가짓수(받침 없음 포함). */
const FINALS = 28;

/**
 * 목적격 조사 — 받침이 있으면 `을`, 없으면 `를`.
 *
 * 경험 이름 뒤에 붙입니다(`성능 병목 개선을 얻는 프로젝트`). 이름이 영문 ·
 * 숫자로 끝나면 읽는 법을 알 수 없어 `을(를)` 로 둡니다.
 */
export function objectParticle(word: string): string {
  const trimmed = word.trimEnd();
  const code = trimmed.codePointAt(trimmed.length - 1) ?? 0;
  if (code < HANGUL_FIRST || code > HANGUL_LAST) return "을(를)";
  return (code - HANGUL_FIRST) % FINALS === 0 ? "를" : "을";
}
