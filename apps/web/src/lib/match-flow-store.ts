"use client";

import { useSyncExternalStore } from "react";
import { routes } from "@/lib/routes";
import {
  mergeRepositoryCandidates,
  type RepositoryCandidates,
  type MergedCandidate,
} from "@/lib/repository-analysis/merge";
import {
  readAuthorship,
  type RepositoryAnalysis,
} from "@/lib/repository-analysis/browser";
import { isCurrentAnalysis } from "@/lib/repository-analysis/versions";
import { sameGithubLogin } from "@/lib/github-login";

export type MatchFlow = {
  role: string;
  returnTo: string;
  repositories: string[];
  /** 저장소 URL → 추출된 키워드. 분석에 실패한 저장소는 키가 없다. */
  repositoryKeywords: Record<string, string[]>;
  /**
   * 설계 §13.1 — 저장소 URL → 분석 결과. 실패한 저장소는 키가 없다.
   *
   * 저장소별로 따로 보관하는 이유는 §13.1 이 "같은 세션에서 뒤로 갔다
   * 돌아오면 분석을 재사용한다" 고 정했기 때문이다. 합친 결과만 두면 저장소
   * 하나를 다시 분석할 때 나머지까지 다시 불러야 한다. 합치는 것은
   * `useMatchCandidates` 가 읽을 때 한다.
   *
   * 소스 코드는 들어 있지 않다 — 후보와 근거 위치(경로·줄 번호)뿐이라
   * sessionStorage 에 넣어도 부담이 없다.
   */
  analyses: Record<string, RepositoryAnalysis>;
  /**
   * 저장소 화면에 넣은 GitHub 아이디(#372). 넣지 않았으면 빈 문자열이다.
   *
   * 저장소마다가 아니라 흐름에 하나다. 저장소를 넣는 사람은 한 명이라 저장소마다
   * 다른 아이디를 넣을 일이 없다. `analyses` 의 분석마다 그때 넣은 아이디가 따로
   * 적혀 있어서, 둘이 다르면 그 분석은 다시 해야 하는 것으로 본다.
   */
  githubLogin: string;
};

const KEY = "refactor.me.match-flow.v1";
const LEGACY_KEY = "beforejoin.match-flow.v1";
const listeners = new Set<() => void>();

let lastRaw: string | null = null;
let lastParsed: MatchFlow | null = null;

function safeReturnTo(value: string | undefined, role: string): string {
  if (value?.startsWith("/") && !value.startsWith("//")) return value;
  return routes.matchResult(role);
}

function safeKeywords(value: unknown): Record<string, string[]> {
  if (typeof value !== "object" || value === null) return {};
  const out: Record<string, string[]> = {};
  for (const [url, keywords] of Object.entries(
    value as Record<string, unknown>,
  )) {
    if (
      Array.isArray(keywords) &&
      keywords.every((k) => typeof k === "string")
    ) {
      out[url] = keywords;
    }
  }
  return out;
}

function safeAnalyses(value: unknown): Record<string, RepositoryAnalysis> {
  if (typeof value !== "object" || value === null) return {};
  const out: Record<string, RepositoryAnalysis> = {};
  for (const [url, analysis] of Object.entries(
    value as Record<string, unknown>,
  )) {
    /* 세션 저장소의 값은 이전 버전이 쓴 것일 수 있다. 모양이 안 맞으면
       버린다 — 화면이 `candidates.map` 에서 터지는 것보다 낫다. */
    if (typeof analysis !== "object" || analysis === null) continue;
    const row = analysis as Partial<RepositoryAnalysis>;
    if (typeof row.url !== "string" || !Array.isArray(row.candidates)) continue;
    out[url] = {
      url: row.url,
      commitSha: typeof row.commitSha === "string" ? row.commitSha : "",
      roleId: typeof row.roleId === "string" ? row.roleId : "",
      keywords: Array.isArray(row.keywords)
        ? row.keywords.filter((k): k is string => typeof k === "string")
        : [],
      versions: row.versions as RepositoryAnalysis["versions"],
      candidates: (row.candidates as RepositoryAnalysis["candidates"]).filter(
        hasEvidence,
      ),
      /* 이 칸이 생기기 전에 담긴 분석에는 둘 다 없다. 아이디 없이 거르지 않고
         낸 것이므로 그렇게 읽는다(#372). */
      githubLogin: typeof row.githubLogin === "string" ? row.githubLogin : null,
      authorship: readAuthorship(row.authorship),
    };
  }
  return out;
}

