import type {
  Analysis,
  DeepenSuggestion,
  Evidence,
  NewSuggestion,
} from "@/types/data";
import { routes } from "./routes";

/**
 * 제안 한 장을 펼친 상세 페이지의 규칙(#254).
 *
 * 상세 페이지는 주소(회사·직무·제안 id)만 받습니다. 제안 id 는 #192 이후
 * 내용 해시라 재생성을 넘어도 다른 제안을 가리키지 않으므로, 저장소나 쿼리로
 * 제안을 실어 나르지 않고 게시본에서 다시 찾습니다. 못 찾으면 404 입니다 —
 * 틀린 제안을 보여 주는 것보다 낫습니다.
 *
 * 서버 페이지와 클라이언트 카드가 같이 쓰므로 `"use client"` 도 `server-only`
 * 도 달지 않습니다.
 */
export type SuggestionKind = "new" | "deepen";

/** 종류가 맞아야 찾습니다. 사례 id 로 문제 주소를 열면 404 여야 합니다. */
export function findNew(analysis: Analysis, id: string): NewSuggestion | null {
  return analysis.suggestions.new.find((s) => s.id === id) ?? null;
}

export function findDeepen(
  analysis: Analysis,
  id: string,
): DeepenSuggestion | null {
  return analysis.suggestions.deepen.find((s) => s.id === id) ?? null;
}

/**
 * 같은 종류·같은 영역에서 게시본 순서상 다음 제안.
 *
 * 마지막이면 처음으로 돌지 않습니다. 돌면 영역에 둘뿐일 때 두 장이 서로를
 * "다른 문제" 라고 끝없이 가리킵니다.
 */
export function nextInDomain(
  analysis: Analysis,
  kind: SuggestionKind,
  id: string,
): string | null {
  const list: { id: string; domainId: string }[] = analysis.suggestions[kind];
  const index = list.findIndex((s) => s.id === id);
  if (index === -1) return null;
  const { domainId } = list[index];
  return list.slice(index + 1).find((s) => s.domainId === domainId)?.id ?? null;
}

/** 사례의 출발점 경험이 없을 때 대신 권할 같은 영역의 문제. */
export function firstNewInDomain(
  analysis: Analysis,
  domainId: string,
): NewSuggestion | null {
  return analysis.suggestions.new.find((s) => s.domainId === domainId) ?? null;
}

/**
 * 제안에 적힌 근거 중 블로그 글만, 적힌 순서대로.
 *
 * 공고 근거는 게시본에서 빠졌지만(#281) 예전 산출물을 읽을 때도 공고 제목이
 * 회사 글처럼 보이면 안 됩니다. 목록에 없는 id 는 조용히 건너뜁니다.
 */
export function blogEvidence(analysis: Analysis, ids: string[]): Evidence[] {
  const byId = new Map(analysis.evidence.map((e) => [e.id, e]));
  return ids.flatMap((id) => {
    const found = byId.get(id);
    return found && found.source === "blog" ? [found] : [];
  });
}

/** 상세 페이지의 `generateStaticParams`. 불러오기를 받아 테스트에서 바꿔 끼웁니다. */
export function detailParams(
  combos: { company: string; job: string }[],
  load: (company: string, job: string) => Analysis | null,
  kind: SuggestionKind,
): { company: string; role: string; id: string }[] {
  return combos.flatMap(({ company, job }) =>
    (load(company, job)?.suggestions[kind] ?? []).map((s) => ({
      company,
      role: job,
      id: s.id,
    })),
  );
}

export type DetailQuery = { from?: string; picked?: string; v?: string };

/** 같은 키가 둘 이상 붙은 주소는 무엇을 뜻했는지 알 수 없어 읽지 않습니다. */
export function readDetailQuery(
  raw: Record<string, string | string[] | undefined>,
): DetailQuery {
  const one = (value: string | string[] | undefined) =>
    typeof value === "string" ? value : undefined;
  return { from: one(raw.from), picked: one(raw.picked), v: one(raw.v) };
}

/**
 * `/me` 카드에서 상세로 갈 때 붙이는 쿼리.
 *
 * `/me` 는 담은 것을 주소에만 둡니다(`roadmap-picks.ts`). 상세로 넘어갔다가
 * "←" 로 돌아올 때 그 값이 없으면 담아 둔 것을 말없이 잃습니다(#185 와 같은
 * 규칙). 담은 것이 없으면 빈 `picked=` 를 싣지 않습니다 — 판(`v`)만 남은
 * 주소는 `/me` 가 "다시 골라 주세요" 로 읽습니다.
 */
export function fromMeQuery(picked: string, version: string): string {
  const search = new URLSearchParams({ from: "me" });
  if (picked && version) {
    search.set("picked", picked);
    search.set("v", version);
  }
  return `?${search.toString()}`;
}

/** 상세에서 상세로 옮겨 갈 때 `/me` 로 돌아갈 값을 이어 싣습니다. */
export function carryQuery(query: DetailQuery): string {
  return query.from === "me"
    ? fromMeQuery(query.picked ?? "", query.v ?? "")
    : "";
}

/** "←" 링크. `/me` 에서 왔으면 담은 것을 들고 `/me` 로 돌아갑니다. */
export function detailBack(
  company: string,
  role: string,
  query: DetailQuery,
): { href: string; label: string } {
  if (query.from === "me") {
    const search = new URLSearchParams();
    if (query.picked && query.v) {
      search.set("picked", query.picked);
      search.set("v", query.v);
    }
    const tail = search.toString();
    return {
      href: `${routes.companyResultForMe(company, role)}${tail ? `?${tail}` : ""}`,
      label: "내 경험 기준으로",
    };
  }
  return { href: routes.companyResult(company, role), label: "전체 제안으로" };
}

/**
 * 상세 주소에서 그 조합의 결과 주소를 꺼냅니다. `not-found` 는 params 를 받지
 * 못해서 404 화면이 주소창에서 돌아갈 곳을 찾습니다.
 */
export function resultPathOf(pathname: string): string | null {
  const match = pathname.match(
    /^(\/companies\/[^/]+\/[^/]+)\/(?:problems|cases)\/[^/]+\/?$/,
  );
  return match ? match[1] : null;
}
