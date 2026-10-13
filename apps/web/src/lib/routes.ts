/**
 * 제품의 공개 URL을 한곳에서 만듭니다.
 *
 * 회사와 직무처럼 화면을 식별하는 값만 경로에 넣고, 사용자가 고른 저장소와
 * 경험은 브라우저 저장소에만 둡니다.
 */
const segment = (value: string) => encodeURIComponent(value);

export const routes = {
  home: "/",
  companies: "/companies",
  match: "/match",
  companyResult: (company: string, role: string) =>
    `/companies/${segment(company)}/${segment(role)}`,
  matchRepository: (role: string) => `/match/${segment(role)}/repository`,
  matchExperience: (role: string) => `/match/${segment(role)}/experience`,
  matchResult: (role: string) => `/match/${segment(role)}/result`,
  /**
   * 역매칭 결과에서 회사 카드를 누르면 오는 화면 — 같은 조합을 고른 경험
   * 기준으로 다시 봅니다. 전에는 `/companies/{회사}/{직무}/me` 였고, 예전
   * 주소는 `next.config.ts` 가 여기로 넘깁니다.
   */
  matchCompany: (role: string, company: string) =>
    `/match/${segment(role)}/result/${segment(company)}`,
} as const;
