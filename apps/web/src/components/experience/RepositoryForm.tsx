"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { StepNav } from "@/components/ui/StepNav";
import { TerminalWindow } from "@/components/ui/TerminalWindow";
import {
  AnalysisTerminal,
  type TerminalStep,
} from "@/components/ui/state/AnalysisTerminal";
import { RepoField } from "@/components/ui/RepoField";
import { ArrowLeftIcon, PlusIcon } from "@/components/ui/icons";
import { CandidateConfirm } from "@/components/experience/CandidateConfirm";
import type { ExperienceCatalog } from "@/types/data";
import { saveExperience, useExperience } from "@/lib/experience-store";
import {
  carriedFromFlow,
  repositoriesToAnalyze,
  carryRepositoryAnalyses,
  releaseDroppedPicks,
  saveMatchRepositories,
  useMatchExit,
  useMatchFlow,
} from "@/lib/match-flow-store";
import {
  analyzeRepository,
  INVALID_GITHUB_LOGIN_MESSAGE,
  settleAnalyses,
  type RepositoryAnalysis,
  type SettledAnalysis,
} from "@/lib/repository-analysis/browser";
import { cleanGithubLogin, isGithubLogin } from "@/lib/github-login";
import { mergeRepositoryCandidates } from "@/lib/repository-analysis/merge";
import { track } from "@/lib/analytics/track";
import { roleItemIds } from "@/lib/personalize";
import { parseGithubUrl } from "@/lib/repo-keywords";
import { routes } from "@/lib/routes";

const MAX_REPOSITORIES = 3;

/* 저장소를 살펴보는 동안 보여줄 줄. 렌더마다 새로 만들면 타이핑이 다시
   시작되므로 모듈 상수로 둡니다. */
const SCAN_STEPS: TerminalStep[] = [
  {
    command: "refactor scan --repos",
    output: "Reading repository metadata...",
  },
  {
    command: "refactor extract --keywords",
    output: "Matching what you built to job areas...",
  },
  {
    command: "refactor analyze --experiences",
    output: "Reading the code for what you have built...",
  },
];

/** `owner/repo` 형태(프로토콜·github.com 없이)만 매칭하는 레거시 저장소 형식 감지용. */
const BARE_REPO_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

/**
 * `experience?.repos`에는 이 브랜치 이전에 저장된 옛 `owner/repo` 형식이 남아
 * 있을 수 있다. `parseGithubUrl`은 전체 URL만 인정하므로, URL로 보이지 않으면서
 * 옛 형식과 일치하면 `https://github.com/`을 붙여 정상 URL로 되돌린다.
 */
function normalizeLegacyRepo(entry: string): string {
  const trimmed = entry.trim();
  if (parseGithubUrl(trimmed) !== null) return entry;
  if (BARE_REPO_RE.test(trimmed)) return `https://github.com/${trimmed}`;
  return entry;
}

type FieldStatus = { kind: "loading" } | SettledAnalysis;