/* 후보 카드는 근거 한 곳을 링크로 연다. 근거가 없거나 모양이 깨진 후보는
   렌더와 병합(`merge.ts`)에서 던지므로 읽을 때 걸러 낸다. */
function hasEvidence(candidate: unknown): boolean {
  if (typeof candidate !== "object" || candidate === null) return false;
  const evidence = (candidate as { evidence?: unknown }).evidence;
  return (
    Array.isArray(evidence) &&
    evidence.length > 0 &&
    evidence.every(
      (e) =>
        typeof e === "object" &&
        e !== null &&
        typeof (e as { path?: unknown }).path === "string" &&
        typeof (e as { repositoryUrl?: unknown }).repositoryUrl === "string" &&
        typeof (e as { commitSha?: unknown }).commitSha === "string",
    )
  );
}

function readRaw(): string | null {
  try {
    return (
      window.sessionStorage.getItem(KEY) ??
      window.sessionStorage.getItem(LEGACY_KEY)
    );
  } catch {
    return null;
  }
}

function getSnapshot(): MatchFlow | null {
  const raw = readRaw();
  if (raw !== lastRaw) {
    lastRaw = raw;
    try {
      const value = raw
        ? (JSON.parse(raw) as Partial<MatchFlow> & {
            repositoryKeywords?: unknown;
            analyses?: unknown;
            githubLogin?: unknown;
          })
        : null;
      lastParsed =
        value &&
        typeof value.role === "string" &&
        typeof value.returnTo === "string" &&
        Array.isArray(value.repositories)
          ? {
              role: value.role,
              returnTo: safeReturnTo(value.returnTo, value.role),
              repositories: value.repositories.filter(
                (repository): repository is string =>
                  typeof repository === "string",
              ),
              repositoryKeywords: safeKeywords(value.repositoryKeywords),
              analyses: safeAnalyses(value.analyses),
              githubLogin:
                typeof value.githubLogin === "string" ? value.githubLogin : "",
            }
          : null;
    } catch {
      lastParsed = null;
    }
  }
  return lastParsed;
}

function getServerSnapshot(): MatchFlow | null {
  return null;
}

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

function emit(): void {
  for (const listener of listeners) listener();
}

function write(flow: MatchFlow): void {
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(flow));
    window.sessionStorage.removeItem(LEGACY_KEY);
  } catch {
    // 저장소가 막혀도 기본 역매칭 경로로 흐름을 이어갈 수 있습니다.
  }
  emit();
}

export function useMatchFlow(role: string): MatchFlow | null {
  const flow = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return flow?.role === role ? flow : null;
}

/**
 * 다른 화면에서 이 흐름으로 들어올 때, 경험을 다 넣고 돌아갈 곳을 적습니다.
 *
 * 지금 쓰는 곳은 `/match/{직무}/result/{회사}` 의 "경험 고르러 가기" 하나입니다
 * (#312 리뷰). 공유 링크로 처음 온 사람이 경험을 넣고 나면 받은 링크의 회사로
 * 돌아와야 합니다. 돌아갈 곳을 적지 않으면 `finishMatchFlow()` 가 역매칭 결과
 * 목록으로 보내서, 보던 회사를 다시 찾아 들어가야 했습니다.
 *
 * `returnTo` 에는 주소의 쿼리도 그대로 싣습니다. 지금 그 화면이 읽는 쿼리는
 * 없습니다 — 전에는 담은 프로젝트가 `?picked=` 에 있었고, 담기는 #329 에서
 * 뺐습니다. 받은 링크를 고치지 않고 온 주소 그대로 돌려보냅니다.
 *
 * 같은 직무로 진행 중이던 흐름이 있으면 넣어 둔 저장소와 분석은 그대로 두고
 * 돌아갈 곳만 바꿉니다.
 */
export function beginMatchFlow(role: string, returnTo: string): void {
  const current = getSnapshot();
  const same = current?.role === role;
  write({
    role,
    returnTo: safeReturnTo(returnTo, role),
    repositories: same ? current.repositories : [],
    repositoryKeywords: same ? current.repositoryKeywords : {},
    analyses: same ? current.analyses : {},
    githubLogin: same ? current.githubLogin : "",
  });
}

