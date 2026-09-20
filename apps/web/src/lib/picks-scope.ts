/**
 * 담기 바구니를 나누는 키.
 *
 * 제안 id 는 조합 안에서만 유일해서 바구니를 회사×직무로 나눠 담습니다. 그
 * 키를 만드는 규칙이 여기 하나뿐이어야 합니다 — 쓰는 쪽에서 손으로 이으면
 * `{직무}/{회사}` 로 뒤집어 적어도 타입도 테스트도 잡아 주지 못하고, 바구니가
 * 말없이 갈라집니다.
 *
 * 바구니(`suggestion-picks.ts`) 안에 두지 않은 것은 서버·클라이언트 경계
 * 때문입니다. 그 파일은 `"use client"` 라 모든 export 가 클라이언트 참조가
 * 되고, 키를 만드는 결과 페이지는 서버 컴포넌트입니다.
 *
 *     Attempted to call scopeOf() from the server but scopeOf is on the client.
 *
 * 키는 서버가 만들고 바구니는 클라이언트가 씁니다. 그래서 규칙만 경계 밖에
 * 둡니다.
 */
export type Scope = string;

export function scopeOf(company: string, role: string): Scope {
  return `${company}/${role}`;
}
