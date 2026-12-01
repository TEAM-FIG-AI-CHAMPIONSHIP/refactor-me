import { describe, it, expect, beforeEach } from "vitest";
import { atCommit, cacheKey, readCache, writeCache, clearCache } from "./cache";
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
  treeSha: "abc123",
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

  it("트리 sha 가 바뀌면 키가 달라진다", () => {
    /* 커밋이 아니라 트리입니다. 파일이 그대로인 머지 커밋은 키를 바꾸지 않아야
       시연 저장소의 고정 결과가 살아남습니다(`cache.ts`). */
    expect(cacheKey({ ...KEY, treeSha: "def456" })).not.toBe(cacheKey(KEY));
  });

  it("직무가 바뀌면 키가 달라진다", () => {
    /* 카탈로그를 직무로 거르기 때문에 같은 저장소도 직무마다 후보가
       달라집니다. 직무를 키에서 빼면 백엔드 결과가 프론트엔드에 나옵니다. */
    expect(cacheKey({ ...KEY, roleId: "frontend" })).not.toBe(cacheKey(KEY));
  });

  it("같은 입력이면 키가 같다", () => {
    expect(cacheKey({ ...KEY })).toBe(cacheKey(KEY));
  });

  it("아이디가 없으면 키가 #372 전과 같다", () => {
    /* 이미 저장된 결과와 시연용 고정 결과(`pinned.ts`)가 이 모양의 키로 맞습니다. */
    expect(cacheKey(KEY)).toBe("https://github.com/u/r|abc123|backend|1|1|3|11");
  });

  it("사용자가 짠 파일만 고른 결과는 사람마다 키가 다르다 (#372)", () => {
    /* 빼 두면 한 사람이 자기 파일로 낸 결과가 30분 동안 다른 사람에게 나갑니다. */
    const mine = cacheKey({ ...KEY, githubLogin: "meteorqz6" });
    expect(mine).not.toBe(cacheKey(KEY));
    expect(mine).not.toBe(cacheKey({ ...KEY, githubLogin: "DaeunSon" }));
    /* GitHub 아이디는 대소문자를 가리지 않습니다. */
    expect(mine).toBe(cacheKey({ ...KEY, githubLogin: "MeteorQZ6" }));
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

describe("atCommit", () => {
  it("근거의 커밋만 지금 것으로 바꾸고 나머지는 그대로 둔다", () => {
    const stored: ExperienceCandidate[] = [
      {
        ...CANDIDATES[0],
        evidence: [
          {
            repositoryUrl: "https://github.com/u/r",
            commitSha: "old",
            path: "src/Queue.java",
            startLine: 3,
            endLine: 9,
            summary: "큐에 넣는다",
          },
        ],
      },
    ];

    const moved = atCommit(stored, "new");

    expect(moved[0].evidence[0]).toEqual({ ...stored[0].evidence[0], commitSha: "new" });
    /* 캐시에 든 값을 고치면 다음 요청이 엉뚱한 커밋을 받습니다. */
    expect(stored[0].evidence[0].commitSha).toBe("old");
  });
});
