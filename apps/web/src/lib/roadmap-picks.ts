"use client";

import { useCallback, useMemo, useOptimistic, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

/**
 * `/me` 에서 "앞으로 할 것" 으로 담은 제안. **주소에 싣습니다.**
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 왜 원본 화면의 `suggestion-picks` 를 같이 쓰지 않나
 *
 * 그 바구니는 모듈 전역이라 화면을 옮겨도 남습니다. 그래서 회사를 옮기면 두
 * 회사의 할 일이 한 내보내기에 섞였습니다(#185 — `#191` 이 조합별로 쪼개
 * 고쳤습니다).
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
 * `?v=` 는 이제 **왜 비었는지 말해 주는 자리**입니다
 *
 * 처음 이 가드를 넣은 이유는 오염이었습니다. 그때 제안 id 는 내용이 아니라
 * **그 파일 안에서의 자리**였고, 실제 전량 재생성(`28b3fa2`) 앞뒤를 71조합으로
 * 대조하면 살아남은 id 122개가 하나도 빠짐없이 **다른 제안**을 가리켰습니다.
 * 담은 적 없는 것이 담긴 채로 복원되고, 사용자는 자기가 고른 것이라고
 * 믿었습니다.
 *
 * `#192` 가 id 를 내용 해시로 바꿔 그 경로를 막았습니다. 문장이 바뀌면 id 도
 * 바뀌므로 **틀린 복원은 더 이상 일어나지 않습니다** — 같은 대조를 새 방식으로
 * 다시 돌리면 살아남는 id 가 0개입니다.
 *
 * 그래도 판은 계속 싣습니다. 남은 것은 조용함입니다 — 재생성 뒤에 옛 주소를
 * 열면 `byId` 가 못 찾은 id 를 걸러서 로드맵이 **아무 말 없이 빕니다.** 담아 둔
 * 것이 사라진 것처럼 보입니다. 판이 다르면 `picked` 를 안 읽고 화면이 한 줄로
 * 알립니다.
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
 * 훅에서 떼어 둡니다 — 여기가 재생성 뒤에 로드맵이 비는 이유를 정하는
 * 자리라, 화면 없이 확인할 수 있어야 합니다.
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

/**
 * 담은 것을 실은 이 화면의 주소. 로드맵 글 머리의 출처 줄이 씁니다 — 붙여 넣은
 * 글이나 내려받은 파일에서 이 주소를 열면 담은 상태 그대로 돌아옵니다. 전에
 * `링크 복사` 단추가 하던 일입니다(#325 리뷰).
 *
 * 읽는 쪽(`readPicked`)과 같은 이름 · 같은 꼴로 만들고, 판(`v`)도 늘 같이
 * 싣습니다 — 재생성 뒤에 열면 화면이 왜 비었는지 말해 줍니다.
 */
export function pickedHref(
  pathname: string,
  ids: readonly string[],
  version: string,
): string {
  if (ids.length === 0) return pathname;
  const search = new URLSearchParams();
  search.set(PARAM, ids.join(","));
  search.set(VERSION_PARAM, version);
  return `${pathname}?${search.toString()}`;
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
