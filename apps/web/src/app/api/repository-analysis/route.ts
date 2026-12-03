import {
  collectRepositoryEvidence,
  GithubRepositoryError,
  type AuthorshipFilter,
} from "@/lib/github-repository";
import { cleanGithubLogin, isGithubLogin } from "@/lib/github-login";
import { getExperienceCatalog } from "@/lib/data";
import { selectableExperienceIds } from "@/lib/experience-prompt";
import {
  callAnalysis,
  candidateCount,
  countInputTokens,
  buildRequest,
} from "@/lib/repository-analysis/client";
import { reviewCandidates } from "@/lib/repository-analysis/candidates";
import {
  notifyAnalysisFailure,
  reportAuthorshipTrouble,
} from "@/lib/repository-analysis/failure-alert";
import { atCommit, readCache, writeCache } from "@/lib/repository-analysis/cache";
import { readPinned } from "@/lib/repository-analysis/pinned";
import { clientKey, takeSlot } from "@/lib/repository-analysis/rate-limit";
import {
  ANALYSIS_VERSION,
  PROMPT_VERSION,
  type AnalysisUsage,
  type AnalysisVersions,
  type RepositoryAnalysisFailure,
  type RepositoryAnalysisResponse,
} from "@/lib/repository-analysis/types";

/**
 * 설계 §12 — 공개 저장소 하나를 읽고 경험 후보를 돌려줍니다.
 *
 * 흐름은 넷입니다. 수집(§10) → 프롬프트(§11.3) → 판정 → 검증(§11.2).
 * 마지막 검증은 건너뛸 수 없습니다. **모델이 돌려준 것은 주장이지 사실이
 * 아니라서**, 고를 수 있는 id 인지와 인용한 파일을 우리가 실제로 보냈는지를
 * 서버가 다시 봅니다.
 *
 * 아무것도 저장하지 않습니다. 결과 캐시는 프로세스 메모리뿐이고(`cache.ts`),
 * 확정된 경험은 브라우저에 남습니다(§13). 시연 저장소만 미리 받아 둔 결과를
 * 코드에 들고 있습니다(`pinned.ts`).
 */

export const runtime = "nodejs";
/** 저장소를 실제로 훑기 때문에 빌드 때 구울 수 없습니다. */
export const dynamic = "force-dynamic";
/**
 * 플랫폼이 함수를 끊는 시각.
 *
 * **적지 않으면 배포 플랫폼 기본값을 따릅니다. 그 기본값이 10초면 성공하는
 * 호출까지 전부 잘립니다** — 실측 응답이 10 · 17 · 18 · 21초입니다
 * (`docs/repository-analysis/runs/2026-09-20-promptv4.md`). 로컬에서는 이
 * 상한이 없어서, 배포판에서만 드러나는 자리입니다.
 *
 * 60 은 **성공하는 응답이 잘리지 않을 만큼**입니다. 실측 최대 21초의 세 배쯤
 * 되는 여유입니다.
 *
 * 안쪽 시계와 맞춘 값은 **아닙니다.** 유료 호출도 `REQUEST_TIMEOUT_MS` 로
 * 60초지만, 그 시계는 GitHub 수집(최악 32초)과 계량(`COUNT_TIMEOUT_MS`) 이
 * 끝난 뒤에야 시작합니다 — 앞단이 조금이라도 걸리면 플랫폼의 60초가 늘 먼저
 * 옵니다. 안쪽이 먼저 손을 떼는 경우는 사실상 없습니다.
 *
 * 그래서 최악 합계(123초)는 여기서 잘립니다. 잘렸을 때 **화면 문구는**
 * `browser.ts` 의 `failureReasonFromStatus()` 이 플랫폼 504 를 읽어
 * `analysis_cut_short` 로 맞춥니다(#215 · #219) — 다만 그것은 문구를 바로잡은
 * 것이지 **잘리는 것을 막은 것이 아닙니다.** 제대로 고치려면 앞단 시계부터
 * 줄여야 합니다.
 *
 * 더 올릴 수 있다면 102초(32 + 10 + 60)가 그 자리까지 덮습니다. 올릴 수 있는
 * 한도는 플랜과 Fluid Compute 설정에 따라 다르고 **코드에서는 확인되지
 * 않습니다** — 넘는 값은 통하지 않으므로 확인하고 올려야 합니다.
 */
