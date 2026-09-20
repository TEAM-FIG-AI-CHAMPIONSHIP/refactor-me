import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join } from "node:path";
import type { ReverseCandidate } from "@/lib/personalize";
import type {
  Analysis,
  CompanyIndex,
  Company,
  Job,
  ExperienceCatalog,
  RoleCatalog,
} from "@/types/data";

/**
 * 게시 데이터를 읽습니다. 서버에서만 씁니다 — 클라이언트 컴포넌트에서 import 하면
 * node:fs 때문에 빌드가 깨집니다.
 *
 * 빌드 시점에 읽고 정적으로 굽습니다. "결과 페이지는 즉시" 라는 기준을 맞추는
 * 가장 단순한 방법이고, 덕분에 DB 가 없습니다.
 *
 * data/published 에 내용이 있으면 그쪽을, 없으면 data/fixtures 를 읽습니다.
 * 파이프라인 산출물이 들어오면 코드를 고치지 않아도 그쪽으로 넘어갑니다.
 */

const DATA_ROOT = join(process.cwd(), "..", "..", "data");

function hasCompanies(dir: string): boolean {
  if (!existsSync(dir)) return false;
  return readdirSync(dir).some((entry) => {
    const path = join(dir, entry);
    return (
      statSync(path).isDirectory() &&
      readdirSync(path).some((f) => f.endsWith(".json"))
    );
  });
}

function sourceDir(): string {
  const published = join(DATA_ROOT, "published");
  return hasCompanies(published) ? published : join(DATA_ROOT, "fixtures");
}

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

/** 지금 어느 데이터를 읽고 있는지. 화면 하단에 표시해 헷갈리지 않게 합니다. */
export function dataSource(): "published" | "fixtures" {
  return sourceDir().endsWith("published") ? "published" : "fixtures";
}

export function getCompanyIndex(): CompanyIndex {
  return readJson<CompanyIndex>(join(sourceDir(), "index.json"));
}

/**
 * 회사 한 곳의 표식. `Analysis.company` 는 `{slug, name}` 뿐이라 로고·한 글자·
 * 채용 목록 주소가 필요하면 여기서 가져옵니다.
 */
export function getCompany(slug: string): Company | null {
  return getCompanyIndex().companies.find((c) => c.slug === slug) ?? null;
}

export function getExperienceCatalog(): ExperienceCatalog {
  return readJson<ExperienceCatalog>(join(DATA_ROOT, "experience.json"));
}

/**
 * data/role-catalog.json — 상위 직무와 세부 트랙.
 *
 * 트랙은 정보용입니다. 사용자가 여기서 고르지 않습니다 — 설계 문서(§8)는
 * "세부 트랙은 확인한 경험을 통해 복수로 연결될 수 있다"고 정해 뒀고, 그
 * 연결은 경험 확인 화면(Claude 판정)이 생긴 뒤의 일입니다. 지금은 이 직무
 * 안에 어떤 세부 분야가 있는지 미리 보여주는 것까지만 합니다.
 */
export function getRoleCatalog(): RoleCatalog {
  return readJson<RoleCatalog>(join(DATA_ROOT, "role-catalog.json"));
}

/**
 * 게시된 회사×직무 조합 전부. generateStaticParams 가 씁니다.
 *
 * 디렉터리가 아니라 `index.json` 의 선언을 셉니다. 전에는 파일 목록에서
 * 만들었는데, 회사 목록 화면은 `index.json` 을 세고 라우트는 파일을 세서 둘이
 * 갈렸습니다 — 선언에만 있는 조합 17개가 404 였고, 파일에만 있는 조합 9개는
 * 어디서도 닿을 수 없었습니다. 셈하는 곳을 하나로 두면 그 어긋남이 생기지
 * 않습니다.
 */
export function listCombinations(): { company: string; job: string }[] {
  return getCompanyIndex().companies.flatMap((company) =>
    (company.jobs ?? []).map((job) => ({
      company: company.slug,
      job: job.slug,
    })),
  );
}