export function saveMatchRepositories(
  role: string,
  repositories: string[],
  repositoryKeywords: Record<string, string[]>,
  analyses: Record<string, RepositoryAnalysis> = {},
  /** 안 넘기면 같은 직무 흐름에 있던 아이디를 그대로 둡니다(#372). */
  githubLogin?: string,
): void {
  const current = getSnapshot();
  const same = current?.role === role;
  write({
    role,
    returnTo: same ? current.returnTo : routes.matchResult(role),
    repositories,
    repositoryKeywords,
    analyses,
    githubLogin: githubLogin ?? (same ? current.githubLogin : ""),
  });
}

/**
 * 지금 기준으로 쓸 수 있는 세션 값만 남긴 것.
 *
 * 저장소 화면이 **보여 줄 때도 저장할 때도 이것 하나**를 봅니다. 둘이 갈려
 * 있어서 "경험 후보 8개를 찾았어요" 를 보여 준 뒤 확인 화면이 비었습니다
 * (#199).
 *
 * 옛 판정을 거르는 자는 확인 화면이 쓰는 것과 같습니다(`isCurrentAnalysis`,
 * #197). 기준이 바뀌면 여기 한 곳만 고치면 세는 쪽·보여 주는 쪽·저장하는
 * 쪽이 같이 움직입니다.
 *
 * **키워드도 같이 버립니다.** 옛 판정에서 나온 키워드만 남기면 저장소가
 * "아직 안 살펴본" 상태로 보이는데 칩은 붙어 있습니다(#200 리뷰). 분석이
 * 아예 없던 주소의 키워드는 다른 이야기라 그대로 둡니다 — 분석 없이
 * 키워드만 남은 옛 세션입니다.
 *
 * **다른 GitHub 아이디로 낸 분석도 버립니다(#372).** 같은 저장소라도 아이디마다
 * 고른 파일이 달라서, 아이디를 바꾼 사람에게 옛 아이디로 낸 후보를 보여 주면
 * 안 됩니다. 버리면 그 저장소가 "아직 안 살펴본" 상태가 되어 다시 분석됩니다.
 * `githubLogin` 은 화면 칸에 지금 적힌 아이디입니다. 안 넘기면 흐름에 저장된
 * 아이디를 씁니다.
 */
export function carriedFromFlow(
  flow: MatchFlow | null,
  catalogVersion: number,
  githubLogin: string = flow?.githubLogin ?? "",
): Pick<MatchFlow, "analyses" | "repositoryKeywords"> {
  const analyses: Record<string, RepositoryAnalysis> = {};
  const dropped = new Set<string>();

  for (const [url, saved] of Object.entries(flow?.analyses ?? {})) {
    if (
      isCurrentAnalysis(saved.versions, catalogVersion) &&
      sameGithubLogin(saved.githubLogin, githubLogin)
    )
      analyses[url] = saved;
    else dropped.add(url);
  }

  const repositoryKeywords: Record<string, string[]> = {};
  for (const [url, words] of Object.entries(flow?.repositoryKeywords ?? {})) {
    if (!dropped.has(url)) repositoryKeywords[url] = words;
  }

  return { analyses, repositoryKeywords };
}

/**
 * 이번에 **실제로 부를** 저장소.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 담을 목록(`urls`)과 부를 목록은 다릅니다(#204).
 *
 * 이미 지금 버전 판정이 있는 주소는 다시 부르지 않습니다. 결과가
 * `commitSha + 네 버전` 에 대해 결정적이라 같은 커밋이면 같은 답이 나오는데,
 * 서버 캐시가 맞아도 **GitHub 요청 12~13회와 수집 10~20초는 그대로 나갑니다**
 * — 캐시 확인이 `commitSha` 를 알아야 해서 수집 뒤에 있기 때문입니다. 미인증
 * 한도가 IP당 시간당 60회라 네다섯 번이면 소진됩니다.
 *
 * `force` 는 화면의 `다시 살펴보기` 입니다. 그 라벨은 분석한 뒤 칸을 하나도
 * 안 건드렸을 때만 뜨므로, 누른 것은 **"같은 입력으로 새로"** 라는 뜻입니다 —
 * 그 사이 새 커밋이 올라왔는지 볼 수 있는 유일한 자리입니다. 칸을 고치거나
 * 저장소를 추가하면 라벨이 `저장소 분석하기` 로 돌아가고, 그때는 안 본 것만
 * 봅니다.
 *
 * 실패한 주소는 따로 챙기지 않아도 다시 불립니다 — 실패는 `analyses` 에
 * 담기지 않기 때문입니다.
 * ─────────────────────────────────────────────────────────────────────────
 */
