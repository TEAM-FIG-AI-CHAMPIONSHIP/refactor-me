import type { SuggestionKind } from "./suggestion-detail";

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
  /** 같은 조합을 고른 경험 기준으로 다시 본 화면. */
  companyResultForMe: (company: string, role: string) =>
    `/companies/${segment(company)}/${segment(role)}/me`,
  /**
   * 회사 흐름의 경험 입력. 역매칭 흐름의 `/match/{직무}/experience` 와 같은
   * 폼을 쓰지만 주소를 나눕니다 — 회사 쪽은 GitHub 단계가 없어서 그 흐름의
   * 단계 표시와 "이전" 이 맞지 않습니다.
   */
  companyExperience: (company: string, role: string) =>
    `/companies/${segment(company)}/${segment(role)}/experience`,
  /** 직접 풀어볼 문제(`suggestions.new`) 한 장을 펼친 화면. */
  companyProblem: (company: string, role: string, id: string) =>
    `/companies/${segment(company)}/${segment(role)}/problems/${segment(id)}`,
  /** 따라 해 볼 사례(`suggestions.deepen`) 한 장을 펼친 화면. */
  companyCase: (company: string, role: string, id: string) =>
    `/companies/${segment(company)}/${segment(role)}/cases/${segment(id)}`,
  /**
   * 제안 종류로 상세 주소를 고릅니다. 카드를 그리는 쪽은 종류만 알고 있어서
   * 쓰는 곳마다 갈래를 다시 적으면 한쪽이 틀려도 잡히지 않습니다.
   */
  suggestionDetail: (
    kind: SuggestionKind,
    company: string,
    role: string,
    id: string,
  ) =>
    kind === "new"
      ? `/companies/${segment(company)}/${segment(role)}/problems/${segment(id)}`
      : `/companies/${segment(company)}/${segment(role)}/cases/${segment(id)}`,
  matchRepository: (role: string) => `/match/${segment(role)}/repository`,
  matchExperience: (role: string) => `/match/${segment(role)}/experience`,
  matchResult: (role: string) => `/match/${segment(role)}/result`,
} as const;