export const maxDuration = 60;

function fail(
  reason: RepositoryAnalysisFailure,
  status: number,
  usage?: AnalysisUsage,
  headers?: HeadersInit,
): Response {
  return Response.json(
    { ok: false, reason, ...(usage ? { usage } : {}) } satisfies RepositoryAnalysisResponse,
    { status, ...(headers ? { headers } : {}) },
  );
}

function githubFailureReason(
  error: GithubRepositoryError,
): RepositoryAnalysisFailure {
  switch (error.reason) {
    case "invalid_url":
      return "invalid_url";
    case "not_found_or_private":
      return "not_found_or_private";
    case "unauthorized":
      return "github_auth_failed";
    case "rate_limited":
      return "github_rate_limited";
    case "timeout":
      return "analysis_timeout";
    default:
      return "not_found_or_private";
  }
}

function statusFor(reason: RepositoryAnalysisFailure): number {
  switch (reason) {
    case "invalid_url":
      return 400;
    case "not_found_or_private":
      return 404;
    case "github_rate_limited":
      return 429;
    /* 502 입니다. 404 로 두면 주소를 잘못 넣은 요청과 로그에서 섞입니다 —
       저장소가 없는 것이 아니라 우리 토큰이 거절된 것입니다(#339). */
    case "github_auth_failed":
      return 502;
    case "analysis_rate_limited":
      return 429;
    case "analysis_credit_exhausted":
      /* 503 입니다. 잘못 보낸 요청이 아니라 우리 쪽이 지금 못 하는 것입니다. */
      return 503;
    case "analysis_timeout":
      return 504;
    /* 아래 둘은 라우트가 보내지 않습니다(`types.ts`). 그래도 적어 두는 것은,
       `browser.ts` 가 상태 코드에서 이유를 되짚는 짝과 어긋나지 않게 하기
       위해서입니다 — default 의 502 로 떨어지면 잘린 것이 죽은 것으로 읽힙니다. */
    case "analysis_cut_short":
      return 504;
    case "analysis_interrupted":
      return 502;
    case "analysis_budget_exceeded":
      return 413;
    case "no_usable_evidence":
    case "no_authored_files":
    case "unlinked_commit_email":
      return 422;
    case "invalid_github_login":
      return 400;
    default:
      return 502;
  }
}

/** 받은 줄 가운데 계정과 연결되지 않은 줄이 이 비율 이상이면 커밋 이메일 문제로 봅니다. */
const UNLINKED_EMAIL_SHARE = 0.5;

/**
 * 고른 파일이 없을 때의 이유 (#372).
 *
 * 아이디로 걸러서 0개가 됐으면 "볼 만한 코드가 없다" 가 아닙니다. 그렇게 답하면
 * 사용자는 저장소 탓으로 알고, 아이디를 고치거나 비우면 되는 줄 모릅니다. 받은 줄의
 * 절반 이상이 계정과 연결되지 않은 작성자 것이면 커밋 이메일을 계정에 등록하지 않은
 * 것일 가능성이 커서 따로 답합니다(#376 리뷰).
 */
function emptySelectionReason(authorship: AuthorshipFilter): RepositoryAnalysisFailure {
  if (authorship.status !== "applied" || authorship.authoredFileCount > 0) {
    return "no_usable_evidence";
  }
  return authorship.unlinkedLineShare >= UNLINKED_EMAIL_SHARE
    ? "unlinked_commit_email"
    : "no_authored_files";
}

type Body = { url?: unknown; roleId?: unknown; dryRun?: unknown; githubLogin?: unknown };

/**
 * 사용자의 GitHub 아이디 (#372). 없거나 비었으면 null 이고 지금처럼 거르지 않습니다.
 * 모양이 틀렸으면 `"invalid"` 입니다. 틀린 아이디를 조용히 버리고 거르지 않은 채로
 * 분석하면, 사용자는 자기 파일만 본 결과라고 믿게 됩니다.
 */