export function repositoriesToAnalyze(
  urls: string[],
  previous: Pick<MatchFlow, "analyses">,
  force: boolean,
): string[] {
  if (force) return urls;
  return urls.filter((url) => !previous.analyses[url]);
}

/**
 * 다음 단계로 넘길 때 세션에 담을 분석과 키워드.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * **이번에 누른 것이 없으면 세션에 남은 것을 그대로 들고 갑니다.**
 *
 * 전에는 이 자리에서 방금 누른 분석(`statuses`)만 봤습니다. 그런데 그것은
 * 화면의 지역 상태라 **뒤로 갔다 오면 비어 있습니다.** 그 상태로 넘어가면
 * `saveMatchRepositories` 가 세션의 `analyses` 를 빈 것으로 덮어써서, 방금
 * "후보 8개를 찾았어요" 를 본 사용자가 확인 화면에서 아무것도 못 봤습니다
 * (#199).
 *
 * 보여 주는 쪽에는 폴백이 있었고 저장하는 쪽에만 없었습니다. `MatchFlow`
 * 주석이 적어 둔 §13.1 *"같은 세션에서 뒤로 갔다 돌아오면 분석을
 * 재사용한다"* 가 절반만 지켜지고 있었습니다.
 *
 * 합치지 않고 **화면에 적힌 주소만** 담는 것은 그대로입니다 — 지운 저장소의
 * 분석이 세션에 남으면 `save…` 라는 이름과 동작이 어긋납니다.
 * ─────────────────────────────────────────────────────────────────────────
 *
 * `fresh` 가 이깁니다. 같은 주소를 다시 분석했으면 그것이 최신입니다.
 *
 * 다른 직무의 분석이 섞이지 않는 것은 여기서 거르기 때문이 아니라,
 * `useMatchFlow(role)` 가 `flow.role === role` 일 때만 흐름을 돌려주기
 * 때문입니다. `previous` 는 이미 이 직무의 것입니다.
 */
export function carryRepositoryAnalyses(
  urls: string[],
  fresh: Record<string, RepositoryAnalysis>,
  previous: Pick<MatchFlow, "analyses" | "repositoryKeywords">,
): {
  keywords: Record<string, string[]>;
  analyses: Record<string, RepositoryAnalysis>;
} {
  const keywords: Record<string, string[]> = {};
  const analyses: Record<string, RepositoryAnalysis> = {};

  for (const url of urls) {
    const analysis = fresh[url] ?? previous.analyses[url];
    if (analysis) {
      /* 키워드는 분석에서 다시 뽑습니다. 따로 들고 오면 분석과 키워드가
         다른 회차 것이 될 수 있습니다. */
      analyses[url] = analysis;
      keywords[url] = analysis.keywords;
      continue;
    }
    /* 분석 없이 키워드만 남은 옛 세션. 키워드까지 잃을 이유는 없습니다. */
    const saved = previous.repositoryKeywords[url];
    if (saved) keywords[url] = saved;
  }

  return { keywords, analyses };
}

/**
 * 카드가 사라진 경험의 체크를 같이 풉니다(#309 리뷰).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 저장소 화면에서 고른 경험은 그 자리에서 경험 입력(`itemIds`)에 담깁니다.
 * 그 뒤 저장소를 지우거나 다시 살펴봐서 카드가 없어지면 체크만 남아, 저장소
 * 화면은 `0/6` 인데 다음 화면에는 강조선 없이 켜진 항목이 생겼습니다.
 * 전에는 저장소를 확정한 뒤에 물었기 때문에 생기지 않던 경우입니다.
 *
 * 그대로 두는 것은 둘입니다 — 남은 저장소에서도 나온 경험, 그리고 처음부터
 * 저장소 후보가 아니었던 경험(다음 화면 목록에서 직접 고른 것).
 *
 * **가를 수 없는 것이 하나 있습니다.** 사라진 저장소의 후보였던 항목을 다음
 * 화면 목록에서 직접 고른 적이 있어도 같이 풀립니다. `itemIds` 는 어디서
 * 골랐는지 남기지 않습니다. 풀린 항목은 다음 화면 목록에 그대로 있어 다시
 * 고를 수 있습니다.
 *
 * 부르는 때는 세션에 분석을 담는 순간(분석 · 다음 단계로 넘어가기)뿐입니다.
 * 주소를 고칠 때마다 부르면 한 글자씩 칠 때 고치다 만 주소 때문에 체크가
 * 풀립니다.
 * ─────────────────────────────────────────────────────────────────────────
 *
 * `before` 는 화면에 보였던 분석, `after` 는 이번에 세션에 담는 분석입니다.
 */
