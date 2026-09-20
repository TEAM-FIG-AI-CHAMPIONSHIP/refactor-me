"use client";

import { useCallback, useMemo, useOptimistic, useTransition } from "react";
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
 * 이력서에 붙일 수 있고, 다시 열면 그새 늘어난 경험으로 칸이 다시 나뉩니다.
 * ─────────────────────────────────────────────────────────────────────────
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 다만 **제안 id 는 데이터 재생성을 넘지 못합니다** — 그래서 판을 같이 싣습니다
 *
 * id 는 내용에서 나오는 값이 아니라 **그때 그 파일 안에서의 자리**입니다.
 * `_title_to_slug()` 가 한국어 제목에서 남길 글자를 못 찾아 `sg-suggestion` 으로
 * 폴백하고, `-2`·`-3` 은 그 파일에서 몇 번째로 나왔는지일 뿐입니다. 제안이
 * 하나 늘거나 빠지면 같은 id 가 다른 카드에 붙습니다.
 *
 * 가정이 아닙니다. 실제 전량 재생성 커밋(`28b3fa2` — C안 79조합)의 앞뒤를
 * 양쪽에 다 있는 71조합으로 대조했습니다.
 *
 *     재생성 전 제안 695개
 *       id 가 살아남음                122개 (18%)
 *         ㄴ 내용도 같음                0개
 *         ㄴ 다른 내용인데 id 만 같음   122개
 *       아무것도 못 가리키게 됨        573개 (82%)
 *
 * 82% 는 `byId` 가 걸러 주므로 로드맵이 조용히 빌 뿐입니다. 문제는 18% 입니다 —
 * **담은 적 없는 제안이 담긴 채로 복원되고**, 사용자는 자기가 고른 것이라고
 * 믿습니다. `#185` 가 고친 것과 같은 종류의 오염인데, 그쪽은 회사를 옮길 때
 * 섞였고 이쪽은 시간을 건너뛸 때 섞입니다.
 *
 * 그래서 `?v=` 에 `analysis.generatedAt` 을 실어 두고, 판이 다르면 `picked` 를
 * **읽지 않습니다.** 틀린 복원을 빈 복원으로 떨어뜨리는 것이 여기서 할 수 있는
 * 전부입니다 — 근본 고침은 파이프라인이 id 를 내용에서 만드는 것입니다.
 * ─────────────────────────────────────────────────────────────────────────
 *
 * 이 훅은 `useSearchParams()` 를 씁니다. 정적으로 구운 경로에서는 가장 가까운
 * `Suspense` 경계까지가 클라이언트에서 그려지므로, 쓰는 쪽이 경계를 답니다
 * (`me/page.tsx`). 이 화면은 어차피 경험이 브라우저에만 있어 서버가 그릴 수
 * 있는 내용이 없습니다.
 */
const PARAM = "picked";
/** 담은 주소가 어느 데이터 판에서 만들어졌는지. `analysis.generatedAt` 입니다. */
const VERSION_PARAM = "v";

const EMPTY: ReadonlySet<string> = new Set();

export type RoadmapPicks = {
  /** 담긴 제안 id. */
  picked: ReadonlySet<string>;
  /**
   * 주소에 담긴 것이 있는데 다른 판에서 만들어져 읽지 않았습니다. 화면은 이때
   * 왜 비어 있는지 한 줄로 말해야 합니다 — 말이 없으면 담아 둔 것이 사라진
   * 것으로 보입니다.
   */
  stale: boolean;
  has: (id: string) => boolean;
  toggle: (id: string) => void;
  /** 칸 하나를 통째로 담습니다. 이미 담긴 것은 그대로 둡니다. */
  add: (ids: string[]) => void;
  remove: (ids: string[]) => void;
  clear: () => void;
};

/**
 * 주소에 담긴 선택을 읽습니다. 판이 다르면 **읽지 않습니다.**
 *
 * 훅에서 떼어 둡니다 — 여기가 "담은 적 없는 제안이 담긴 채로 복원되는" 것을
 * 막는 자리라, 화면 없이 확인할 수 있어야 합니다.
 */
export function readPicked(
  raw: string,
  urlVersion: string | null,
  version: string,
): { picked: ReadonlySet<string>; stale: boolean } {
  /* 판이 안 적힌 주소는 이 가드가 생기기 전의 것이라 마찬가지로 안 읽습니다. */
  const stale = raw !== "" && urlVersion !== version;
  if (stale) return { picked: EMPTY, stale };
  return { picked: new Set(raw.split(",").filter(Boolean)), stale };
}

export function useRoadmapPicks(
  /** 지금 화면이 그리고 있는 데이터의 판(`analysis.generatedAt`). */
  version: string,
): RoadmapPicks {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const raw = params.get(PARAM) ?? "";
  const urlVersion = params.get(VERSION_PARAM);

  /* 참조가 매번 바뀌면 쓰는 쪽에서 불필요하게 다시 그립니다. 문자열이 같으면
     같은 Set 을 돌려줍니다. */
  const read = useMemo(
    () => readPicked(raw, urlVersion, version),
    [raw, urlVersion, version],
  );
  const { picked: fromUrl, stale } = read;

  /* ── 연속으로 눌러도 앞 클릭이 묻히지 않게 ──────────────────────────────
     `router.replace` 는 트랜지션이라 주소가 바로 바뀌지 않습니다. 주소만 읽어
     새 집합을 만들면, 반영 전에 두 번째 클릭이 들어왔을 때 첫 클릭이 통째로
     사라집니다. 이 화면은 카드 한 장씩 담는 버튼과 묶음을 통째로 담는 버튼이
     나란히 있어 연달아 누르는 것이 기본 동선입니다.

     `useOptimistic` 으로 반영 지연만 메웁니다. **주소가 유일한 진실**이라는
     구조는 그대로입니다 — 트랜지션이 끝나면 주소에서 읽은 값으로 돌아갑니다. */
  const [picked, setPicked] = useOptimistic(fromUrl);
  const [, startTransition] = useTransition();

  const write = useCallback(
    (next: Set<string>) => {
      const search = new URLSearchParams(params.toString());
      if (next.size > 0) {
        search.set(PARAM, [...next].join(","));
        /* 담은 것과 판은 늘 같이 다닙니다. 하나만 남으면 다음에 열 때 무엇을
           기준으로 읽어야 할지 알 수 없습니다. */
        search.set(VERSION_PARAM, version);
      } else {
        search.delete(PARAM);
        search.delete(VERSION_PARAM);
      }
      const query = search.toString();
      /* `replace` 입니다. 체크할 때마다 뒤로가기 기록이 쌓이면 화면을 빠져
         나가는 데 열 번을 눌러야 합니다.

         `scroll: false` 가 없으면 담을 때마다 화면이 맨 위로 튑니다. */
      startTransition(() => {
        setPicked(next);
        router.replace(query ? `${pathname}?${query}` : pathname, {
          scroll: false,
        });
      });
    },
    [params, pathname, router, setPicked, version],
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
    stale,
    has: (id: string) => picked.has(id),
    toggle,
    add,
    remove,
    clear,
  };
}