/**
 * 아직 내용이 없는 조합의 빈 결과.
 *
 * 전에는 이걸 빈 껍데기 JSON 103개로 디스크에 두었습니다. 라우트를 파일에서
 * 만들었으니 파일이 없으면 404 였고, 그래서 내용도 없는 파일을 미리 깔아야
 * 했습니다. 라우트가 선언에서 나오는 지금은 그 파일들이 필요 없습니다 —
 * 회사·직무 이름은 `index.json` 에 이미 있습니다.
 */
function emptyAnalysis(company: Company, job: Job): Analysis {
  const index = getCompanyIndex();
  return {
    company: { slug: company.slug, name: company.name },
    job: { slug: job.slug, name: job.name },
    generatedAt: index.generatedAt,
    window: { from: "", to: "" },
    domains: [],
    suggestions: { new: [], deepen: [] },
    evidence: [],
  };
}

/**
 * 한 조합의 분석 결과.
 *
 * 선언에 있는 조합은 파일이 없어도 null 을 돌려주지 않습니다 — 내용이 비었을
 * 뿐 "없는 페이지"가 아니기 때문입니다. 화면은 이걸 받아 "아직 없어요"를
 * 그립니다. 선언에 없는 조합만 null 이고, 그건 진짜 404 입니다.
 */
export function getAnalysis(company: string, job: string): Analysis | null {
  const path = join(sourceDir(), company, `${job}.json`);
  if (existsSync(path)) return readJson<Analysis>(path);

  const entry = getCompanyIndex().companies.find((c) => c.slug === company);
  const jobEntry = entry?.jobs?.find((j) => j.slug === job);
  if (!entry || !jobEntry) return null;
  return emptyAnalysis(entry, jobEntry);
}

/** 내용이 든 분석인지. 빈 결과와 실제 결과를 가릅니다. */
export function hasContent(analysis: Analysis): boolean {
  return (
    analysis.domains.length > 0 ||
    analysis.suggestions.new.length > 0 ||
    analysis.suggestions.deepen.length > 0
  );
}

/**
 * 한 직무를 여는 모든 회사의 분석 결과. 역매칭(S6)이 씁니다.
 *
 * 내용이 없는 조합은 뺍니다. `getAnalysis` 가 선언만 된 조합에도 빈 결과를
 * 돌려주게 된 뒤로, 거르지 않으면 보여줄 것이 하나도 없는 회사 카드까지
 * 나옵니다 — 그리고 그 수가 `listJobs()` 가 내놓는 "N곳 매칭 가능"과 어긋납니다.
 */
export function getAnalysesForJob(job: string): Analysis[] {
  return listCombinations()
    .filter((c) => c.job === job)
    .map((c) => getAnalysis(c.company, c.job))
    .filter((a): a is Analysis => a !== null && hasContent(a));
}

/**
 * 역매칭 화면이 클라이언트로 내려보낼 재료.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 왜 `getAnalysesForJob()` 을 그대로 안 넘기나
 *
 * 경험이 브라우저에만 있어서 판정은 클라이언트에서 돕니다. 그런데 분석을
 * 통째로 넘기면 이 화면이 한 번도 읽지 않는 `evidence` · `steps` · `body`
 * 까지 번들에 실립니다 — backend 28곳 기준 457.9KB 입니다. 판정에 쓰는
 * 것만 골라 20KB 로 줄여서 보냅니다. 자세한 근거는 `ReverseCandidate` 주석에
 * 있습니다.
 *
 * 회사 표식은 분석 파일에 없습니다. `Analysis.company` 는 `{slug, name}` 뿐
 * 이고 로고·한 글자·게시 여부는 `index.json` 에만 있어서 여기서 합칩니다.
 * 빠뜨리면 고르는 화면에선 로고가 보이고 결과 화면에선 첫 글자가 보입니다 —
 * 같은 회사가 화면마다 다르게 생기면 같은 회사인지 한 번 더 확인하게 됩니다.
 * ─────────────────────────────────────────────────────────────────────────
 */