export function releaseDroppedPicks(
  itemIds: readonly string[],
  before: readonly RepositoryAnalysis[],
  after: readonly RepositoryAnalysis[],
): string[] {
  const idsOf = (analyses: readonly RepositoryAnalysis[]) =>
    new Set(
      analyses.flatMap((analysis) =>
        analysis.candidates.map((candidate) => candidate.experienceId),
      ),
    );
  const wasCandidate = idsOf(before);
  const stillCandidate = idsOf(after);
  return itemIds.filter(
    (id) => !wasCandidate.has(id) || stillCandidate.has(id),
  );
}

/**
 * 저장소별 분석을 경험 id 하나로 접어 돌려줍니다(§6 4단계).
 *
 * 합친 결과를 저장하지 않고 읽을 때마다 만드는 이유는, 저장소 하나만 다시
 * 분석해도 합친 것이 저절로 맞기 때문입니다. 순수 함수라 비용도 없습니다.
 *
 * 순서는 화면에 적어 둔 저장소 순서를 따릅니다 — 분석이 끝난 순서를 따르면
 * 새로 고칠 때마다 목록이 뒤집힙니다.
 */
export function useMatchCandidates(
  role: string,
  catalogVersion: number,
): MergedCandidate[] {
  const flow = useMatchFlow(role);
  if (!flow) return [];
  return mergeRepositoryCandidates(currentCandidates(flow, catalogVersion));
}

/**
 * 지금 기준으로 낸 판정만 남깁니다.
 *
 * 후보는 경험 항목 id 에 붙어 있고, 문장(`statement` · `confirmationQuestion`)
 * 은 모델이 **그때의 카탈로그를 보고** 쓴 것입니다. 카탈로그가 바뀌면 둘의
 * 수명이 갈립니다 — 저장된 경험 입력은 `useExperience(catalogVersion)` 가
 * 버리고, 서버 캐시는 키에 버전이 들어 있어 안 섞이는데, **세션에 담긴 이
 * 후보만 아무도 안 봤습니다**(#196).
 *
 * 없어진 id 는 `ExperienceForm` 의 `allowedItemIds` 가 걸러 냅니다. 남는 것은
 * **id 는 그대로인데 뜻이 바뀐 항목**입니다. 실제로 그런 적이 있습니다 —
 * `#158` 이 라벨 44개를 바꿨고 그때 `version` 은 안 올랐습니다. 그 구간에서는
 * 옛 기준으로 쓰인 문장이 새 라벨 옆에 남았습니다.
 *
 * ── 카탈로그만 보면 모자랍니다(#197 리뷰) ───────────────────────────────
 * 처음에는 `catalogVersion` 하나만 봤습니다. 판정을 가르는 값은 넷인데
 * 하나만 본 것이라, **카탈로그를 안 건드리고 프롬프트만 고치면** 옛 후보가
 * 그대로 살아남습니다. `#198` 이 정확히 그렇게 합니다 — 프롬프트에서 항목
 * 8개를 빼고 `PROMPT_VERSION` 만 올리므로, 여기서 안 막으면 서버가 이제
 * 거부하는 id 를 세션이 들고 있게 됩니다.
 *
 * 그래서 서버 캐시 키와 **같은 목록**을 보는 `isCurrentAnalysis` 에 맡깁니다.
 * ─────────────────────────────────────────────────────────────────────────
 *
 * 흐름에 저장된 GitHub 아이디와 다른 아이디로 낸 분석도 버립니다(#372). 서버
 * 캐시 키에 아이디가 들어가는 것과 같은 이유입니다. 저장소 화면이 담을 때
 * 맞춰 두므로 보통은 어긋나지 않지만, 두 곳이 같은 기준을 들고 있어야 한쪽만
 * 바뀌는 일이 없습니다(`carriedFromFlow`).
 */