export function RepositoryForm({
  role,
  catalog,
}: {
  role: string;
  catalog: ExperienceCatalog;
}) {
  const catalogVersion = catalog.version;
  const router = useRouter();
  const flow = useMatchFlow(role);
  const exit = useMatchExit(role);
  const experience = useExperience(catalogVersion);
  const [draft, setDraft] = useState<string[] | null>(null);
  const [statuses, setStatuses] = useState<Record<string, FieldStatus>>({});
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzed, setAnalyzed] = useState(false);
  /* 고른 경험. 저장이 막힌 브라우저에서도 이 화면은 화면 상태로 돌게
     `ExperienceForm` 의 `draft` 와 같은 식으로 둡니다. */
  const [picked, setPicked] = useState<string[] | null>(null);
  /* GitHub 아이디 칸(#372). 저장소 칸처럼 고치는 동안은 화면 상태에 두고,
     분석하거나 다음 단계로 넘어갈 때 세션에 담습니다. */
  const [loginDraft, setLoginDraft] = useState<string | null>(null);
  const githubLogin = loginDraft ?? flow?.githubLogin ?? "";
  const login = cleanGithubLogin(githubLogin);
  const loginInvalid = login !== "" && !isGithubLogin(login);

  const repositories =
    draft ??
    (flow?.repositories.length
      ? flow.repositories
      : experience?.repos?.length
        ? experience.repos.map(normalizeLegacyRepo)
        : [""]);

  /* 화면과 저장이 같은 값을 봅니다(#199). 옛 판정과 그 키워드를 거르는
     일은 `carriedFromFlow` 한 곳에서 합니다. 지금 칸에 적힌 아이디와 다른
     아이디로 낸 분석도 여기서 빠져, 그 저장소는 다시 분석됩니다(#372). */
  const carried = carriedFromFlow(flow, catalogVersion, login);

  /* 칸 하나의 상태. 이번에 누른 결과가 먼저고, 이 세션에서 아직 안
     눌렀으면 뒤로 갔다 온 것일 수 있어 세션에 남은 분석을 씁니다(§13.1). */
  const statusOf = (url: string): FieldStatus | undefined => {
    const saved = carried.analyses[url];
    return (
      statuses[url] ?? (saved ? { kind: "done", analysis: saved } : undefined)
    );
  };

  /* 찾은 경험은 저장소마다 따로 늘어놓지 않고 경험 하나로 접습니다. 저장소
     셋에서 같은 경험이 나오면 같은 질문을 세 번 하게 됩니다(결정 로그 4).
     이 직무에서 고를 수 없는 항목은 묻지 않습니다 — 다음 화면 목록에 없어
     골라도 이어지지 않습니다. */
  const selectable = new Set(roleItemIds(catalog, role));
  const candidates = mergeRepositoryCandidates(
    repositories.flatMap((repository) => {
      const url = repository.trim();
      const status = url ? statusOf(url) : undefined;
      return status?.kind === "done"
        ? [{ repositoryUrl: url, candidates: status.analysis.candidates }]
        : [];
    }),
  ).filter((candidate) => selectable.has(candidate.experienceId));

  /* 아이디 없이 낸 분석에서 이 직무 후보가 나왔는지(#372). 그러면 카드 위에
     팀원 코드가 섞였을 수 있다고 한 번 알립니다. 지금 칸의 아이디가 아니라
     분석에 남은 `authorship` 을 봅니다. 세션에 남은 분석과 이번에 받은 결과가
     같이 보이는데, 어느 쪽이든 실제로 걸렀는지는 분석이 알고 있습니다. */
  const unfilteredCandidates = repositories.some((repository) => {
    const url = repository.trim();
    const status = url ? statusOf(url) : undefined;
    return (
      status?.kind === "done" &&
      (status.analysis.authorship?.status ?? "not_requested") ===
        "not_requested" &&
      status.analysis.candidates.some((candidate) =>
        selectable.has(candidate.experienceId),
      )
    );
  });

  const itemIds = picked ?? experience?.itemIds ?? [];

  /* 고르는 즉시 경험 입력에 담습니다. 다음 화면 목록에서 켜진 채로 보이고,
     거기서 끄면 여기서도 꺼집니다 — 같은 `itemIds` 를 봅니다. */
  const toggleCandidate = (id: string) => {
    const next = itemIds.includes(id)
      ? itemIds.filter((current) => current !== id)
      : [...itemIds, id];
    saveExperience({
      catalogVersion,
      itemIds: next,
      repos: flow?.repositories ?? experience?.repos ?? [],
    });
    setPicked(next);
  };

  /**
   * 카드가 사라진 경험의 체크를 풉니다. 왜 이때만 하는지는
   * `releaseDroppedPicks` 에 적었습니다.
   *
   * "화면에 보였던 분석" 은 세션에 남은 것과 이번 화면에서 받은 것
   * (`statuses`)을 합친 것입니다 — 칸을 지운 뒤 다시 분석하면 세션에서는
   * 이미 빠져 있습니다.
   *
   * 세션 쪽은 `carried` 가 아니라 **세션에 저장된 아이디** 기준으로 꺼냅니다
   * (#372). 아이디 칸을 고치면 `carried` 에서는 옛 아이디 분석이 빠지는데, 그
   * 카드는 고치기 전에 화면에 보였던 것이라 거기서 고른 체크도 같이 풀어야
   * 합니다.
   */
  const releasePicks = (kept: RepositoryAnalysis[], repos: string[]) => {
    const shown = [
      ...Object.values(carriedFromFlow(flow, catalogVersion).analyses),
      ...Object.values(statuses).flatMap((status) =>
        status.kind === "done" ? [status.analysis] : [],
      ),
    ];
    const next = releaseDroppedPicks(itemIds, shown, kept);
    if (next.length === itemIds.length) return;
    saveExperience({ catalogVersion, itemIds: next, repos });
    setPicked(next);
  };

  /**
   * 세션에 분석을 담습니다. 분석할 때와 다음 단계로 넘어갈 때 둘 다 여기를
   * 지나고, 담으면서 카드가 사라진 경험의 체크도 같이 풉니다.
   */
  const persistRepositories = (
    urls: string[],
    fresh: Record<string, RepositoryAnalysis>,
  ) => {
    const { keywords, analyses } = carryRepositoryAnalyses(
      urls,
      fresh,
      carried,
    );
    saveMatchRepositories(role, urls, keywords, analyses, login);
    releasePicks(Object.values(analyses), urls);
  };

  /* 주석 줄의 `N/3` 은 내용이 있는 칸만 셉니다. 빈 칸까지 세면 아무것도 안
     넣었는데 `1/3` 이 됩니다(#309 리뷰). `저장소 추가` 를 끄는 조건은 칸이
     더 생기지 않게 하는 것이라 그대로 칸 수를 봅니다. */
  const filled = repositories.filter(
    (repository) => repository.trim() !== "",
  ).length;

  const nothingToAnalyze = repositories.every(
    (repository) => parseGithubUrl(repository.trim()) === null,
  );

  const invalid = repositories.some(
    (repository) =>
      repository.trim() !== "" && !parseGithubUrl(repository.trim()),
  );

  const updateField = (index: number, next: string) => {
    setDraft(
      repositories.map((current, currentIndex) =>
        currentIndex === index ? next : current,
      ),
    );
    setAnalyzed(false);
  };

  /**
   * 아이디 칸을 고칩니다(#372).
   *
   * 이번 화면에서 받은 결과(`statuses`)를 비웁니다. 그 결과는 고치기 전
   * 아이디로 낸 것이라, 남겨 두면 다른 사람 기준의 후보가 칸에 그대로 보입니다.
   * 세션에 남은 분석은 `carried` 가 아이디로 거르므로, 원래 아이디로 되돌리면
   * 다시 보입니다. 체크는 저장소 칸을 고칠 때처럼 여기서 풀지 않고, 분석하거나
   * 넘어갈 때 풉니다. 한 글자씩 칠 때마다 풀면 고치다 만 아이디 때문에 체크가
   * 풀립니다.
   */
  const updateLogin = (next: string) => {
    setLoginDraft(next);
    setStatuses({});
    setAnalyzed(false);
  };

  /**
   * 칸을 지웁니다.
   *
   * 칸이 하나만 남았을 때는 칸 자체를 없애지 않고 내용만 비웁니다. 칸이 모두
   * 사라지면 "저장소 추가" 를 먼저 눌러야 입력을 시작할 수 있어, 아무것도 없는
   * 화면에서 무엇을 해야 하는지 한 단계가 더 생깁니다.
   *
   * 지운 칸에서만 나온 경험의 체크도 여기서 바로 풉니다(#309 리뷰). 분석이나
   * `경험 입력` 때만 풀면, 칸을 지우고 `이전` 으로 나갈 때 체크가 남습니다.
   * 주소를 한 글자씩 고칠 때와 달리 ✕ 는 한 번에 끝나는 동작이라 여기서
   * 풀어도 고치다 만 주소 때문에 체크가 풀리는 일이 없습니다.
   */
  const removeField = (index: number) => {
    const next =
      repositories.length === 1
        ? [""]
        : repositories.filter((_, currentIndex) => currentIndex !== index);
    setDraft(next);
    setAnalyzed(false);

    const kept = next.flatMap((repository) => {
      const status = statusOf(repository.trim());
      return status?.kind === "done" ? [status.analysis] : [];
    });
    releasePicks(kept, flow?.repositories ?? experience?.repos ?? []);
  };

  /**
   * 저장소는 선택 사항이라 넘어가기는 언제나 가능합니다. 분석을 했으면 찾은
   * 키워드까지, 안 했으면 적어 둔 주소까지만 들고 넘어갑니다.
   *
   * 이번에 안 눌렀어도 세션에 남은 분석이 있으면 그것을 들고 갑니다 —
   * 아래 `carried` 를 화면과 나눠 쓰는 이유입니다(#199).
   */
  const goNext = () => {
    const valid = repositories
      .map((repository) => repository.trim())
      .filter((repository) => parseGithubUrl(repository) !== null);
    const fresh: Record<string, RepositoryAnalysis> = {};
    for (const [url, status] of Object.entries(statuses)) {
      if (status.kind === "done") fresh[url] = status.analysis;
    }
    persistRepositories(valid, fresh);
    router.push(routes.matchExperience(role));
  };

  /**
   * 저장소마다 요청 하나씩 **나란히** 던집니다(설계 §12).
   *
   * 하나가 실패해도 나머지 결과는 그대로 둡니다(§12.3) — 그 일은
   * `settleAnalyses` 가 저장소마다 따로 받아서 합니다. 자동 재시도는 하지
   * 않습니다(결정 로그 8: 비용을 예측하기 어려움).
   *
   * `setAnalyzing(false)` 는 `finally` 에 둡니다. 성공 경로에만 두면 그 사이
   * 무엇이 던지든 화면이 `AnalysisTerminal` 에 갇히는데, 터미널에는 누를
   * 버튼이 없어 새로고침 말고는 길이 없습니다(#220). 빠져나오면 폼과
   * `경험 입력` 이 돌아오므로 결정 로그 11 의 "직접 입력으로 진행" 이 남습니다.
   */
  const runAnalysis = async () => {
    const urls = repositories
      .map((repository) => repository.trim())
      .filter((repository) => parseGithubUrl(repository) !== null);

    /* 부를 것과 담을 것은 다릅니다(#204). `analyzed` 가 곧 `다시 살펴보기` 라,
       그 라벨로 누른 것이면 전부 다시 봅니다. 왜 그렇게 가르는지는
       `repositoriesToAnalyze` 에 적었습니다. */
    const toAnalyze = repositoriesToAnalyze(urls, carried, analyzed);

    setAnalyzing(true);
    setStatuses((prev) => {
      const next = { ...prev };
      for (const url of toAnalyze) next[url] = { kind: "loading" };
      return next;
    });

    try {
      const results = await settleAnalyses(toAnalyze, async (url) => {
        const started = performance.now();
        const outcome = await analyzeRepository(url, role, login);
        /* 저장소 하나마다 한 번 보냅니다. 주소와 아이디는 싣지 않고, 실패면
           이유 코드만 싣습니다. 성공률과 실패 이유별 건수, 아이디를 넣어
           거른 비율을 여기서 셉니다. */
        const duration_ms = Math.round(performance.now() - started);
        track(
          "repository_analysis_finished",
          outcome.ok
            ? {
                ok: true,
                duration_ms,
                authorship: outcome.analysis.authorship?.status ?? "not_requested",
              }
            : { ok: false, reason: outcome.reason, duration_ms },
        );
        return outcome;
      });

      const nextStatuses: Record<string, FieldStatus> = {
        ...statuses,
        ...results,
      };
      const fresh: Record<string, RepositoryAnalysis> = {};
      for (const [url, status] of Object.entries(results)) {
        if (status.kind === "done") fresh[url] = status.analysis;
      }
      setStatuses(nextStatuses);

      /* 담는 것은 `toAnalyze` 가 아니라 `urls` 입니다. 이번 결과만 담으면 안
         부른 저장소가 세션 목록에서 빠져, 새로고침하면 입력칸에서 사라집니다 —
         `#199` 와 같은 자리입니다. 건너뛴 주소는 세션에 있던 것을 그대로 들고
         가면 되고, 그 일은 `goNext` 와 같은 함수가 합니다. */
      persistRepositories(urls, fresh);
      setAnalyzed(true);
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {analyzing ? (
        <AnalysisTerminal
          steps={SCAN_STEPS}
          title={`refactor.me — ${role}/repository — bash`}
          /* 저장소마다 나란히 부르고, 하나가 서버에서 길면 60초까지 갑니다
             (`route.ts` 의 `maxDuration`). */
          label="저장소를 살펴보는 중이에요. 최대 1분 정도 걸릴 수 있어요"
        />
      ) : (
        <TerminalWindow
          title={`refactor.me — ${role}/repository — bash`}
          bodyClassName="flex flex-col gap-4 p-5 font-sans sm:p-6"
        >
          {/* GitHub 아이디(#372). 넣으면 저장소마다 그 사람이 짠 파일만 봅니다.
              팀원이 짠 코드가 내 경험으로 나오지 않게 하려는 것이고, 무엇을 하는
              칸인지 저장소를 넣기 전에 알아야 해서 맨 위에 둡니다. 저장소 칸과 같은
              줄 모양으로 두고, 아이디는 사람 하나에 하나라 저장소마다 두지
              않습니다.

              비워도 분석합니다(#379 리뷰). 꼭 받으면 커밋 이메일을 계정에 등록하지
              않은 사람과 남의 저장소를 보여 주는 시연에서 분석을 아예 할 수
              없습니다. 대신 비운 채 낸 후보에는 카드 위에 팀원 코드가 섞였을 수
              있다고 알립니다(`unfilteredCandidates`). */}
          <div className="flex flex-col gap-2">
            <p className="flex gap-3 text-body-sm text-comment">
              <span aria-hidden="true" className="shrink-0 font-mono">
                #
              </span>
              <span>
                GitHub 아이디를 넣어 주세요. 저장소에서 내가 짠 파일만 살펴볼게요
              </span>
            </p>
            <div className="flex items-start gap-3">
              <span
                aria-hidden="true"
                className="mt-3.5 font-mono text-body-sm text-accent"
              >
                $
              </span>
              <div className="min-w-0 flex-1">
                <RepoField
                  value={githubLogin}
                  onChange={updateLogin}
                  onRemove={githubLogin !== "" ? () => updateLogin("") : undefined}
                  removeLabel="GitHub 아이디 지우기"
                  error={loginInvalid ? INVALID_GITHUB_LOGIN_MESSAGE : undefined}
                  inputMode="text"
                  placeholder="GitHub 아이디"
                  aria-label="GitHub 아이디"
                />
              </div>
            </div>
          </div>

          {/* 몇 개까지 넣을 수 있는지는 입력을 시작하기 전에 알아야 해서 저장소
              칸 위에 셸 주석으로 둡니다. 첫 화면 태그라인, 업그레이드 카드와
              같은 표현입니다. `#` 만 고정폭이고 한글은 본문 글꼴입니다.
              전에는 `저장소 추가` 버튼 안에 `2/3` 을 넣었는데 버튼이 무거워
              보였고, 다 차서 꺼지면 이유가 꺼진 버튼 안 흐린 숫자뿐이었습니다. */}
          <p className="flex gap-3 text-body-sm text-comment">
            <span aria-hidden="true" className="shrink-0 font-mono">
              #
            </span>
            <span>
              공개 저장소는 {MAX_REPOSITORIES}개까지 넣을 수 있어요 ·{" "}
              <span aria-hidden="true" className="font-mono">
                {filled}/{MAX_REPOSITORIES}
              </span>
              <span className="sr-only">지금 {filled}개</span>
            </span>
          </p>

          <div className="flex flex-col gap-3">
            {repositories.map((repository, index) => {
              const trimmed = repository.trim();
              const status = trimmed ? statusOf(trimmed) : undefined;
              /* 이 직무에서 물을 수 있는 후보가 있는지만 봅니다. 개수는 적지
                 않습니다 — 아래 카드 칸은 저장소끼리 겹치는 것을 합치고 직무로
                 거른 수라, 칸마다 적은 수와 한 화면에서 어긋나 보였습니다
                 (#309 리뷰). */
              const found =
                status?.kind === "done" &&
                status.analysis.candidates.some((candidate) =>
                  selectable.has(candidate.experienceId),
                );
              const formatError =
                trimmed !== "" && !parseGithubUrl(trimmed)
                  ? "GitHub 저장소 주소를 적어 주세요."
                  : status?.kind === "error"
                    ? status.message
                    : undefined;

              return (
                <div key={index} className="flex items-start gap-3">
                  <span
                    aria-hidden="true"
                    className="mt-3.5 font-mono text-body-sm text-accent"
                  >
                    $
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <RepoField
                      value={repository}
                      onChange={(next) => updateField(index, next)}
                      onRemove={
                        /* 비어 있는 한 칸뿐이면 지울 것이 없습니다. */
                        repositories.length > 1 || repository.trim() !== ""
                          ? () => removeField(index)
                          : undefined
                      }
                      removeLabel={`${index + 1}번째 저장소 지우기`}
                      error={formatError}
                    />
                    {status?.kind === "loading" && (
                      <span className="text-caption text-ink-soft">
                        저장소를 살펴보는 중이에요…
                      </span>
                    )}
                    {status?.kind === "done" &&
                      (status.analysis.authorship?.status === "applied" ? (
                        <span className="text-caption text-ink-soft">
                          {found
                            ? "내가 짠 파일에서 경험 후보를 찾았어요"
                            : "내가 짠 파일에서는 경험 후보를 찾지 못했어요"}
                        </span>
                      ) : (
                        <span className="text-caption text-ink-soft">
                          {found
                            ? "경험 후보를 찾았어요"
                            : "이 저장소에서는 경험 후보를 찾지 못했어요"}
                        </span>
                      ))}
                    {/* 아이디를 넣었는데 GitHub 쪽 사정으로 가려내지 못한 경우입니다.
                        후보는 그대로 쓸 수 있어서 막지 않고, 팀원 코드가 섞였을 수
                        있다는 것만 알립니다(#372). 오류 문구의 경고 색(`text-warn`)을
                        쓰면 분석이 실패한 것처럼 읽혀서 본문 색으로 둡니다(#379
                        리뷰). */}
                    {status?.kind === "done" &&
                      status.analysis.authorship?.status === "unavailable" && (
                        <span className="text-caption text-ink">
                          팀원이 짠 코드를 가려내지 못했어요. 후보에 섞여 있을 수 있어요
                        </span>
                      )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
            {/* 다 차도 버튼을 숨기지 않고 끕니다. 숨기면 더 넣을 수 없다는 것을
                알 길이 없습니다. 몇 개까지인지는 맨 위 주석 줄이 말합니다. */}
            <Button
              variant="secondary"
              onClick={() => setDraft([...repositories, ""])}
              disabled={repositories.length >= MAX_REPOSITORIES}
            >
              <PlusIcon size={14} strokeWidth={1.7} />
              저장소 추가
            </Button>
            <Button
              variant="secondary"
              onClick={runAnalysis}
              disabled={
                invalid || loginInvalid || analyzing || nothingToAnalyze
              }
            >
              <span aria-hidden="true" className="font-mono text-accent">
                $
              </span>
              {analyzing
                ? "살펴보는 중…"
                : analyzed
                  ? "다시 살펴보기"
                  : "저장소 분석하기"}
            </Button>
            {analyzed && !analyzing && candidates.length > 0 && (
              <span className="text-body-sm text-ink-soft">
                찾은 경험은 아래에서 골라 주세요
              </span>
            )}
          </div>
        </TerminalWindow>
      )}

      {/* 분석하는 동안에는 감춥니다. 다시 살펴보면 목록이 바뀌는데, 그사이
          옛 카드를 누를 수 있게 두면 무엇을 고른 것인지 흐려집니다. */}
      {!analyzing && (
        <CandidateConfirm
          candidates={candidates}
          checkedIds={new Set(itemIds)}
          onToggle={toggleCandidate}
          notice={
            unfilteredCandidates
              ? "팀 저장소면 팀원이 짠 코드가 섞여 있을 수 있어요. 아이디를 넣으면 내가 짠 파일만 봐요"
              : undefined
          }
        />
      )}

      <StepNav
        back={
          <Button
            variant="secondary"
            onClick={() => router.push(exit.href)}
            disabled={analyzing}
          >
            <ArrowLeftIcon size={14} strokeWidth={1.7} />
            {exit.label}
          </Button>
        }
        next={
          <Button
            variant="primary"
            onClick={goNext}
            disabled={invalid || loginInvalid || analyzing}
          >
            경험 입력
          </Button>
        }
      />
    </div>
  );
}
