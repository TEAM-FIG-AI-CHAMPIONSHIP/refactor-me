"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { saveMatchRepositories } from "@/lib/match-flow-store";
import { routes } from "@/lib/routes";
import { currentAnalysisVersions } from "@/lib/repository-analysis/versions";
import type { RepositoryAnalysis } from "@/lib/repository-analysis/browser";
import type {
  EvidenceLevel,
  ExperienceCandidate,
} from "@/lib/repository-analysis/types";

const ROLE = "data-ai";
const REPO = "https://github.com/example/repo";
/* 저장소가 둘이면 카드에 저장소 이름이 붙습니다. 그 모양까지 보려고 둘을
   심고, 한 경험(`write-tests`)은 양쪽에서 나오게 합니다. */
const SECOND_REPO = "https://github.com/example/server";

function candidate(
  experienceId: string,
  evidenceLevel: EvidenceLevel,
  confirmationQuestion: string,
  statement: string,
): ExperienceCandidate {
  return {
    experienceId,
    evidenceLevel,
    confirmationQuestion,
    statement,
    evidence: [
      {
        repositoryUrl: REPO,
        commitSha: "0000000",
        path: `src/example/${experienceId}.ts`,
        startLine: 1,
        endLine: 40,
        summary: "예시",
      },
    ],
  };
}

/* 배포 사이트에서 실제로 나온 후보 8개(#218). 판정 문장은 그대로이고 근거 위치만
   예시입니다. id 는 데이터·AI 직무 화면에서 "코드 근거" 가 붙는 항목과 같습니다. */
const CANDIDATES: ExperienceCandidate[] = [
  candidate(
    "environment-config",
    "strong_signal",
    "테스트와 실행 환경의 설정을 이 방식으로 분리하셨나요?",
    "테스트 환경에서 실제 위치 인증 대신 결과를 주입하는 debugRunLocationVerification 훅으로 환경별 설정을 분리했다.",
  ),
  candidate(
    "error-contract",
    "strong_signal",
    "이 ApiError 구조로 공통 오류 처리를 구현하셨나요?",
    "API 오류를 ApiError 모델로 일관되게 처리하여 호출자가 상태 코드, 메시지, 필드 정보로 실패 원인을 구분할 수 있게 했다.",
  ),
  candidate(
    "layer-boundary",
    "strong_signal",
    "이 어댑터 패턴으로 서로 다른 화면의 모델을 통합했나요?",
    "필름롤 장소 모델을 상세 시트에서 재사용하기 위해 어댑터 패턴으로 표시 계층에 필요한 값만 변환하는 경계를 설계했다.",
  ),
  candidate(
    "scheduled-job",
    "strong_signal",
    "필름롤 진행 상황을 정기적으로 확인하고 실패를 처리하는 이 로직을 직접 구현하셨나요?",
    "필름롤의 현상 조건 감시와 지역 이탈 감지를 위해 타이머와 정기 확인 로직을 구현하고 실패 상황을 처리했다.",
  ),
  candidate(
    "third-party-api",
    "strong_signal",
    "이러한 외부 API들을 자신의 서비스 로직에 통합하셨나요?",
    "Kakao Local API, Google Play Console, TourAPI 등 외부 API를 호출하고 응답을 내 서비스 흐름에 통합하는 구현을 했다.",
  ),
  candidate(
    "write-tests",
    "strong_signal",
    "이 테스트 파일을 직접 작성하셨나요?",
    "자동화된 필름롤 동기화 서비스의 동작을 검증하는 단위 테스트를 직접 작성했다.",
  ),
  candidate(
    "container-env",
    "needs_confirmation",
    "이 Gradle 빌드 설정으로 재현 가능한 실행 환경을 구성하셨나요?",
    "Android Gradle 빌드 설정에서 빌드 디렉토리를 동적으로 구성하여 여러 환경에서 일관된 빌드 구조를 유지하도록 했다.",
  ),
  candidate(
    "deploy-pipeline",
    "needs_confirmation",
    "이 배포 자동화 스크립트를 직접 만드셨나요?",
    "Google Play Console의 Draft 릴리즈를 자동으로 출시하는 브라우저 자동화 스크립트를 구현했다.",
  ),
];

/** 같은 후보를 다른 저장소에서 나온 것으로 옮깁니다. */
function onRepository(
  found: ExperienceCandidate,
  repositoryUrl: string,
): ExperienceCandidate {
  return {
    ...found,
    evidence: found.evidence.map((evidence) => ({
      ...evidence,
      repositoryUrl,
      path: evidence.path.replace("src/example", "server/example"),
    })),
  };
}

/**
 * 진짜 GitHub 저장소 화면(`/match/data-ai/repository`)을 API 키 없이 보기
 * 위해 세션에 분석 결과를 심고 그 화면으로 보냅니다. 확인 칸이 그 화면에서
 * 분석 결과로 나옵니다. 화면은 하나도 따로 만들지 않으므로, 여기서 보이는
 * 것이 곧 실제 화면입니다.
 */
export function CandidateSeed({ catalogVersion }: { catalogVersion: number }) {
  const router = useRouter();

  useEffect(() => {
    const analysis = (
      url: string,
      candidates: ExperienceCandidate[],
    ): RepositoryAnalysis => ({
      url,
      commitSha: "0000000",
      roleId: ROLE,
      keywords: [],
      versions: currentAnalysisVersions(catalogVersion),
      candidates,
    });
    const split = CANDIDATES.findIndex((c) => c.experienceId === "write-tests");
    saveMatchRepositories(
      ROLE,
      [REPO, SECOND_REPO],
      { [REPO]: [], [SECOND_REPO]: [] },
      {
        [REPO]: analysis(REPO, CANDIDATES.slice(0, split + 1)),
        [SECOND_REPO]: analysis(
          SECOND_REPO,
          CANDIDATES.slice(split).map((c) => onRepository(c, SECOND_REPO)),
        ),
      },
    );
    router.replace(routes.matchRepository(ROLE));
  }, [catalogVersion, router]);

  return <p className="p-8 text-body text-ink-soft">예시 후보를 심는 중…</p>;
}
