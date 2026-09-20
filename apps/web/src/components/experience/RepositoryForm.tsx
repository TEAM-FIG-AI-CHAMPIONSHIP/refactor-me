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
import { Chip } from "@/components/ui/Chip";
import { RepoField } from "@/components/ui/RepoField";
import { ArrowLeftIcon, PlusIcon } from "@/components/ui/icons";
import { useExperience } from "@/lib/experience-store";
import {
  carryRepositoryAnalyses,
  saveMatchRepositories,
  useMatchExit,
  useMatchFlow,
} from "@/lib/match-flow-store";
import {
  analyzeRepository,
  type RepositoryAnalysis,
} from "@/lib/repository-analysis/browser";
import { isCurrentAnalysis } from "@/lib/repository-analysis/versions";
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

type FieldStatus =
  | { kind: "loading" }
  | { kind: "done"; analysis: RepositoryAnalysis }
  | { kind: "error"; message: string };

export function RepositoryForm({
  role,
  catalogVersion,
}: {
  role: string;
  catalogVersion: number;
}) {
  const router = useRouter();
  const flow = useMatchFlow(role);
  const exit = useMatchExit(role);
  const experience = useExperience(catalogVersion);
  const [draft, setDraft] = useState<string[] | null>(null);
  const [statuses, setStatuses] = useState<Record<string, FieldStatus>>({});
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzed, setAnalyzed] = useState(false);

  const repositories =
    draft ??
    (flow?.repositories.length
      ? flow.repositories
      : experience?.repos?.length
        ? experience.repos.map(normalizeLegacyRepo)
        : [""]);

  /**
   * 세션에서 들고 갈 분석과 키워드.
   *
   * **보여 줄 때와 저장할 때 같은 값을 씁니다.** 둘이 갈려 있어서, 화면은
   * "경험 후보 8개를 찾았어요" 라고 하는데 넘어가면 확인 화면이 비었습니다
   * (#199) — 세는 쪽에만 폴백이 있고 저장하는 쪽에는 없었습니다.
   *
   * 옛 판정을 거르는 일도 여기서 한 번만 합니다(`isCurrentAnalysis`,
   * `#197`). 확인 화면이 버리는 것과 같은 술어라, 기준이 바뀌면 여기 한
   * 곳만 고치면 **세는 쪽·보여 주는 쪽·저장하는 쪽이 같이** 움직입니다.
   *
   * 버려진 저장소는 "아직 안 살펴본" 상태로 보이고 `저장소 분석하기` 가
   * 그대로 살아 있어서, 사용자가 다시 누를 수 있습니다.
   */
  const carried = {
    analyses: Object.fromEntries(
      Object.entries(flow?.analyses ?? {}).filter(([, saved]) =>
        isCurrentAnalysis(saved.versions, catalogVersion),
      ),
    ),
    repositoryKeywords: flow?.repositoryKeywords ?? {},
  };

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
   * 칸을 지웁니다.
   *
   * 칸이 하나만 남았을 때는 칸 자체를 없애지 않고 내용만 비웁니다. 칸이 모두
   * 사라지면 "저장소 추가" 를 먼저 눌러야 입력을 시작할 수 있어, 아무것도 없는
   * 화면에서 무엇을 해야 하는지 한 단계가 더 생깁니다.
   */
  const removeField = (index: number) => {
    setDraft(
      repositories.length === 1
        ? [""]
        : repositories.filter((_, currentIndex) => currentIndex !== index),
    );
    setAnalyzed(false);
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
    const { keywords, analyses } = carryRepositoryAnalyses(
      valid,
      fresh,
      carried,
    );
    saveMatchRepositories(role, valid, keywords, analyses);
    router.push(routes.matchExperience(role));
  };

  /**
   * 저장소마다 요청 하나씩 **나란히** 던집니다(설계 §12).
   *
   * 하나가 실패해도 나머지 결과는 그대로 둡니다(§12.3) — `analyzeRepository`
   * 가 던지지 않고 `ok: false` 로 돌아오는 이유입니다. 자동 재시도는 하지
   * 않습니다(결정 로그 8: 비용을 예측하기 어려움).
   */
  const runAnalysis = async () => {
    const urls = repositories
      .map((repository) => repository.trim())
      .filter((repository) => parseGithubUrl(repository) !== null);

    setAnalyzing(true);
    setStatuses((prev) => {
      const next = { ...prev };
      for (const url of urls) next[url] = { kind: "loading" };
      return next;
    });

    const results = await Promise.all(
      urls.map(async (url) => {
        const outcome = await analyzeRepository(url, role);
        return [
          url,
          outcome.ok
            ? ({ kind: "done", analysis: outcome.analysis } as const)
            : ({ kind: "error", message: outcome.message } as const),
        ] as const;
      }),
    );

    const nextStatuses: Record<string, FieldStatus> = { ...statuses };
    const keywordsByUrl: Record<string, string[]> = {};
    const analysesByUrl: Record<string, RepositoryAnalysis> = {};
    for (const [url, status] of results) {
      nextStatuses[url] = status;
      if (status.kind !== "done") continue;
      keywordsByUrl[url] = status.analysis.keywords;
      analysesByUrl[url] = status.analysis;
    }
    setStatuses(nextStatuses);

    saveMatchRepositories(role, urls, keywordsByUrl, analysesByUrl);
    setAnalyzed(true);
    setAnalyzing(false);
  };

  return (
    <div className="flex flex-col gap-6">
      {analyzing ? (
        <AnalysisTerminal
          steps={SCAN_STEPS}
          title={`refactor.me — ${role}/repository — bash`}
          label="저장소를 살펴보는 중이에요."
        />
      ) : (
        <TerminalWindow
          title={`refactor.me — ${role}/repository — bash`}
          bodyClassName="flex flex-col gap-4 p-5 font-sans sm:p-6"
        >
          <div className="flex flex-col gap-3">
            {repositories.map((repository, index) => {
              const trimmed = repository.trim();
              const fallbackKeywords = trimmed
                ? carried.repositoryKeywords[trimmed]
                : undefined;
              const savedAnalysis = trimmed
                ? carried.analyses[trimmed]
                : undefined;
              /* 이 세션에서 아직 안 눌렀어도 뒤로 갔다 온 것일 수 있습니다.
                 그때는 세션에 남은 분석을 씁니다(§13.1). 분석 없이 키워드만
                 남은 옛 세션이면 키워드만 보여 줍니다. */
              const status: FieldStatus | undefined = trimmed
                ? (statuses[trimmed] ??
                  (savedAnalysis
                    ? { kind: "done", analysis: savedAnalysis }
                    : undefined))
                : undefined;
              const keywords =
                status?.kind === "done"
                  ? status.analysis.keywords
                  : (fallbackKeywords ?? []);
              const candidateCount =
                status?.kind === "done" ? status.analysis.candidates.length : 0;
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
                    {keywords.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {keywords.map((keyword) => (
                          <Chip key={keyword} tone="accent">
                            {keyword}
                          </Chip>
                        ))}
                      </div>
                    )}
                    {status?.kind === "done" && (
                      <span className="text-caption text-ink-soft">
                        {candidateCount > 0
                          ? `경험 후보 ${candidateCount}개를 찾았어요.`
                          : "이 저장소에서는 경험 후보를 찾지 못했어요."}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
            {repositories.length < MAX_REPOSITORIES && (
              <Button
                variant="secondary"
                onClick={() => setDraft([...repositories, ""])}
              >
                <PlusIcon size={14} strokeWidth={1.7} />
                저장소 추가
              </Button>
            )}
            <Button
              variant="secondary"
              onClick={runAnalysis}
              disabled={invalid || analyzing || nothingToAnalyze}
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
            {analyzed && !analyzing && (
              <span className="text-caption text-ink-soft">
                찾은 경험은 다음 단계에서 하나씩 확인해요
              </span>
            )}
          </div>
        </TerminalWindow>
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
            disabled={invalid || analyzing}
          >
            경험 입력
          </Button>
        }
      />
    </div>
  );
}