function readGithubLogin(value: unknown): string | null | "invalid" {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") return "invalid";
  const login = cleanGithubLogin(value);
  if (login === "") return null;
  return isGithubLogin(login) ? login : "invalid";
}

export async function POST(request: Request): Promise<Response> {
  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return fail("invalid_url", 400);
  }

  const { url, roleId } = body;
  if (typeof url !== "string" || url.trim() === "") return fail("invalid_url", 400);
  if (typeof roleId !== "string" || roleId.trim() === "")
    return fail("invalid_url", 400);
  /* 화면이 보내기 전에 같은 규칙(`github-login.ts`)으로 막으므로, 여기 오는 것은
     화면을 거치지 않은 요청입니다. 주소가 틀린 것과 갈라 답해야 화면이 어느 칸을
     고치라고 할지 압니다. */
  const githubLogin = readGithubLogin(body.githubLogin);
  if (githubLogin === "invalid") return fail("invalid_github_login", 400);

  const catalog = getExperienceCatalog();
  const selectableIds = selectableExperienceIds(catalog, roleId);
  /* 고를 수 있는 항목이 없는 직무면 모델을 부를 이유가 없습니다. 불러 봐야
     검증이 전부 버립니다. */
  if (selectableIds.size === 0) return fail("no_usable_evidence", 422);

  /* ── 0. 한도 ─────────────────────────────────────────────────────────
     **자리를 여기 둔 것이 이 PR 의 판단입니다.**

     위의 두 검사(주소 모양·고를 항목 없는 직무)는 밖으로 아무것도 안 내보내고
     끝나서 세지 않습니다. 반대로 여기서부터는 캐시 적중이든 `dryRun` 이든
     GitHub 수집이 **먼저 다 나갑니다** — 저장소당 최대 12회, 한 번에 3개면
     36회입니다. 캐시와 `dryRun` 분기가 모두 수집 뒤에 있어서, 모델 호출
     직전에 세면 그 36회는 아무도 안 셉니다.

     그래서 "유료 호출을 셌는가" 가 아니라 **"밖으로 요청을 내보냈는가"** 로
     셉니다. GitHub 쪽이 Anthropic 쪽보다 먼저 터지는 제약이기도 합니다
     (익명이면 IP 당 시간 60회, 그 IP 는 방문자 전원이 나눠 쓰는 서버 IP). */
  const slot = takeSlot(clientKey(request.headers));
  if (!slot.allowed) {
    return fail("analysis_rate_limited", 429, undefined, {
      "Retry-After": String(slot.retryAfterSeconds),
    });
  }

  /* ── 1. 수집 ─────────────────────────────────────────────────────── */
  let bundle;
  try {
    bundle = await collectRepositoryEvidence(url, roleId, githubLogin ? { githubLogin } : {});
  } catch (error) {
    if (error instanceof GithubRepositoryError) {
      const reason = githubFailureReason(error);
      /* 알림을 기다립니다. 서버리스 함수는 응답을 보내면 멈춰서, 기다리지
         않으면 알림이 나가기 전에 잘립니다. 알릴 이유가 아니면 바로 돌아옵니다. */
      await notifyAnalysisFailure(reason, { roleId });
      return fail(reason, statusFor(reason));
    }
    return fail("not_found_or_private", 404);
  }

  /* 분석은 이어집니다. 위 알림처럼 서버리스 함수가 응답 뒤에 멈추므로 여기서
     기다리고, 남길 것이 없으면 바로 돌아옵니다. */
  await reportAuthorshipTrouble(bundle.authorship);

  if (bundle.files.length === 0) {
    const reason = emptySelectionReason(bundle.authorship);
    return fail(reason, statusFor(reason));
  }

  const versions: AnalysisVersions = {
    analysisVersion: ANALYSIS_VERSION,
    promptVersion: PROMPT_VERSION,
    catalogVersion: catalog.version,
    selectionVersion: bundle.selectionVersion,
  };
  const repository = { url: bundle.repository.url, commitSha: bundle.repository.commitSha };
  const callInput = {
    catalog,
    roleId,
    repository,
    files: bundle.files,
    description: bundle.description,
  };

  /* ── 2. dryRun — 부르지 않고 무엇이 나갈지만 셉니다 ───────────────── */
  if (body.dryRun === true) {
    const counted = await countInputTokens(callInput);
    return Response.json({
      ok: true,
      dryRun: true,
      repository: { ...repository, fileCount: bundle.files.length },
      versions,
      /* count_tokens 는 과금되지 않습니다. 못 셌으면 이유가 같이 옵니다. */
      inputTokens: counted.ok ? counted.tokens : null,
      tokenCountError: counted.ok ? null : counted.reason,
      /* 고정부와 변하는 부분을 갈라 보여 줍니다. 앞은 같은 직무면 저장소가
         바뀌어도 그대로라 캐시가 먹고, 뒤만 매번 새로 나갑니다. */
      chars: (() => {
        const { system, message } = buildRequest(callInput);
        return { system: system.length, message: message.length };
      })(),
      evidenceChars: bundle.files.reduce((sum, f) => sum + f.content.length, 0),
      selectableIdCount: selectableIds.size,
      authorship: bundle.authorship,
    });
  }

  /* ── 3. 캐시 ─────────────────────────────────────────────────────── */
  const cacheInput = {
    repositoryUrl: repository.url,
    treeSha: bundle.repository.treeSha,
    roleId,
    versions,
    /* 실제로 걸렀을 때만 사람마다 칸을 나눕니다(`cache.ts`). */
    ...(bundle.authorship.status === "applied" ? { githubLogin: bundle.authorship.login } : {}),
  };
  const cached = readCache(cacheInput) ?? readPinned(cacheInput);
  if (cached) {
    return Response.json({
      ok: true,
      analysisVersion: ANALYSIS_VERSION,
      repository: { ...repository, keywords: Object.keys(bundle.languages) },
      candidates: atCommit(cached, repository.commitSha),
      versions,
      /* 부르지 않았으므로 태운 것이 없습니다. 0 이 아니라 null 입니다. */
      usage: null,
      cached: true,
      authorship: bundle.authorship,
    } satisfies RepositoryAnalysisResponse);
  }

  /* ── 4. 판정 ─────────────────────────────────────────────────────── */
  const call = await callAnalysis(callInput);
  if (!call.ok) {
    await notifyAnalysisFailure(call.reason, { roleId, cause: call.cause });
    return fail(call.reason, statusFor(call.reason), call.usage);
  }

  /* ── 5. 검증 ─────────────────────────────────────────────────────── */
  const review = reviewCandidates(call.raw, {
    repositoryUrl: repository.url,
    commitSha: repository.commitSha,
    files: bundle.files,
    selectableIds,
  });

  /* 전부 버려졌다면 "후보 없음" 이 아니라 판정이 실패한 것입니다. 화면이
     "이 저장소에서는 찾지 못했어요" 와 "다시 해 보세요" 를 갈라 말해야
     해서, 모델이 뭔가 주긴 했는데 전부 버려진 경우를 따로 냅니다. */
  if (review.candidates.length === 0 && candidateCount(call.raw) > 0) {
    await notifyAnalysisFailure("invalid_llm_response", { roleId });
    return fail("invalid_llm_response", 502, call.usage);
  }

  /* blame 을 일부 받지 못한 결과는 저장하지 않습니다. GitHub 쪽 사정으로 몇 파일이
     빠진 목록이라, 저장하면 그 사람이 30분 동안 다시 넣어도 같은 빠진 결과를
     받습니다(#376 리뷰). */
  const partial =
    bundle.authorship.status === "applied" && bundle.authorship.unreadableFileCount > 0;
  if (!partial) writeCache(cacheInput, review.candidates);

  return Response.json({
    ok: true,
    analysisVersion: ANALYSIS_VERSION,
    repository: { ...repository, keywords: Object.keys(bundle.languages) },
    candidates: review.candidates,
    versions,
    usage: call.usage,
    cached: false,
    authorship: bundle.authorship,
  } satisfies RepositoryAnalysisResponse);
}
