import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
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
 *
 * ──────────────────────────────────────────────────────────────────────────
 * 이 주소들이 어디서 왔나 — 출처가 두 가지입니다
 *
 * 2026-09-20 에 30곳을 브라우저로 전부 열어 **"공고 목록이 보이는가"** 로
 * 봤습니다. 8곳이 목록이 아니어서 고쳤고 22곳은 그대로 맞았습니다.
 *
 * **(1) 크롤러가 연 주소 (21곳).** 값은
 * `data/work/job_postings/processed/{회사}.json` 의 `source_url` 인데,
 * **그 디렉터리는 `.gitignore` 라 저장소에 없습니다.** 그래서 아래
 * `크롤러 소스에 있는 주소다` 가 대신 확인합니다 — 크롤러 소스
 * (`pipeline/experiments/job_postings_crawler`)는 저장소에 있고, 26개가
 * 모두 거기 문자열로 박혀 있습니다.
 *
 * **(2) 사람이 브라우저로 열어 고친 주소 (9곳, `HUMAN_VERIFIED`).** 크롤러가
 * 연 주소가 공고 목록 페이지가 아니었던 곳들입니다. 크롤러는 "공고 데이터를
 * 얻을 수 있는 페이지" 를 저장하지 "사람이 목록을 보는 페이지" 를 저장하지
 * 않습니다 — 그리팅은 SSR 페이로드가 잡히는 아무 탭이나 쓰고, 나인하이어는
 * `companyId` 를 긁으려고 연 회사 홈을 씁니다. 이 아홉은 크롤러 소스에
 * 없으니 (1)의 확인을 면제하는 대신, 주소를 여기 못 박아 둡니다. 인덱스를
 * 말없이 고치면 걸립니다.
 *
 * 2026-11-24 에 컴투스가 (1)에서 (2)로 옮겨 왔습니다(#344). 채용 사이트를
 * 옮기면서 크롤러 소스에 적힌 예전 도메인이 없어졌습니다.
 *
 * **그리팅 탭 이름에는 규칙이 없습니다.** 목록이 `/ko/home` 인 곳
 * (마이리얼트립·버즈빌), `/ko/guide` 인 곳(한컴·안랩), `/ko/recruiting`
 * (컬리), `/ko/apply`(여기어때), `/ko/job`(카카오엔터프라이즈),
 * `/ko/jobs1`(올리브영)이 다 있습니다. **경로 모양으로 짐작하지 말고 한 번
 * 열어 보세요.**
 *
 * 그중 **둘**만 `source_url` 을 그대로 쓰지 않았습니다. 브라우저로 열면 JSON
 * 이 뜨는 기계용 엔드포인트라, **같은 크롤러 파일이 사람용 목록으로 함께
 * 적어 둔 상수**로 바꿨습니다.
 *
 *   회사        source_url (안 씀)              쓴 주소                       출처
 *   ─────────── ─────────────────────────────── ───────────────────────────── ────────────────────────
 *   네이버      rcrt/loadJobList.do             rcrt/list.do                  custom/naver.py REFERER
 *   라인플러스  …/jobs/page-data.json           careers.linecorp.com/ko/jobs  custom/line.py 의 detail 경로
 *
 * SK플래닛도 처음에는 여기 있었는데, 확인해 보니 `source_url` 이 이미 사람용
 * `www.skcareers.com/Recruit/Index` 였습니다 — 크롤러가 목록을 긁는
 * `Recruit/GetRecruitList` 와 저장하는 `source_url` 이 다릅니다
 * (`custom/skcareers.py` 의 `LIST_URL` 과 `INDEX_URL`). 바꿀 게 없었습니다.
 *
 * 삼성과 삼성반도체가 같은 주소인 것은 복붙이 아닙니다 — `custom/samsungds.py`
 * 가 "dsrecruit.com 은 직무 소개 사이트라 공고 목록이 없다. 지원 CTA 가
 * 삼성커리어스로 향한다" 고 적어 두고 같은 목록에서 DS부문 행만 걸러 씁니다.
 * ──────────────────────────────────────────────────────────────────────────
 */

const REPO_ROOT = new URL("../../../../", import.meta.url);

const indexes = {
  fixtures: JSON.parse(
    readFileSync(new URL("data/fixtures/index.json", REPO_ROOT), "utf8"),
  ) as CompanyIndex,
  published: JSON.parse(
    readFileSync(new URL("data/published/index.json", REPO_ROOT), "utf8"),
  ) as CompanyIndex,
};

/**
 * 공고 크롤러가 닿지 못한 회사. 이 셋은 `data/work/job_postings/processed`
 * 에 파일이 없고 `data/research/area_postings_match` 의 `posting_source`
 * 도 null 이라 확인된 주소가 없습니다. 주소를 지어내지 않고 링크를 안
 * 그립니다.
 *
 * 크롤러가 이 회사들을 잡게 되면 여기서 빼고 인덱스에 주소를 넣습니다.
 */
const WITHOUT_CAREERS_URL = ["nextree", "afinit", "baemin"];

/**
 * 크롤러가 준 주소가 목록 페이지가 아니어서 **사람이 브라우저로 열어 고친**
 * 주소. 2026-09-20 확인(컴투스는 2026-11-24).
 *
 * 여기 있는 값은 크롤러 소스에 없으므로 출처 확인을 면제받습니다. 대신 이
 * 표가 주소를 못 박습니다 — 다시 확인하지 않고 인덱스만 고치면 테스트가
 * 걸립니다. 바꾸려면 **열어 보고** 여기도 같이 고치세요.
 */
const HUMAN_VERIFIED: Record<string, { url: string; was: string }> = {
  /* 그리팅 — 크롤러가 문 탭이 목록이 아니었습니다. */
  oliveyoung: {
    url: "https://career.oliveyoung.com/ko/jobs1",
    was: "https://career.oliveyoung.com/ko/home",
  },
  kurly: {
    url: "https://kurly.career.greetinghr.com/ko/recruiting",
    was: "https://kurly.career.greetinghr.com/ko/home",
  },
  yeogieotdae: {
    url: "https://gccompany.career.greetinghr.com/ko/apply",
    was: "https://gccompany.career.greetinghr.com/ko/home",
  },
  upstage: {
    url: "https://careers.upstage.ai/ko/upstage",
    was: "https://careers.upstage.ai/ko/hiring",
  },
  /* 크롤러의 `/ko/intro` 는 회사 소개 탭이었습니다. */
  "ahnlab-cloudmate": {
    url: "https://ahnlabcloudmate.career.greetinghr.com/ko/guide",
    was: "https://ahnlabcloudmate.career.greetinghr.com/ko/intro",
  },
  "kakao-cloud": {
    url: "https://careers.kakaoenterprise.com/ko/job",
    was: "https://careers.kakaoenterprise.com/ko/intro",
  },
  /* 나인하이어 `base_url` 은 `companyId` 를 긁으려고 연 회사 홈이라 목록이
     아니었습니다. `www.` 가 빠진 것도 확인된 그대로입니다. */
  rapportlabs: {
    url: "https://rapportlabs.kr/jobs",
    was: "https://www.rapportlabs.kr",
  },
  megazone: {
    url: "https://career.megazone.com/job_posting",
    was: "https://career.megazone.com",
  },
  /* 채용 사이트를 옮겨 예전 도메인이 없어졌습니다(#344). */
  com2us: {
    url: "https://career.com2us.com/ko/apply",
    was: "https://com2us.recruiter.co.kr/career/career",
  },
};

/**
 * 크롤러 소스 전체를 한 덩어리 문자열로. 주소를 거기서 찾기 위한 것입니다.
 *
 * `pipeline/experiments/` 아래라 언젠가 정리될 수 있습니다. 그때 이 함수가
 * ENOENT 로 죽으면서 "왜 웹 테스트가 깨졌지" 로 읽히지 않게, 무엇이 없어서
 * 못 세는지 말하고 죽습니다.
 */
function crawlerSource(): string {
  /* `.pathname` 을 쓰지 않고 `fileURLToPath` 로 풉니다. `.pathname` 은
     Windows 에서 `/C:/Users/...` 가 되고(#231), 경로에 한글이 있으면 퍼센트
     인코딩(`%E1%84%8B…`)이 되어(#233) 있는 폴더를 없다고 보고 죽었습니다. */
  const root = fileURLToPath(
    new URL("pipeline/experiments/job_postings_crawler", REPO_ROOT),
  );

  if (!existsSync(root)) {
    throw new Error(
      `공고 크롤러 소스가 없습니다: ${root}\n` +
        "careersUrl 의 출처가 거기라 이 테스트가 대조할 곳이 사라졌습니다. " +
        "크롤러를 옮겼다면 위 경로를, 없앴다면 이 테스트와 파일 맨 위의 " +
        "출처 표를 어떻게 할지 함께 정해 주세요.",
    );
  }

  const read = (dir: string): string =>
    readdirSync(dir)
      .map((entry) => {
        const path = join(dir, entry);
        if (statSync(path).isDirectory()) return read(path);
        return path.endsWith(".py") ? readFileSync(path, "utf8") : "";
      })
      .join("\n");

  return read(root);
}

describe("회사 채용 목록 주소", () => {
  for (const [name, index] of Object.entries(indexes)) {
    describe(name, () => {
      it("크롤러가 닿은 회사는 모두 주소를 갖는다", () => {
        const missing = index.companies
          .filter((company) => !company.careersUrl)
          .map((company) => company.slug);

        expect(missing.sort()).toEqual([...WITHOUT_CAREERS_URL].sort());
      });

      it("주소는 https 다", () => {
        for (const company of index.companies) {
          if (!company.careersUrl) continue;
          expect(company.careersUrl).toMatch(/^https:\/\//);
        }
      });

      /**
       * 지어낸 주소가 섞이지 않았는지 봅니다.
       *
       * 이 필드의 유일한 약속은 "크롤러가 연 곳" 입니다. 주소가 살아 있는지는
       * 여기서 못 봅니다 — 사람이 눌러 봐야 합니다. 하지만 **출처가 없는 값**
       * 은 여기서 잡힙니다. 어느 크롤러 파일에도 없는 주소를 인덱스에 적으면
       * 그건 누군가 손으로 지어낸 것입니다.
       *
       * 크롤러를 고쳐서 이게 깨지면 회사가 채용 사이트를 옮겼다는 뜻일 수
       * 있으니, 테스트를 고치기 전에 인덱스 쪽을 먼저 보세요.
       *
       * **이건 출처를 지키지 목적지를 지키지 않습니다.** 크롤러가 연 주소라고
       * 해서 사람이 거기서 공고 목록을 보는 것은 아닙니다 — 그리팅은 SSR
       * 페이로드가 잡히는 아무 경로나 저장하고, 나인하이어는 `companyId` 를
       * 긁으려고 연 회사 홈을 저장합니다. 그 판단은 사람이 열어 봐야 하고,
       * 여기서는 못 합니다.
       */
      it("주소는 크롤러 소스에 그대로 있다 — 지어낸 값이 아니다", () => {
        const source = crawlerSource();

        /* 따옴표 경계까지 맞춥니다. 그냥 `includes` 면 긴 주소의 앞부분만
           맞아도 통과합니다 — 라인플러스가 실제로 그런 경우였습니다
           (`…/ko/jobs` ⊂ 소스의 `…/ko/jobs/{strapiId}`). 그건 의도한
           파생이라 `DERIVED_FROM_DETAIL_PATH` 로 따로 빼 둡니다. */
        const DERIVED_FROM_DETAIL_PATH = ["line-plus"];

        const invented = index.companies
          .filter((company) => {
            const url = company.careersUrl;
            if (!url) return false;
            /* 사람이 확인한 주소는 크롤러 소스에 없는 게 정상입니다 —
               크롤러가 틀렸으니 고친 것이라서. 대신 아래에서 값 자체를
               대조합니다. */
            if (company.slug in HUMAN_VERIFIED) return false;
            if (DERIVED_FROM_DETAIL_PATH.includes(company.slug))
              return !source.includes(url);
            return !(
              source.includes(`"${url}"`) || source.includes(`'${url}'`)
            );
          })
          .map((company) => `${company.slug}: ${company.careersUrl}`);

        expect(invented).toEqual([]);
      });

      /**
       * 사람이 확인한 넷은 값이 표와 정확히 같아야 합니다.
       *
       * 이 넷은 크롤러 소스 대조를 면제받으므로, 여기서 못 박지 않으면
       * 아무 주소나 적어도 통과하는 구멍이 됩니다. 크롤러를 다시 돌려
       * 인덱스를 덮어써도 여기서 걸립니다 — 크롤러는 여전히 목록이 아닌
       * 주소(`was`)를 내놓기 때문입니다.
       */
      it("사람이 확인한 주소는 표와 정확히 같다", () => {
        const actual = Object.fromEntries(
          index.companies
            .filter((company) => company.slug in HUMAN_VERIFIED)
            .map((company) => [company.slug, company.careersUrl]),
        );
        const expected = Object.fromEntries(
          Object.entries(HUMAN_VERIFIED).map(([slug, v]) => [slug, v.url]),
        );

        expect(actual).toEqual(expected);
      });

      /**
       * 기계용 주소가 새어 들어오는 걸 막습니다. 둘로 나눠서 봅니다.
       *
       * **1. 모양으로 잡히는 것** — `.json` 으로 끝나거나 `api.` 호스트.
       * 라인플러스의 `page-data.json` 과, 나인하이어 네 곳의
       * `api.ninehire.com/…` 가 걸립니다. 후자는 `job_posting_urls` 로
       * 되살린 파일의 `source_url` 이 그 값이라, 거기서 다시 뽑으면 그대로
       * 들어올 수 있습니다.
       *
       * **2. 모양으로는 안 잡히는 것** — 네이버의 `loadJobList.do` 는
       * 확장자도 호스트도 평범해서 규칙으로 구분할 수 없습니다. 그래서 이름을
       * 박아 둡니다. 이 값이 다시 들어올 경로가 실제로 있습니다 — 인덱스를
       * 다시 만드는 사람이 `processed/{회사}.json` 의 `source_url` 을 기본으로
       * 쓰면 네이버는 자동으로 이 주소가 됩니다. 위 표를 못 보고 지나갈 때
       * 잡아 주는 것이 이 목록입니다.
       *
       * 여기 없는 회사도 주소가 죽어 있을 수 있습니다 — 그건 사람이 열어 봐야
       * 압니다. 진짜 방어선은 정규식이 아니라 이 파일 맨 위의 출처 표입니다.
       */
      it("기계용 엔드포인트가 아니다", () => {
        /** 크롤러가 긁을 때만 쓰는 주소. 사람이 열면 JSON 이 뜹니다. */
        const MACHINE_ENDPOINTS = [
          "https://recruit.navercorp.com/rcrt/loadJobList.do",
          "https://careers.linecorp.com/page-data/ko/jobs/page-data.json",
        ];

        for (const company of index.companies) {
          if (!company.careersUrl) continue;
          expect(company.careersUrl).not.toMatch(/\.json($|\?)/);
          expect(company.careersUrl).not.toMatch(/^https:\/\/api\./);
          expect(MACHINE_ENDPOINTS).not.toContain(company.careersUrl);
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
