"use client";

import { useSyncExternalStore } from "react";
import type { Scope } from "./picks-scope";

/**
 * 해볼 것으로 고른 제안 항목.
 *
 * 한 회사에 제안이 일곱 개씩 붙는데 다 할 수는 없습니다. 체크는 진척 추적이
 * 아니라 "이번에 할 것 고르기" 입니다.
 *
 * 일부러 저장하지 않습니다. 로그인이 없으니 남길 곳은 이 브라우저뿐인데,
 * 체크리스트는 몇 주에 걸쳐 하는 일이라 기기를 바꾸면 사라집니다. 지켜주지
 * 못할 것을 지켜주는 것처럼 보이는 UI 를 두지 않기로 했습니다. 대신 고른
 * 것을 마크다운으로 내보내 각자 쓰는 도구로 가져가게 합니다.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 바구니는 회사×직무로 나눠 담습니다
 *
 * 바구니 키가 제안 id 하나뿐이던 때에는 올리브영에서 담은 할 일이 넥스트리
 * 화면의 내보내기에 섞여 나왔습니다. 제안 id 가 조합 안에서만 유일했기
 * 때문입니다 — 한국어 제목은 ASCII 슬러그로 남는 글자가 없어 624개 중 208개가
 * `sg-suggestion*` 로 몰렸습니다(#185).
 *
 * **그 원인은 `#192` 가 없앴습니다.** id 는 이제 내용 해시로 매겨 조합을
 * 넘어서도 유일합니다(문구만 다시 쓴 카드는 처음 매긴 id 를 그대로 둡니다, #252). 그래도 이 키는 그대로 둡니다 — 내보내기(`selectExport`)가
 * "고른 것이 있는지" 를 볼 때 다른 조합에서 담은 것이 끼면 안 됩니다. 바구니가
 * id 규칙에 기대지 않아야 id 규칙이 또 바뀌어도 그대로 맞습니다.
 *
 * 화면을 옮길 때 비우는 방법은 쓰지 않습니다. 담아 둔 것을 말없이 잃습니다.
 * ─────────────────────────────────────────────────────────────────────────
 */
export type Pick = { title: string; steps: string[] };
export type Picks = Record<string, Pick>;

const EMPTY: Picks = {};

/** 조합 키 → 그 조합에서 담은 것. */
let baskets: Record<Scope, Picks> = {};
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

/* getSnapshot 은 값이 같으면 같은 참조를 돌려줘야 합니다. 매번 새 객체를
   만들면 무한 렌더입니다. 그래서 빈 조합은 그때그때 `{}` 를 만들지 않고
   공용 EMPTY 를 돌려줍니다. */
export function picksFor(scope: Scope): Picks {
  return baskets[scope] ?? EMPTY;
}

function getServerSnapshot(): Picks {
  return EMPTY;
}

/** 지금 보고 있는 조합의 바구니만 읽습니다. */
export function usePicks(scope: Scope): Picks {
  return useSyncExternalStore(
    subscribe,
    () => picksFor(scope),
    getServerSnapshot,
  );
}

/** 항목 하나를 담거나 뺍니다. 마지막 항목을 빼면 제안 자체가 목록에서 빠집니다. */
export function togglePick(
  scope: Scope,
  id: string,
  title: string,
  step: string,
  next: boolean,
): void {
  const basket = picksFor(scope);
  const current = basket[id]?.steps ?? [];
  const steps = next
    ? current.includes(step)
      ? current
      : [...current, step]
    : current.filter((kept) => kept !== step);

  const { [id]: _removed, ...rest } = basket;
  const updated = steps.length > 0 ? { ...rest, [id]: { title, steps } } : rest;

  /* 빈 조합은 키까지 지웁니다 — 제안 하나를 다 빼면 목록에서 빠지는 것과 같은
     규칙입니다. 남겨 둬도 화면은 같지만, 바구니에 빈 칸이 쌓입니다. */
  baskets =
    Object.keys(updated).length > 0
      ? { ...baskets, [scope]: updated }
      : withoutScope(scope);
  emit();
}

/**
 * 카드 하나를 통째로 담거나 뺍니다 — 새 프로젝트 아이디어 카드의 체크.
 *
 * 담으면 그 카드의 할 일 **전부**가 들어갑니다(전체 선택). 새 프로젝트는 할 일
 * 일부만 골라 하는 것이 아니라 한 프로젝트로 통째로 해 보는 것이라, 카드에는
 * 체크를 하나만 두고 할 일은 그 아래 목록으로만 보입니다. 빼면 제안 자체가
 * 목록에서 빠집니다. 담는 순서 규칙은 `togglePick` 과 같습니다 — 맨 뒤로 갑니다.
 */
export function pickCard(
  scope: Scope,
  id: string,
  title: string,
  steps: string[],
  next: boolean,
): void {
  const { [id]: _removed, ...rest } = picksFor(scope);
  const updated =
    next && steps.length > 0 ? { ...rest, [id]: { title, steps } } : rest;
  baskets =
    Object.keys(updated).length > 0
      ? { ...baskets, [scope]: updated }
      : withoutScope(scope);
  emit();
}

function withoutScope(scope: Scope): Record<Scope, Picks> {
  const { [scope]: _dropped, ...others } = baskets;
  return others;
}

export function isPicked(all: Picks, id: string, step: string): boolean {
  return all[id]?.steps.includes(step) ?? false;
}

/** 지금 보고 있는 조합만 비웁니다. 다른 조합에서 담아 둔 것은 남습니다. */
export function clearPicks(scope: Scope): void {
  if (!baskets[scope]) return;
  baskets = withoutScope(scope);
  emit();
}

export function countPicked(all: Picks): number {
  return Object.values(all).reduce((sum, pick) => sum + pick.steps.length, 0);
}

/**
 * 카드 하나에서 고른 줄 수. 카드 머리의 `2/6` 에 씁니다.
 *
 * 바구니가 아니라 **카드의 지금 `steps`** 를 기준으로 셉니다. 분모가 그
 * `steps` 라서, 분자도 같은 목록에서 세야 분수가 1을 넘지 않습니다.
 *
 * 이것이 맞추는 것은 **카드의 분수뿐**입니다. 탭을 연 채로 `steps` 가
 * 바뀌어 예전 줄이 바구니에 남으면(바구니는 새로고침하면 비므로 그때뿐입니다)
 * 아래 합계(`countPicked`)는 그 줄까지 셉니다. 내보내기(`selectExport`)는
 * 이 함수처럼 카드의 지금 `steps` 에서 세므로 그 줄을 싣지 않습니다.
 */
export function countPickedIn(all: Picks, id: string, steps: string[]): number {
  return steps.filter((step) => isPicked(all, id, step)).length;
}
