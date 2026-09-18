import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  dataSource,
  getAnalysis,
  getCompanyIndex,
  listCombinations,
} from "@/lib/data";

/**
 * 선언(index.json)과 디스크가 갈라지지 않는지 봅니다.
 *
 * 전에는 회사 목록이 `index.json` 을 세고 라우트가 파일을 세서, 둘이 조용히
 * 어긋났습니다 — 목록에는 링크가 있는데 파일이 없어 404 인 조합 17개, 파일은
 * 있는데 목록에 없어 닿을 수 없는 조합 9개가 CI 초록인 채로 배포돼 있었습니다.
 * `company-index.test.ts` 는 `index.json` 이 스스로 앞뒤가 맞는지만 보느라
 * 이걸 잡지 못했습니다. 그 대조를 여기서 합니다.
 */

const DATA_ROOT = join(process.cwd(), "..", "..", "data");

/** 지금 읽고 있는 데이터 디렉터리. published 로 옮겨도 따라갑니다. */
const dir = join(DATA_ROOT, dataSource());

function analysisFiles(): { company: string; job: string }[] {
  const out: { company: string; job: string }[] = [];
  for (const entry of readdirSync(dir)) {
    const companyDir = join(dir, entry);
    if (!statSync(companyDir).isDirectory()) continue;
    for (const file of readdirSync(companyDir)) {
      if (file.endsWith(".json"))
        out.push({ company: entry, job: file.replace(/\.json$/, "") });
    }
  }
  return out;
}

const key = (c: { company: string; job: string }) => `${c.company}/${c.job}`;

describe("선언과 디스크", () => {
  const declared = new Set(listCombinations().map(key));

  it("디스크의 분석 파일은 모두 index.json 이 선언한 조합이다", () => {
    const orphans = analysisFiles()
      .map(key)
      .filter((k) => !declared.has(k));

    // 선언에 없는 파일은 라우트가 없어 아무도 닿을 수 없습니다.
    expect(orphans).toEqual([]);
  });

  it("선언한 조합은 전부 결과를 돌려준다 — 404 가 없다", () => {
    const missing = listCombinations().filter(
      ({ company, job }) => getAnalysis(company, job) === null,
    );

    expect(missing).toEqual([]);
  });

  it("선언에 없는 조합은 null 이다 — 그건 진짜 404 다", () => {
    expect(getAnalysis("goorm", "data-ai")).toBeNull();
    expect(getAnalysis("oliveyoung", "없는직무")).toBeNull();
    expect(getAnalysis("없는회사", "backend")).toBeNull();
  });

  it("조합 수가 index.json 의 pairCount 와 같다", () => {
    const index = getCompanyIndex();
    expect(listCombinations()).toHaveLength(index.pairCount ?? -1);
  });

  it("파일이 든 조합은 경로와 안의 slug 가 같다", () => {
    for (const { company, job } of analysisFiles()) {
      const analysis = getAnalysis(company, job);
      expect(analysis?.company.slug).toBe(company);
      expect(analysis?.job.slug).toBe(job);
    }
  });
});

describe("내용이 없는 조합", () => {
  /**
   * 어느 조합이 비어 있는지는 게시가 진행될수록 달라집니다. 전에는 예시로
   * `kakao` 를 이름으로 박아뒀는데, 그 회사가 실제로 게시되자 파일이 생겨
   * "비어 있어야 한다"가 깨졌습니다 — 코드가 아니라 예시가 졸업한 것입니다.
   * 그래서 지금은 디스크를 보고 아직 파일이 없는 조합을 그때그때 고릅니다.
   */
  const onDisk = new Set(analysisFiles().map(key));
  const pending = listCombinations().find((c) => !onDisk.has(key(c)));

  // 전부 게시되면 검사할 대상이 없습니다. 통과한 척하지 않고 건너뜁니다.
  it.skipIf(!pending)(
    "파일이 없어도 회사·직무 이름은 index.json 에서 채워진다",
    () => {
      const index = getCompanyIndex();
      const company = index.companies.find((c) => c.slug === pending!.company);
      const job = company?.jobs?.find((j) => j.slug === pending!.job);
      expect(job).toBeDefined();

      const analysis = getAnalysis(pending!.company, pending!.job);
      expect(analysis).not.toBeNull();
      expect(analysis!.company.name).toBe(company!.name);
      expect(analysis!.job.name).toBe(job!.name);
      expect(analysis!.domains).toEqual([]);
      expect(analysis!.suggestions.new).toEqual([]);
      expect(analysis!.suggestions.deepen).toEqual([]);
      expect(analysis!.evidence).toEqual([]);
    },
  );
});