export function currentCandidates(
  flow: MatchFlow,
  catalogVersion: number,
): RepositoryCandidates[] {
  return flow.repositories.flatMap((url) => {
    const analysis = flow.analyses[url];
    if (!analysis) return [];
    if (!isCurrentAnalysis(analysis.versions, catalogVersion)) return [];
    if (!sameGithubLogin(analysis.githubLogin, flow.githubLogin)) return [];
    return [{ repositoryUrl: url, candidates: analysis.candidates }];
  });
}

/** 경험 저장 직전에 임시 흐름을 꺼내고 지웁니다. */
export function finishMatchFlow(role: string): {
  active: boolean;
  returnTo: string;
  repositories: string[];
  repositoryKeywords: Record<string, string[]>;
  analyses: Record<string, RepositoryAnalysis>;
} {
  const current = getSnapshot();
  const active = current?.role === role;
  const result = {
    active,
    returnTo: active ? current.returnTo : routes.matchResult(role),
    repositories: active ? current.repositories : [],
    repositoryKeywords: active ? current.repositoryKeywords : {},
    analyses: active ? current.analyses : {},
  };

  try {
    window.sessionStorage.removeItem(KEY);
    window.sessionStorage.removeItem(LEGACY_KEY);
  } catch {
    // 다음 화면으로 가는 데 저장소 삭제 성공 여부는 영향을 주지 않습니다.
  }
  emit();
  return result;
}

/**
 * 이 흐름에서 나갈 곳. 단계 표시의 1단계와 화면 안의 나가기 버튼이 **같은
 * 곳을 가리킨다**는 약속을 한곳에서 지킵니다.
 *
 * 회사 화면(`/match/{직무}/result/{회사}`)에서 들어왔으면(`beginMatchFlow`)
 * 그 화면이 1단계이자 돌아갈 곳이고, 아니면 직무 선택입니다. 경험을 다 넣은
 * 뒤의 이동(`finishMatchFlow().returnTo`)도 같은 값을 따라서, 나가기 버튼과
 * 완료 뒤 이동이 어긋나지 않습니다.
 *
 * 역사 — #163 이 회사 갈래에 전용 경험 화면을 만들면서 회사 쪽에서 `/match`
 * 로 건너올 일이 없어져 이 분기와 `beginMatchFlow()` 를 지웠습니다. 그 전용
 * 화면을 #312 에서 지우고 `/me` 의 "경험 고르러 가기" 가 다시 이 흐름으로
 * 들어오게 되어 되살렸습니다.
 *
 * ── 남는 경우 ──────────────────────────────────────────────────────────
 *
 * `/me` 에서 들어왔다가 중간에 그만두고, 같은 탭에서 같은 직무로 처음부터
 * 다시 시작하면 돌아갈 곳이 그 회사 화면으로 남아 있습니다. 나가기 버튼과
 * 1단계가 "회사 화면" 으로 보여 어디로 가는지는 드러나고, 경험을 다 넣으면
 * 흐름이 지워지며, `sessionStorage` 라 탭을 닫아도 사라집니다.
 * ──────────────────────────────────────────────────────────────────────
 */
export function useMatchExit(role: string): { href: string; label: string } {
  return matchExit(useMatchFlow(role));
}

/** `useMatchExit` 의 판단만. 훅 없이 시험할 수 있게 떼어 둡니다. */
export function matchExit(flow: MatchFlow | null): {
  href: string;
  label: string;
} {
  /* 회사 화면은 역매칭 결과 아래(`/match/{직무}/result/{회사}`)라 목록과
     앞자리가 같습니다. 목록 뒤에 `/` 가 이어지는지로 가릅니다 — "목록이
     아니면 회사 화면" 으로 가르면 쿼리가 붙은 목록 같은 값이 회사 화면으로
     잘못 갈립니다(#336 리뷰). `/companies/` 는 주소를 옮기기 전에 탭에 적힌
     예전 회사 화면(`…/me`)입니다. */
  if (
    flow &&
    (flow.returnTo.startsWith(`${routes.matchResult(flow.role)}/`) ||
      flow.returnTo.startsWith("/companies/"))
  ) {
    return { href: flow.returnTo, label: "회사 화면" };
  }
  return { href: routes.match, label: "직무 선택" };
}
