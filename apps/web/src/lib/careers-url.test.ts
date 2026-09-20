import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { CompanyIndex } from "@/types/data";

/**
 * 결과 화면의 `채용 페이지에서 지금 열린 공고 보기` 가 어디로 가는지 지킵니다.
 *
 * 링크 하나짜리 기능인데 테스트를 두는 이유는, 이 값이 틀려도 화면은 멀쩡히
 * 그려지기 때문입니다 — 사용자가 눌러 봐야 알고, 그때는 이미 엉뚱한 곳에
 * 가 있습니다.
 *
 * 두 인덱스를 함께 봅니다. 웹은 `published` 에 내용이 있으면 그쪽을, 없으면
 * `fixtures` 를 읽으므로(`lib/data.ts`), 한쪽에만 넣으면 읽는 곳이 바뀌는
 * 순간 링크가 통째로 사라집니다.
 */

const indexes = {
  fixtures: JSON.parse(
    readFileSync(
      new URL("../../../../data/fixtures/index.json", import.meta.url),
      "utf8",
    ),
  ) as CompanyIndex,
  published: JSON.parse(
    readFileSync(
      new URL("../../../../data/published/index.json", import.meta.url),
      "utf8",
    ),
  ) as CompanyIndex,
};

/**
 * 공고 크롤러가 닿지 못한 회사. 이 셋은 `data/work/job_postings/processed`
 * 에 파일이 없어(`data/research/area_postings_match` 의 `posting_source`
 * 도 null) 확인된 주소가 없습니다. 주소를 지어내지 않고 링크를 안 그립니다.
 *
 * 크롤러가 이 회사들을 잡게 되면 여기서 빼고 인덱스에 주소를 넣습니다.
 */
const WITHOUT_CAREERS_URL = ["nextree", "afinit", "baemin"];

describe("회사 채용 목록 주소", () => {
  for (const [name, index] of Object.entries(indexes)) {
    describe(name, () => {
      it("크롤러가 닿은 회사는 모두 주소를 갖는다", () => {
        const missing = index.companies
          .filter((company) => !company.careersUrl)
          .map((company) => company.slug);

        expect(missing.sort()).toEqual([...WITHOUT_CAREERS_URL].sort());
      });

      it("주소는 사람이 열 수 있는 https 목록 페이지다", () => {
        for (const company of index.companies) {
          if (!company.careersUrl) continue;
          expect(company.careersUrl).toMatch(/^https:\/\//);

          /* 크롤러가 쓴 기계용 엔드포인트가 그대로 새어 들어오는 일을
             막습니다 — `loadJobList.do` · `page-data.json` 처럼 브라우저로
             열면 JSON 이 뜨는 주소들입니다. */
          expect(company.careersUrl).not.toMatch(/\.json($|\?)/);
          expect(company.careersUrl).not.toMatch(/^https:\/\/api\./);
        }
      });
    });
  }

  it("두 인덱스가 같은 회사에 같은 주소를 준다", () => {
    const urlsOf = (index: CompanyIndex) =>
      Object.fromEntries(
        index.companies.map((company) => [company.slug, company.careersUrl]),
      );

    expect(urlsOf(indexes.published)).toEqual(urlsOf(indexes.fixtures));
  });
});