export function listReverseCandidates(job: string): ReverseCandidate[] {
  /* 조합 목록 자체가 index.json 에서 나오므로(listCombinations) 여기 없는
     회사는 애초에 analyses 에 들어오지 않습니다. 그래도 타입을 좁히기 위해
     기본값을 둡니다. */
  const entries = new Map(
    getCompanyIndex().companies.map((company) => [company.slug, company]),
  );

  return getAnalysesForJob(job).map((analysis) => {
    const entry = entries.get(analysis.company.slug);
    return {
      company: {
        slug: analysis.company.slug,
        name: entry?.name ?? analysis.company.name,
        mark: entry?.mark,
        logoSrc: entry?.logoSrc,
        status: entry?.status ?? "published",
      },
      jobSlug: job,
      /* 근거가 많은 영역이 앞입니다. far 칸 문장이 첫 번째만 쓰는데, 그건
         "이 조직이 가장 자주 다루는 것" 이어야 말이 됩니다. */
      domains: [...analysis.domains]
        .sort((a, b) => b.counts.blog - a.counts.blog)
        .map((domain) => ({ label: domain.label })),
      suggestionItemIds: [
        ...analysis.suggestions.new.map((s) => s.coversItemIds),
        ...analysis.suggestions.deepen.map((s) => s.fromItemIds),
      ],
    };
  });
}

/**
 * 존재하는 직무 전부. 매칭 가능한 회사가 있는지와 무관합니다.
 *
 * `index.json`이 회사마다 내건 직무를 구조적으로 정의한 목록입니다 — 분석
 * 파일에 내용이 있는지 보지 않습니다. `/match/{role}/...` 세 화면과 정적 경로
 * 생성이 "이 직무가 있는가"를 물을 때는 이 함수를 씁니다. `listJobs()`는 그
 * 직무를 지금 골라도 되는지(매칭 가능한 회사가 있는지)를 답할 뿐이고, 둘을
 * 하나로 합쳐 두면 회사 데이터가 아직 없는 직무의 URL 자체가 사라집니다 —
 * 다른 직무를 개발·확인하는 사람까지 막게 됩니다.
 */
export function listRoles(): { slug: string; name: string }[] {
  const names = new Map<string, string>();
  for (const company of getCompanyIndex().companies) {
    for (const job of company.jobs ?? []) {
      if (!names.has(job.slug)) names.set(job.slug, job.name);
    }
  }
  return [...names.entries()].map(([slug, name]) => ({ slug, name }));
}

/**
 * 매칭 가능한 회사가 있는 직무만. 회사 수가 많은 순서입니다.
 *
 * 내용 있는 회사가 하나도 없는 직무는 목록에서 뺍니다 — "0곳 매칭 가능"은
 * 고를 이유가 없는 선택지라 안 보이는 편이 낫습니다. 화면은 이미 빈 결과를
 * 다루는 방법(`Empty`)을 갖고 있어서, 4개 직무가 모두 빠져도 화면이 깨지지
 * 않습니다.
 */
export function listJobs(): {
  slug: string;
  name: string;
  companyCount: number;
}[] {
  const counts = new Map<string, { name: string; count: number }>();
  for (const { company, job } of listCombinations()) {
    const analysis = getAnalysis(company, job);
    if (!analysis || !hasContent(analysis)) continue;
    const prev = counts.get(job);
    counts.set(job, { name: analysis.job.name, count: (prev?.count ?? 0) + 1 });
  }
  return [...counts.entries()]
    .map(([slug, v]) => ({ slug, name: v.name, companyCount: v.count }))
    .sort(
      (a, b) => b.companyCount - a.companyCount || a.slug.localeCompare(b.slug),
    );
}
