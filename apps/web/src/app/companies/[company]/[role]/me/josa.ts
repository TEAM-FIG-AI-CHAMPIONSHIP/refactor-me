/**
 * 낱말 끝 받침에 맞춰 조사를 붙입니다 — `검색 기반 근거 연결이에요`,
 * `토스는`. 경험 이름 · 회사 이름이 데이터에서 오므로 조사를 미리 정할 수
 * 없습니다.
 *
 * 끝 글자가 한글이 아니면(`API`, `GS25`) 받침이 있는 쪽으로 봅니다. 읽는
 * 소리로 가리려면 규칙이 더 필요한데, 경험 이름은 모두 한글로 끝납니다.
 */
export function withJosa(word: string, withFinal: string, without: string) {
  const last = word.trim().at(-1) ?? "";
  const code = last.charCodeAt(0) - 0xac00;
  if (code < 0 || code > 11171) return word + withFinal;
  return word + (code % 28 === 0 ? without : withFinal);
}
