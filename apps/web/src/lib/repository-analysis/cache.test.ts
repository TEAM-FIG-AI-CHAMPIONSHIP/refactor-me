import { describe, it, expect, beforeEach } from "vitest";
import { cacheKey, readCache, writeCache, clearCache } from "./cache";
import type { ExperienceCandidate, AnalysisVersions } from "./types";
import { ANALYSIS_VERSION_FIELDS } from "./versions";

const VERSIONS: AnalysisVersions = {
  analysisVersion: 1,
  promptVersion: 1,
  catalogVersion: 3,
  selectionVersion: 11,
};

const KEY = {
  repositoryUrl: "https://github.com/u/r",
  commitSha: "abc123",
  roleId: "backend",
  versions: VERSIONS,
};

const CANDIDATES: ExperienceCandidate[] = [
  {
    experienceId: "async-queue",
    statement: "큐로 작업을 미뤄 처리해 봤습니다",
    evidenceLevel: "needs_confirmation",
    evidence: [],
    confirmationQuestion: "직접 만드셨나요?",
  },
];

beforeEach(clearCache);

describe("cacheKey", () => {
  /* 캐시가 하는 약속은 "키가 같으면 결과가 같다" 하나입니다. 버전 하나라도
     키에서 빠지면 프롬프트를 고친 뒤에도 옛 결과가 나오는데, 값이 그럴듯해서
     아무도 눈치채지 못합니다. 그래서 네 버전을 하나씩 흔들어 봅니다.

     목록을 여기 또 적지 않고 가져다 씁니다 — 세션 후보가 `catalogVersion`
     하나만 보고 있었던 것도 목록이 여러 벌이어서 생긴 일입니다. */
  for (const field of ANALYSIS_VERSION_FIELDS) {
    it(`${field} 가 바뀌면 키가 달라진다`, () => {
      const other = {
        ...KEY,
        versions: { ...VERSIONS, [field]: VERSIONS[field] + 1 },
      };
      expect(cacheKey(other)).not.toBe(cacheKey(KEY));
    });
  }

  it("커밋 sha 가 바뀌면 키가 달라진다", () => {
    expect(cacheKey({ ...KEY, commitSha: "def456" })).not.toBe(cacheKey(KEY));
  });

  it("직무가 바뀌면 키가 달라진다", () => {
    /* 카탈로그를 직무로 거르기 때문에 같은 저장소도 직무마다 후보가
       달라집니다. 직무를 키에서 빼면 백엔드 결과가 프론트엔드에 나옵니다. */
    expect(cacheKey({ ...KEY, roleId: "frontend" })).not.toBe(cacheKey(KEY));
  });

  it("같은 입력이면 키가 같다", () => {
    expect(cacheKey({ ...KEY })).toBe(cacheKey(KEY));
  });
});

describe("readCache / writeCache", () => {
  it("쓴 것을 그대로 읽는다", () => {
    writeCache(KEY, CANDIDATES);
    expect(readCache(KEY)).toEqual(CANDIDATES);
  });

  it("안 쓴 키는 null 이다", () => {
    expect(readCache(KEY)).toBeNull();
  });

  it("버전이 하나 오르면 캐시를 비켜 간다", () => {
    writeCache(KEY, CANDIDATES);
    const bumped = {
      ...KEY,
      versions: { ...VERSIONS, promptVersion: VERSIONS.promptVersion + 1 },
    };
    expect(readCache(bumped)).toBeNull();
  });

  it("같은 키에 다시 쓰면 덮어쓴다", () => {
    writeCache(KEY, CANDIDATES);
    writeCache(KEY, []);
    expect(readCache(KEY)).toEqual([]);
  });
});
