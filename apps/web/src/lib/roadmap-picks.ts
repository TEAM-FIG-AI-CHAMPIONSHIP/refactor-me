"use client";

import { useCallback, useMemo } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

/**
 * `/me` 에서 "앞으로 할 것" 으로 담은 제안. **주소에 싣습니다.**
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 왜 원본 화면의 `suggestion-picks` 를 같이 쓰지 않나
 *
 * 그 바구니는 키가 제안 id 하나뿐이고 모듈 전역입니다. 그런데 제안 id 는
 * 조합 간에 유일하지 않습니다 — 게시본 624개 제안의 고유 id 가 305개이고,
 * `sg-suggestion` 하나가 70개 조합에 나옵니다. 그래서 회사를 옮기면 제목이
 * 덮어써지고 두 회사의 할 일이 한 블록에 섞입니다(#185).
 *
 * 주소에는 회사와 직무가 **이미 들어 있습니다.**
 *
 *   /companies/oliveyoung/backend/me?picked=sg-0,sg-redis
 *
 * 전역 바구니를 회사×직무로 쪼개는 대신, 이 화면은 자기 선택을 주소에 두면
 * 스코프가 공짜로 생깁니다. 원본 화면의 바구니를 건드리지 않으므로 거기서
 * 고른 것이 저절로 켜지지도 않습니다.
 *
 * 따라오는 것이 또 있습니다. `suggestion-picks.ts` 는 "체크리스트는 몇 주에
 * 걸쳐 하는 일이라 기기를 바꾸면 사라진다, 지켜주지 못할 것을 지켜주는 것처럼
 * 보이는 UI 를 두지 않는다" 고 적어 두었습니다. 주소는 저장하는 척이 아니라
 * **사용자가 들고 가는 진짜 저장소**입니다 — 북마크하거나 남에게 보내거나
 * 이력서에 붙일 수 있고, 몇 주 뒤에 열면 그새 늘어난 경험으로 칸이 다시
 * 나뉩니다.
 * ─────────────────────────────────────────────────────────────────────────
 *
 * 이 훅은 `useSearchParams()` 를 씁니다. 정적으로 구운 경로에서는 가장 가까운
 * `Suspense` 경계까지가 클라이언트에서 그려지므로, 쓰는 쪽이 경계를 답니다
 * (`me/page.tsx`). 이 화면은 어차피 경험이 브라우저에만 있어 서버가 그릴 수
 * 있는 내용이 없습니다.
 */
const PARAM = "picked";

export type RoadmapPicks = {
  /** 담긴 제안 id. */
  picked: ReadonlySet<string>;
  has: (id: string) => boolean;
  toggle: (id: string) => void;
  /** 칸 하나를 통째로 담습니다. 이미 담긴 것은 그대로 둡니다. */
  add: (ids: string[]) => void;
  remove: (ids: string[]) => void;
  clear: () => void;
};

export function useRoadmapPicks(): RoadmapPicks {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const raw = params.get(PARAM) ?? "";
  /* 참조가 매번 바뀌면 쓰는 쪽에서 불필요하게 다시 그립니다. 문자열이 같으면
     같은 Set 을 돌려줍니다. */
  const picked = useMemo(
    () => new Set(raw.split(",").filter(Boolean)),
    [raw],
  );

  const write = useCallback(
    (next: Set<string>) => {
      const search = new URLSearchParams(params.toString());
      if (next.size > 0) search.set(PARAM, [...next].join(","));
      else search.delete(PARAM);
      const query = search.toString();
      /* `replace` 입니다. 체크할 때마다 뒤로가기 기록이 쌓이면 화면을 빠져
         나가는 데 열 번을 눌러야 합니다.

         `scroll: false` 가 없으면 담을 때마다 화면이 맨 위로 튑니다. */
      router.replace(query ? `${pathname}?${query}` : pathname, {
        scroll: false,
      });
    },
    [params, pathname, router],
  );

  const toggle = useCallback(
    (id: string) => {
      const next = new Set(picked);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      write(next);
    },
    [picked, write],
  );

  const add = useCallback(
    (ids: string[]) => {
      const next = new Set(picked);
      for (const id of ids) next.add(id);
      write(next);
    },
    [picked, write],
  );

  const remove = useCallback(
    (ids: string[]) => {
      const next = new Set(picked);
      for (const id of ids) next.delete(id);
      write(next);
    },
    [picked, write],
  );

  const clear = useCallback(() => write(new Set()), [write]);

  return {
    picked,
    has: (id: string) => picked.has(id),
    toggle,
    add,
    remove,
    clear,
  };
}
