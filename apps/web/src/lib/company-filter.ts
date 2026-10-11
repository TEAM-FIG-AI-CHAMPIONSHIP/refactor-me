import type { Company, RoleDefinition } from "@/types/data";

/**
 * 회사 목록(`/companies`)을 좁히는 조건. 클라이언트 컴포넌트가 씁니다 —
 * `lib/data.ts` 와 달리 node:fs 를 import 하지 않습니다.
 */
export type CompanyFilter = {
  query: string;
  /** `role-catalog.json` 의 직무 id. `null` 이면 직무로 좁히지 않습니다. */
  role: string | null;
};

/**
 * 이름에 검색어가 들어 있고, 고른 직무를 내건 회사만 남깁니다. 두 조건은 AND.
 *
 * 직무가 없는 회사를 흐리게 남기지 않고 뺍니다 — 33곳이 그대로 세 페이지에
 * 걸쳐 있으면 "백엔드만 보고 싶다" 는 사람이 여전히 다 넘겨 봐야 합니다.
 */
export function filterCompanies(
  companies: Company[],
  { query, role }: CompanyFilter,
): Company[] {
  const normalizedQuery = query.trim().toLocaleLowerCase("ko-KR");
  return companies.filter(
    (company) =>
      (!normalizedQuery ||
        company.name.toLocaleLowerCase("ko-KR").includes(normalizedQuery)) &&
      (!role || (company.jobs ?? []).some((job) => job.slug === role)),
  );
}

/**
 * 직무 필터에 내놓을 직무. 순서와 이름은 `role-catalog.json` 을 따릅니다.
 *
 * 그 직무를 내건 회사가 한 곳도 없으면 뺍니다 — 누르면 빈 목록만 나오는
 * 선택지는 고를 이유가 없습니다 (`listJobs` 와 같은 판단). 폐기된 직무도
 * 뺍니다.
 */
export function roleFilterOptions(
  roles: RoleDefinition[],
  companies: Company[],
): { id: string; label: string }[] {
  const offered = new Set(
    companies.flatMap((company) => (company.jobs ?? []).map((job) => job.slug)),
  );
  return roles
    .filter((role) => role.status !== "deprecated" && offered.has(role.id))
    .map(({ id, label }) => ({ id, label }));
}
